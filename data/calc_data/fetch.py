"""Download dos arquivos das fontes para raw/, com retry, backoff, timeout e manifest."""

from __future__ import annotations

import hashlib
import json
import os
import tempfile
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx

from calc_data.erros import FonteIndisponivel
from calc_data.fonte import Arquivo, Fonte
from calc_data.log import evento

__all__ = ["FonteIndisponivel"]

Dormir = Callable[[float], None]

TENTATIVAS = 4
ESPERA_BASE_S = 1.0
TIMEOUT = httpx.Timeout(120.0, connect=30.0)
BLOCO = 1 << 16
MANIFEST = "manifest.json"
FALHAS = "falhas.json"


@dataclass
class ResultadoFetch:
    baixados: list[str] = field(default_factory=list)  # arquivos baixados nesta execução
    atualizados: list[str] = field(default_factory=list)  # já presentes com o sha256 do manifest
    fontes_ok: list[str] = field(default_factory=list)  # fontes com arquivos e sem falha
    falhas: dict[str, str] = field(default_factory=dict)  # fonte -> erro


def novo_cliente(transport: httpx.BaseTransport | None = None) -> httpx.Client:
    """Cliente HTTP que respeita proxy e bundle de CA do ambiente (trust_env)."""
    return httpx.Client(timeout=TIMEOUT, follow_redirects=True, trust_env=True, transport=transport)


def _agora() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def sha256_arquivo(caminho: Path) -> str:
    h = hashlib.sha256()
    with caminho.open("rb") as f:
        for bloco in iter(lambda: f.read(BLOCO), b""):
            h.update(bloco)
    return h.hexdigest()


def _ler_json(caminho: Path) -> dict[str, Any]:
    if not caminho.exists():
        return {}
    dados: dict[str, Any] = json.loads(caminho.read_text(encoding="utf-8"))
    return dados


def gravar_json(caminho: Path, dados: dict[str, Any]) -> None:
    """Grava JSON de forma atômica (arquivo temporário no mesmo diretório + rename)."""
    caminho.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=caminho.parent, prefix=f".{caminho.name}.", suffix=".parcial")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(dados, f, ensure_ascii=False, indent=2, sort_keys=True)
            f.write("\n")
        os.replace(tmp, caminho)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def ler_manifest(raw_dir: Path) -> dict[str, Any]:
    return _ler_json(raw_dir / MANIFEST)


def _tentar(arquivo: Arquivo, destino: Path, cliente: httpx.Client) -> tuple[str, int]:
    """Uma tentativa: streaming para arquivo temporário e rename atômico; devolve (sha256, bytes)."""
    fd, tmp = tempfile.mkstemp(dir=destino.parent, prefix=f".{destino.name}.", suffix=".parcial")
    try:
        h = hashlib.sha256()
        total = 0
        with os.fdopen(fd, "wb") as f, cliente.stream("GET", arquivo.url) as resp:
            resp.raise_for_status()
            for bloco in resp.iter_bytes(BLOCO):
                f.write(bloco)
                h.update(bloco)
                total += len(bloco)
        os.replace(tmp, destino)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise
    return h.hexdigest(), total


def _tem_retry(erro: Exception) -> bool:
    if isinstance(erro, httpx.HTTPStatusError):
        status = erro.response.status_code
        return status >= 500 or status == 429
    return isinstance(erro, httpx.TransportError)


def baixar_arquivo(
    arquivo: Arquivo,
    raw_dir: Path,
    cliente: httpx.Client,
    *,
    dormir: Dormir | None = None,
    tentativas: int = TENTATIVAS,
) -> dict[str, Any]:
    """Baixa `arquivo` para `raw_dir/<nome>` e devolve a entrada do manifest.

    Erros de transporte, 5xx e 429 são tentados de novo com backoff exponencial (1 s, 2 s, 4 s...);
    os demais erros HTTP (4xx, decodificação, redirecionamentos) e de disco (`OSError`) desistem
    na hora. Em qualquer caso a falha vira `FonteIndisponivel`.
    """
    dormir = dormir or time.sleep
    raw_dir.mkdir(parents=True, exist_ok=True)
    destino = raw_dir / arquivo.nome
    for n in range(1, tentativas + 1):
        try:
            sha, total = _tentar(arquivo, destino, cliente)
        except (httpx.HTTPError, OSError) as e:
            detalhe = f"{type(e).__name__}: {e}"
            evento("download_tentativa_falhou", arquivo=arquivo.nome, tentativa=n, erro=detalhe)
            if not _tem_retry(e) or n == tentativas:
                raise FonteIndisponivel(
                    f"{arquivo.nome} ({arquivo.url}): {detalhe} após {n} tentativa(s)"
                ) from e
            dormir(ESPERA_BASE_S * 2 ** (n - 1))
            continue
        evento("arquivo_baixado", arquivo=arquivo.nome, bytes=total, sha256=sha)
        return {
            "url": arquivo.url,
            "fonte_id": arquivo.fonte_id,
            "sha256": sha,
            "bytes": total,
            "baixado_em": _agora(),
        }
    raise AssertionError("inalcançável")


def _em_dia(arquivo: Arquivo, raw_dir: Path, manifest: dict[str, Any]) -> bool:
    entrada = manifest.get(arquivo.nome)
    caminho = raw_dir / arquivo.nome
    return entrada is not None and caminho.exists() and sha256_arquivo(caminho) == entrada.get("sha256")


def buscar(
    fontes: Sequence[Fonte],
    raw_dir: Path,
    *,
    forcar: bool = False,
    cliente: httpx.Client | None = None,
    dormir: Dormir | None = None,
) -> ResultadoFetch:
    """Baixa os arquivos de cada fonte; a falha de uma fonte é registrada em falhas.json e o resto segue."""
    proprio = cliente is None
    cli = cliente or novo_cliente()
    resultado = ResultadoFetch()
    manifest = ler_manifest(raw_dir)
    falhas = _ler_json(raw_dir / FALHAS)
    try:
        for fonte in fontes:
            if not fonte.arquivos:
                continue
            try:
                for arq in fonte.arquivos:
                    if not forcar and _em_dia(arq, raw_dir, manifest):
                        evento("arquivo_em_dia", arquivo=arq.nome)
                        resultado.atualizados.append(arq.nome)
                        continue
                    manifest[arq.nome] = baixar_arquivo(arq, raw_dir, cli, dormir=dormir)
                    gravar_json(raw_dir / MANIFEST, manifest)
                    resultado.baixados.append(arq.nome)
            except FonteIndisponivel as e:
                evento("fonte_falhou", fonte=fonte.id, erro=str(e))
                resultado.falhas[fonte.id] = str(e)
                falhas[fonte.id] = {"arquivo": arq.nome, "erro": str(e), "em": _agora()}
            else:
                resultado.fontes_ok.append(fonte.id)
                falhas.pop(fonte.id, None)
            gravar_json(raw_dir / FALHAS, falhas)
    finally:
        if proprio:
            cli.close()
    return resultado

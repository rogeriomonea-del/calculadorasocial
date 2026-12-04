"""Release: valida staging/ e, se limpo, grava release/<data>/, manifest.json e só então ACTIVE."""

from __future__ import annotations

import json
import os
import shutil
import tempfile
from collections import Counter
from collections.abc import Mapping, Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pyarrow as pa
import pyarrow.parquet as pq

from calc_data.fetch import gravar_json, ler_manifest, sha256_arquivo
from calc_data.fonte import Falha, Fonte
from calc_data.log import evento
from calc_data.ouro import CasoOuro
from calc_data.paths import raiz_repositorio
from calc_data.schema import SCHEMA_DISTRIBUICAO
from calc_data.sources import base_pacote
from calc_data.validate import validar_diretorio

DISTRIBUICOES = "distribuicoes.parquet"
MALHAS = "malhas"
ACTIVE = "ACTIVE"
RASTREABILIDADE_AUXILIAR: tuple[str, ...] = ("dataset_id", "ano_ref", "fonte", "url", "localizacao")


class BuildRecusado(Exception):
    """O validate de staging falhou; nada em release/ foi alterado."""

    def __init__(self, falhas: list[Falha]) -> None:
        super().__init__(f"validate de staging falhou com {len(falhas)} falha(s)")
        self.falhas = falhas


def auxiliares_rastreaveis(staging_dir: Path) -> list[Falha]:
    """Toda tabela auxiliar (`*.parquet` fora de `distribuicoes/`) tem as 5 colunas de rastreabilidade."""
    falhas = []
    for aux in sorted(staging_dir.glob("*.parquet")):
        colunas = set(pq.read_schema(aux).names)
        ausentes = [c for c in RASTREABILIDADE_AUXILIAR if c not in colunas]
        if ausentes:
            falhas.append(
                Falha("rastreabilidade_auxiliar", aux.name, f"colunas ausentes: {', '.join(ausentes)}")
            )
    return falhas


def _gravar_conteudo(staging_dir: Path, destino: Path) -> None:
    partes = sorted((staging_dir / "distribuicoes").glob("*.parquet"))
    dist = pa.concat_tables([pq.read_table(p, schema=SCHEMA_DISTRIBUICAO) for p in partes])
    pq.write_table(dist, destino / DISTRIBUICOES)
    for aux in sorted(staging_dir.glob("*.parquet")):
        shutil.copyfile(aux, destino / aux.name)
    malhas = sorted((staging_dir / MALHAS).glob("*.geojson"))
    if malhas:
        (destino / MALHAS).mkdir()
        for m in malhas:
            shutil.copyfile(m, destino / MALHAS / m.name)


def _manifest(destino: Path, versao: str, raw_dir: Path, fontes: Mapping[str, Fonte]) -> dict[str, Any]:
    tabelas: dict[str, dict[str, Any]] = {}
    por_dataset: Counter[str] = Counter()
    for p in sorted(destino.glob("*.parquet")):
        arq = pq.ParquetFile(p)
        tabelas[p.name] = {"sha256": sha256_arquivo(p), "linhas": arq.metadata.num_rows}
        if "dataset_id" in arq.schema_arrow.names:
            ids = pq.read_table(p, columns=["dataset_id"]).column("dataset_id").to_pylist()
            por_dataset.update(str(i) for i in ids)
    for p in sorted((destino / MALHAS).glob("*.geojson")):
        feicoes = json.loads(p.read_text(encoding="utf-8")).get("features", [])
        tabelas[f"{MALHAS}/{p.name}"] = {"sha256": sha256_arquivo(p), "linhas": len(feicoes)}
    baixados = ler_manifest(raw_dir)
    origem: dict[str, dict[str, Any]] = {
        a.nome: {k: baixados[a.nome][k] for k in ("url", "sha256", "baixado_em")}
        for f in fontes.values()
        for a in f.arquivos
        if a.nome in baixados
    }
    if base_pacote.ID in fontes:
        raiz = raiz_repositorio()
        for caminho in base_pacote.ARQUIVOS_LOCAIS:
            origem[caminho] = {"caminho": caminho, "sha256": sha256_arquivo(raiz / caminho)}
    return {
        "versao": versao,
        "gerado_em": datetime.now(UTC).isoformat(timespec="seconds"),
        "tabelas": tabelas,
        "linhas_por_dataset_id": dict(sorted(por_dataset.items())),
        "fontes": dict(sorted(origem.items())),
    }


def _gravar_active(release_dir: Path, versao: str) -> None:
    fd, tmp = tempfile.mkstemp(dir=release_dir, prefix=f".{ACTIVE}.", suffix=".parcial")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(f"{versao}\n")
        os.replace(tmp, release_dir / ACTIVE)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def _publicar(tmp: Path, destino: Path) -> None:
    """Move `tmp` para `destino`; um `destino` anterior é posto de lado e restaurado se o rename falhar."""
    if not destino.exists():
        tmp.rename(destino)
        return
    antigo = Path(tempfile.mkdtemp(dir=destino.parent, prefix=f".{destino.name}.antigo."))
    destino.rename(antigo / destino.name)
    try:
        tmp.rename(destino)
    except BaseException:
        (antigo / destino.name).rename(destino)
        antigo.rmdir()
        raise
    shutil.rmtree(antigo)


def construir(
    staging_dir: Path,
    release_dir: Path,
    raw_dir: Path,
    versao: str,
    fontes: Mapping[str, Fonte],
    casos: Sequence[CasoOuro],
) -> Path:
    """Valida staging; se limpo, grava `release_dir/<versao>/` e então reescreve `release_dir/ACTIVE`.

    Levanta `BuildRecusado` (validate falhou ou tabela auxiliar sem rastreabilidade) ou
    `FileNotFoundError` (staging sem distribuições) sem publicar nada. O release é montado num
    diretório temporário, validado de novo já no layout de release e só então movido para o
    lugar, substituindo um release anterior da mesma data; se essa troca falhar, o release
    anterior é restaurado.
    """
    falhas = validar_diretorio(staging_dir, fontes, casos) + auxiliares_rastreaveis(staging_dir)
    if falhas:
        raise BuildRecusado(falhas)
    release_dir.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(dir=release_dir, prefix=f".{versao}."))
    tmp.chmod(0o755)
    destino = release_dir / versao
    try:
        _gravar_conteudo(staging_dir, tmp)
        gravar_json(tmp / "manifest.json", _manifest(tmp, versao, raw_dir, fontes))
        falhas = validar_diretorio(tmp, fontes, casos)
        if falhas:
            raise BuildRecusado(falhas)
        _publicar(tmp, destino)
    except BaseException:
        shutil.rmtree(tmp, ignore_errors=True)
        raise
    _gravar_active(release_dir, versao)
    evento("release_gravado", versao=versao, dir=str(destino))
    return destino

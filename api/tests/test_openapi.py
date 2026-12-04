"""api/openapi.json commitado e em dia; erros declarados com o schema único; exemplos válidos."""

import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.schemas.mapa import PedidoMapa
from app.schemas.posicao import PedidoPosicao
from app.schemas.serie import PedidoSerie
from app.services.release import Release

API = Path(__file__).resolve().parents[1]
ARQUIVO = API / "openapi.json"
REF_ERRO = {"$ref": "#/components/schemas/Erro"}


def _openapi(release: Release | None = None) -> dict[str, Any]:
    """Com o release, o OpenAPI servido de fato (com o teto de `ano`); sem, só a estrutura das rotas."""
    return create_app(release).openapi()


def _operacoes() -> list[tuple[str, str, dict[str, Any]]]:
    return [(m.upper(), p, op) for p, ops in _openapi()["paths"].items() for m, op in ops.items()]


def test_openapi_json_commitado_esta_em_dia(release: Release) -> None:
    assert ARQUIVO.exists(), "rode: uv run python scripts/exportar_openapi.py"
    assert json.loads(ARQUIVO.read_text(encoding="utf-8")) == _openapi(release), (
        "api/openapi.json desatualizado; rode: uv run python scripts/exportar_openapi.py"
    )


def test_script_de_exportacao_verifica_e_acusa_arquivo_desatualizado(
    tmp_path: Path, release: Release
) -> None:
    script = str(API / "scripts" / "exportar_openapi.py")
    destino = tmp_path / "openapi.json"
    gerar = subprocess.run([sys.executable, script, "--saida", str(destino)], capture_output=True, text=True)
    assert gerar.returncode == 0, gerar.stderr
    assert json.loads(destino.read_text(encoding="utf-8")) == _openapi(release)
    em_dia = subprocess.run(
        [sys.executable, script, "--saida", str(destino), "--verificar"], capture_output=True, text=True
    )
    assert em_dia.returncode == 0, em_dia.stderr
    destino.write_text("{}\n", encoding="utf-8")
    velho = subprocess.run(
        [sys.executable, script, "--saida", str(destino), "--verificar"], capture_output=True, text=True
    )
    assert velho.returncode == 1
    assert "desatualizado" in velho.stderr
    assert destino.read_text(encoding="utf-8") == "{}\n"  # --verificar não escreve


@pytest.mark.parametrize(
    ("metodo", "rota", "op"), _operacoes(), ids=lambda v: v if isinstance(v, str) else ""
)
def test_toda_resposta_de_erro_declarada_com_o_schema_unico(
    metodo: str, rota: str, op: dict[str, Any]
) -> None:
    respostas = op["responses"]
    esperados = {"500", "503"}
    if rota != "/api/v1/saude":
        esperados.add("429")  # /saude fica fora do rate limit
    if op.get("parameters") or "requestBody" in op:
        esperados.add("422")
    if "requestBody" in op:
        esperados.add("413")  # corpo acima de 16 KiB
    if "{camada}" in rota or rota in (
        "/api/v1/irpf/faixas-topo",
        "/api/v1/grandes-fortunas",
        "/api/v1/grandes-fortunas/comparacao",
        "/api/v1/liquidez",
        "/api/v1/liquidez/comparacao",
    ):  # a tabela pode faltar no release
        esperados.add("404")
    assert esperados <= set(respostas), f"{metodo} {rota}: faltam {esperados - set(respostas)}"
    for codigo in set(respostas) - {"200"}:
        assert codigo in esperados, f"{metodo} {rota}: {codigo} declarado sem poder acontecer"
        assert respostas[codigo]["content"]["application/json"]["schema"] == REF_ERRO, (metodo, rota, codigo)
    assert "HTTPValidationError" not in _openapi()["components"]["schemas"]


def test_exemplos_do_openapi_validam_contra_os_modelos() -> None:
    """O FastAPI tira os null dos exemplos ao gerar o OpenAPI: o exemplo publicado é o que se valida."""
    modelos = {"PedidoPosicao": PedidoPosicao, "PedidoMapa": PedidoMapa, "PedidoSerie": PedidoSerie}
    com_exemplos = {n: e for n, e in _openapi()["components"]["schemas"].items() if "examples" in e}
    assert set(modelos) <= set(com_exemplos)
    for nome, esquema in com_exemplos.items():
        assert nome in modelos, f"exemplo em {nome} sem validação neste teste"
        for exemplo in esquema["examples"]:
            modelos[nome].model_validate(exemplo)


def test_exemplo_de_pedido_e_aceito_pela_api(cliente: TestClient) -> None:
    (exemplo,) = _openapi()["components"]["schemas"]["PedidoPosicao"]["examples"]
    assert cliente.post("/api/v1/posicao", json=exemplo).status_code == 200
    assert cliente.post("/api/v1/mapa/br_populacao_pc", json=exemplo).status_code == 200
    assert cliente.post("/api/v1/serie/br_populacao_pc", json=exemplo).status_code == 200

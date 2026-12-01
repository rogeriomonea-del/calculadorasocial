import json
from pathlib import Path

import pytest
from typer.testing import CliRunner

from calc_data import cli, ouro
from calc_data.fonte import Arquivo, Fonte
from calc_data.ouro import CasoOuro
from calc_data.schema import gravar_distribuicao

from .conftest import linha, tabela

runner = CliRunner()
CASO = CasoOuro("DS_TESTE", "BRA", "Brasil", 2024, "renda", 50.0, 100.0)


@pytest.fixture
def dados(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("CALC_DATA_DIR", str(tmp_path))
    monkeypatch.setattr(ouro, "CASOS", (CASO,))
    monkeypatch.setattr(cli.registry, "descobrir", lambda: {})
    return tmp_path


def test_help_lista_comandos() -> None:
    r = runner.invoke(cli.app, ["--help"])
    assert r.exit_code == 0
    for comando in ("fetch", "extract", "validate", "build"):
        assert comando in r.output


def test_validate_limpo_sai_0_com_resumo(dados: Path) -> None:
    gravar_distribuicao(tabela(linha(), linha(percentil_sup="90", valor="200")), dados / "staging", "x")
    r = runner.invoke(cli.app, ["validate"])
    assert r.exit_code == 0, r.output
    assert "2 linhas" in r.output
    assert "1 séries" in r.output
    assert "1/1 testes-ouro" in r.output


def test_validate_com_falhas_sai_1_e_imprime_uma_linha_por_falha(dados: Path) -> None:
    t = tabela(linha(), linha(valor="99"), linha(percentil_sup="90", valor="1"))
    gravar_distribuicao(t, dados / "staging", "x")
    r = runner.invoke(cli.app, ["validate"])
    assert r.exit_code == 1
    linhas = [x for x in r.output.splitlines() if x.startswith("FALHA")]
    assert {x.split()[1] for x in linhas} == {"chave_unica", "limiares_nao_decrescentes", "testes_ouro"}
    assert len(linhas) == 3


def test_validate_dir_explicito(dados: Path, tmp_path: Path) -> None:
    outro = tmp_path / "copia"
    gravar_distribuicao(tabela(linha(valor="5")), outro, "x")
    r = runner.invoke(cli.app, ["validate", "--dir", str(outro)])
    assert r.exit_code == 1
    assert "testes_ouro" in r.output


def test_validate_roda_validar_das_fontes(dados: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from calc_data.fonte import Falha

    gravar_distribuicao(tabela(linha()), dados / "staging", "x")
    fonte = Fonte(
        id="f", arquivos=(), extrair=lambda r, s: [], validar=lambda d: [Falha("propria", "f", "x")]
    )
    monkeypatch.setattr(cli.registry, "descobrir", lambda: {"f": fonte})
    r = runner.invoke(cli.app, ["validate"])
    assert r.exit_code == 1
    assert "FALHA propria" in r.output


def test_validate_sem_tabelas_sai_1(dados: Path) -> None:
    r = runner.invoke(cli.app, ["validate"])
    assert r.exit_code == 1
    assert "nenhuma tabela" in r.output


def _fonte(id: str, chamadas: list[str], arquivos: tuple[Arquivo, ...] = ()) -> Fonte:
    def extrair(raw: Path, staging: Path) -> list[str]:
        chamadas.append(id)
        return [f"distribuicoes/{id}"]

    return Fonte(id=id, arquivos=arquivos, extrair=extrair)


def test_extract_roda_fontes_e_pula_as_sem_download(dados: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    chamadas: list[str] = []
    arq = Arquivo("b.xlsx", "https://exemplo.invalid/b.xlsx", "B")
    arq_ok = Arquivo("c.xlsx", "https://exemplo.invalid/c.xlsx", "C")
    (dados / "raw").mkdir()
    (dados / "raw" / "manifest.json").write_text(json.dumps({"c.xlsx": {"sha256": "x"}}))
    fontes = {
        "a": _fonte("a", chamadas),
        "b": _fonte("b", chamadas, (arq,)),
        "c": _fonte("c", chamadas, (arq_ok,)),
    }
    monkeypatch.setattr(cli.registry, "descobrir", lambda: fontes)
    r = runner.invoke(cli.app, ["extract"])
    assert r.exit_code == 0, r.output
    assert chamadas == ["a", "c"]
    assert "b.xlsx" in r.output
    assert "pulada" in r.output


def test_extract_pula_e_lista_fontes_em_falhas_json(dados: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    chamadas: list[str] = []
    arq_a = Arquivo("a.xlsx", "https://exemplo.invalid/a.xlsx", "A")
    arq_c = Arquivo("c.xlsx", "https://exemplo.invalid/c.xlsx", "C")
    (dados / "raw").mkdir()
    manifest = {"a.xlsx": {"sha256": "x"}, "c.xlsx": {"sha256": "y"}}
    (dados / "raw" / "manifest.json").write_text(json.dumps(manifest))
    falhas = {"a": {"arquivo": "a.xlsx", "erro": "HTTP 503 após 4 tentativa(s)", "em": "t"}}
    (dados / "raw" / "falhas.json").write_text(json.dumps(falhas))
    fontes = {"a": _fonte("a", chamadas, (arq_a,)), "c": _fonte("c", chamadas, (arq_c,))}
    monkeypatch.setattr(cli.registry, "descobrir", lambda: fontes)
    r = runner.invoke(cli.app, ["extract"])
    assert r.exit_code == 0, r.output
    assert chamadas == ["c"]
    assert "pulada a" in r.output
    assert "falhas.json" in r.output
    assert "HTTP 503" in r.output


def test_extract_filtra_por_fonte(dados: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    chamadas: list[str] = []
    fontes = {"a": _fonte("a", chamadas), "b": _fonte("b", chamadas)}
    monkeypatch.setattr(cli.registry, "descobrir", lambda: fontes)
    r = runner.invoke(cli.app, ["extract", "--fonte", "b"])
    assert r.exit_code == 0, r.output
    assert chamadas == ["b"]


def test_extract_fonte_desconhecida_sai_2(dados: Path) -> None:
    r = runner.invoke(cli.app, ["extract", "--fonte", "nao_existe"])
    assert r.exit_code == 2
    assert "nao_existe" in r.output

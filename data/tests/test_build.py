import hashlib
import json
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq
import pytest
from typer.testing import CliRunner

from calc_data import build, cli, ouro
from calc_data.fonte import Arquivo, Falha, Fonte
from calc_data.ouro import CasoOuro
from calc_data.paths import raiz_repositorio
from calc_data.schema import gravar_distribuicao
from calc_data.sources import base_pacote

from .conftest import linha, tabela

runner = CliRunner()
CASO = CasoOuro("DS_TESTE", "BRA", "Brasil", 2024, "renda", 50.0, 100.0)
ARQ = Arquivo("x.xlsx", "https://exemplo.invalid/x.xlsx", "X")
FONTES = {"fx": Fonte(id="fx", arquivos=(ARQ,), extrair=lambda r, s: [])}
GEOJSON = {"type": "FeatureCollection", "features": [{"type": "Feature"}, {"type": "Feature"}]}


def _sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def _ufs(sem: str | None = None) -> pa.Table:
    colunas = {
        "dataset_id": ["UFS"] * 3,
        "ano_ref": [2022] * 3,
        "fonte": ["ibge_ufs"] * 3,
        "url": ["https://exemplo.invalid/ufs.csv"] * 3,
        "localizacao": ["ufs.csv!A2", "ufs.csv!A3", "ufs.csv!A4"],
        "sigla": ["AC", "AL", "AP"],
    }
    return pa.table({k: v for k, v in colunas.items() if k != sem})


def _staging_valido(raiz: Path) -> None:
    staging = raiz / "staging"
    gravar_distribuicao(tabela(linha(), linha(percentil_sup="90", valor="200")), staging, "a")
    gravar_distribuicao(tabela(linha(dataset_id="DS_OUTRO")), staging, "b")
    pq.write_table(_ufs(), staging / "ufs.parquet")
    (staging / "malhas").mkdir()
    (staging / "malhas" / "br.geojson").write_text(json.dumps(GEOJSON), encoding="utf-8")
    raw = raiz / "raw"
    raw.mkdir(exist_ok=True)
    manifest = {
        "x.xlsx": {
            "url": ARQ.url,
            "fonte_id": "X",
            "sha256": "abc",
            "bytes": 3,
            "baixado_em": "2026-01-01T00:00:00+00:00",
        },
        "antigo.csv": {"url": "u", "fonte_id": "Y", "sha256": "d", "bytes": 1, "baixado_em": "t"},
    }
    (raw / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")


def _staging_invalido(raiz: Path) -> None:
    gravar_distribuicao(tabela(linha(), linha(percentil_sup="90", valor="1")), raiz / "staging", "a")


def _arvore(d: Path) -> dict[str, bytes]:
    return {str(p.relative_to(d)): p.read_bytes() for p in sorted(d.rglob("*")) if p.is_file()}


def test_construir_grava_release_manifest_e_active(tmp_path: Path) -> None:
    _staging_valido(tmp_path)
    release = tmp_path / "release"
    destino = build.construir(tmp_path / "staging", release, tmp_path / "raw", "2026-03-01", FONTES, (CASO,))

    assert destino == release / "2026-03-01"
    assert sorted(p.name for p in release.iterdir()) == ["2026-03-01", "ACTIVE"]
    assert (release / "ACTIVE").read_text(encoding="utf-8") == "2026-03-01\n"
    dist = pq.read_table(destino / "distribuicoes.parquet")
    assert dist.num_rows == 3
    assert dist.schema.field("valor").type == pa.float64()
    assert (destino / "ufs.parquet").read_bytes() == (tmp_path / "staging" / "ufs.parquet").read_bytes()
    assert json.loads((destino / "malhas" / "br.geojson").read_text(encoding="utf-8")) == GEOJSON

    m = json.loads((destino / "manifest.json").read_text(encoding="utf-8"))
    assert m["versao"] == "2026-03-01"
    assert m["gerado_em"]
    assert m["tabelas"] == {
        "distribuicoes.parquet": {"sha256": _sha(destino / "distribuicoes.parquet"), "linhas": 3},
        "ufs.parquet": {"sha256": _sha(destino / "ufs.parquet"), "linhas": 3},
        "malhas/br.geojson": {"sha256": _sha(destino / "malhas" / "br.geojson"), "linhas": 2},
    }
    assert m["linhas_por_dataset_id"] == {"DS_TESTE": 2, "DS_OUTRO": 1, "UFS": 3}
    assert m["fontes"] == {
        "x.xlsx": {"url": ARQ.url, "sha256": "abc", "baixado_em": "2026-01-01T00:00:00+00:00"}
    }


def test_manifest_registra_os_csvs_locais_do_base_pacote(tmp_path: Path) -> None:
    _staging_valido(tmp_path)
    fontes = {**FONTES, base_pacote.ID: base_pacote.FONTE}
    destino = build.construir(
        tmp_path / "staging", tmp_path / "release", tmp_path / "raw", "2026-03-01", fontes, (CASO,)
    )
    m = json.loads((destino / "manifest.json").read_text(encoding="utf-8"))
    raiz = raiz_repositorio()
    assert m["fontes"] == {
        "x.xlsx": {"url": ARQ.url, "sha256": "abc", "baixado_em": "2026-01-01T00:00:00+00:00"},
        "distribuicoes.csv": {
            "caminho": "distribuicoes.csv",
            "sha256": _sha(raiz / "distribuicoes.csv"),
        },
        "distribuicoes_extraidas_pdf.csv": {
            "caminho": "distribuicoes_extraidas_pdf.csv",
            "sha256": _sha(raiz / "distribuicoes_extraidas_pdf.csv"),
        },
    }


def test_construir_de_novo_na_mesma_data_substitui_o_release(tmp_path: Path) -> None:
    _staging_valido(tmp_path)
    release = tmp_path / "release"
    args = (tmp_path / "staging", release, tmp_path / "raw", "2026-03-01", FONTES, (CASO,))
    build.construir(*args)
    (tmp_path / "staging" / "ufs.parquet").unlink()
    build.construir(*args)
    assert sorted(p.name for p in release.iterdir()) == ["2026-03-01", "ACTIVE"]
    assert not (release / "2026-03-01" / "ufs.parquet").exists()


def test_construir_valida_o_release_montado_antes_de_publicar(tmp_path: Path) -> None:
    _staging_valido(tmp_path)
    release = tmp_path / "release"
    vistos: list[Path] = []

    def validar(d: Path) -> list[Falha]:
        vistos.append(d)
        if (d / "distribuicoes.parquet").exists():
            return [Falha("propria", "fx", "só falha no layout de release")]
        return []

    fontes = {"fx": Fonte(id="fx", arquivos=(ARQ,), extrair=lambda r, s: [], validar=validar)}
    with pytest.raises(build.BuildRecusado) as e:
        build.construir(tmp_path / "staging", release, tmp_path / "raw", "2026-03-01", fontes, (CASO,))
    assert [f.checagem for f in e.value.falhas] == ["propria"]
    assert len(vistos) == 2
    assert vistos[0] == tmp_path / "staging"
    assert list(release.iterdir()) == []


def test_rename_final_que_falha_restaura_o_release_antigo(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _staging_valido(tmp_path)
    release = tmp_path / "release"
    args = (tmp_path / "staging", release, tmp_path / "raw", "2026-03-01", FONTES, (CASO,))
    build.construir(*args)
    antes = _arvore(release)
    destino = release / "2026-03-01"
    rename_original = Path.rename

    def rename(self: Path, alvo: str | Path) -> Path:
        if Path(alvo) == destino and self.name.startswith(".2026-03-01."):
            raise OSError("rename falhou")
        return rename_original(self, alvo)

    monkeypatch.setattr(Path, "rename", rename)
    (tmp_path / "staging" / "ufs.parquet").unlink()
    with pytest.raises(OSError, match="rename falhou"):
        build.construir(*args)
    assert sorted(p.name for p in release.iterdir()) == ["2026-03-01", "ACTIVE"]
    assert _arvore(release) == antes


@pytest.mark.parametrize("coluna", ["dataset_id", "ano_ref", "fonte", "url", "localizacao"])
def test_construir_recusa_tabela_auxiliar_sem_rastreabilidade(tmp_path: Path, coluna: str) -> None:
    _staging_valido(tmp_path)
    pq.write_table(_ufs(sem=coluna), tmp_path / "staging" / "ufs.parquet")
    release = tmp_path / "release"
    with pytest.raises(build.BuildRecusado) as e:
        build.construir(tmp_path / "staging", release, tmp_path / "raw", "2026-03-01", FONTES, (CASO,))
    assert [(f.checagem, f.chave) for f in e.value.falhas] == [("rastreabilidade_auxiliar", "ufs.parquet")]
    assert coluna in e.value.falhas[0].detalhe
    assert not release.exists() or list(release.iterdir()) == []


@pytest.fixture
def dados(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("CALC_DATA_DIR", str(tmp_path))
    monkeypatch.setattr(ouro, "CASOS", (CASO,))
    monkeypatch.setattr(cli.registry, "descobrir", lambda: FONTES)
    return tmp_path


def test_cli_build_recusa_staging_invalido_sem_tocar_release(dados: Path) -> None:
    _staging_valido(dados)
    r = runner.invoke(cli.app, ["build", "--data", "2026-01-01"])
    assert r.exit_code == 0, r.output
    release = dados / "release"
    antes = _arvore(release)
    assert (release / "ACTIVE").read_text(encoding="utf-8") == "2026-01-01\n"

    _staging_invalido(dados)
    r = runner.invoke(cli.app, ["build", "--data", "2026-02-01"])
    assert r.exit_code == 1
    assert "FALHA limiares_nao_decrescentes" in r.output
    assert _arvore(release) == antes
    assert sorted(p.name for p in release.iterdir()) == ["2026-01-01", "ACTIVE"]
    assert (release / "ACTIVE").read_text(encoding="utf-8") == "2026-01-01\n"


def test_cli_build_sem_staging_sai_1(dados: Path) -> None:
    r = runner.invoke(cli.app, ["build", "--data", "2026-01-01"])
    assert r.exit_code == 1
    assert "nenhuma tabela" in r.output
    assert not (dados / "release").exists()


def test_cli_build_data_invalida_sai_2(dados: Path) -> None:
    r = runner.invoke(cli.app, ["build", "--data", "01/02/2026"])
    assert r.exit_code == 2

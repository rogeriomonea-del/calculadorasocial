import json
from pathlib import Path

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from calc_data import registry
from calc_data.build import RASTREABILIDADE_AUXILIAR
from calc_data.erros import LayoutInesperado
from calc_data.schema import gravar_distribuicao
from calc_data.sources import ufs

from .conftest import linha, tabela

FIXTURE = Path(__file__).parent / "fixtures" / "ufs" / "estados.json"


def _estados() -> list[dict[str, object]]:
    dados: list[dict[str, object]] = json.loads(FIXTURE.read_text(encoding="utf-8"))
    return dados


def _gravar_json(caminho: Path, dados: object) -> Path:
    caminho.write_text(json.dumps(dados, ensure_ascii=False), encoding="utf-8")
    return caminho


def test_registry_descobre_ufs() -> None:
    assert registry.descobrir()["ufs"] is ufs.FONTE
    assert [a.url for a in ufs.FONTE.arquivos] == [
        "https://servicodados.ibge.gov.br/api/v1/localidades/estados"
    ]


def test_ler_estados_devolve_27_ufs_ordenadas_por_codigo() -> None:
    t = ufs.ler_estados(FIXTURE, 2026)
    assert list(t.columns) == [*RASTREABILIDADE_AUXILIAR, "codigo", "sigla", "nome", "regiao"]
    assert len(t) == 27
    assert t["codigo"].tolist() == sorted(t["codigo"])
    assert t["codigo"].str.fullmatch(r"\d{2}").all()
    ap = t[t["sigla"] == "AP"].iloc[0]
    assert (ap["codigo"], ap["nome"], ap["regiao"]) == ("16", "Amapá", "Norte")
    assert ap["localizacao"] == "ibge_localidades_estados.json[5]"
    df = t[t["sigla"] == "DF"].iloc[0]
    assert (df["codigo"], df["nome"], df["regiao"]) == ("53", "Distrito Federal", "Centro-Oeste")
    assert set(t["dataset_id"]) == {"IBGE_LOCALIDADES_UF"}
    assert set(t["fonte"]) == {"IBGE_LOCALIDADES_UF"}
    assert set(t["ano_ref"]) == {2026}


def test_ler_estados_recusa_quantidade_diferente_de_27(tmp_path: Path) -> None:
    caminho = _gravar_json(tmp_path / "e.json", _estados()[:26])
    with pytest.raises(LayoutInesperado, match=r"esperadas 27 UFs.*vieram 26"):
        ufs.ler_estados(caminho, 2026)


def test_ler_estados_recusa_chaves_diferentes(tmp_path: Path) -> None:
    estados = _estados()
    del estados[3]["regiao"]
    caminho = _gravar_json(tmp_path / "e.json", estados)
    with pytest.raises(LayoutInesperado, match=r"chaves.*esperadas.*regiao"):
        ufs.ler_estados(caminho, 2026)


def test_ler_estados_recusa_codigo_que_nao_tem_2_digitos(tmp_path: Path) -> None:
    estados = _estados()
    estados[0]["id"] = 110
    caminho = _gravar_json(tmp_path / "e.json", estados)
    with pytest.raises(LayoutInesperado, match="2 dígitos"):
        ufs.ler_estados(caminho, 2026)


def test_extrair_grava_ufs_parquet_com_ano_do_download(tmp_path: Path) -> None:
    raw = tmp_path / "raw"
    raw.mkdir()
    (raw / ufs.ARQUIVO.nome).write_bytes(FIXTURE.read_bytes())
    manifest = {ufs.ARQUIVO.nome: {"url": ufs.ARQUIVO.url, "baixado_em": "2026-12-01T17:40:10+00:00"}}
    _gravar_json(raw / "manifest.json", manifest)
    staging = tmp_path / "staging"
    assert ufs.extrair(raw, staging) == ["ufs"]
    t = pq.read_table(staging / "ufs.parquet").to_pandas()
    assert len(t) == 27
    assert set(t["ano_ref"]) == {2026}
    assert set(t["url"]) == {ufs.ARQUIVO.url}


def _staging_para_validar(tmp_path: Path, nomes_sidra: list[str], siglas_rfb: list[str]) -> Path:
    staging = tmp_path / "staging"
    staging.mkdir()
    pq.write_table(
        pa.Table.from_pandas(ufs.ler_estados(FIXTURE, 2026), preserve_index=False),
        staging / "ufs.parquet",
    )
    linhas = [
        linha(dataset_id="IBGE_SIDRA_7438", recorte_geo=n, localizacao=f"sidra!{i}")
        for i, n in enumerate(nomes_sidra)
    ] + [
        linha(dataset_id="RFB_CENTIS_AC2024_RB4_UF", recorte_geo=s, localizacao=f"rfb!{i}")
        for i, s in enumerate(siglas_rfb)
    ]
    gravar_distribuicao(tabela(*linhas), staging, "teste")
    return staging


NOMES = [str(e["nome"]) for e in _estados()]
SIGLAS = [str(e["sigla"]) for e in _estados()]


def test_validar_aceita_nomes_da_sidra_e_siglas_da_rfb(tmp_path: Path) -> None:
    staging = _staging_para_validar(
        tmp_path, [*NOMES, "Brasil"], [*SIGLAS, "Exterior (residentes no exterior)"]
    )
    assert ufs.validar(staging) == []


def test_validar_aponta_nome_ausente_na_sidra_com_os_dois_valores(tmp_path: Path) -> None:
    nomes = [n if n != "Amapá" else "Amapa" for n in NOMES]
    staging = _staging_para_validar(tmp_path, [*nomes, "Brasil"], SIGLAS)
    falhas = ufs.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("ufs_nomes_sidra", "Amapá")]
    assert "Amapa" in falhas[0].detalhe


def test_validar_aponta_sigla_ausente_na_rfb(tmp_path: Path) -> None:
    staging = _staging_para_validar(tmp_path, NOMES, [s for s in SIGLAS if s != "TO"])
    falhas = ufs.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("ufs_siglas_rfb", "TO")]


def test_validar_aponta_dataset_de_referencia_ausente(tmp_path: Path) -> None:
    staging = _staging_para_validar(tmp_path, [], SIGLAS)
    falhas = ufs.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("ufs_nomes_sidra", "IBGE_SIDRA_7438")]


def test_validar_sem_tabela_ufs_falha_tabela_ausente(tmp_path: Path) -> None:
    staging = tmp_path / "staging"
    gravar_distribuicao(tabela(linha()), staging, "teste")
    falhas = ufs.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("tabela_ausente", "ufs")]


def test_validar_aponta_tabela_ufs_com_linhas_faltando(tmp_path: Path) -> None:
    staging = _staging_para_validar(tmp_path, NOMES, SIGLAS)
    t = pd.read_parquet(staging / "ufs.parquet")
    t.iloc[:26].to_parquet(staging / "ufs.parquet", index=False)
    falhas = ufs.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("ufs_27", "ufs.parquet")]

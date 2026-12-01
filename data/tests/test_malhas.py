import copy
import json
from pathlib import Path
from typing import Any

import pyarrow as pa
import pyarrow.parquet as pq
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.sources import malhas, ufs

FIXTURES = Path(__file__).parent / "fixtures"
BR = FIXTURES / "malhas" / "br_uf_recorte.geojson"  # codarea 12, 16 (MultiPolygon), 53
MUNDO = FIXTURES / "malhas" / "ne_110m_recorte.geojson"  # Fiji, Noruega, Brasil, França, Kosovo
ESTADOS = FIXTURES / "ufs" / "estados.json"
# Um polígono real da Coreia do Norte no ne_110m que some ao arredondar para 2 casas.
FIAPO_COREIA = [
    [[130.780004, 42.220008], [130.780005, 42.22001], [130.780007, 42.220007], [130.780004, 42.220008]]
]


def _ler(caminho: Path) -> dict[str, Any]:
    dados: dict[str, Any] = json.loads(caminho.read_text(encoding="utf-8"))
    return dados


def _gravar(caminho: Path, dados: object) -> Path:
    caminho.write_text(json.dumps(dados), encoding="utf-8")
    return caminho


def _ufs() -> Any:
    return ufs.ler_estados(ESTADOS, 2026)


def _aneis(geom: dict[str, Any]) -> list[list[list[float]]]:
    polis = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    return [anel for p in polis for anel in p]


def test_registry_descobre_malhas_e_arquivos_incluem_localidades() -> None:
    assert registry.descobrir()["malhas"] is malhas.FONTE
    urls = [a.url for a in malhas.FONTE.arquivos]
    assert urls == [
        ufs.ARQUIVO.url,
        "https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?formato=application/vnd.geo+json"
        "&qualidade=minima&intrarregiao=UF",
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
        "ne_110m_admin_0_countries.geojson",
    ]


def test_malha_ufs_acrescenta_sigla_e_nome_e_preserva_geometria() -> None:
    geo = malhas.malha_ufs(BR, _ufs(), esperadas=3)
    entrada = {f["properties"]["codarea"]: f["geometry"] for f in _ler(BR)["features"]}
    assert [f["properties"] for f in geo["features"]] == [
        {"codarea": "12", "sigla": "AC", "nome": "Acre"},
        {"codarea": "16", "sigla": "AP", "nome": "Amapá"},
        {"codarea": "53", "sigla": "DF", "nome": "Distrito Federal"},
    ]
    for f in geo["features"]:
        assert f["geometry"] == entrada[f["properties"]["codarea"]]
    assert geo["features"][1]["geometry"]["type"] == "MultiPolygon"


def test_malha_ufs_exige_27_features_por_padrao() -> None:
    with pytest.raises(LayoutInesperado, match=r"esperadas 27 UFs.*vieram 3"):
        malhas.malha_ufs(BR, _ufs())


def test_malha_ufs_recusa_property_inesperada(tmp_path: Path) -> None:
    dados = _ler(BR)
    dados["features"][0]["properties"]["nome"] = "Acre"
    with pytest.raises(LayoutInesperado, match=r"properties esperadas \['codarea'\]"):
        malhas.malha_ufs(_gravar(tmp_path / "b.json", dados), _ufs(), esperadas=3)


def test_malha_ufs_recusa_codarea_fora_da_tabela_de_ufs(tmp_path: Path) -> None:
    dados = _ler(BR)
    dados["features"][0]["properties"]["codarea"] = "99"
    with pytest.raises(LayoutInesperado, match="codarea '99'"):
        malhas.malha_ufs(_gravar(tmp_path / "b.json", dados), _ufs(), esperadas=3)


def test_malha_ufs_recusa_geometria_que_nao_e_poligono(tmp_path: Path) -> None:
    dados = _ler(BR)
    dados["features"][0]["geometry"] = {"type": "Point", "coordinates": [-60.0, -10.0]}
    with pytest.raises(LayoutInesperado, match="Polygon/MultiPolygon"):
        malhas.malha_ufs(_gravar(tmp_path / "b.json", dados), _ufs(), esperadas=3)


def test_malha_mundo_resolve_iso_a3_e_mantem_so_tres_properties() -> None:
    geo = malhas.malha_mundo(MUNDO, esperados=5)
    props = {f["properties"]["NAME"]: f["properties"] for f in geo["features"]}
    assert props["France"] == {"ISO_A3": "FRA", "NAME": "France", "CONTINENT": "Europe"}
    assert props["Norway"]["ISO_A3"] == "NOR"
    assert props["Kosovo"]["ISO_A3"] == "XKX"  # ADM0_A3 = KOS; o PIP usa XKX
    assert props["Brazil"] == {"ISO_A3": "BRA", "NAME": "Brazil", "CONTINENT": "South America"}
    assert props["Fiji"]["ISO_A3"] == "FJI"
    assert set(geo) == {"type", "features"}
    assert all(set(f) == {"type", "properties", "geometry"} for f in geo["features"])


def test_malha_mundo_arredonda_coordenadas_a_duas_casas_sem_pontos_repetidos() -> None:
    geo = malhas.malha_mundo(MUNDO, esperados=5)
    for f in geo["features"]:
        for anel in _aneis(f["geometry"]):
            assert anel[0] == anel[-1] and len(anel) >= 4
            assert all(round(c, 2) == c for p in anel for c in p)
            assert all(anel[i] != anel[i - 1] for i in range(1, len(anel)))
    brasil = next(f for f in geo["features"] if f["properties"]["NAME"] == "Brazil")
    original = next(f for f in _ler(MUNDO)["features"] if f["properties"]["NAME"] == "Brazil")
    assert brasil["geometry"]["coordinates"][0][0] == [
        round(c, 2) for c in original["geometry"]["coordinates"][0][0]
    ]


def test_malha_mundo_remove_poligono_que_some_no_arredondamento(tmp_path: Path) -> None:
    dados = _ler(MUNDO)
    kosovo = next(f for f in dados["features"] if f["properties"]["NAME"] == "Kosovo")
    kosovo["geometry"] = {
        "type": "MultiPolygon",
        "coordinates": [FIAPO_COREIA, kosovo["geometry"]["coordinates"]],
    }
    geo = malhas.malha_mundo(_gravar(tmp_path / "m.json", dados), esperados=5)
    saida = next(f for f in geo["features"] if f["properties"]["NAME"] == "Kosovo")
    assert saida["geometry"]["type"] == "MultiPolygon"
    assert len(saida["geometry"]["coordinates"]) == 1


def test_malha_mundo_recusa_pais_que_some_inteiro(tmp_path: Path) -> None:
    dados = _ler(MUNDO)
    dados["features"][0]["geometry"] = {"type": "Polygon", "coordinates": FIAPO_COREIA}
    with pytest.raises(LayoutInesperado, match="some ao arredondar"):
        malhas.malha_mundo(_gravar(tmp_path / "m.json", dados), esperados=5)


def test_malha_mundo_recusa_property_ancora_ausente(tmp_path: Path) -> None:
    dados = _ler(MUNDO)
    del dados["features"][2]["properties"]["ADM0_A3"]
    with pytest.raises(LayoutInesperado, match="ADM0_A3"):
        malhas.malha_mundo(_gravar(tmp_path / "m.json", dados), esperados=5)


def test_malha_mundo_exige_177_paises_por_padrao() -> None:
    with pytest.raises(LayoutInesperado, match=r"esperados 177 países.*vieram 5"):
        malhas.malha_mundo(MUNDO)


def _extrair_fixtures(tmp_path: Path) -> Path:
    staging = tmp_path / "staging"
    nomes = malhas.extrair_de(ESTADOS, BR, MUNDO, staging, n_ufs=3, n_paises=5)
    assert nomes == ["malhas/br_ufs", "malhas/mundo"]
    return staging


def test_extrair_de_grava_os_dois_geojson(tmp_path: Path) -> None:
    staging = _extrair_fixtures(tmp_path)
    br = _ler(staging / "malhas" / "br_ufs.geojson")
    mundo = _ler(staging / "malhas" / "mundo.geojson")
    assert len(br["features"]) == 3
    assert len(mundo["features"]) == 5
    assert "Amapá" in (staging / "malhas" / "br_ufs.geojson").read_text(encoding="utf-8")


def test_validar_aponta_ufs_faltando_e_usa_ausente(tmp_path: Path) -> None:
    staging = _extrair_fixtures(tmp_path)
    falhas = malhas.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [
        ("malhas_br_27", "br_ufs.geojson"),
        ("malhas_mundo_paises", "USA"),
    ]


def _staging_completo(tmp_path: Path) -> Path:
    """br com 27 features (geometria do Acre repetida) e mundo com USA: passa no validar."""
    staging = _extrair_fixtures(tmp_path)
    br = _ler(staging / "malhas" / "br_ufs.geojson")
    geom = br["features"][0]["geometry"]
    br["features"] = [
        {
            "type": "Feature",
            "properties": {"codarea": r.codigo, "sigla": r.sigla, "nome": r.nome},
            "geometry": geom,
        }
        for r in _ufs().itertuples()
    ]
    _gravar(staging / "malhas" / "br_ufs.geojson", br)
    mundo = _ler(staging / "malhas" / "mundo.geojson")
    usa = copy.deepcopy(mundo["features"][0])
    usa["properties"] = {"ISO_A3": "USA", "NAME": "United States of America", "CONTINENT": "North America"}
    mundo["features"].append(usa)
    _gravar(staging / "malhas" / "mundo.geojson", mundo)
    return staging


def test_validar_aceita_malhas_completas(tmp_path: Path) -> None:
    assert malhas.validar(_staging_completo(tmp_path)) == []


def test_validar_confere_sigla_e_nome_contra_ufs_parquet(tmp_path: Path) -> None:
    staging = _staging_completo(tmp_path)
    t = _ufs()
    t.loc[t["sigla"] == "AP", "nome"] = "Amapa"
    pq.write_table(pa.Table.from_pandas(t, preserve_index=False), staging / "ufs.parquet")
    falhas = malhas.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("malhas_br_ufs", "16")]
    assert "Amapá" in falhas[0].detalhe and "Amapa" in falhas[0].detalhe


def test_validar_aponta_geometria_invalida(tmp_path: Path) -> None:
    staging = _staging_completo(tmp_path)
    mundo = _ler(staging / "malhas" / "mundo.geojson")
    brasil = next(f for f in mundo["features"] if f["properties"]["ISO_A3"] == "BRA")
    assert brasil["geometry"]["type"] == "Polygon"
    brasil["geometry"]["coordinates"][0] = brasil["geometry"]["coordinates"][0][:3]
    _gravar(staging / "malhas" / "mundo.geojson", mundo)
    falhas = malhas.validar(staging)
    assert [f.checagem for f in falhas] == ["malhas_geometria"]


def test_validar_aponta_mundo_acima_do_limite(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    staging = _staging_completo(tmp_path)
    monkeypatch.setattr(malhas, "LIMITE_BYTES_MUNDO", 1000)
    falhas = malhas.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("malhas_tamanho", "mundo.geojson")]


def _mundo_paises(staging: Path, linhas: list[tuple[int, str, float]]) -> None:
    t = pa.table(
        {
            "ano": [a for a, _, _ in linhas],
            "code": [c for _, c, _ in linhas],
            "pop": [p for _, _, p in linhas],
        }
    )
    pq.write_table(t, staging / "mundo_paises.parquet")


def test_validar_aceita_paises_do_pip_com_geometria(tmp_path: Path) -> None:
    staging = _staging_completo(tmp_path)
    # códigos do mapa: FJI, NOR, BRA, FRA, XKX, USA; SGP e HKG são exceções declaradas (sem 1:110m)
    _mundo_paises(
        staging,
        [
            (2026, "BRA", 213.0),
            (2026, "XKX", 1.58),
            (2026, "SGP", 6.1),
            (2026, "HKG", 7.5),
            (2026, "TUV", 0.01),
        ],
    )
    assert malhas.validar(staging) == []


def test_validar_lista_paises_do_pip_com_1_milhao_sem_geometria(tmp_path: Path) -> None:
    staging = _staging_completo(tmp_path)
    _mundo_paises(
        staging,
        [
            (2025, "ZZA", 50.0),  # só conta o ano mais recente
            (2026, "BRA", 213.0),
            (2026, "ZZB", 1.0),
            (2026, "ZZC", 2.5),
            (2026, "ZZD", 0.99),
        ],
    )
    falhas = malhas.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("malhas_mundo_cobertura", "mundo.geojson")]
    assert "ZZB" in falhas[0].detalhe and "ZZC" in falhas[0].detalhe
    assert "ZZA" not in falhas[0].detalhe and "ZZD" not in falhas[0].detalhe


def test_validar_sem_malhas_falha_tabela_ausente(tmp_path: Path) -> None:
    falhas = malhas.validar(tmp_path)
    assert [(f.checagem, f.chave) for f in falhas] == [
        ("tabela_ausente", "malhas/br_ufs.geojson"),
        ("tabela_ausente", "malhas/mundo.geojson"),
    ]


@pytest.mark.parametrize("saida", ["br_ufs.geojson", "mundo.geojson"])
def test_validar_com_uma_malha_faltando_falha_tabela_ausente(tmp_path: Path, saida: str) -> None:
    staging = _staging_completo(tmp_path)
    (staging / "malhas" / saida).unlink()
    falhas = malhas.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("tabela_ausente", f"malhas/{saida}")]

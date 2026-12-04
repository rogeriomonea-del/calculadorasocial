"""Casos-ouro (seção 9.1) e bordas contra o release real: igualdade exata de float."""

import pytest

from app.engine.percentil import inverso, percentil
from app.engine.tipos import Distribuicao
from app.services.release import Release

OURO = [
    # (dataset_id, ano, recorte_geo, valor, P)
    ("RFB_CENTIS_AC2024_RB4", None, "Brasil", 65677.09, 50.0),
    ("RFB_CENTIS_AC2024_RB4", None, "Brasil", 241692.83, 90.0),
    ("RFB_CENTIS_AC2024_RB4", None, "Brasil", 1027602.90, 99.0),
    ("IBGE_SIDRA_7438", 2025, "Brasil", 1490.0, 50.0),
    ("IBGE_SIDRA_7438", 2025, "Brasil", 4609.0, 90.0),
    ("IBGE_SIDRA_7438", 2025, "Brasil", 15214.0, 99.0),
    ("IBGE_SIDRA_7438", 2025, "São Paulo", 1797.0, 50.0),
    ("CENSUS_P60_289_T6", 2025, "Estados Unidos", 87460.0, 50.0),
    ("CENSUS_P60_289_T6", 2025, "Estados Unidos", 261300.0, 90.0),
    ("FED_SCF_2025_NW_CUT", None, "Estados Unidos", 215900.0, 50.0),
    ("FED_SCF_2025_NW_CUT", None, "Estados Unidos", 2539200.0, 90.0),
    ("RFB_BENS_CENTIS_T3", 2021, "Brasil", 120101.19, 50.0),
    ("RFB_BENS_CENTIS_T3", 2021, "Brasil", 906500.0, 90.0),
]


def _dist(release: Release, dataset_id: str, ano: int | None = None, **kw: str) -> Distribuicao:
    d = release.distribuicao(dataset_id, ano=ano, **kw)
    assert d is not None, f"{dataset_id} {ano} {kw} não encontrada"
    return d


@pytest.mark.parametrize(("dataset_id", "ano", "recorte_geo", "valor", "p"), OURO)
def test_caso_ouro_exato(
    release: Release, dataset_id: str, ano: int | None, recorte_geo: str, valor: float, p: float
) -> None:
    d = _dist(release, dataset_id, ano, recorte_geo=recorte_geo)
    r = percentil(valor, d)
    assert r.disponivel
    assert r.percentil == p
    assert inverso(p, d) == valor


def test_rb4_acima_do_ultimo_corte_real_e_cauda_aberta(release: Release) -> None:
    d = _dist(release, "RFB_CENTIS_AC2024_RB4")
    assert d.limiares[-1] == (99.99, 30453472.72)
    assert 3727515670.25 not in [v for _, v in d.limiares]  # máximo publicado não é limiar
    r = percentil(30453472.73, d)
    assert r.cauda_aberta
    assert r.percentil is None
    assert r.rotulo == "acima de P99,99"


def test_sidra_acima_de_p99_e_cauda_aberta(release: Release) -> None:
    r = percentil(15214.01, _dist(release, "IBGE_SIDRA_7438", 2025))
    assert (r.cauda_aberta, r.percentil, r.rotulo) == (True, None, "acima de P99")


def test_census_acima_de_p95_e_cauda_aberta(release: Release) -> None:
    r = percentil(354000.01, _dist(release, "CENSUS_P60_289_T6", 2025, recorte_geo="Estados Unidos"))
    assert (r.cauda_aberta, r.percentil, r.rotulo) == (True, None, "acima de P95")


def test_rb9_renda_zero_e_plato_com_aviso(release: Release) -> None:
    d = _dist(release, "RFB_CENTIS_AC2024_RB9")
    r = percentil(0.0, d)
    assert r.disponivel
    assert r.percentil is not None and r.percentil > 1.0  # o platô de zeros vai além de P1
    assert r.faixa == (0.0, r.percentil)
    assert r.avisos


def test_uf_inexistente_nao_tem_distribuicao(release: Release) -> None:
    assert release.distribuicao("RFB_CENTIS_AC2024_RB4_UF", recorte_geo="ZZ") is None
    assert release.distribuicao("IBGE_SIDRA_7438", recorte_geo="ZZ") is None


def test_pnadc_faixa_etaria_inexistente_nao_tem_distribuicao(release: Release) -> None:
    assert release.distribuicao("IBGE_PNADC_2025_PESSOAL", faixa_idade="0-17") is None
    assert release.distribuicao("IBGE_PNADC_2025_PESSOAL", faixa_idade="14-17") is not None

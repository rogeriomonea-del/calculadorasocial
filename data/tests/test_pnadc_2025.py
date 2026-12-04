import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.schema import gravar_distribuicao, ler_distribuicoes
from calc_data.sources import pnadc_2025 as p

from .conftest import linha, tabela

FIXTURES = Path(__file__).parent / "fixtures" / "pnadc_2025"
INPUT_REAL = FIXTURES / "input_PNADC_2025_visita1_20260923.txt"

# Mini-INPUT no formato SAS do IBGE: (nome, posição inicial 1-based, largura, texto do formato)
CAMPOS_MINI: tuple[tuple[str, int, int, str], ...] = (
    ("Ano", 1, 4, "$4."),
    ("Trimestre", 5, 1, "$1."),
    ("UF", 6, 2, "$2."),
    ("V2001", 8, 2, "2."),
    ("V2005", 10, 2, "$2."),
    ("V2007", 12, 1, "$1."),
    ("V2009", 13, 3, "3."),
    ("V1032", 16, 15, "15."),
    ("VD4052", 31, 8, "8."),
    ("VD5008", 39, 8, "8."),
)
COMPRIMENTO_MINI = 46


def _input(caminho: Path, campos: tuple[tuple[str, int, int, str], ...] = CAMPOS_MINI) -> Path:
    linhas = ["/* PROGRAMA DE LEITURA EM SAS DO ARQUIVO DE MICRODADOS DA PNAD CONTÍNUA */", "input"]
    linhas += [f"@{ini:04d} {nome}   {fmt}   /* {nome} */" for nome, ini, _, fmt in campos]
    linhas += [";", "run;"]
    caminho.write_text("\n".join(linhas) + "\n", encoding="latin-1")
    return caminho


def _registro(
    uf: int,
    sexo: int,
    idade: int,
    rdpc: int | None,
    pessoal: int | None,
    *,
    v2005: str = "01",
    trimestre: int = 1,
    peso: str = "000001.00000000",
) -> str:
    def num(v: int | None) -> str:
        return " " * 8 if v is None else f"{v:08d}"

    return f"2025{trimestre}{uf:02d}01{v2005}{sexo}{idade:03d}{peso}{num(pessoal)}{num(rdpc)}"


def _registros_padrao() -> list[str]:
    """UF 11: 110 moradores de 30 anos (RDPC 10..1100; pessoal i*100 se i par, ausente se ímpar)
    + 1 pensionista de 30 anos sem RDPC; UF 12: 20 crianças de 10 anos com RDPC 2000."""
    regs = [_registro(11, 1 if i % 2 else 2, 30, i * 10, None if i % 2 else i * 100) for i in range(1, 111)]
    regs.append(_registro(11, 2, 30, None, None, v2005="17"))
    regs += [_registro(12, 1 if i % 2 else 2, 10, 2000, None) for i in range(1, 21)]
    return regs


def _zip(caminho: Path, registros: list[str], membro: str = p.MEMBRO) -> Path:
    with zipfile.ZipFile(caminho, "w") as z:
        z.writestr(membro, "".join(r + "\r\n" for r in registros).encode("latin-1"))
    return caminho


DEFLATOR_TESTE = {(1, 11): 1.0, (1, 12): 2.0}


def _extrair(tmp_path: Path, registros: list[str] | None = None) -> Path:
    staging = tmp_path / "staging"
    p.extrair_de(
        _zip(tmp_path / "micro.zip", registros if registros is not None else _registros_padrao()),
        _input(tmp_path / "input.txt"),
        DEFLATOR_TESTE,
        staging,
        n_campos=len(CAMPOS_MINI),
    )
    return staging


# --- percentil ponderado -------------------------------------------------------------------


def test_limiar_e_o_menor_valor_com_peso_acumulado_maior_ou_igual_a_p() -> None:
    valores = np.array([40.0, 10.0, 30.0, 20.0])
    pesos = np.array([1, 1, 1, 1], dtype=np.int64)
    lim = p.limiares_ponderados(valores, pesos, (25, 26, 50, 51, 75, 99))
    assert list(lim) == [10.0, 20.0, 20.0, 30.0, 30.0, 40.0]


def test_limiar_respeita_os_pesos() -> None:
    valores = np.array([9.0, 5.0])
    pesos = np.array([1, 3], dtype=np.int64)
    assert list(p.limiares_ponderados(valores, pesos, (1, 75, 76, 99))) == [5.0, 5.0, 9.0, 9.0]


def test_peso_v1032_vira_inteiro_exato_em_1e_8() -> None:
    assert p.peso_inteiro("000192.93955555") == 19293955555
    with pytest.raises(LayoutInesperado, match="V1032"):
        p.peso_inteiro("192.93955555   ")


# --- layout ---------------------------------------------------------------------------------


def test_layout_real_do_input_2025() -> None:
    layout = p.ler_layout(INPUT_REAL)
    assert layout.comprimento == 3699
    assert len(layout.campos) == 484
    assert layout.campos["V1032"] == p.Campo(57, 15)
    assert layout.campos["VD5008"] == p.Campo(673, 8)
    assert layout.campos["VD4052"] == p.Campo(623, 8)
    assert layout.campos["UF"] == p.Campo(5, 2)


def test_input_sem_variavel_esperada_levanta(tmp_path: Path) -> None:
    sem_vd5008 = tuple(c for c in CAMPOS_MINI if c[0] != "VD5008")
    with pytest.raises(LayoutInesperado, match=r"VD5008.*ausente"):
        p.ler_layout(_input(tmp_path / "i.txt", sem_vd5008), n_campos=len(sem_vd5008))


def test_input_com_largura_diferente_levanta(tmp_path: Path) -> None:
    campos = tuple((n, i, 9, "9.") if n == "VD5008" else (n, i, w, f) for n, i, w, f in CAMPOS_MINI)
    with pytest.raises(LayoutInesperado, match=r"VD5008.*largura 9.*esperada 8"):
        p.ler_layout(_input(tmp_path / "i.txt", campos), n_campos=len(campos))


def test_input_com_numero_de_campos_diferente_levanta(tmp_path: Path) -> None:
    with pytest.raises(LayoutInesperado, match=r"10 campos.*esperados 484"):
        p.ler_layout(_input(tmp_path / "i.txt"))


def test_registro_com_comprimento_diferente_do_layout_levanta(tmp_path: Path) -> None:
    regs = _registros_padrao()
    regs[2] = regs[2] + " "
    with pytest.raises(LayoutInesperado, match=r"registro 3.*47.*esperado 46"):
        _extrair(tmp_path, regs)


def test_rdpc_ausente_para_morador_do_universo_levanta(tmp_path: Path) -> None:
    regs = _registros_padrao()
    regs[0] = _registro(11, 1, 30, None, None)
    with pytest.raises(LayoutInesperado, match="VD5008"):
        _extrair(tmp_path, regs)


def test_sexo_desconhecido_levanta(tmp_path: Path) -> None:
    regs = _registros_padrao()
    regs[0] = _registro(11, 3, 30, 10, None)
    with pytest.raises(LayoutInesperado, match="V2007"):
        _extrair(tmp_path, regs)


def test_trimestre_uf_sem_deflator_levanta(tmp_path: Path) -> None:
    regs = [*_registros_padrao(), _registro(13, 1, 30, 10, None)]
    with pytest.raises(LayoutInesperado, match="deflator"):
        _extrair(tmp_path, regs)


def test_zip_sem_o_membro_esperado_levanta(tmp_path: Path) -> None:
    z = _zip(tmp_path / "m.zip", _registros_padrao(), membro="outro.txt")
    with pytest.raises(LayoutInesperado, match=p.MEMBRO):
        p.extrair_de(z, _input(tmp_path / "i.txt"), DEFLATOR_TESTE, tmp_path / "s", n_campos=10)


# --- deflator -------------------------------------------------------------------------------


def test_deflator_recorte_real_2025_tem_108_celulas_co1() -> None:
    d = p.ler_deflator(FIXTURES / "deflator_PNADC_2025_recorte2025.xls")
    assert len(d) == 108
    assert set(d) == {(t, uf) for t in (1, 2, 3, 4) for uf in p.UFS}
    assert all(0.9 < v < 1.1 for v in d.values())


def test_deflator_usa_a_coluna_co1_e_nao_co1e() -> None:
    # Valores da fixture (2025, 1º tri, Rondônia): CO1 = 1.0149213142734186, CO1e = 1.0216512417065322.
    # Ler outra coluna (CO1e, CO2e...) tem de fazer este teste falhar.
    d = p.ler_deflator(FIXTURES / "deflator_PNADC_2025_recorte2025.xls")
    assert d[(1, 11)] == 1.0149213142734186
    assert d[(4, 11)] == 0.991223366727878


def test_deflator_com_cabecalho_alterado_levanta() -> None:
    with pytest.raises(LayoutInesperado, match="CO1"):
        p.ler_deflator(FIXTURES / "deflator_cabecalho_alterado.xls")


# --- cálculo e saídas -----------------------------------------------------------------------


def _dist(staging: Path) -> pd.DataFrame:
    return ler_distribuicoes(staging)


def test_extrai_limiares_rdpc_brasil_deflacionados(tmp_path: Path) -> None:
    d = _dist(_extrair(tmp_path))
    s = d[
        (d["dataset_id"] == p.DATASET_RDPC)
        & (d["recorte_geo"] == "Brasil")
        & (d["faixa_idade"] == "total")
        & (d["sexo"] == "total")
    ].set_index("percentil_sup")["valor"]
    assert list(s.index) == [float(x) for x in range(1, 100)]
    # 130 moradores de peso 1: 10..1100 (UF 11, CO1=1) e 20 x 2000*2 = 4000 (UF 12, CO1=2)
    assert s[50.0] == 650.0
    assert s[84.0] == 1100.0
    assert s[85.0] == 4000.0
    linha0 = d[d["dataset_id"] == p.DATASET_RDPC].iloc[0]
    assert linha0["estatistica"] == "limite_superior"
    assert linha0["percentil_inf"] == 0.0
    assert linha0["moeda"] == "BRL"
    assert linha0["base_preco"] == "precos_medios_2025"
    assert linha0["unidade_analise"] == "pessoa"
    assert "VD5008" in linha0["localizacao"]


def test_notas_dizem_composicao_e_deflator(tmp_path: Path) -> None:
    d = _dist(_extrair(tmp_path))
    rdpc = set(d.loc[d["dataset_id"] == p.DATASET_RDPC, "notas"])
    pessoal = set(d.loc[d["dataset_id"] == p.DATASET_PESSOAL, "notas"])
    assert len(rdpc) == len(pessoal) == 1
    (nota_rdpc,), (nota_pessoal,) = rdpc, pessoal
    assert "exclusive cartao/tiquete" in nota_rdpc
    assert "inclui cartao/tiquete" in nota_pessoal and "VD5008" in nota_pessoal
    for nota in (nota_rdpc, nota_pessoal):
        assert "CO1" in nota and p.DEFLATOR in nota


def test_celulas_com_n_menor_que_100_ficam_sem_limiares(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)
    cel = pq.read_table(staging / "pnadc_celulas.parquet").to_pandas()
    assert len(cel) == 2 * 28 * 8 * 3
    for c in ("dataset_id", "ano_ref", "fonte", "url", "localizacao"):
        assert cel[c].notna().all()
    disp = cel[cel["disponivel"]]
    chaves = set(zip(disp["dataset_id"], disp["recorte_geo"], disp["faixa_idade"], disp["sexo"], strict=True))
    assert chaves == {
        (ds, geo, faixa, "total")
        for ds in (p.DATASET_RDPC, p.DATASET_PESSOAL)
        for geo in ("Brasil", "Rondônia")
        for faixa in ("total", "25-34")
    }
    assert (cel.loc[~cel["disponivel"], "motivo"] == "n < 100").all()
    assert cel.loc[cel["disponivel"], "motivo"].isna().all()
    ro_masc = cel[
        (cel["dataset_id"] == p.DATASET_RDPC)
        & (cel["recorte_geo"] == "Rondônia")
        & (cel["faixa_idade"] == "total")
        & (cel["sexo"] == "masculino")
    ].iloc[0]
    assert (ro_masc["n_amostra"], ro_masc["disponivel"]) == (55, False)
    d = _dist(staging)
    assert len(d) == 99 * 8
    assert not ((d["recorte_geo"] == "Rondônia") & (d["sexo"] == "masculino")).any()


def test_sexo_usa_o_vocabulario_do_pacote(tmp_path: Path) -> None:
    staging = _extrair(tmp_path, [*_registros_padrao(), *(_registro(11, 2, 40, 50, 60) for _ in range(100))])
    cel = pq.read_table(staging / "pnadc_celulas.parquet").to_pandas()
    assert set(cel["sexo"]) == {"total", "masculino", "feminino"}
    d = _dist(staging)
    assert set(d["sexo"]) == {"total", "feminino"}  # só a célula feminina tem n >= 100


def test_universos_rdpc_exclui_pensionista_e_pessoal_inclui_zero(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)
    cel = pq.read_table(staging / "pnadc_celulas.parquet").to_pandas()
    br = cel[(cel["recorte_geo"] == "Brasil") & (cel["faixa_idade"] == "total") & (cel["sexo"] == "total")]
    n = dict(zip(br["dataset_id"], br["n_amostra"], strict=True))
    assert n == {p.DATASET_RDPC: 130, p.DATASET_PESSOAL: 111}
    crianca = cel[(cel["dataset_id"] == p.DATASET_RDPC) & (cel["faixa_idade"] == "0-17")]
    assert crianca[crianca["recorte_geo"] == "Brasil"]["n_amostra"].tolist() == [20, 10, 10]
    pess = _dist(staging)
    pess = pess[(pess["dataset_id"] == p.DATASET_PESSOAL) & (pess["recorte_geo"] == "Brasil")]
    pess = pess[(pess["faixa_idade"] == "total") & (pess["sexo"] == "total")].set_index("percentil_sup")
    # 111 pessoas: 56 com renda ausente (=0) e 55 com 200..11000
    assert pess.loc[50.0, "valor"] == 0.0
    assert pess.loc[51.0, "valor"] == 200.0
    assert pess.loc[99.0, "valor"] == 10800.0


# --- validar ------------------------------------------------------------------------------


def _com_sidra(staging: Path, *pontos: tuple[str, int, float]) -> None:
    """Grava pontos (recorte_geo, percentil, valor) da SIDRA 7438 de 2025 no staging."""
    sidra = [
        linha(
            dataset_id="IBGE_SIDRA_7438",
            ano_ref="2025",
            recorte_geo=geo,
            variavel="rendimento_domiciliar_per_capita",
            percentil_sup=str(pct),
            valor=str(valor),
            base_preco="precos_medios_2025",
        )
        for geo, pct, valor in pontos
    ]
    gravar_distribuicao(tabela(*sidra), staging, "base_pacote")


def _checagens(staging: Path) -> list[tuple[str, str]]:
    return [(f.checagem, f.chave) for f in p.validar(staging)]


RDPC_BR = f"{p.DATASET_RDPC}|Brasil|total|total"


def test_validar_sem_a_sidra_7438_falha(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)
    assert _checagens(staging) == [("tabela_ausente", "IBGE_SIDRA_7438")]


def test_validar_compara_o_p50_brasil_com_tolerancia_de_1_por_cento(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)  # P50 Brasil = 650
    _com_sidra(staging, ("Brasil", 50, 655))
    assert p.validar(staging) == []
    _com_sidra(staging, ("Brasil", 50, 670))  # -2,99%
    falhas = p.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [("rdpc_vs_sidra_7438", f"{RDPC_BR}|P50")]
    assert "650" in falhas[0].detalhe and "670" in falhas[0].detalhe


def test_validar_compara_todos_os_pontos_publicados_com_tolerancia_de_5_por_cento(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)  # P90 Brasil = 4000, P50 Rondônia = 550
    _com_sidra(staging, ("Brasil", 50, 650), ("Brasil", 90, 4150), ("Rondônia", 50, 570))  # -3,6%, -3,5%
    assert p.validar(staging) == []
    _com_sidra(staging, ("Brasil", 50, 650), ("Brasil", 90, 4300), ("Rondônia", 50, 590))  # -7%, -6,8%
    assert _checagens(staging) == [
        ("rdpc_vs_sidra_7438", f"{RDPC_BR}|P90"),
        ("rdpc_vs_sidra_7438", f"{p.DATASET_RDPC}|Rondônia|total|total|P50"),
    ]


def test_validar_acusa_ponto_publicado_sem_limiar_nos_microdados(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)  # Acre tem n < 100: sem limiares
    _com_sidra(staging, ("Brasil", 50, 650), ("Acre", 50, 4000))
    falhas = p.validar(staging)
    assert [(f.checagem, f.chave) for f in falhas] == [
        ("rdpc_vs_sidra_7438", f"{p.DATASET_RDPC}|Acre|total|total|P50")
    ]
    assert "ausente" in falhas[0].detalhe


def _regravar(staging: Path, d: pd.DataFrame) -> None:
    gravar_distribuicao(d, staging, p.ID)


def test_validar_acusa_celula_incompleta_e_celula_com_n_menor_que_100(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)
    d = _dist(staging)
    alvo = d[(d["dataset_id"] == p.DATASET_RDPC) & (d["recorte_geo"] == "Brasil")]
    alvo = alvo[(alvo["faixa_idade"] == "total") & (alvo["sexo"] == "total")]
    sem_p7 = d.drop(alvo[alvo["percentil_sup"] == 7.0].index)
    intrusa = alvo.iloc[[0]].assign(sexo="masculino")
    _regravar(staging, pd.concat([sem_p7, intrusa], ignore_index=True))
    _com_sidra(staging, ("Brasil", 50, 650))
    falhas = {(f.checagem, f.chave) for f in p.validar(staging)}
    assert ("celula_com_99_limiares", f"{p.DATASET_RDPC}|Brasil|total|total") in falhas
    assert ("celula_n_menor_100_sem_limiares", f"{p.DATASET_RDPC}|Brasil|total|masculino") in falhas


def test_validar_sem_extracao_falha_com_tabela_ausente(tmp_path: Path) -> None:
    staging = tmp_path / "staging"
    _com_sidra(staging, ("Brasil", 50, 1490))
    assert _checagens(staging) == [
        ("tabela_ausente", "distribuicoes/pnadc_2025"),
        ("tabela_ausente", "pnadc_celulas"),
    ]
    assert _checagens(tmp_path / "vazio") == [
        ("tabela_ausente", "distribuicoes/pnadc_2025"),
        ("tabela_ausente", "pnadc_celulas"),
    ]


def test_validar_com_limiares_e_sem_celulas_falha(tmp_path: Path) -> None:
    staging = _extrair(tmp_path)
    _com_sidra(staging, ("Brasil", 50, 650))
    (staging / "pnadc_celulas.parquet").unlink()
    assert _checagens(staging) == [("tabela_ausente", "pnadc_celulas")]


def test_fonte_registrada_declara_os_dois_datasets() -> None:
    fonte = registry.descobrir()[p.ID]
    assert set(fonte.datasets) == {"IBGE_PNADC_2025_RDPC", "IBGE_PNADC_2025_PESSOAL"}
    assert fonte.validar is p.validar
    assert {a.nome for a in fonte.arquivos} >= {
        "PNADC_2025_visita1_20260923.zip",
        "input_PNADC_2025_visita1_20260923.txt",
        "deflator_PNADC_2025.xls",
    }

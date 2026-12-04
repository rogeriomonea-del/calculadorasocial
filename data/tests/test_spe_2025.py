import hashlib
from pathlib import Path

import pandas as pd
import pytest

from calc_data import registry
from calc_data.erros import LayoutInesperado
from calc_data.paths import raiz_repositorio
from calc_data.schema import ler_distribuicoes
from calc_data.sources import spe_2025

FIXTURES = Path(__file__).parent / "fixtures" / "spe_2025"
CSV_RECORTE = FIXTURES / "distribuicoes_extraidas_pdf_recorte.csv"
CHAVES_PROMOVIDAS = {
    ("SPE_2025_IRPF2023", "participacao_renda_total", "participacao_pct", 0.0, 50.0, "total", "NA"),
    ("SPE_2025_IRPF2023", "participacao_renda_total", "participacao_pct", 90.0, 100.0, "total", "NA"),
    *(
        (
            "SPE_2025_IRPF2023",
            "participacao_riqueza_declarada",
            "participacao_pct",
            p,
            100.0,
            "total",
            "ordenado_por_renda",
        )
        for p in (90.0, 95.0, 99.0)
    ),
}


def _pdf_falso(tmp_path: Path, conteudo: bytes = b"%PDF-1.7 recorte de teste") -> tuple[Path, str]:
    caminho = tmp_path / spe_2025.ARQUIVO.nome
    caminho.write_bytes(conteudo)
    return caminho, hashlib.sha256(conteudo).hexdigest()


def _chaves(t: pd.DataFrame) -> set[tuple[object, ...]]:
    return {spe_2025.chave_da_linha(r) for r in t.to_dict("records")}


def _conferidas_do_recorte() -> tuple[spe_2025.Conferida, ...]:
    recorte = pd.read_csv(CSV_RECORTE, dtype=str, keep_default_na=False)
    presentes = {spe_2025.chave_da_linha(r) for r in recorte.to_dict("records")}
    return tuple(c for c in spe_2025.CONFERIDAS if c.chave() in presentes)


def test_registry_descobre_spe_2025_com_o_pdf_e_os_datasets() -> None:
    fonte = registry.descobrir()["spe_2025"]
    assert fonte is spe_2025.FONTE
    assert [a.fonte_id for a in fonte.arquivos] == ["SPE_2025"]
    assert fonte.arquivos[0].url == spe_2025.URL
    assert set(fonte.datasets) == {
        "SPE_2025_IRPF2023",
        "SPE_2025_COMB_2023",
        "SPE_2025_T2_GENERO",
        "SPE_2025_T3_RACA",
    }


def test_emite_so_as_chaves_da_lista(tmp_path: Path) -> None:
    pdf, sha = _pdf_falso(tmp_path)
    conferidas = _conferidas_do_recorte()
    assert len(conferidas) == 7  # o recorte tem 1 linha de outra fonte, fora da lista

    nomes = spe_2025.extrair_de(pdf, CSV_RECORTE, tmp_path / "staging", conferidas, sha)

    assert nomes == ["distribuicoes/spe_2025"]
    t = ler_distribuicoes(tmp_path / "staging")
    assert _chaves(t) == {c.chave() for c in conferidas}
    assert len(t) == len(conferidas)
    assert set(t["dataset_id"]) <= set(spe_2025.DATASETS)


def test_verificacao_e_localizacao_citam_a_pagina_conferida(tmp_path: Path) -> None:
    pdf, sha = _pdf_falso(tmp_path)
    spe_2025.extrair_de(pdf, CSV_RECORTE, tmp_path / "staging", _conferidas_do_recorte(), sha)
    t = ler_distribuicoes(tmp_path / "staging")

    assert t["verificacao"].str.startswith("verificado").all()
    linha = t[t["outro_recorte"] == "centesimo_96"].iloc[0]
    assert linha["verificacao"] == "verificado: SPE 2025 p. 23 (Tabela 2)"
    assert linha["localizacao"] == "p. 23 (Tabela 2)"
    media = t[(t["dataset_id"] == "SPE_2025_IRPF2023") & (t["estatistica"] == "media")].iloc[0]
    assert media["localizacao"].startswith("p. 13 ")  # o CSV dizia p. 14


def test_sha256_diferente_do_registrado_levanta(tmp_path: Path) -> None:
    pdf, _ = _pdf_falso(tmp_path, b"%PDF outra versao do documento")
    with pytest.raises(LayoutInesperado, match="sha256"):
        spe_2025.extrair_de(pdf, CSV_RECORTE, tmp_path / "staging", _conferidas_do_recorte())
    assert not (tmp_path / "staging").exists()


def test_valor_do_csv_diferente_do_conferido_levanta(tmp_path: Path) -> None:
    pdf, sha = _pdf_falso(tmp_path)
    texto = CSV_RECORTE.read_text(encoding="utf-8")
    alterado = tmp_path / "alterado.csv"
    alterado.write_text(texto.replace(",41.4,PCT,", ",41.5,PCT,"), encoding="utf-8")
    with pytest.raises(LayoutInesperado, match=r"41\.5"):
        spe_2025.extrair_de(pdf, alterado, tmp_path / "staging", _conferidas_do_recorte(), sha)


def test_chave_conferida_ausente_do_csv_levanta(tmp_path: Path) -> None:
    pdf, sha = _pdf_falso(tmp_path)
    linhas = CSV_RECORTE.read_text(encoding="utf-8").splitlines(keepends=True)
    sem_t3 = tmp_path / "sem_t3.csv"
    sem_t3.write_text("".join(x for x in linhas if not x.startswith("SPE_2025_T3_RACA")), encoding="utf-8")
    with pytest.raises(LayoutInesperado, match="SPE_2025_T3_RACA"):
        spe_2025.extrair_de(pdf, sem_t3, tmp_path / "staging", _conferidas_do_recorte(), sha)


def test_nenhuma_conferida_e_limite_superior() -> None:
    assert {c.estatistica for c in spe_2025.CONFERIDAS} <= {
        "contagem",
        "participacao_pct",
        "media",
        "mediana",
    }
    assert len({c.chave() for c in spe_2025.CONFERIDAS}) == len(spe_2025.CONFERIDAS)


def test_csv_real_da_raiz_emite_as_59_conferidas(tmp_path: Path) -> None:
    pdf, sha = _pdf_falso(tmp_path)
    csv_real = raiz_repositorio() / spe_2025.CSV_PDF
    spe_2025.extrair_de(pdf, csv_real, tmp_path / "staging", spe_2025.CONFERIDAS, sha)
    t = ler_distribuicoes(tmp_path / "staging")

    assert len(t) == 59
    assert _chaves(t) == {c.chave() for c in spe_2025.CONFERIDAS}
    assert _chaves(t) >= CHAVES_PROMOVIDAS
    assert (t["estatistica"] != "limite_superior").all()
    assert t["verificacao"].str.startswith("verificado").all()
    assert t.groupby("dataset_id").size().to_dict() == {
        "SPE_2025_COMB_2023": 10,
        "SPE_2025_IRPF2023": 13,
        "SPE_2025_T2_GENERO": 10,
        "SPE_2025_T3_RACA": 26,
    }


def test_5_linhas_promovidas_saem_com_ordenacao_rb4_e_nota_da_correcao(tmp_path: Path) -> None:
    pdf, sha = _pdf_falso(tmp_path)
    csv_real = raiz_repositorio() / spe_2025.CSV_PDF
    spe_2025.extrair_de(pdf, csv_real, tmp_path / "staging", spe_2025.CONFERIDAS, sha)
    t = ler_distribuicoes(tmp_path / "staging")

    promovidas = t[[spe_2025.chave_da_linha(r) in CHAVES_PROMOVIDAS for r in t.to_dict("records")]]
    assert len(promovidas) == 5
    assert (promovidas["variavel_ordenacao"] == "RB4").all()
    assert promovidas["notas"].str.contains("variavel_ordenacao corrigida").all()
    assert promovidas["notas"].str.contains("renda_bruta_estimada_dirpf").all()
    por_valor = promovidas.set_index("valor")
    assert por_valor.loc[14.1, "verificacao"] == "verificado: SPE 2025 p. 6 (Seção 2, texto)"
    assert por_valor.loc[52.0, "localizacao"] == "p. 6 (Seção 2, texto)"
    assert por_valor.loc[64.2, "verificacao"].startswith("verificado: SPE 2025 p. 12 (")
    # as demais linhas do IRPF2023 mantêm a ordenação do pacote
    outras = t[(t["dataset_id"] == "SPE_2025_IRPF2023") & ~t.index.isin(promovidas.index)]
    assert not (outras["variavel_ordenacao"] == "RB4").any()

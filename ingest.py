"""Ingests primary-source files in raw/ into a long-format distribution table.
Every row keeps url + sheet + cell reference so it can be audited."""
import csv, json, re, sys
import openpyxl

RAW = "raw/"
OUT = "out/distribuicoes.csv"
COLS = ["dataset_id","nivel_fonte","orgao","documento","url","localizacao","ano_ref","pais",
        "recorte_geo","unidade_analise","populacao_coberta","variavel_ordenacao","variavel",
        "estatistica","percentil_inf","percentil_sup","faixa_idade","sexo","outro_recorte",
        "valor","moeda","base_preco","periodicidade","notas"]
rows = []

def add(base=None, **k):
    r = {c: "NA" for c in COLS}
    kk = dict(base or {}); kk.update(k)
    r.update({a: ("NA" if b is None else b) for a, b in kk.items()})
    rows.append(r)

def colletter(i):
    s = ""; i += 1
    while i: i, m = divmod(i - 1, 26); s = chr(65 + m) + s
    return s

def rfb_band(c):
    """Centil code -> (pct_inf, pct_sup) of the declarant distribution."""
    if c <= 100: return c - 1, c
    if c <= 110: return round(99 + (c - 101) / 10, 3), round(99 + (c - 100) / 10, 3)
    return round(99.9 + (c - 111) / 100, 4), round(99.9 + (c - 110) / 100, 4)

# ---------- RFB centis AC2024 (11 rankings, national) ----------
RFB_BASE = ("https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/"
            "distribuicao-da-renda/distribuicao-de-renda-por-centis-estudo-ampliado-2017-a-2023/2024/")
CONCEPT = {"BRI":"RTB","BRII":"RB1","BRIII":"RB2","BRIV":"RB3","BRV":"RB4","BRVI":"RB5",
           "BRVII":"RB6","BRVIII":"RB7","BRIX":"RB8","BRX":"RB9","BRXI":"RB10"}
wb = openpyxl.load_workbook(RAW + "rfb_centis_br_ac2024.xlsx", read_only=True, data_only=True)
for sh, conc in CONCEPT.items():
    data = list(wb[sh].iter_rows(values_only=True))
    for i, r in enumerate(data):
        if not isinstance(r[1], (int, float)) or i < 7: continue
        c = int(r[1]); lo, hi = rfb_band(c)
        loc = lambda j: f"{sh}!{colletter(j)}{i+1}"
        base = dict(dataset_id=f"RFB_CENTIS_AC2024_{conc}", nivel_fonte="1", orgao="Receita Federal (CETAD/COEST)",
                    documento="Distribuicao da Renda por Centis AC2024 (pub. 30/03/2026)",
                    url=RFB_BASE + "centis-br-ac2024.xlsx/@@download/file", ano_ref="2024", pais="BRA",
                    recorte_geo="Brasil", unidade_analise="declarante_irpf", populacao_coberta="Declarantes DIRPF 2025",
                    variavel_ordenacao=conc, percentil_inf=lo, percentil_sup=hi, faixa_idade="total", sexo="total",
                    outro_recorte=f"centil_rfb_{c}", moeda="BRL", base_preco="corrente_2024", periodicidade="anual")
        add(base, localizacao=loc(2), variavel="contribuintes", estatistica="contagem", valor=r[2], moeda="PESSOAS", base_preco="NA")
        add(base, localizacao=loc(4), variavel=conc, estatistica="limite_superior", valor=r[4],
            notas="Centil 100 e 110 trazem o maximo do grupo (=maximo absoluto), nao um corte" if c in (100, 110, 120) else None)
        add(base, localizacao=loc(5), variavel=conc, estatistica="soma", valor=r[5])
        add(base, localizacao=loc(7), variavel=conc, estatistica="media", valor=r[7])
        add(base, localizacao=loc(44), variavel="bens_e_direitos_total", estatistica="soma", valor=r[44],
            notas="Bens somados DENTRO de centil de renda; nao serve para ranking de patrimonio")
        add(base, localizacao=loc(59), variavel="dividas_e_onus", estatistica="soma", valor=r[59],
            notas="Dividas somadas DENTRO de centil de renda")
        if conc == "RB4":
            for j, nm in [(22,"lucros_e_dividendos"),(43,"imposto_devido")]:
                add(base, localizacao=loc(j), variavel=nm, estatistica="soma", valor=r[j])

# ---------- RFB RB4 by UF ----------
wb = openpyxl.load_workbook(RAW + "rfb_centis_rb4_uf_ac2024.xlsx", read_only=True, data_only=True)
for sh in wb.sheetnames:
    uf = sh[:-1]
    for i, r in enumerate(wb[sh].iter_rows(values_only=True)):
        if i < 7 or not isinstance(r[1], (int, float)): continue
        c = int(r[1]); lo, hi = rfb_band(c)
        base = dict(dataset_id="RFB_CENTIS_AC2024_RB4_UF", nivel_fonte="1", orgao="Receita Federal (CETAD/COEST)",
                    documento="Distribuicao da Renda por Centis AC2024 - RB4 por UF",
                    url=RFB_BASE + "centis-rb4-ufv-ac2024.xlsx/@@download/file", ano_ref="2024", pais="BRA",
                    recorte_geo=("Exterior (residentes no exterior)" if uf == "EX" else uf), unidade_analise="declarante_irpf",
                    populacao_coberta=f"Declarantes DIRPF 2025 - {uf}", variavel_ordenacao="RB4",
                    percentil_inf=lo, percentil_sup=hi, faixa_idade="total", sexo="total",
                    outro_recorte=f"centil_rfb_{c}", moeda="BRL", base_preco="corrente_2024", periodicidade="anual")
        add(base, localizacao=f"{sh}!C{i+1}", variavel="contribuintes", estatistica="contagem", valor=r[2], moeda="PESSOAS", base_preco="NA")
        add(base, localizacao=f"{sh}!E{i+1}", variavel="RB4", estatistica="limite_superior", valor=r[4])
        add(base, localizacao=f"{sh}!H{i+1}", variavel="RB4", estatistica="media", valor=r[7])

# ---------- RFB bens e direitos (ranked by assets) 2006-2021, Tabela III ----------
wb = openpyxl.load_workbook(RAW + "rfb_bens_t3.xlsx", read_only=True, data_only=True)
BENS_URL = ("https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/estudos/distribuicao-da-renda/"
            "distribuicao-dos-bens-e-direitos-por-centis-de-2006-a-2021/distribuicao-de-bens-e-direitos-3.xlsx/@@download/file")
bens_years = {}
for sh in wb.sheetnames:
    data = list(wb[sh].iter_rows(values_only=True))
    title = " ".join(str(x) for r in data[:4] for x in r if x)
    ano = re.search(r"Ano-Calend[aá]rio (\d{4})", title).group(1)
    bens_years[sh] = ano
    for i, r in enumerate(data):
        if i < 7 or not isinstance(r[4], (int, float)): continue
        if isinstance(r[1], (int, float)): c = int(r[1])
        elif isinstance(r[2], (int, float)): c = 100 + int(r[2])
        elif isinstance(r[3], (int, float)): c = 110 + int(r[3])
        else: continue
        lo, hi = (0, 0) if c == 0 else rfb_band(c)
        base = dict(dataset_id="RFB_BENS_CENTIS_T3", nivel_fonte="1", orgao="Receita Federal (CETAD/COEST)",
                    documento="Distribuicao dos Bens e Direitos por Centis 2006-2021 - Tabela III (pub. 15/06/2023)",
                    url=BENS_URL, ano_ref=ano, pais="BRA", recorte_geo="Brasil", unidade_analise="declarante_irpf",
                    populacao_coberta=("Declarantes com bens zerados/sem informacao" if c == 0 else
                                       "Declarantes DIRPF com bens > 0 (percentis calculados so entre eles)"),
                    variavel_ordenacao="bens_e_direitos_brutos", percentil_inf=lo, percentil_sup=hi,
                    faixa_idade="total", sexo="total", outro_recorte=("centil_0_bens_zerados" if c == 0 else f"centil_rfb_{c}"),
                    moeda="BRL", base_preco=f"corrente_{ano}", periodicidade="estoque_31dez")
        add(base, localizacao=f"{sh}!E{i+1}", variavel="contribuintes", estatistica="contagem", valor=r[4], moeda="PESSOAS", base_preco="NA")
        if c == 0: continue
        add(base, localizacao=f"{sh}!F{i+1}", variavel="bens_e_direitos_brutos", estatistica="limite_superior", valor=r[5],
            notas=("Maximo absoluto do grupo, nao corte" if c in (100, 110, 120) else None))
        add(base, localizacao=f"{sh}!G{i+1}", variavel="bens_e_direitos_brutos", estatistica="soma",
            valor=round(r[6] * 1e6, 2), notas="Original em R$ milhoes; convertido para R$")
        add(base, localizacao=f"{sh}!I{i+1}", variavel="bens_e_direitos_brutos", estatistica="media", valor=r[8])
        add(base, localizacao=f"{sh}!Z{i+1}", variavel="dividas_e_onus", estatistica="soma",
            valor=round((r[25] or 0) * 1e6, 2), notas="Original em R$ milhoes; dividas dentro do centil de BENS")
json.dump(bens_years, open("out/_bens_years.json", "w"), ensure_ascii=False, indent=1)

# ---------- IBGE SIDRA 7438 (thresholds, current prices of each year) ----------
sid = json.load(open(RAW + "sidra7438.json"))
for r in sid[1:]:
    v, cls = r["V"], r["D4N"]
    if cls == "Total" or v in ("...", "-", "X", ".."): continue
    p = float(cls[1:])
    add(dataset_id="IBGE_SIDRA_7438", nivel_fonte="2", orgao="IBGE",
        documento="PNAD Continua anual - Tabela 7438, var. 10769 (limites superiores, precos medios do ano)",
        url="https://apisidra.ibge.gov.br/values/t/7438/n1/all/n3/all/v/10769/p/all/c1019/all",
        localizacao=f"t7438 v10769 c1019={cls} {r['D1N']} {r['D3N']}", ano_ref=r["D3N"], pais="BRA",
        recorte_geo=r["D1N"], unidade_analise="pessoa", populacao_coberta="Populacao residente (inclui sem rendimento)",
        variavel_ordenacao="rendimento_domiciliar_per_capita", variavel="rendimento_domiciliar_per_capita",
        estatistica="limite_superior", percentil_inf=0, percentil_sup=p, faixa_idade="total", sexo="total",
        valor=v, moeda="BRL", base_preco=f"precos_medios_{r['D3N']}", periodicidade="mensal")

# ---------- Census P60-289 table 6 (1967-2025, USD 2025) ----------
wb = openpyxl.load_workbook(RAW + "census_t6.xlsx", read_only=True, data_only=True)
pcts = [10,20,30,40,50,60,70,80,90,95]
for i, r in enumerate(wb.active.iter_rows(values_only=True)):
    y = str(r[0]).strip() if r[0] is not None else ""
    m = re.match(r"^(\d{4})(?:\s*\(?\d+\)?)?$", y)
    if not m or not isinstance(r[1], (int, float)): continue
    ano = m.group(1); dup = y != ano
    for k, p in enumerate(pcts):
        add(dataset_id="CENSUS_P60_289_T6", nivel_fonte="3", orgao="U.S. Census Bureau",
            documento="Income in the United States: 2025 (P60-289), Table 6",
            url="https://www2.census.gov/programs-surveys/demo/tables/p60/289/table6.xlsx",
            localizacao=f"table6!{colletter(k+1)}{i+1} (linha '{y}')", ano_ref=ano, pais="USA", recorte_geo="Estados Unidos",
            unidade_analise="domicilio", populacao_coberta="Domicilios (CPS ASEC)", variavel_ordenacao="household_money_income",
            variavel="household_money_income", estatistica="limite_superior", percentil_inf=0, percentil_sup=p,
            faixa_idade="total", sexo="total", outro_recorte=("serie_com_nota_quebra" if dup else "NA"),
            valor=r[k+1], moeda="USD", base_preco="constante_2025_C-CPI-U", periodicidade="anual",
            notas=("Linha com nota de rodape (quebra de serie); ver nota no arquivo" if dup else None))

# ---------- World Bank PIP percentiles (BRA, USA; 2021 PPP) ----------
with open(RAW + "pip_world_100bin.csv", newline="") as f:
    rd = csv.DictReader(f); pipcols = rd.fieldnames
    for r in rd:
        if r["country_code"] not in ("BRA", "USA") or not r.get("quantile"): continue  # P100 has no upper bound
        add(dataset_id="WB_PIP_PERCENTILES_2021PPP", nivel_fonte="4", orgao="World Bank (PIP)",
            documento="PIP Percentiles vintage 20260922 (world_100bin.csv)",
            url="https://datacatalogfiles.worldbank.org/ddh-published/0063646/DR0090357/world_100bin.csv",
            localizacao=f"country_code={r['country_code']} year={r['year']} percentile={r.get('percentile','')}",
            ano_ref=r["year"], pais=r["country_code"], recorte_geo=r.get("reporting_level"), unidade_analise="pessoa",
            populacao_coberta="Populacao (pesquisa domiciliar harmonizada)", variavel_ordenacao=f"welfare_{r.get('welfare_type')}",
            variavel="welfare_per_capita_dia", estatistica="limite_superior",
            percentil_inf=int(float(r.get("percentile", 0))) - 1, percentil_sup=int(float(r.get("percentile", 0))),
            valor=r.get("quantile"), moeda="USD_PPP2021", base_preco="PPP_2021", periodicidade="diario",
            notas=f"avg_welfare={r.get('avg_welfare')}; welfare_share={r.get('welfare_share')}; pop_share={r.get('pop_share')}")
json.dump(pipcols, open("out/_pipcols.json", "w"))

# ---------- BCB SGS 433: IPCA annual (compounded from monthly) ----------
ip = json.load(open(RAW + "bcb_ipca.json")); acc = {}
for r in ip:
    y = r["data"][-4:]; acc.setdefault(y, []).append(float(r["valor"]))
for y, vs in acc.items():
    if len(vs) != 12: continue
    tot = 1
    for v in vs: tot *= 1 + v / 100
    add(dataset_id="BCB_SGS_433_IPCA", nivel_fonte="2", orgao="IBGE (via Banco Central SGS 433)",
        documento="IPCA variacao mensal, acumulado em 12 meses jan-dez",
        url="https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json", localizacao=f"SGS 433, {y}",
        ano_ref=y, pais="BRA", recorte_geo="Brasil", unidade_analise="indice_precos", variavel="ipca_variacao_anual",
        estatistica="taxa_pct", valor=round((tot - 1) * 100, 2), moeda="PCT", periodicidade="anual",
        notas="Calculado aqui por composicao das 12 variacoes mensais")

with open(OUT, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=COLS); w.writeheader(); w.writerows(rows)
print(len(rows), "rows")

# Fase 2 — Motor de cálculo (`api/app/engine/`)

**Objetivo:** funções puras que posicionam um valor numa distribuição e um registro de camadas que transforma o perfil do usuário em resultados por universo.

**Especificação:** `PROMPT_CLAUDE_CODE.md` seções 3, 5 e 9.1–9.2; decisões em `docs/PLANO.md` seção 6.

**Stack:** Python 3.12, uv, pydantic v2 (só nos tipos de entrada do perfil), pyarrow (só no carregador), pytest, hypothesis, pytest-cov, ruff, mypy strict.

## Restrições globais

- `api/app/engine/` não faz I/O, não lê relógio, não importa pyarrow/pandas/fastapi. Recebe dados já carregados.
- Só limiares (`estatistica = limite_superior`) posicionam. Linhas RFB `centil_rfb_100/110/120` nunca entram como limiar.
- Nunca extrapolar acima do último limiar nem abaixo do primeiro quando não há âncora em zero.
- Sem distribuição conjunta → `disponivel=False` com `motivo`. Nunca multiplicar marginais.
- Todo resultado carrega universo, unidade, moeda, ano e a fonte (`dataset_id, ano_ref, fonte, url, localizacao`).
- Camada que levanta exceção vira `disponivel=False`; não derruba as outras.
- Cobertura de `api/app/engine/` ≥ 95% (linhas e ramos). Teste antes da implementação.
- Textos e mensagens em português.

## Estrutura

```
api/
  pyproject.toml
  app/
    engine/
      tipos.py        # Fonte, Distribuicao, Resultado, Perfil, Filtros, ResultadoCamada
      percentil.py    # percentil(), inverso()
      conversoes.py   # deflacionar, converter_moeda, renda_per_capita, renda_diaria_ppp
      dados.py        # protocolo Dados (o que as camadas pedem; implementado em services)
      registro.py     # Camada, registrar(), camadas(), calcular_todas()
      camadas/        # um módulo por camada; registrar = adicionar arquivo
    services/
      release.py      # carrega data/release/<ACTIVE> em memória e implementa Dados
  tests/
```

## Tipos (`engine/tipos.py`, dataclasses congeladas)

```python
@dataclass(frozen=True)
class Fonte:
    dataset_id: str; ano_ref: int; fonte: str; url: str; localizacao: str

@dataclass(frozen=True)
class Distribuicao:
    fonte: Fonte
    universo: str                 # ex. "entre residentes no Brasil"
    unidade: str                  # ex. "R$/mês por pessoa"
    moeda: str; base_preco: str
    limiares: tuple[tuple[float, float], ...]   # (percentil, valor), percentil estritamente crescente, valor não decrescente
    ancora_zero: float | None = 0.0             # percentil atribuído ao valor 0; None = sem âncora (patrimônio líquido)
    recorte_geo: str = "Brasil"; faixa_idade: str = "total"; sexo: str = "total"

@dataclass(frozen=True)
class Resultado:
    disponivel: bool
    percentil: float | None = None              # None quando cauda aberta ou indisponível
    faixa: tuple[float, float] | None = None    # (min, max) de percentis compatíveis com o valor
    cauda_aberta: bool = False                  # acima do último limiar
    cauda_inferior: bool = False                # abaixo do primeiro limiar sem âncora
    rotulo: str | None = None                   # "acima de P99,99", "abaixo de P5", "entre P5 e P84"
    motivo: str | None = None                   # obrigatório quando disponivel=False
    avisos: tuple[str, ...] = ()
```

## `percentil(valor: float, d: Distribuicao) -> Resultado`

Seja `(p1,v1)…(pn,vn)`.

1. `valor` não finito → `ValueError`.
2. `valor > vn` → `cauda_aberta=True`, `percentil=None`, `faixa=(pn, 100.0)`, `rotulo="acima de P<pn>"`.
3. `valor` igual a um ou mais limiares (platô `vi = … = vj = valor`): `percentil = pj` (o maior), `faixa = (p_anterior_ao_platô ou âncora, pj)`; se `i < j`, aviso de empate. Com `i = j` a faixa é `(pi, pi)`, exceto quando o valor é 0 no primeiro limiar com âncora `a < p1`: `faixa = (âncora, p1)`, `rotulo = "entre P<a> e P<p1>"` e o mesmo aviso de empate (renda zero).
4. `v_k < valor < v_{k+1}`: interpola o percentil entre `p_k` e `p_{k+1}` em `log(valor)` quando `v_k > 0`; linear em valor quando `v_k ≤ 0`. `faixa = (percentil, percentil)`.
5. `valor < v1`:
   - com `ancora_zero = a` e `0 ≤ valor`: linear de `(0, a)` a `(v1, p1)`; se `v1 == 0` cai no caso 3.
   - com âncora e `valor < 0`: `ValueError` (renda negativa não existe; a API valida antes).
   - sem âncora: `cauda_inferior=True`, `percentil=None`, `faixa=(0.0, p1)`, `rotulo="abaixo de P<p1>"`.
6. O percentil devolvido está sempre em `[0, 100]`, e `percentil` é não decrescente em `valor`.

Formatação de `P<p>`: sem zeros à direita, vírgula decimal (`P99,99`, `P50`).

## `inverso(p: float, d: Distribuicao) -> float | None`

Valor do limiar no percentil `p`, pela mesma interpolação. `None` se `p > pn`, ou `p < p1` sem âncora. Dentro de um platô devolve o valor do platô. `p` fora de `[0, 100]` → `ValueError`.

## Conversões (`engine/conversoes.py`)

```python
def deflacionar(valor: float, indice_origem: float, indice_destino: float) -> float   # valor * destino / origem; índices > 0
def converter_moeda(valor: float, taxa: float) -> float                                # valor / taxa (taxa = unidades de origem por 1 de destino); taxa > 0
def renda_per_capita(renda_familiar: float, pessoas: int) -> float                     # pessoas >= 1
def renda_diaria_ppp(renda_mensal_pc_brl_2021: float, ppc_2021: float) -> float        # * 12 / 365 / ppc
```

## Dados (`engine/dados.py`) — protocolo implementado por `services/release.py`

```python
class Dados(Protocol):
    def distribuicao(self, dataset_id: str, *, ano: int | None = None, recorte_geo: str = "Brasil",
                     pais: str | None = None, variavel: str | None = None,
                     faixa_idade: str = "total", sexo: str = "total") -> Distribuicao | None   # ano None = mais recente
    def anos(self, dataset_id: str, *, recorte_geo: str = "Brasil", pais: str | None = None) -> tuple[int, ...]
    def indice_ipca_anual(self, ano: int) -> float | None      # índice médio do ano; None se incompleto/ausente
    def indice_ipca_mensal(self, ano: int, mes: int) -> float | None
    def ipca_mais_recente(self) -> tuple[int, int, float]       # (ano, mes, índice)
    def ppc(self, pais: str, ano: int) -> float | None
    def cambio_anual(self, ano: int) -> float | None
    def contagem(self, dataset_id: str, ano: int, outro_recorte: str) -> float | None  # ex. centil_0_bens_zerados
    def celula_disponivel(self, tabela: str, **chave: str) -> tuple[bool, str | None]  # pnadc_celulas / scf_celulas
    def benchmark(self, **chave: str) -> ...                                           # médias de referência
    def uf(self, sigla: str) -> tuple[str, str] | None          # (codigo, nome)
```

O carregador monta `Distribuicao.limiares` só com `limite_superior`, excluindo `centil_rfb_100/110/120`, ordenando por `percentil_sup`; define `ancora_zero=None` para patrimônio líquido do SCF e `0.0` para os demais; `universo`/`unidade` vêm de uma tabela fixa por `dataset_id` em `services/release.py`.

## Perfil, filtros e camadas

```python
class Perfil(BaseModel):
    renda_pessoal_mensal: float | None      # R$ correntes de hoje, >= 0
    renda_familiar_mensal: float | None     # >= 0
    pessoas_na_familia: int | None          # >= 1
    idade: int | None                       # 0..120
    sexo: Literal["masculino", "feminino"] | None
    uf: str | None                          # sigla
    escolaridade: str | None
    bens: float | None                      # bens e direitos brutos, >= 0
    dividas: float | None                   # >= 0

class Filtros(BaseModel):
    ano: int | None = None                                  # None = mais recente da camada
    conceito_ir: str = "RB4"                                # RTB, RB1..RB10
    conversao_eua: Literal["ppc", "cambio"] = "ppc"
    data_referencia: tuple[int, int] | None = None          # (ano, mês) dos valores do perfil; None = IPCA mais recente

@dataclass(frozen=True)
class ResultadoCamada:
    camada: str; titulo: str; universo: str; unidade: str
    resultados: tuple[ItemResultado, ...]   # ItemResultado: rotulo, valor_usado, resultado: Resultado, fonte: Fonte | None, ano, moeda, base_preco, conversoes: tuple[str, ...]
    disponivel: bool; motivo: str | None; avisos: tuple[str, ...]

@dataclass(frozen=True)
class Camada:
    id: str; titulo: str; universo: str; unidade: str
    entradas: tuple[str, ...]               # campos do Perfil exigidos
    datasets: tuple[str, ...]
    calcular: Callable[[Perfil, Filtros, Dados], ResultadoCamada]
```

`calcular_todas(perfil, filtros, dados) -> tuple[ResultadoCamada, ...]`: para cada camada registrada, se faltar entrada exigida devolve `disponivel=False, motivo="preencha <campo> para ver isto"`; exceção em `calcular` vira `disponivel=False, motivo="erro interno na camada"` (sem vazar valores do usuário).

### Camadas iniciais

| id | Datasets | Regra de cálculo |
|---|---|---|
| `br_populacao_pc` | `IBGE_SIDRA_7438` (Brasil e UF do perfil) | renda familiar ÷ pessoas; deflaciona da data de referência para a média do ano da distribuição (IPCA mensal → média anual); um item Brasil e um item UF |
| `br_populacao_pessoal` | `IBGE_PNADC_2025_PESSOAL` total/total | renda pessoal mensal deflacionada para a média de 2025; Brasil e UF |
| `br_condicional` | `IBGE_PNADC_2025_RDPC` e `_PESSOAL` por faixa etária × sexo × UF | exige idade, sexo, UF; mapeia idade → faixa; se `celula_disponivel` for falso ou a distribuição não existir → indisponível com o motivo da célula |
| `br_irpf` | `RFB_CENTIS_AC2024_<conceito>` e `RFB_CENTIS_AC2024_RB4_UF` | renda pessoal mensal × 12, deflacionada para a média de 2024; UF só existe para RB4: outro conceito → item UF indisponível com motivo |
| `br_patrimonio_fiscal` | `RFB_BENS_CENTIS_T3` 2021 | bens brutos deflacionados para dez/2021; item 1: percentil entre declarantes com bens > 0; item 2: entre todos os declarantes, `p_total = (n0 + p/100 · n_pos) / (n0 + n_pos) · 100`, com `n0` = contagem do centil 0 e `n_pos` = soma das contagens dos centis 1–100; bens = 0 → item 1 indisponível, item 2 com faixa `(0, n0/(n0+n_pos)·100)`; aviso fixo "dado de 2021, valor fiscal declarado" |
| `eua_renda` | `CENSUS_P60_289_T6` | renda familiar anual em R$ → deflaciona para a média do ano do fator → converte por PPC consumo privado (padrão) ou PTAX média anual → US$; o modo e os fatores usados vão em `conversoes` |
| `eua_patrimonio` | `FED_SCF_2025_MICRO_NW` (geral e por idade) | patrimônio líquido = bens − dívidas (pode ser negativo; dívidas ausentes = 0 com aviso), convertido como acima; dívida aparece como item separado sem percentil |
| `mundo_bem_estar` | `mundo_cdf` (tabela auxiliar exposta como `Distribuicao`) + `WB_PIP_PERCENTILES_2021PPP` BRA e USA | renda per capita mensal → BRL 2021 (IPCA) → `renda_diaria_ppp` com PPC 2021; itens: mundo, curva nacional do Brasil, curva nacional dos EUA |
| `benchmarks` | `benchmarks_irpf`, SPE | médias por idade e sexo; cada item é referência (`Resultado` sem percentil, rótulo "referência"), nunca percentil |

Idade → faixa: PNADC `0-17, 18-24, 25-34, 35-44, 45-54, 55-64, 65+` (pessoal: `14-17` no lugar de `0-17`; menor de 14 → indisponível); SCF `<35, 35-44, 45-54, 55-64, 65-74, 75+`; Grandes Números conforme os rótulos da tabela.

## Testes obrigatórios

- **Ouro (9.1), exatos**, contra o release real carregado por `services/release.py`: os 13 casos — `percentil(valor, dist).percentil == P` e `inverso(P, dist) == valor`.
- **Bordas:** acima do máximo → `cauda_aberta=True`, `percentil is None`; combinação sem distribuição conjunta → `disponivel=False`; platô (RB9 com renda 0); patrimônio líquido negativo; UF inexistente; perfil vazio (todas as camadas indisponíveis com motivo, nenhuma exceção).
- **Propriedade (hypothesis):** monotonicidade; `inverso(percentil(x)) ≈ x` fora de platôs e caudas; percentil em `[0, 100]`; deflação de ida e volta preserva o valor.

## Tarefas

| # | Tarefa | Entregável |
|---|---|---|
| 1 | Projeto `api/`, `tipos`, `percentil`, `inverso`, `conversoes` + testes de unidade e de propriedade | `pytest` verde, cobertura do `engine/` ≥ 95% |
| 2 | `dados.py` e `services/release.py` + testes-ouro contra o release real | 13/13 exatos |
| 3 | `registro.py` e as 9 camadas | testes por camada + perfil completo e perfil vazio |
| 4 | Revisão em contexto novo e CI (job `api`) | veredito |

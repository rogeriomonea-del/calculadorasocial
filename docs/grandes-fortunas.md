# Grandes fortunas

Comparação direta do usuário com a lista de bilionários da Forbes. Não é uma distribuição: não há percentil
nem posição do usuário na lista.

## Fontes e datas

- **Forbes, "World's Billionaires 2026"** (`FORBES_BILIONARIOS_2026`): lista anual obtida da API pública do
  site (`https://www.forbes.com/forbesapi/person/billionaires/2026/position/true.json`, paginada), acessada em
  2026-12-03. Data de corte do patrimônio: **2026-03-10**. Bruto em `data/raw/forbes_bilionarios_2026.json`,
  registrado no `manifest.json` (sha256, url, data de acesso). Fonte `forbes_bilionarios` gera
  `bilionarios.parquet` (patrimônio em US$, não em milhões).
- **Câmbio**: o mesmo que o release já usa para dólares, a PTAX média anual (BCB SGS 3694), pela mesma função
  da camada `eua_patrimonio` no modo câmbio. A série não tem 2026, então vale o ano mais próximo: 2025
  (R$ 5,5855 por US$). Os valores do perfil são tratados como R$ de hoje, sem deflação.
- **Faixas do IRPF** (`GET /api/v1/irpf/faixas-topo`): ver a fonte `rfb_gn_faixas`.

## O que entrou

- `GET /api/v1/grandes-fortunas`: mundo (3.428 pessoas, US$ 20.050,3 bi, corte mínimo, 10 maiores) e Brasil
  (70 pessoas, US$ 264,8 bi, todos os brasileiros da lista), com data de corte, fonte e avisos. Com cache/ETag.
- `POST /api/v1/grandes-fortunas/comparacao`: corpo `{perfil}` (o mesmo `Perfil` do `/posicao`). Itens:
  patrimônio líquido (bens menos dívidas) contra o último e o primeiro brasileiro e o primeiro do mundo;
  anos de renda pessoal (mensal x 12, sem gastar e sem rendimento) para US$ 1 bilhão e para o primeiro
  brasileiro; distância até o corte mínimo da lista. Item sem o dado necessário volta `disponivel: false`
  com `motivo`. Sem cache e sem nada do perfil em log.

## Limitações

- O patrimônio é **estimado** pela revista, não declarado; vale na data de corte, não hoje.
- A lista só inclui quem a Forbes identificou acima de US$ 1 bilhão. Quem não está nela pode ter patrimônio
  igual ou maior; o corte mínimo da lista é US$ 1 bilhão, e muitos empatam nele (o "último brasileiro" é um
  deles, pela ordem da lista).
- A nacionalidade é a da revista (`countryOfCitizenship`), não a residência.
- Universos não comparáveis por percentil: a lista (poucos milhares de pessoas no mundo) não é amostra de
  nenhuma distribuição do projeto, então só há razões diretas entre valores.
- Conversão BRL/US$ pela média anual de 2025, não pela taxa de 2026-03-10; a diferença muda as razões na
  mesma proporção.
- As faixas do IRPF em R$/ano vêm de salário mínimo mensal x 12 x limite em salários mínimos: conversão
  inferida, porque a planilha da Receita não diz que o salário mínimo é o mensal.

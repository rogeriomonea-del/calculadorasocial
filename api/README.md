# API da calculadora social (`api/`)

Motor de cálculo (`app/engine`) exposto em `/api/v1` com FastAPI. O release de dados é carregado uma vez
no startup; nenhuma rota lê disco. Plano: `docs/planos/fase-3.md`.

## Rodar

```sh
cd api
uv sync
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

**Rode o uvicorn sempre com `--no-access-log`.** O log de acesso do uvicorn inclui a query string; a API
tem o próprio (ver abaixo). Documentação interativa em `/docs`; o schema em `/openapi.json`.

Sem release válido a API sobe mesmo assim e responde `503 release_indisponivel` em todas as rotas, até um
novo deploy.

## Variáveis de ambiente

| Variável | Padrão | Efeito |
|---|---|---|
| `CALC_RELEASE_DIR` | `data/release/<ACTIVE>` | diretório do release a carregar |
| `CALC_CORS_ORIGINS` | `https://calculadorasocial.celest-ia.com,http://localhost:3000` | origens aceitas pelo CORS, separadas por vírgula |
| `CALC_RATE_LIMIT` | `120` | requisições por minuto por IP (janela deslizante, em memória, por processo); `0` desliga |
| `CALC_TRUST_PROXY` | desligado | com `1`, o IP do cliente é o último salto de `X-Forwarded-For` (o que o proxy acrescentou); só ligue atrás de um proxy que sempre o escreva |

**Em produção** a API roda atrás do proxy com `CALC_TRUST_PROXY=1`, e a porta da API não é publicada fora
da rede do proxy: só ele fala com o uvicorn. Sem isso, quem alcançasse a porta direto mandaria o
`X-Forwarded-For` que quisesse e escolheria o próprio IP no rate limit. As linhas de `X-Forwarded-For` são
juntadas, em ordem, antes de tomar o último salto: o cliente pode mandar as dele, e vale a que o proxy
acrescentou no fim.

O rate limit fica em memória: com mais de um worker, cada um conta separado. `/api/v1/saude` fica fora
dele. Excedido, a resposta é `429 limite_de_requisicoes` com `Retry-After` em segundos.

## Rotas (`/api/v1`)

| Método | Rota | O que faz |
|---|---|---|
| POST | `/posicao` | posição do perfil em todas as camadas; camada sem dados volta `disponivel=false` com motivo |
| GET | `/distribuicoes/{camada}` | séries (percentil, valor) da camada, subamostradas (`pontos`) |
| POST | `/distribuicoes/{camada}` | o mesmo, com os parâmetros no corpo: para o recorte (UF, sexo, faixa etária) que vem do perfil |
| GET | `/referencias/{camada}` | médias e medianas publicadas por faixa etária (nunca percentis) |
| POST | `/referencias/{camada}` | o mesmo, com UF e sexo no corpo (quando vêm do perfil) |
| GET | `/concentracao/{camada}` | Lorenz, top 1%, top 10%, metade inferior e Gini (fontes com somas por faixa) |
| GET | `/mapa/{camada}` | uma métrica (`p50`, `media_bin_p50`…) em cada UF ou país |
| POST | `/mapa/{camada}` | posição do perfil em cada UF (ou faixa em cada país) |
| GET | `/serie/{camada}` | o limiar de um percentil ano a ano, nominal e a preços do último ano |
| POST | `/serie/{camada}` | posição do perfil em cada ano da camada |
| GET | `/metadados/fontes` | catálogo de fontes por `dataset_id` |
| GET | `/metadados/release` | versão, data de geração, tabelas e contagens |
| GET | `/metadados/camadas` | camadas registradas, entradas exigidas, anos e filtros aplicáveis |
| GET | `/saude` | `status`, versão do release, camadas e hora da carga; 503 sem release |

Valores do perfil só trafegam no corpo de POST: nunca na query, no log ou em mensagem de erro.

- **Recorte direto.** `filtros.recorte = {faixa_etaria, sexo}` pede a posição numa faixa etária ou num sexo
  diferentes dos do perfil: em `br_condicional` (células da PNADC, com `sexo: "total"` para ambos os sexos,
  que é uma célula publicada) e, só a faixa, em `eua_patrimonio` (SCF). Faixa que a fonte não tem deixa o
  item indisponível com o motivo da célula; nunca se combinam marginais.

- **Rastreabilidade.** Todo valor traz a `fonte` (dataset, ano, órgão, URL, localização). `/serie` traz
  também `fontes_auxiliares`: as fontes das conversões usadas (IPCA, PPC ou PTAX e, com o aviso da
  conferência, a SIDRA 7526), que também estão em `/metadados/fontes`.

- **Cache.** Os GET de dados levam `ETag` forte e `Cache-Control: public, max-age=3600`;
  `If-None-Match` responde 304. POST e `/saude` levam `no-store`.
- **Erros.** Todo 4xx e 5xx tem a forma `{codigo, mensagem, detalhe, camada}`.
  - `422 entrada_invalida`: o pedido viola o schema publicado. `detalhe` é `{erros: [{campo, mensagem}]}`;
    nenhuma mensagem repete o valor enviado, e uma chave desconhecida vem como `campo desconhecido` no
    caminho do objeto em que veio (`perfil`, `query`, `corpo`), sem o nome enviado. `NaN` e `Infinity`
    dão `deve ser um número finito`; o ano de `data_referencia` vai de 1980 ao ano corrente do release.
  - `422 entrada_incompativel`: o pedido é válido no schema, mas não na camada pedida (ex.: `uf` em
    `eua_renda`, ou falta uma entrada que a camada exige). `camada` vem preenchida.
  - `404`: camada inexistente ou sem dados; também ano sem dados em `POST /mapa` (como no GET) e
    faixa etária, sexo ou UF sem nenhuma série na camada em `/distribuicoes` (`recorte_inexistente`).
  - `413 corpo_grande`: corpo acima de 16 KiB (pelo `Content-Length` e pelo que é lido, em chunked).
  - `429`: limite de requisições.
  - `500 erro_interno`: exceção não tratada. Ela é contida dentro do log e do CORS (a resposta leva
    `X-Request-ID` e os cabeçalhos de CORS) e não chega ao servidor; o log registra só o tipo da exceção e
    a rota-modelo, nunca a mensagem nem o traceback.
  - `503`: release não carregado.

## Log de acesso

Uma linha JSON por requisição no logger `app.acesso`, no stdout. Ela traz `metodo`, `rota` (o modelo, ex.
`/api/v1/mapa/{camada}`; `null` fora das rotas da API), `status`, `duracao_ms` e `id_requisicao`. O mesmo id
volta no cabeçalho `X-Request-ID`. O log nunca tem query string nem corpo.

## Verificações

```sh
uv run pytest -q --cov=app/engine --cov-branch --cov-fail-under=95   # inclui o contrato
uv run ruff check . && uv run ruff format --check . && uv run mypy app
uv run python scripts/exportar_openapi.py --verificar   # openapi.json em dia (sem --verificar, reescreve)
uv run python scripts/medir_latencia.py                 # uvicorn local, 2000 POST /posicao; p95 < 50 ms
```

`api/openapi.json` é o schema servido com o release ativo: o teto de `ano` é o ano corrente do release.
Mudou rota, schema ou release, rode `scripts/exportar_openapi.py`. Uma mudança no formato de resposta
também exige subir `version` em `create_app`, porque a versão entra no ETag.

O contrato roda o schemathesis com todas as checagens. Em `pytest`, ele está em `tests/test_contrato.py`,
sobre a app em processo. Pela CLI, contra um uvicorn local:

```sh
CALC_RATE_LIMIT=0 uv run uvicorn app.main:app --port 8765 --no-access-log &
SCHEMATHESIS_HOOKS=tests.hooks_contrato uv run schemathesis run http://127.0.0.1:8765/openapi.json \
  --checks all --exclude-checks positive_data_acceptance
```

`positive_data_acceptance` é trocada por `dados_validos_aceitos` (`tests/hooks_contrato.py`). A troca
tolera um único caso, o 422 `entrada_incompativel`, porque essas regras dependem do valor de `{camada}` e o
OpenAPI não consegue exprimi-las.

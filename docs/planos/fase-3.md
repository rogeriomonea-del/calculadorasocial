# Fase 3 — API (`api/`)

**Objetivo:** expor o motor em `/api/v1` com respostas tipadas, erros em formato único, e nunca devolver número errado sem avisar nem travar a interface.

**Especificação:** `PROMPT_CLAUDE_CODE.md` seções 3 e 6; motor em `docs/planos/fase-2.md`.

**Stack:** FastAPI, Pydantic v2, uvicorn, pytest, httpx (TestClient), schemathesis.

## Restrições globais

- O release é carregado uma vez no startup (`app.services.release.Release`) e fica em `app.state`. Nenhuma rota lê disco.
- **Privacidade:** valores do perfil só trafegam em corpo de POST. Nunca em query string, nunca em log, nunca em mensagem de erro, nunca persistidos. Por isso as variantes "do usuário" de `/mapa` e `/serie` são POST; os GET devolvem só dados públicos e são cacheáveis.
- Todo número na resposta leva `fonte: {dataset_id, ano_ref, fonte, url, localizacao}`, além de universo, unidade, moeda e base de preço.
- Erro em formato único: `{"codigo": str, "mensagem": str (português), "detalhe": objeto | null, "camada": str | null}` para 4xx e 5xx, inclusive validação (422) e rota inexistente (404).
- Uma camada que falha volta `disponivel=false` com motivo dentro de um 200; não derruba as outras.
- Rotas síncronas (`def`), sem I/O bloqueante; `/posicao` com p95 < 150 ms.
- GET cacheável: `ETag` forte derivado da versão do release + rota + parâmetros normalizados; `If-None-Match` → 304; `Cache-Control: public, max-age=3600`. POST: `Cache-Control: no-store`.
- Teste antes da implementação. Cobertura do `engine/` continua ≥ 95%.

## Estrutura

```
api/app/
  main.py            # create_app(release: Release | None = None) -> FastAPI ; app = create_app()
  config.py          # Config: CALC_RELEASE_DIR, CALC_CORS_ORIGINS (lista), CALC_RATE_LIMIT (req/min, 0 = desligado), CALC_TRUST_PROXY
  erros.py           # ErroAPI(codigo, mensagem, status, detalhe, camada) + handlers
  schemas/           # modelos Pydantic de entrada e saída (um arquivo por rota)
  routers/           # posicao, distribuicoes, concentracao, mapa, serie, metadados, saude
  services/          # release.py (existente), curvas.py, concentracao.py, mapas.py, series.py, cache.py
  middleware.py      # rate limit, ETag, log de acesso sem query/corpo
api/openapi.json     # exportado; teste falha se estiver desatualizado
api/scripts/exportar_openapi.py, medir_latencia.py
```

## Rotas (`/api/v1`)

| Método | Rota | Entrada | Saída |
|---|---|---|---|
| POST | `/posicao` | `{perfil: Perfil, filtros: Filtros}` | `{release, camadas: [ResultadoCamada]}` — sempre todas as camadas registradas |
| GET | `/distribuicoes/{camada}` | `ano, uf, sexo, faixa_etaria, conceito, pais, pontos` (máx. de pontos, padrão 200) | `{camada, series: [{rotulo, universo, unidade, moeda, base_preco, ano, fonte, pontos: [{percentil, valor}], ultimo_percentil, anos_disponiveis}]}` |
| GET | `/concentracao/{camada}` | `ano, conceito` | `{disponivel, motivo, lorenz: [{pop_acum, renda_acum}], participacoes: {top_1, top_10, metade_inferior}, gini_aproximado, fonte}`; só camadas cuja fonte publica somas por faixa (RFB centis e bens); demais `disponivel=false` com motivo |
| GET | `/mapa/{camada}` | `metrica` (ex. `p50`, `p90`), `ano, conceito` | `{nivel: "uf" | "pais", unidade, ano, itens: [{codigo, nome, valor, disponivel, motivo}], fonte}` |
| POST | `/mapa/{camada}` | `{perfil, filtros}` | percentil do usuário em cada UF (ou a posição nacional em cada país para `mundo_bem_estar`), cada item com `Resultado` |
| POST | `/serie/{camada}` | `{perfil, filtros}` | percentil do usuário em cada ano disponível da camada, com o valor deflacionado para cada ano; `avisos` |
| GET | `/serie/{camada}` | `metrica, uf, conceito` | o limiar (ex. P50) ano a ano, nominal e a preços do último ano |
| GET | `/metadados/fontes` | — | catálogo: por `dataset_id`, órgão, documento, url, anos, universo, unidade, data do download, sha256 |
| GET | `/metadados/release` | — | versão, `gerado_em`, tabelas, contagem por `dataset_id` |
| GET | `/metadados/camadas` | — | camadas registradas: id, título, universo, unidade, entradas exigidas, datasets, anos e filtros aplicáveis |
| GET | `/saude` | — | `{status: "ok", release, camadas, carregado_em}`; 503 no formato de erro se o release não carregou |

Notas:

- `/distribuicoes`: subamostragem preserva o primeiro e o último ponto e os percentis 50, 90, 99; nunca inclui as linhas-máximo da RFB. Camada ou combinação inexistente → 404 no formato de erro com `camada`.
- `/serie` POST para `br_populacao_pc`: além do resultado por ano (2012–2025, SIDRA 7438 nominal de cada ano com a renda do usuário deflacionada pelo IPCA), compara o limiar P50 de cada ano levado a preços de 2025 pelo IPCA com a SIDRA 7526 (deflacionada pelo IBGE); se a diferença relativa passar de 2% em algum ano do recorte, entra um aviso nomeando os anos e a diferença máxima.
- `/mapa` POST em `br_populacao_pc`: 27 UFs via SIDRA; em `br_irpf`: 27 UFs via RB4 por UF (outro conceito → 422 com mensagem); em `mundo_bem_estar`: por país, a faixa `media_bin_p10…p99` de `mundo_paises` em que a renda diária cai (rotulado como faixa, não percentil exato).
- Percentil mundial: o deslocamento para o "meio do bin" (`percentil − 0,05`) foi revertido, porque a conferência no CSV bruto mostrou que `mundo_cdf` já guarda o quantil em p (ver `docs/verificacoes/mundo_1000bin.md`) e o deslocamento criava um viés de −0,05 p.p.; os limiares do mundo ficam em 0,1 … 99,9.

## Validação de entrada

`Perfil` e `Filtros` do motor, com limites: rendas `0 … 1e10`; `pessoas_na_familia` `1 … 30`; `idade` `0 … 120`; `bens` e `dividas` `0 … 1e13`; `uf` deve existir na tabela `ufs` (maiúsculas normalizadas); `conceito_ir` ∈ `RTB, RB1…RB10`; `ano` entre 1960 e o ano corrente do release; campos desconhecidos são rejeitados (`extra="forbid"`). Mensagens em português, sem ecoar o valor recebido.

## Operação

- Rate limit por IP: janela deslizante em memória, padrão 120 req/min; excedeu → 429 no formato de erro com `Retry-After`. IP do cliente: `X-Forwarded-For` só quando `CALC_TRUST_PROXY=1`.
- CORS: só as origens de `CALC_CORS_ORIGINS` (padrão: `https://calculadorasocial.celest-ia.com` e `http://localhost:3000`).
- Log de acesso próprio (uma linha JSON: método, rota-modelo, status, duração, id da requisição); o access log do uvicorn fica desligado. Sem query string, sem corpo.
- Cache LRU (`functools.lru_cache`, 512 entradas) nas funções de curva, concentração, mapa e série públicas, com a versão do release na chave.

## Portão 3

- `schemathesis run` contra o OpenAPI com todas as checagens, sobre a aplicação em processo: nenhuma falha (5xx, resposta fora do schema, content-type).
- `scripts/medir_latencia.py`: 2.000 requisições a `/posicao` com perfis variados, contra uvicorn local; relata p50, p95, p99. Critério local: p95 < 50 ms (folga para o VPS).

## Tarefas

| # | Tarefa |
|---|---|
| 1 | `create_app`, config, erros, `/saude`, `/metadados/*`, `/posicao`, validação |
| 2 | `/distribuicoes`, `/concentracao`, ETag e cache |
| 3 | `/mapa` (GET e POST), `/serie` (GET e POST) com a validação cruzada da 7526 |
| 4 | rate limit, CORS, log, `openapi.json`, schemathesis, medição de latência, CI |
| 5 | revisão em contexto novo |

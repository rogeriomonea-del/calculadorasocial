# Deploy (Coolify)

Stack `docker-compose.yml` na raiz, com dois serviços. O proxy do Coolify (Traefik) termina o TLS de
`calculadorasocial.celest-ia.com` e fala só com a **web**; a **api** não publica porta e só é alcançada pela
rede interna da stack.

```
navegador ──https──▶ Traefik (Coolify) ──▶ web:3000 ──/api/v1/*──▶ api:8000
```

O navegador só chama a própria origem. O middleware do Next (`web/middleware.ts`) reescreve `/api/v1/*`
para `API_URL`, lida **em tempo de execução** a cada requisição: a imagem da web não depende da URL da API e
o mesmo build serve qualquer ambiente.

## Subir

1. No Coolify: novo recurso → *Docker Compose* → este repositório, branch de produção, arquivo
   `docker-compose.yml`.
2. Em *Domains*, no serviço **web**: `https://calculadorasocial.celest-ia.com:3000` (a porta indica ao
   Traefik o `expose` do contêiner; não há porta publicada no host). Nada no serviço **api**.
3. Deploy. O Coolify constrói as duas imagens; a web só sobe depois que a API fica saudável.

Local, para conferir: `docker compose up -d --build`, e de dentro da rede
`docker compose exec web node -e 'fetch("http://api:8000/api/v1/saude").then(r=>console.log(r.status))'`.
Sem porta publicada, a web não é acessível pelo host; para olhar no navegador, publique a 3000 num
override local (nunca no `docker-compose.yml`).

## Variáveis

Nenhum secret. Os valores ficam no `docker-compose.yml`; mude lá (ou no Coolify) se precisar.

| Serviço | Variável | Valor | Efeito |
|---|---|---|---|
| api | `CALC_RELEASE_DIR` | `/srv/data/release` | diretório com `ACTIVE` e os releases; vem dentro da imagem |
| api | `CALC_TRUST_PROXY` | `1` | IP do cliente = último salto de `X-Forwarded-For` (o que o Traefik acrescentou), para o rate limit |
| api | `CALC_CORS_ORIGINS` | padrão do código | já inclui o domínio de produção; o navegador nem faz CORS (mesma origem) |
| api | `CALC_RATE_LIMIT` | padrão `120` | por minuto, por IP, **por worker** (contagem em memória) |
| api | `WEB_CONCURRENCY` | `2` (Dockerfile) | workers do uvicorn; o limite efetivo por IP é `CALC_RATE_LIMIT × workers` |
| web | `API_URL` | `http://api:8000` | destino do rewrite de `/api/v1/*`; lida em runtime |

O uvicorn roda com `--no-access-log` (fixo no `CMD` da imagem): o log de acesso dele grava a query string.
O único log de acesso é o da API, sem query e sem corpo.

`CALC_TRUST_PROXY=1` só é seguro porque a API não tem porta publicada. O Next repassa o `X-Forwarded-For`
que recebeu sem acrescentar o próprio salto (conferido), então o último salto é o que o Traefik escreveu. Se
houver outro proxy na frente do Traefik (Cloudflare com proxy ligado, por exemplo), o último salto passa a
ser o IP desse proxy e o rate limit vira um balde só: nesse caso, revise.

## Atualizar os dados

O release ativo vai **dentro da imagem da API** (`COPY data/release`), de root e sem escrita; o contêiner
roda com `read_only: true`. Não há volume a atualizar à mão.

1. Gere e valide o release novo em `data/` (`uv run calc-data validate --dir release/<versão>`), aponte
   `data/release/ACTIVE` para ele e regenere o que depende do release (ver `data/README.md` e `api/README.md`).
2. Commit e merge na branch de produção; o CI constrói as imagens (job `docker`).
3. No Coolify: *Redeploy* (ou deploy automático pelo push). A imagem da API é reconstruída com o release novo.
4. Faça o smoke abaixo e confira em `/api/v1/saude` que `release` é a versão nova.

Rollback: redeploy do commit anterior.

## Smoke (após cada deploy)

- [ ] `https://calculadorasocial.celest-ia.com/` responde 200 e a página carrega.
- [ ] `https://calculadorasocial.celest-ia.com/api/v1/saude` responde 200, `status: ok` e o `release` esperado.
- [ ] Um cálculo na página traz resultado em todas as camadas com dados (nenhuma "sem conexão").
- [ ] No Coolify, os dois serviços aparecem *healthy*.
- [ ] Os logs da API não têm linha de acesso do uvicorn (`"GET /... HTTP/1.1" 200`), só o JSON da API, sem
      query string.
- [ ] A API não responde de fora: nenhuma porta 8000 publicada no servidor.

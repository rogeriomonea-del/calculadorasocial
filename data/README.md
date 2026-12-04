# calc-data

Pipeline de dados da calculadora: baixa as fontes oficiais, extrai as tabelas para `staging/`,
valida e publica um release Parquet versionado em `release/<AAAA-MM-DD>/`.

## Instalação

Requer [uv](https://docs.astral.sh/uv/). Dentro de `data/`:

```sh
uv sync
```

## Comandos

```sh
uv run calc-data fetch [--fonte ID]... [--forcar]   # baixa para raw/ e grava raw/manifest.json
uv run calc-data extract [--fonte ID]...            # grava as tabelas das fontes em staging/
uv run calc-data validate [--dir CAMINHO]           # valida staging/ (ou um release); código 1 se falhar
uv run calc-data build [--data AAAA-MM-DD]          # valida e grava release/<data>/ e release/ACTIVE
```

A raiz de dados é `data/`; para usar outra, defina `CALC_DATA_DIR`.
Falhas de download ficam em `raw/falhas.json`; logs saem em stderr, um JSON por linha.

## Verificações

```sh
uv run pytest -q
uv run ruff check .
uv run mypy calc_data
```

O plano completo está em `docs/planos/fase-1.md`.

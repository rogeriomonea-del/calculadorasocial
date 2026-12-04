"""Gera lib/data/ufs.json a partir de data/release/<ACTIVE>/ufs.parquet.

O parquet não é legível no navegador; o JSON leva só o que o seletor de UF precisa (código,
sigla, nome, região) e a proveniência do release. Rode com o Python do projeto da API, que já
tem pyarrow:

    ../api/.venv/bin/python scripts/gen-ufs.py          # gera
    ../api/.venv/bin/python scripts/gen-ufs.py --check  # sai com 1 se o JSON estiver desatualizado

(`pnpm gen:ufs` e `pnpm gen:ufs:check` fazem o mesmo.)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pyarrow.parquet as pq

WEB = Path(__file__).resolve().parent.parent
RELEASES = WEB.parent / "data" / "release"
DESTINO = WEB / "lib" / "data" / "ufs.json"


def gerar() -> str:
    release = (RELEASES / "ACTIVE").read_text(encoding="utf-8").strip()
    linhas = pq.read_table(RELEASES / release / "ufs.parquet").to_pylist()
    if len(linhas) != 27:
        raise SystemExit(f"ufs.parquet do release {release} tem {len(linhas)} linhas; esperado 27")
    proveniencias = {(r["dataset_id"], r["ano_ref"], r["fonte"], r["url"]) for r in linhas}
    if len(proveniencias) != 1:
        raise SystemExit(f"ufs.parquet mistura proveniências: {sorted(proveniencias)}")
    dataset_id, ano_ref, fonte, url = proveniencias.pop()
    ufs = sorted(
        (
            {"codigo": r["codigo"], "sigla": r["sigla"], "nome": r["nome"], "regiao": r["regiao"]}
            for r in linhas
        ),
        key=lambda u: u["codigo"],
    )
    documento = {
        "_gerado_por": "web/scripts/gen-ufs.py — não edite à mão",
        "release": release,
        "dataset_id": dataset_id,
        "ano_ref": ano_ref,
        "fonte": fonte,
        "url": url,
        "ufs": ufs,
    }
    return json.dumps(documento, ensure_ascii=False, indent=2) + "\n"


def main() -> None:
    gerado = gerar()
    if "--check" in sys.argv:
        atual = DESTINO.read_text(encoding="utf-8") if DESTINO.exists() else ""
        if atual != gerado:
            print("lib/data/ufs.json está desatualizado em relação ao release ativo. Rode `pnpm gen:ufs`.")
            raise SystemExit(1)
        print("lib/data/ufs.json em dia com o release ativo.")
        return
    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_text(gerado, encoding="utf-8")
    print(f"Gerado {DESTINO}")


if __name__ == "__main__":
    main()

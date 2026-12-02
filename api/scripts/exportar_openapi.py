"""Exporta o OpenAPI da API para api/openapi.json, ou confere se o arquivo está em dia (--verificar).

Uso (em api/):
    uv run python scripts/exportar_openapi.py              # reescreve openapi.json
    uv run python scripts/exportar_openapi.py --verificar  # sai com 1 se estiver desatualizado
"""

import argparse
import json
import sys
from pathlib import Path

from app.config import Config
from app.main import create_app
from app.services.release import Release

PADRAO = Path(__file__).resolve().parents[1] / "openapi.json"


def gerar() -> str:
    """O OpenAPI que a API serve com o release de CALC_RELEASE_DIR (ou o ativo): o teto de `ano` vem dele."""
    release = Release(Config.do_ambiente().release_dir)
    return json.dumps(create_app(release).openapi(), ensure_ascii=False, indent=2) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--saida", type=Path, default=PADRAO, help="arquivo de destino (padrão: api/openapi.json)"
    )
    parser.add_argument("--verificar", action="store_true", help="só confere; não escreve")
    args = parser.parse_args(argv)
    texto = gerar()
    if args.verificar:
        atual = args.saida.read_text(encoding="utf-8") if args.saida.exists() else None
        if atual is None or json.loads(atual) != json.loads(texto):
            print(
                f"{args.saida} desatualizado; rode: uv run python scripts/exportar_openapi.py",
                file=sys.stderr,
            )
            return 1
        return 0
    args.saida.write_text(texto, encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())

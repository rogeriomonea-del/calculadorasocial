"""Configuração da API lida do ambiente (CALC_*)."""

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

ORIGENS_PADRAO = ("https://calculadorasocial.celest-ia.com", "http://localhost:3000")


@dataclass(frozen=True)
class Config:
    release_dir: Path | None = None  # None = diretório padrão do Release
    cors_origins: tuple[str, ...] = ORIGENS_PADRAO
    rate_limit: int = 120  # requisições por minuto por IP; 0 = desligado
    trust_proxy: bool = False  # usar X-Forwarded-For para o IP do cliente

    @classmethod
    def do_ambiente(cls, ambiente: Mapping[str, str] = os.environ) -> "Config":
        origens = ambiente.get("CALC_CORS_ORIGINS")
        return cls(
            release_dir=Path(d) if (d := ambiente.get("CALC_RELEASE_DIR")) else None,
            cors_origins=(
                tuple(o.strip() for o in origens.split(",") if o.strip()) if origens else ORIGENS_PADRAO
            ),
            rate_limit=int(ambiente.get("CALC_RATE_LIMIT", "120")),
            trust_proxy=ambiente.get("CALC_TRUST_PROXY") == "1",
        )

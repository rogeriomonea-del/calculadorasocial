"""Descoberta automática das fontes: todo módulo de `calc_data/sources/` que expõe `FONTE`."""

from __future__ import annotations

import importlib
import pkgutil

from calc_data.erros import RegistroInvalido
from calc_data.fonte import Fonte

PACOTE_FONTES = "calc_data.sources"


def descobrir(pacote: str = PACOTE_FONTES) -> dict[str, Fonte]:
    """Devolve {id: Fonte}; o id de cada fonte tem de ser o nome do seu módulo e único."""
    pac = importlib.import_module(pacote)
    achadas: list[tuple[str, Fonte]] = []
    for info in sorted(pkgutil.iter_modules(pac.__path__), key=lambda m: m.name):
        modulo = importlib.import_module(f"{pacote}.{info.name}")
        fonte = getattr(modulo, "FONTE", None)
        if isinstance(fonte, Fonte):
            achadas.append((info.name, fonte))
    fontes: dict[str, Fonte] = {}
    origem: dict[str, str] = {}
    for nome_modulo, fonte in achadas:
        if fonte.id in fontes:
            raise RegistroInvalido(
                f"id de fonte duplicado '{fonte.id}' nos módulos {origem[fonte.id]} e {nome_modulo}"
            )
        fontes[fonte.id] = fonte
        origem[fonte.id] = nome_modulo
    for nome_modulo, fonte in achadas:
        if fonte.id != nome_modulo:
            raise RegistroInvalido(
                f"fonte do módulo {nome_modulo} tem id '{fonte.id}'; o id deve ser o nome do módulo"
            )
    return fontes

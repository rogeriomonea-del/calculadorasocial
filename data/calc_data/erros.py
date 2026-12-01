"""Erros do pipeline."""


class LayoutInesperado(Exception):
    """O arquivo da fonte não tem o cabeçalho/layout esperado; nada é lido em silêncio."""


class FonteIndisponivel(Exception):
    """A fonte não pôde ser obtida."""


class RegistroInvalido(Exception):
    """Os módulos de `calc_data/sources/` não formam um registro válido de fontes."""

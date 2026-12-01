import sys
from pathlib import Path

import pytest

from calc_data import registry
from calc_data.erros import RegistroInvalido

MODULO = """
from calc_data.fonte import Fonte

def _extrair(raw, staging):
    return []

FONTE = Fonte(id={id!r}, arquivos=(), extrair=_extrair)
"""


def _pacote(tmp_path: Path, nome: str, modulos: dict[str, str]) -> str:
    pac = tmp_path / nome
    pac.mkdir()
    (pac / "__init__.py").write_text("")
    for mod, conteudo in modulos.items():
        (pac / f"{mod}.py").write_text(conteudo)
    return nome


@pytest.fixture
def no_path(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.syspath_prepend(str(tmp_path))
    yield tmp_path
    for nome in [m for m in sys.modules if m.startswith("pac_")]:
        del sys.modules[nome]


def test_descobre_modulos_com_fonte_e_ignora_os_outros(no_path: Path) -> None:
    pac = _pacote(
        no_path,
        "pac_ok",
        {"alfa": MODULO.format(id="alfa"), "beta": MODULO.format(id="beta"), "util": "X = 1\n"},
    )
    assert sorted(registry.descobrir(pac)) == ["alfa", "beta"]


def test_ids_duplicados_levantam(no_path: Path) -> None:
    pac = _pacote(no_path, "pac_dup", {"alfa": MODULO.format(id="alfa"), "beta": MODULO.format(id="alfa")})
    with pytest.raises(RegistroInvalido, match="duplicado"):
        registry.descobrir(pac)


def test_id_diferente_do_modulo_levanta(no_path: Path) -> None:
    pac = _pacote(no_path, "pac_nome", {"alfa": MODULO.format(id="outro")})
    with pytest.raises(RegistroInvalido, match="nome do módulo"):
        registry.descobrir(pac)

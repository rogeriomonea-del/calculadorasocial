"""Registro das camadas e cálculo de todas para um perfil.

As camadas ficam em app.engine.camadas, um módulo por camada; são descobertas e importadas no fim deste
módulo, e cada uma se registra com registrar().
"""

import importlib
import logging
import pkgutil

from app.engine.dados import Dados
from app.engine.tipos import Camada, Filtros, Perfil, ResultadoCamada

__all__ = ["Camada", "calcular_todas", "camadas", "registrar"]

_REGISTRO: dict[str, Camada] = {}
_log = logging.getLogger("app.engine")
ERRO_INTERNO = "erro interno na camada"  # motivo de um cálculo que levantou exceção (também em services/)

# nome legível de cada campo do Perfil, para "preencha <campo> para ver isto"
_CAMPOS = {
    "renda_pessoal_mensal": "renda pessoal mensal",
    "renda_familiar_mensal": "renda familiar mensal",
    "pessoas_na_familia": "pessoas na família",
    "idade": "idade",
    "sexo": "sexo",
    "uf": "UF",
    "escolaridade": "escolaridade",
    "bens": "bens e direitos",
    "dividas": "dívidas",
    "investimentos": "investimentos",
}


def registrar(camada: Camada) -> Camada:
    if camada.id in _REGISTRO:
        raise ValueError(f"camada já registrada: {camada.id}")
    desconhecidas = [e for e in camada.entradas if e not in _CAMPOS]
    if desconhecidas:
        raise ValueError(f"entrada desconhecida em {camada.id}: {', '.join(desconhecidas)}")
    if not set(camada.recortaveis) <= {"idade", "sexo"} & set(camada.entradas):
        raise ValueError(f"recortaveis de {camada.id} devem ser idade ou sexo entre as entradas")
    _REGISTRO[camada.id] = camada
    return camada


def camadas() -> tuple[Camada, ...]:
    """Camadas registradas, ordenadas por id (a ordem de importação dos módulos varia)."""
    return tuple(sorted(_REGISTRO.values(), key=lambda c: c.id))


def campos_legiveis(campos: list[str]) -> str:
    """'a', 'a e b', 'a, b e c' com os nomes legíveis dos campos do Perfil."""
    nomes = [_CAMPOS[c] for c in campos]
    return nomes[0] if len(nomes) == 1 else f"{', '.join(nomes[:-1])} e {nomes[-1]}"


def _indisponivel(c: Camada, motivo: str) -> ResultadoCamada:
    return ResultadoCamada(c.id, c.titulo, c.universo, c.unidade, (), False, motivo, ())


def _do_recorte(filtros: Filtros) -> set[str]:
    """Entradas do perfil que o recorte dos filtros traz: idade (pela faixa etária) e sexo."""
    r = filtros.recorte
    if r is None:
        return set()
    return {e for e, v in (("idade", r.faixa_etaria), ("sexo", r.sexo)) if v is not None}


def calcular_todas(perfil: Perfil, filtros: Filtros, dados: Dados) -> tuple[ResultadoCamada, ...]:
    resultados = []
    do_recorte = _do_recorte(filtros)
    for c in camadas():
        dispensadas = do_recorte.intersection(c.recortaveis)
        faltando = [e for e in c.entradas if getattr(perfil, e) is None and e not in dispensadas]
        if faltando:
            resultados.append(_indisponivel(c, f"preencha {campos_legiveis(faltando)} para ver isto"))
            continue
        try:
            resultados.append(c.calcular(perfil, filtros, dados))
        except Exception as e:
            # a mensagem da exceção (e o traceback) pode conter valores do usuário: só o id e o tipo
            _log.error("camada %s falhou com %s", c.id, type(e).__name__)
            resultados.append(_indisponivel(c, ERRO_INTERNO))
    return tuple(resultados)


def _descobrir() -> None:
    import app.engine.camadas as pacote

    for modulo in pkgutil.iter_modules(pacote.__path__):
        if not modulo.name.startswith("_"):
            importlib.import_module(f"{pacote.__name__}.{modulo.name}")


_descobrir()

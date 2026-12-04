"""Renda entre pessoas da mesma faixa etária, sexo e UF (PNADC 2025).

Só usa a célula conjunta publicada (pnadc_celulas). Sem ela o item fica indisponível com o motivo da
célula: nunca se combinam distribuições marginais. A faixa e o sexo saem do perfil ou, quando pedidos, do
recorte dos filtros; o sexo "total" (ambos os sexos) é uma célula publicada, não uma soma das outras.
"""

from app.engine.camadas._comum import (
    Indisponivel,
    buscar,
    concluir,
    faixa_pnadc,
    por_pessoa,
    posicionar,
    resolver_uf,
    tentar,
)
from app.engine.dados import Dados
from app.engine.registro import campos_legiveis, registrar
from app.engine.tipos import Camada, Filtros, ItemResultado, Perfil, ResultadoCamada

RDPC = "IBGE_PNADC_2025_RDPC"
PESSOAL = "IBGE_PNADC_2025_PESSOAL"
_SEM_CELULA = "combinação sem dados na fonte"
_SEXOS = {"total": "ambos os sexos"}


def _calcular(perfil: Perfil, filtros: Filtros, dados: Dados) -> ResultadoCamada:
    assert perfil.uf is not None
    sigla = perfil.uf
    pedido = filtros.recorte
    sexo = (pedido.sexo if pedido else None) or perfil.sexo
    faixa_pedida = pedido.faixa_etaria if pedido else None

    def faixa(*, pessoal: bool) -> str:
        if faixa_pedida is not None:
            return faixa_pedida
        if perfil.idade is None:
            raise Indisponivel(f"preencha {campos_legiveis(['idade'])} para ver isto")
        return faixa_pnadc(perfil.idade, pessoal=pessoal)

    def item(ds: str, titulo: str, valor: float, faixa: str, conversoes: tuple[str, ...]) -> ItemResultado:
        if sexo is None:
            raise Indisponivel(f"preencha {campos_legiveis(['sexo'])} para ver isto")
        _, nome = resolver_uf(sigla, dados)
        recorte = {"recorte_geo": nome, "faixa_idade": faixa, "sexo": sexo}
        ok, motivo = dados.celula_disponivel("pnadc_celulas", dataset_id=ds, **recorte)
        if not ok:
            raise Indisponivel(motivo or _SEM_CELULA)
        d = buscar(dados, ds, filtros, **recorte)
        rotulo = f"{titulo} — {faixa} anos, {_SEXOS.get(sexo, sexo)}, {nome}"
        return posicionar(rotulo, valor, d, filtros, dados, conversoes=conversoes)

    def rdpc() -> ItemResultado:
        fx = faixa(pessoal=False)
        if perfil.renda_familiar_mensal is None or perfil.pessoas_na_familia is None:
            faltando = [
                c for c in ("renda_familiar_mensal", "pessoas_na_familia") if getattr(perfil, c) is None
            ]
            raise Indisponivel(f"preencha {campos_legiveis(faltando)} para ver isto")
        valor, conversao = por_pessoa(perfil.renda_familiar_mensal, perfil.pessoas_na_familia)
        return item(RDPC, "renda domiciliar per capita", valor, fx, (conversao,))

    def pessoal() -> ItemResultado:
        fx = faixa(pessoal=True)
        if perfil.renda_pessoal_mensal is None:
            raise Indisponivel(f"preencha {campos_legiveis(['renda_pessoal_mensal'])} para ver isto")
        return item(PESSOAL, "renda pessoal", perfil.renda_pessoal_mensal, fx, ())

    return concluir(CAMADA, (tentar("renda domiciliar per capita", rdpc), tentar("renda pessoal", pessoal)))


CAMADA = registrar(
    Camada(
        id="br_condicional",
        titulo="Renda entre pessoas da mesma idade, sexo e UF",
        universo="entre residentes da mesma faixa etária, sexo e UF",
        unidade="R$/mês por pessoa",
        entradas=("idade", "sexo", "uf"),
        recortaveis=("idade", "sexo"),  # a faixa etária e o sexo podem vir de filtros.recorte
        datasets=(RDPC, PESSOAL),
        calcular=_calcular,
    )
)

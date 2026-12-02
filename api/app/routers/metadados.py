from fastapi import APIRouter

from app.dependencias import ReleaseCarregado
from app.engine.registro import camadas as camadas_registradas
from app.schemas import metadados as s
from app.schemas.erro import Erro

router = APIRouter(
    prefix="/metadados",
    tags=["metadados"],
    responses={503: {"model": Erro, "description": "release não carregado"}},
)

# filtros que mudam o resultado de cada camada, além de "ano" (todas); a camada não declara isso
_FILTROS_EXTRAS: dict[str, tuple[str, ...]] = {
    "benchmarks": (),
    "br_condicional": ("data_referencia",),
    "br_irpf": ("data_referencia", "conceito_ir"),
    "br_patrimonio_fiscal": ("data_referencia",),
    "br_populacao_pc": ("data_referencia",),
    "br_populacao_pessoal": ("data_referencia",),
    "eua_patrimonio": ("data_referencia", "conversao_eua"),
    "eua_renda": ("data_referencia", "conversao_eua"),
    "mundo_bem_estar": ("data_referencia",),
}


@router.get("/fontes", response_model=list[s.FonteCatalogo])
def fontes(release: ReleaseCarregado) -> list[s.FonteCatalogo]:
    return [s.FonteCatalogo.model_validate(f) for f in release.fontes()]


@router.get("/release", response_model=s.Release)
def release_(release: ReleaseCarregado) -> s.Release:
    m = release.manifesto
    return s.Release(
        versao=m.versao,
        gerado_em=m.gerado_em,
        tabelas={k: s.Tabela(linhas=linhas, sha256=sha) for k, (linhas, sha) in m.tabelas.items()},
        linhas_por_dataset_id=m.linhas_por_dataset_id,
    )


@router.get("/camadas", response_model=list[s.Camada])
def camadas(release: ReleaseCarregado) -> list[s.Camada]:
    anos = {f.dataset_id: f.anos for f in release.fontes()}
    return [
        s.Camada(
            id=c.id,
            titulo=c.titulo,
            universo=c.universo,
            unidade=c.unidade,
            entradas=list(c.entradas),
            datasets=list(c.datasets),
            anos=sorted({a for d in c.datasets for a in anos.get(d, ())}),
            filtros=["ano", *_FILTROS_EXTRAS[c.id]],
        )
        for c in camadas_registradas()
    ]

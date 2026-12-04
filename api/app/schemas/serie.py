"""/serie/{camada}: GET com o limiar ano a ano (público); POST com o perfil posicionado em cada ano."""

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.comum import PADRAO_METRICA_SERIE, PADRAO_UF, Fonte, ItemResultado, uf_maiuscula
from app.schemas.posicao import Filtros, PedidoPosicao


class ParametrosSerie(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    metrica: str | None = Field(
        default=None,
        pattern=PADRAO_METRICA_SERIE,
        description="pN com 0 ≤ N ≤ 100 (padrão p50); interpolado se não publicado; acima do último "
        "percentil publicado na camada, 422 entrada_incompativel",
    )
    uf: str | None = Field(
        default=None, pattern=PADRAO_UF, description="br_populacao_pc: inclui a série da UF além da do Brasil"
    )

    @field_validator("uf", mode="before")
    @classmethod
    def _uf_maiuscula(cls, v: object) -> object:
        return uf_maiuscula(v)


class PontoLimiar(BaseModel):
    ano: int
    valor: float | None = Field(description="limiar como publicado; null acima do último limiar do ano")
    base_preco: str = Field(description="base de preço do valor publicado")
    valor_real: float | None = Field(description="o limiar na base_preco_real da série")
    projecao: bool = Field(description="ano de projeção ou nowcast (só no mundo)")
    interpolado: bool = Field(description="o percentil não é publicado no ano; valor interpolado (em log)")
    fonte: Fonte


class SerieLimiar(BaseModel):
    rotulo: str
    universo: str
    base_preco_real: str = Field(
        description="preços do último ano pelo IPCA (média anual; dezembro para estoques), ou a base "
        "constante já publicada pela fonte"
    )
    pontos: list[PontoLimiar]


_AUXILIARES = (
    "fontes das conversões usadas: IPCA (BCB SGS 433), PPC (WDI) ou PTAX (BCB SGS 3694) e, quando há o "
    "aviso da conferência, a SIDRA 7526"
)


class Limiares(BaseModel):
    camada: str
    metrica: str
    rotulo_metrica: str
    unidade: str
    moeda: str
    series: list[SerieLimiar]
    avisos: list[str]
    fontes_auxiliares: list[Fonte] = Field(description=_AUXILIARES + "; vazio se a série já é constante")


class FiltrosSerie(Filtros):
    ano: None = Field(default=None, description="não se aplica: a série percorre todos os anos da camada")

    @field_validator("ano", mode="before")
    @classmethod
    def _sem_ano(cls, v: object) -> None:
        if v is not None:
            raise ValueError("não se aplica: a série percorre todos os anos")
        return None


class PedidoSerie(PedidoPosicao):
    """Perfil e filtros; filtros.ano não se aplica, pois a série percorre todos os anos da camada."""

    filtros: FiltrosSerie = FiltrosSerie()


class PontoSerieUsuario(BaseModel):
    ano: int
    projecao: bool = Field(description="ano de projeção ou nowcast (só no mundo)")
    disponivel: bool
    motivo: str | None
    itens: list[ItemResultado] = Field(description="os itens da camada neste ano, como em /posicao")
    avisos: list[str]


class SerieUsuario(BaseModel):
    camada: str
    titulo: str
    universo: str
    unidade: str
    pontos: list[PontoSerieUsuario]
    avisos: list[str] = Field(description="ressalvas da série, ex. a conferência com a SIDRA 7526")
    fontes_auxiliares: list[Fonte] = Field(description=_AUXILIARES)

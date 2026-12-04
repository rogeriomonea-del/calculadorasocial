"""/mapa/{camada}: GET com o limiar por UF ou país (público); POST com a posição do perfil em cada UF."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.comum import ANO_MINIMO, PADRAO_METRICA_MAPA, ConceitoIR, Fonte, ItemResultado
from app.schemas.posicao import PedidoPosicao

Nivel = Literal["uf", "pais"]


class ParametrosMapa(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    metrica: str | None = Field(
        default=None,
        pattern=PADRAO_METRICA_MAPA,
        description="camadas brasileiras: pN com N entre os percentis publicados (padrão p50); "
        "mundo_bem_estar: media ou media_bin_p10, _p25, _p50, _p75, _p90, _p99 (padrão media_bin_p50)",
    )
    ano: int | None = Field(
        default=None,
        ge=ANO_MINIMO,
        description="null = mais recente (no mundo, o mais recente observado, não projeção)",
    )
    conceito: ConceitoIR | None = Field(
        default=None, description="br_irpf: a RFB só publica UFs no conceito RB4 (o padrão)"
    )


_NOME = "nome da UF, ou do país na malha do mundo; null para país sem geometria na malha"
_GEOMETRIA = "país: está na malha do mundo (malhas/mundo.geojson) e pode ser desenhado; null para UF"


class ItemMapa(BaseModel):
    codigo: str = Field(description="código IBGE da UF ou código do país (ISO_A3 das malhas)")
    sigla: str | None = Field(description="sigla da UF; null para país")
    nome: str | None = Field(description=_NOME)
    tem_geometria: bool | None = Field(description=_GEOMETRIA)
    valor: float | None = Field(description="valor da métrica; null quando indisponível")
    disponivel: bool
    motivo: str | None
    fonte: Fonte | None


class Mapa(BaseModel):
    camada: str
    nivel: Nivel
    metrica: str
    rotulo_metrica: str = Field(description='ex. "P50" ou "média do bin nacional que cruza P50"')
    universo: str
    unidade: str
    moeda: str
    base_preco: str
    ano: int
    itens: list[ItemMapa] = Field(description="UFs em ordem de código IBGE ou países em ordem de código")
    fonte: Fonte = Field(description="fonte comum aos itens; a localização vai do primeiro ao último")
    avisos: list[str]


class PedidoMapa(PedidoPosicao):
    """Perfil e filtros; o perfil é posicionado em cada UF (perfil.uf é ignorado) ou país."""


class ItemMapaUsuario(ItemResultado):
    codigo: str = Field(description="código IBGE da UF ou código do país (ISO_A3 das malhas)")
    sigla: str | None = Field(description="sigla da UF; null para país")
    nome: str | None = Field(description=_NOME)
    tem_geometria: bool | None = Field(description=_GEOMETRIA)


class MapaUsuario(BaseModel):
    camada: str
    nivel: Nivel
    titulo: str
    universo: str
    unidade: str
    ano: int | None = Field(description="ano das distribuições usadas; null se nenhuma estava disponível")
    itens: list[ItemMapaUsuario]
    avisos: list[str]

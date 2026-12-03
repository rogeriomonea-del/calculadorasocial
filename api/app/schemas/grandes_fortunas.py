"""GET /grandes-fortunas e POST /grandes-fortunas/comparacao: a lista de bilionários da Forbes e
comparações diretas com o perfil. Nunca há percentil nem posição do usuário na lista."""

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.posicao import Perfil


class FonteGrandesFortunas(BaseModel):
    id: str = Field(description="dataset_id da tabela de origem no release")
    titulo: str
    url: str
    ano: int = Field(description="ano da lista")
    acesso: str = Field(description="data (AAAA-MM-DD) em que o bruto foi obtido")


class Bilionario(BaseModel):
    rank: int = Field(description="posição na lista da Forbes; patrimônios iguais compartilham o rank")
    nome: str
    patrimonio_usd: float = Field(description="patrimônio estimado pela Forbes, em US$ (não em milhões)")
    origem_da_fortuna: str
    pais: str = Field(description="nacionalidade (countryOfCitizenship) segundo a Forbes")


class FortunasMundo(BaseModel):
    total_pessoas: int
    patrimonio_total_usd: float
    corte_minimo_usd: float = Field(description="o menor patrimônio da lista, em US$")
    top: list[Bilionario] = Field(description="os 10 maiores, do maior para o menor")


class FortunasBrasil(BaseModel):
    total_pessoas: int = Field(description="pessoas da lista com nacionalidade brasileira segundo a Forbes")
    patrimonio_total_usd: float
    menor_usd: float = Field(description="o menor patrimônio entre os brasileiros da lista, em US$")
    top: list[Bilionario] = Field(description="todos os brasileiros da lista, do maior para o menor")


class GrandesFortunas(BaseModel):
    mundo: FortunasMundo
    brasil: FortunasBrasil
    data_corte: str = Field(description="data de corte da lista (AAAA-MM-DD): o patrimônio é o desse dia")
    fonte: FonteGrandesFortunas
    avisos: list[str]


class PedidoComparacao(BaseModel):
    """O mesmo perfil do POST /posicao; os valores do usuário só trafegam neste corpo."""

    model_config = ConfigDict(extra="forbid")

    perfil: Perfil


class Referencia(BaseModel):
    nome: str | None = Field(description="pessoa da lista usada na comparação; null no piso de US$ 1 bilhão")
    patrimonio_usd: float = Field(description="patrimônio estimado dessa referência, em US$")
    rank: int | None = Field(description="rank na lista da Forbes; null onde não há pessoa")
    descricao: str


class Complemento(BaseModel):
    valor: float
    unidade: str


class ItemComparacao(BaseModel):
    codigo: str = Field(
        description="patrimonio_vs_menor_brasil, patrimonio_vs_maior_brasil, patrimonio_vs_maior_mundo, "
        "anos_de_renda_para_1bi, anos_de_renda_para_maior_brasil ou distancia_para_o_corte"
    )
    disponivel: bool
    valor: float | None = Field(description="null quando indisponível")
    unidade: str | None = Field(description='"vezes", "anos" ou "R$"')
    complemento: Complemento | None = Field(
        description="segundo número do item (distancia_para_o_corte: múltiplos do patrimônio atual)"
    )
    explicacao: str | None = Field(description="frase curta em português com os números formatados")
    referencia: Referencia | None
    motivo: str | None = Field(description="por que não há resultado, quando indisponível")
    avisos: list[str]


class Conversao(BaseModel):
    taxa: float = Field(description="R$ por US$")
    data: str = Field(description="período da taxa, ex. 2025 (média anual)")
    fonte: str


class RespostaComparacao(BaseModel):
    release: str
    data_corte: str = Field(description="data de corte da lista da Forbes")
    conversao: Conversao | None = Field(description="null se o release não tem câmbio")
    itens: list[ItemComparacao]
    avisos: list[str]

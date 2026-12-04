"""GET /liquidez e POST /liquidez/comparacao: a régua de patrimônio em investimentos (liquidez).

No Brasil não há distribuição pública de pessoas por saldo investido: a régua brasileira é feita de marcos e
referências, nunca de percentil. Só os Estados Unidos têm percentil (SCF). Universos nunca se misturam.
"""

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.posicao import Perfil


class FonteLiquidez(BaseModel):
    id: str = Field(description="dataset_id da tabela de origem no release")
    titulo: str
    url: str
    ano_ref: int
    periodo: str = Field(description="período a que o dado se refere (ex. 2026-10, 2024, 31/12/2024)")


class Marco(BaseModel):
    codigo: str = Field(description="investe, so_poupanca ou private")
    rotulo: str
    limiar_brl: float | None = Field(description="valor de corte em R$, quando o marco tem um; senão null")
    pessoas: float | None = Field(description="pessoas no marco, como a fonte publica; null se não publica")
    fracao_da_populacao_adulta: float | None = Field(
        description="fração (0 a 1) da população de 16 anos ou mais; null se não há como calcular"
    )
    aproximado: bool = Field(description="algum número do marco é aproximado na fonte ou derivado aqui")
    universo: str
    fonte: FonteLiquidez
    pagina: int | None = Field(description="página do documento de origem, quando há")
    trecho: str | None = Field(description="trecho literal do documento de origem, quando há")
    avisos: list[str]


class LinhaVarejo(BaseModel):
    segmento: str
    produto: str
    nivel: str = Field(description="segmento, grupo_de_produto ou subitem_da_tvm")
    volume_brl: float | None
    contas: int | None
    volume_medio_por_conta_brl: float | None = Field(
        description="volume dividido por contas: por conta, não por pessoa"
    )
    contas_sao_cpfs: bool
    dupla_contagem: bool


class CriterioAltaRenda(BaseModel):
    trecho: str | None
    pagina: int | None
    nota: str | None


class SegmentosVarejo(BaseModel):
    fonte: FonteLiquidez
    linhas: list[LinhaVarejo]
    criterio_de_alta_renda: CriterioAltaRenda | None = Field(
        description="a fonte diz que cada instituição define o critério: não há piso uniforme"
    )
    avisos: list[str]


class CentilRenda(BaseModel):
    codigo_centil: int
    centil_inf: float
    centil_sup: float
    limite_superior_renda_brl: float = Field(description="limite superior da renda RB4 do centil, em R$/ano")
    media_aplicacoes_por_declarante_brl: float
    n_declarantes: int


class FinanceirosPorCentil(BaseModel):
    fonte: FonteLiquidez
    centis: list[CentilRenda] = Field(description="os 100 centis de renda RB4, do menor para o maior")
    topo: list[CentilRenda] = Field(description="0,1% e 0,01% do topo; subdividem o centil 100")
    avisos: list[str]


class TipoDeAplicacao(BaseModel):
    grupo_codigo: str
    grupo: str
    tipo_codigo: str
    tipo: str
    valor_brasil_brl: float
    valor_exterior_brl: float
    valor_total_brl: float


class BensPorTipo(BaseModel):
    fonte: FonteLiquidez
    itens: list[TipoDeAplicacao]
    avisos: list[str]


class BrasilLiquidez(BaseModel):
    marcos: list[Marco]
    segmentos_varejo: SegmentosVarejo
    financeiros_por_centil_de_renda: FinanceirosPorCentil
    bens_por_tipo: BensPorTipo


class PercentilEUA(BaseModel):
    percentil: int
    valor_usd: float = Field(description="limite superior do percentil, em US$ de 2025")
    valor_brl: dict[str, float] = Field(
        description="o mesmo valor em R$, por modo de conversão (ppc, cambio), sem deflação"
    )


class ConversaoMoeda(BaseModel):
    modo: str = Field(description="ppc (PPC de consumo privado, o padrão do /posicao) ou cambio (PTAX média)")
    ano: int
    taxa: float = Field(description="R$ por US$ (ou por US$ internacional, na PPC)")
    descricao: str


class DistribuicaoEUA(BaseModel):
    codigo: str = Field(description="FIN ou LIQ")
    rotulo: str
    universo: str
    unidade: str
    fonte: FonteLiquidez
    base_preco: str
    fracao_de_familias_com_zero: float | None = Field(
        description="fração (0 a 1) das famílias com valor zero"
    )
    percentis: list[PercentilEUA]
    avisos: list[str]


class EUALiquidez(BaseModel):
    fin: DistribuicaoEUA
    liq: DistribuicaoEUA
    conversoes: list[ConversaoMoeda]


class Lacuna(BaseModel):
    codigo: str
    texto: str


class Liquidez(BaseModel):
    brasil: BrasilLiquidez
    eua: EUALiquidez
    lacunas: list[Lacuna]


class PedidoComparacaoLiquidez(BaseModel):
    """O mesmo perfil do POST /posicao; os valores do usuário só trafegam neste corpo."""

    model_config = ConfigDict(extra="forbid")

    perfil: Perfil


class ReferenciaItem(BaseModel):
    descricao: str
    valor: float | None
    unidade: str | None
    fonte: FonteLiquidez | None


class ItemComparacaoLiquidez(BaseModel):
    codigo: str = Field(
        description="meses_de_renda, fatia_liquida, vs_media_da_sua_renda, vs_media_top1, limiar_private ou "
        "eua_ativos_financeiros"
    )
    disponivel: bool
    valor: float | None = Field(description="null quando indisponível (ou em cauda aberta, no percentil)")
    unidade: str | None = Field(description='"meses", "%", "vezes", "R$" ou "percentil"')
    rotulo: str | None = Field(description="posição em texto (ex. acima de P99,9), no item dos EUA")
    explicacao: str | None = Field(description="frase em português com os números formatados")
    referencia: ReferenciaItem | None
    motivo: str | None = Field(description="por que não há resultado, quando indisponível")
    avisos: list[str]


class ConversaoLiquidez(BaseModel):
    modo: str
    ano: int
    taxa: float = Field(description="R$ por US$ (ou por US$ internacional, na PPC)")
    descricao: str


class RespostaComparacaoLiquidez(BaseModel):
    release: str
    conversao: ConversaoLiquidez | None = Field(
        description="conversão R$ para US$ usada no item dos EUA; null quando ele está indisponível"
    )
    itens: list[ItemComparacaoLiquidez]
    avisos: list[str]

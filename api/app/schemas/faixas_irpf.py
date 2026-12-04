"""GET /irpf/faixas-topo: as faixas mais altas de rendimento total do IRPF, como a Receita as publica."""

from pydantic import BaseModel, Field


class FonteFaixas(BaseModel):
    id: str = Field(description="dataset_id da tabela de origem no release")
    titulo: str = Field(description="título da tabela, como na planilha da fonte")
    url: str
    ano: int = Field(description="ano-calendário")


class FaixaTopo(BaseModel):
    faixa: str = Field(description='rótulo da faixa, como a fonte o publica, ex. "De 80 a 160"')
    limite_inf_sm: float = Field(description="limite inferior em salários mínimos")
    limite_sup_sm: float | None = Field(
        description="limite superior em salários mínimos; null na faixa aberta"
    )
    limite_inf_brl_ano: float | None = Field(
        description="limite inferior em R$/ano: salário mínimo mensal x 12 x limite em salários mínimos "
        "(conversão inferida; ver lacunas)"
    )
    limite_sup_brl_ano: float | None = Field(description="limite superior em R$/ano; null na faixa aberta")
    declarantes: int = Field(
        description="declarantes na faixa: soma das células publicadas; com suprimido=true é um piso"
    )
    participacao: float = Field(description="declarantes da faixa / total de declarantes (0 a 1)")
    acumulado_desde_o_topo: float = Field(
        description="participação da faixa somada à de todas as faixas acima dela (0 a 1)"
    )
    aberta: bool = Field(description="true quando a faixa não tem teto publicado")
    suprimido: bool = Field(description="true quando a Receita suprimiu (x) alguma célula desta faixa")
    n_celulas_suprimidas: int = Field(description="quantas células (UF x formulário) foram suprimidas")


class SalarioMinimo(BaseModel):
    valor: float = Field(description="R$ por mês")
    fonte: str
    ano: int


class Lacuna(BaseModel):
    codigo: str = Field(description="faixa_aberta, celulas_suprimidas, posicao_na_faixa_nao_observada, ...")
    texto: str = Field(description="o que os dados não dizem, em português")


class FaixasTopo(BaseModel):
    faixas: list[FaixaTopo] = Field(
        description="as 8 faixas mais altas do Brasil, da mais alta para a mais baixa"
    )
    fonte: FonteFaixas
    total_declarantes: int = Field(description="declarantes do Brasil (Tab11 da mesma planilha)")
    salario_minimo: SalarioMinimo | None = Field(description="salário mínimo usado na conversão para R$/ano")
    lacunas: list[Lacuna]

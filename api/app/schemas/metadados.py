from pydantic import BaseModel, ConfigDict, Field


class _Saida(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Documento(_Saida):
    orgao: str
    documento: str | None = Field(description="título do documento, quando a fonte o informa")
    url: str
    baixado_em: str | None = Field(description="data do download (ISO 8601); null se transcrito de PDF")
    sha256: str | None = Field(description="sha256 do arquivo baixado; null se transcrito de PDF")


class FonteCatalogo(_Saida):
    dataset_id: str
    anos: list[int]
    universo: str | None
    unidade: str | None
    documentos: list[Documento]


class Tabela(BaseModel):
    linhas: int
    sha256: str


class Release(BaseModel):
    versao: str
    gerado_em: str = Field(description="data de geração do release (ISO 8601)")
    tabelas: dict[str, Tabela] = Field(description="por arquivo do release")
    linhas_por_dataset_id: dict[str, int]


class Camada(BaseModel):
    id: str
    titulo: str
    universo: str
    unidade: str
    entradas: list[str] = Field(description="campos do perfil exigidos")
    datasets: list[str]
    anos: list[int] = Field(description="anos com dados em algum dos datasets da camada")
    filtros: list[str] = Field(description="campos de filtros que mudam o resultado da camada")
    recortes: "Recortes" = Field(
        description="faixas etárias e sexos com séries na camada; vazios sem recorte"
    )
    anos_projecao: list[int] = Field(description="anos que são projeção ou nowcast da fonte, não observação")
    ano_padrao: int | None = Field(description="ano usado quando o pedido não diz o ano: o último observado")


class Recortes(BaseModel):
    faixas_etarias: list[str] = Field(description="faixas etárias com séries publicadas, pela idade inicial")
    sexos: list[str] = Field(description="sexos com séries publicadas (sem o total)")

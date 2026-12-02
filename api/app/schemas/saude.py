from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class Saude(BaseModel):
    status: Literal["ok"]
    release: str = Field(description="versão do release carregado")
    camadas: list[str] = Field(description="ids das camadas registradas")
    carregado_em: datetime = Field(description="quando o release foi carregado (UTC)")

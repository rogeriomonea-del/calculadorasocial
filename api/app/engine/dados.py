"""Protocolo Dados: o que as camadas pedem aos dados já carregados (implementado em app.services.release)."""

from typing import Protocol

from app.engine.tipos import Distribuicao, Populacao, Referencia


class Dados(Protocol):
    def distribuicao(
        self,
        dataset_id: str,
        *,
        ano: int | None = None,
        recorte_geo: str = "Brasil",
        pais: str | None = None,
        variavel: str | None = None,
        faixa_idade: str = "total",
        sexo: str = "total",
    ) -> Distribuicao | None:
        """Distribuição pelos limiares do dataset; ano None = mais recente; None se não existir."""

    def anos(
        self, dataset_id: str, *, recorte_geo: str = "Brasil", pais: str | None = None
    ) -> tuple[int, ...]:
        """Anos disponíveis, em ordem crescente."""

    def projecao(self, dataset_id: str, ano: int) -> bool:
        """True se o ano do dataset é projeção ou nowcast (só a tabela do mundo marca isso)."""

    def indice_ipca_anual(self, ano: int) -> float | None:
        """Índice médio do ano; None se o ano estiver incompleto ou ausente."""

    def indice_ipca_mensal(self, ano: int, mes: int) -> float | None:
        """Número-índice do mês; None se ausente."""

    def ipca_mais_recente(self) -> tuple[int, int, float]:
        """(ano, mês, índice) do último mês publicado."""

    def ppc(self, pais: str, ano: int) -> float | None:
        """Fator de PPC de consumo privado (moeda local por US$ internacional)."""

    def cambio_anual(self, ano: int) -> float | None:
        """R$ por US$, média anual."""

    def contagem(self, dataset_id: str, ano: int, outro_recorte: str) -> float | None:
        """Contagem publicada (ex. declarantes do centil_0_bens_zerados)."""

    def populacao(self, d: Distribuicao) -> Populacao | None:
        """Tamanho do universo da distribuição (sem `abaixo`); None se o release não o tem."""

    def celula_disponivel(self, tabela: str, **chave: str) -> tuple[bool, str | None]:
        """(disponível, motivo) da célula em pnadc_celulas ou scf_celulas."""

    def benchmark(self, **chave: str) -> tuple[Referencia, ...]:
        """Valores de referência (médias, medianas) que casam com a chave."""

    def uf(self, sigla: str) -> tuple[str, str] | None:
        """(código IBGE, nome) da UF."""

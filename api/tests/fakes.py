"""FakeDados: implementação do protocolo Dados em memória, para testar as camadas sem o release real."""

from dataclasses import dataclass, field
from typing import Any

from app.engine.tipos import Distribuicao, Fonte, Referencia

# índices escolhidos para fatores redondos: out/2026 → média de 2025 = 0,8; → dez/2021 = 0,5
IPCA_MENSAL = {(2026, 10): 1000.0, (2021, 12): 500.0, (2025, 6): 800.0}
IPCA_ANUAL = {2025: 800.0, 2024: 750.0, 2021: 480.0}
UFS = {"BA": ("29", "Bahia"), "SP": ("35", "São Paulo")}


def fonte(dataset_id: str, ano: int) -> Fonte:
    return Fonte(dataset_id, ano, "fonte fake", "https://exemplo.invalido/", "tabela 1")


@dataclass
class FakeDados:
    dists: dict[tuple[str, int, str, str, str], Distribuicao] = field(default_factory=dict)
    ipca_mensal: dict[tuple[int, int], float] = field(default_factory=lambda: dict(IPCA_MENSAL))
    ipca_anual: dict[int, float] = field(default_factory=lambda: dict(IPCA_ANUAL))
    ultimo_mes: tuple[int, int] = (2026, 10)
    contagens: dict[tuple[str, int, str], float] = field(default_factory=dict)
    celulas: dict[tuple[str, frozenset[tuple[str, str]]], tuple[bool, str | None]] = field(
        default_factory=dict
    )
    ufs: dict[str, tuple[str, str]] = field(default_factory=lambda: dict(UFS))
    chamadas: list[dict[str, Any]] = field(default_factory=list)  # pedidos a distribuicao()

    def adicionar(
        self,
        dataset_id: str,
        ano: int,
        limiares: list[tuple[float, float]],
        *,
        recorte_geo: str = "Brasil",
        faixa_idade: str = "total",
        sexo: str = "total",
        base_preco: str | None = None,
    ) -> Distribuicao:
        d = Distribuicao(
            fonte=fonte(dataset_id, ano),
            universo=f"universo de {dataset_id} em {recorte_geo}",
            unidade="R$",
            moeda="BRL",
            base_preco=base_preco or f"precos_{ano}",
            limiares=tuple(limiares),
            recorte_geo=recorte_geo,
            faixa_idade=faixa_idade,
            sexo=sexo,
        )
        self.dists[(dataset_id, ano, recorte_geo, faixa_idade, sexo)] = d
        return d

    def celula(self, tabela: str, disponivel: bool, motivo: str | None = None, **chave: str) -> None:
        self.celulas[(tabela, frozenset(chave.items()))] = (disponivel, motivo)

    # --- protocolo Dados -----------------------------------------------------------------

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
        self.chamadas.append(
            {"dataset_id": dataset_id, "ano": ano, "recorte_geo": recorte_geo, "faixa_idade": faixa_idade,
             "sexo": sexo}
        )  # fmt: skip
        if ano is None:
            anos = [
                k[1] for k in self.dists if (k[0], *k[2:]) == (dataset_id, recorte_geo, faixa_idade, sexo)
            ]
            if not anos:
                return None
            ano = max(anos)
        return self.dists.get((dataset_id, ano, recorte_geo, faixa_idade, sexo))

    def anos(
        self, dataset_id: str, *, recorte_geo: str = "Brasil", pais: str | None = None
    ) -> tuple[int, ...]:
        return tuple(sorted({k[1] for k in self.dists if k[0] == dataset_id and k[2] == recorte_geo}))

    def indice_ipca_anual(self, ano: int) -> float | None:
        return self.ipca_anual.get(ano)

    def indice_ipca_mensal(self, ano: int, mes: int) -> float | None:
        return self.ipca_mensal.get((ano, mes))

    def ipca_mais_recente(self) -> tuple[int, int, float]:
        return (*self.ultimo_mes, self.ipca_mensal[self.ultimo_mes])

    def ppc(self, pais: str, ano: int) -> float | None:
        return None

    def cambio_anual(self, ano: int) -> float | None:
        return None

    def contagem(self, dataset_id: str, ano: int, outro_recorte: str) -> float | None:
        return self.contagens.get((dataset_id, ano, outro_recorte))

    def celula_disponivel(self, tabela: str, **chave: str) -> tuple[bool, str | None]:
        return self.celulas.get((tabela, frozenset(chave.items())), (False, "combinação sem dados na fonte"))

    def benchmark(self, **chave: str) -> tuple[Referencia, ...]:
        return ()

    def uf(self, sigla: str) -> tuple[str, str] | None:
        return self.ufs.get(sigla)

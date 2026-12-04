"""FakeDados: implementação do protocolo Dados em memória, para testar as camadas sem o release real."""

from dataclasses import dataclass, field
from typing import Any

from app.engine.tipos import Distribuicao, Fonte, Populacao, Referencia

# índices escolhidos para fatores redondos: out/2026 → média de 2025 = 0,8; → dez/2021 = 0,5
IPCA_MENSAL = {(2026, 10): 1000.0, (2021, 12): 500.0, (2025, 6): 800.0}
IPCA_ANUAL = {2025: 800.0, 2024: 750.0, 2021: 480.0}
UFS = {"BA": ("29", "Bahia"), "SP": ("35", "São Paulo")}
# fatores redondos: PPC de 2025 = 2 R$ por US$ internacional, PTAX de 2025 = 5 R$ por US$
PPC = {("BRA", 2025): 2.0, ("USA", 2025): 1.0, ("BRA", 2021): 2.5}
CAMBIO = {2025: 5.0}

_Chave = tuple[str, int, str, str | None, str, str]  # dataset_id, ano, recorte_geo, pais, faixa, sexo


def fonte(dataset_id: str, ano: int) -> Fonte:
    return Fonte(dataset_id, ano, "fonte fake", "https://exemplo.invalido/", "tabela 1")


@dataclass
class FakeDados:
    dists: dict[_Chave, Distribuicao] = field(default_factory=dict)
    ipca_mensal: dict[tuple[int, int], float] = field(default_factory=lambda: dict(IPCA_MENSAL))
    ipca_anual: dict[int, float] = field(default_factory=lambda: dict(IPCA_ANUAL))
    ultimo_mes: tuple[int, int] = (2026, 10)
    contagens: dict[tuple[str, int, str], float] = field(default_factory=dict)
    celulas: dict[tuple[str, frozenset[tuple[str, str]]], tuple[bool, str | None]] = field(
        default_factory=dict
    )
    ufs: dict[str, tuple[str, str]] = field(default_factory=lambda: dict(UFS))
    ppcs: dict[tuple[str, int], float] = field(default_factory=lambda: dict(PPC))
    cambios: dict[int, float] = field(default_factory=lambda: dict(CAMBIO))
    projetados: set[tuple[str, int]] = field(default_factory=set)
    referencias: list[tuple[dict[str, str], Referencia]] = field(default_factory=list)
    chamadas: list[dict[str, Any]] = field(default_factory=list)  # pedidos a distribuicao()
    # (dataset_id, ano, recorte_geo, faixa, sexo) -> tamanho do universo
    populacoes: dict[tuple[str, int, str, str, str], Populacao] = field(default_factory=dict)

    def adicionar(
        self,
        dataset_id: str,
        ano: int,
        limiares: list[tuple[float, float]],
        *,
        recorte_geo: str = "Brasil",
        pais: str | None = None,
        faixa_idade: str = "total",
        sexo: str = "total",
        base_preco: str | None = None,
        moeda: str = "BRL",
        ancora_zero: float | None = 0.0,
    ) -> Distribuicao:
        d = Distribuicao(
            fonte=fonte(dataset_id, ano),
            universo=f"universo de {dataset_id} em {recorte_geo}",
            unidade="R$",
            moeda=moeda,
            base_preco=base_preco or f"precos_{ano}",
            limiares=tuple(limiares),
            ancora_zero=ancora_zero,
            recorte_geo=recorte_geo,
            faixa_idade=faixa_idade,
            sexo=sexo,
        )
        self.dists[(dataset_id, ano, recorte_geo, pais, faixa_idade, sexo)] = d
        return d

    def referencia(self, valor: float | None, notas: str | None = None, **chave: str) -> Referencia:
        ano = int(chave.get("ano_ref", "2024"))
        ref = Referencia("referência", valor, "R$/ano", fonte(chave["dataset_id"], ano), notas)
        self.referencias.append((chave, ref))
        return ref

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
            {"dataset_id": dataset_id, "ano": ano, "recorte_geo": recorte_geo, "pais": pais,
             "faixa_idade": faixa_idade, "sexo": sexo}
        )  # fmt: skip
        resto = (recorte_geo, pais, faixa_idade, sexo)
        if ano is None:
            anos = [k[1] for k in self.dists if (k[0], *k[2:]) == (dataset_id, *resto)]
            if not anos:
                return None
            ano = max(anos)
        return self.dists.get((dataset_id, ano, *resto))

    def anos(
        self, dataset_id: str, *, recorte_geo: str = "Brasil", pais: str | None = None
    ) -> tuple[int, ...]:
        chave = (dataset_id, recorte_geo, pais)
        return tuple(sorted({k[1] for k in self.dists if (k[0], k[2], k[3]) == chave}))

    def projecao(self, dataset_id: str, ano: int) -> bool:
        return (dataset_id, ano) in self.projetados

    def indice_ipca_anual(self, ano: int) -> float | None:
        return self.ipca_anual.get(ano)

    def indice_ipca_mensal(self, ano: int, mes: int) -> float | None:
        return self.ipca_mensal.get((ano, mes))

    def ipca_mais_recente(self) -> tuple[int, int, float]:
        return (*self.ultimo_mes, self.ipca_mensal[self.ultimo_mes])

    def ppc(self, pais: str, ano: int) -> float | None:
        return self.ppcs.get((pais, ano))

    def cambio_anual(self, ano: int) -> float | None:
        return self.cambios.get(ano)

    def contagem(self, dataset_id: str, ano: int, outro_recorte: str) -> float | None:
        return self.contagens.get((dataset_id, ano, outro_recorte))

    def populacao(self, d: Distribuicao) -> Populacao | None:
        return self.populacoes.get(
            (d.fonte.dataset_id, d.fonte.ano_ref, d.recorte_geo, d.faixa_idade, d.sexo)
        )

    def celula_disponivel(self, tabela: str, **chave: str) -> tuple[bool, str | None]:
        return self.celulas.get((tabela, frozenset(chave.items())), (False, "combinação sem dados na fonte"))

    def benchmark(self, **chave: str) -> tuple[Referencia, ...]:
        return tuple(r for c, r in self.referencias if all(c.get(k) == v for k, v in chave.items()))

    def uf(self, sigla: str) -> tuple[str, str] | None:
        return self.ufs.get(sigla)

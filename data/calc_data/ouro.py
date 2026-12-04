"""Os 13 casos-ouro: valores publicados que a tabela de distribuições tem de reproduzir exatamente.

Cada caso casa com uma única linha `estatistica = limite_superior`.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class CasoOuro:
    dataset_id: str
    pais: str
    recorte_geo: str
    ano_ref: int
    variavel: str
    percentil_sup: float
    valor: float


CASOS: tuple[CasoOuro, ...] = (
    CasoOuro("RFB_CENTIS_AC2024_RB4", "BRA", "Brasil", 2024, "RB4", 50, 65677.09),
    CasoOuro("RFB_CENTIS_AC2024_RB4", "BRA", "Brasil", 2024, "RB4", 90, 241692.83),
    CasoOuro("RFB_CENTIS_AC2024_RB4", "BRA", "Brasil", 2024, "RB4", 99, 1027602.90),
    CasoOuro("IBGE_SIDRA_7438", "BRA", "Brasil", 2025, "rendimento_domiciliar_per_capita", 50, 1490),
    CasoOuro("IBGE_SIDRA_7438", "BRA", "Brasil", 2025, "rendimento_domiciliar_per_capita", 90, 4609),
    CasoOuro("IBGE_SIDRA_7438", "BRA", "Brasil", 2025, "rendimento_domiciliar_per_capita", 99, 15214),
    CasoOuro("IBGE_SIDRA_7438", "BRA", "São Paulo", 2025, "rendimento_domiciliar_per_capita", 50, 1797),
    CasoOuro("CENSUS_P60_289_T6", "USA", "Estados Unidos", 2025, "household_money_income", 50, 87460),
    CasoOuro("CENSUS_P60_289_T6", "USA", "Estados Unidos", 2025, "household_money_income", 90, 261300),
    CasoOuro("FED_SCF_2025_NW_CUT", "USA", "Estados Unidos", 2025, "net_worth", 50, 215900),
    CasoOuro("FED_SCF_2025_NW_CUT", "USA", "Estados Unidos", 2025, "net_worth", 90, 2539200),
    CasoOuro("RFB_BENS_CENTIS_T3", "BRA", "Brasil", 2021, "bens_e_direitos_brutos", 50, 120101.19),
    CasoOuro("RFB_BENS_CENTIS_T3", "BRA", "Brasil", 2021, "bens_e_direitos_brutos", 90, 906500),
)

import { describe, expect, it } from "vitest";

import { comNomesEmPortugues, ISO3_PARA_ISO2, nomePais } from "@/lib/data/paises";

// os 218 códigos de mundo_paises no release 2026-12-01
const CODIGOS_RELEASE = `ABW AFG AGO ALB AND ARE ARG ARM ASM ATG AUS AUT AZE BDI BEL BEN BFA BGD BGR BHR BHS BIH BLR BLZ BMU BOL BRA
BRB BRN BTN BWA CAF CAN CHE CHI CHL CHN CIV CMR COD COG COL COM CPV CRI CUB CUW CYM CYP CZE DEU DJI DMA DNK DOM DZA ECU EGY ERI ESP
EST ETH FIN FJI FRA FRO FSM GAB GBR GEO GHA GIB GIN GMB GNB GNQ GRC GRD GRL GTM GUM GUY HKG HND HRV HTI HUN IDN IMN IND IRL IRN IRQ
ISL ISR ITA JAM JOR JPN KAZ KEN KGZ KHM KIR KNA KOR KWT LAO LBN LBR LBY LCA LIE LKA LSO LTU LUX LVA MAC MAF MAR MCO MDA MDG MDV MEX
MHL MKD MLI MLT MMR MNE MNG MNP MOZ MRT MUS MWI MYS NAM NCL NER NGA NIC NLD NOR NPL NRU NZL OMN PAK PAN PER PHL PLW PNG POL PRI PRK
PRT PRY PSE PYF QAT ROU RUS RWA SAU SDN SEN SGP SLB SLE SLV SMR SOM SRB SSD STP SUR SVK SVN SWE SWZ SXM SYC SYR TCA TCD TGO THA TJK
TKM TLS TON TTO TUN TUR TUV TWN TZA UGA UKR URY USA UZB VCT VEN VGB VIR VNM VUT WSM XKX YEM ZAF ZMB ZWE`.split(/\s+/);

describe("nomePais", () => {
  it("cobre todos os códigos do release com um nome em português, nunca o código", () => {
    expect(CODIGOS_RELEASE).toHaveLength(218);
    for (const c of CODIGOS_RELEASE) {
      const nome = nomePais(c, null);
      expect(nome, c).not.toBe(c);
      expect(nome, c).not.toMatch(/^[A-Z]{2,3}$/);
    }
  });

  it("alfa-2 da tabela é único e bem formado", () => {
    const valores = Object.values(ISO3_PARA_ISO2);
    expect(new Set(valores).size).toBe(valores.length);
    for (const v of valores) expect(v).toMatch(/^[A-Z]{2}$/);
    for (const k of Object.keys(ISO3_PARA_ISO2)) expect(k).toMatch(/^[A-Z]{3}$/);
  });

  it.each([
    ["BRA", "Brasil"],
    ["USA", "Estados Unidos"],
    ["DEU", "Alemanha"],
    ["CIV", "Costa do Marfim"],
    ["GBR", "Reino Unido"],
    ["CHI", "Ilhas do Canal"],
  ])("%s → %s", (codigo, nome) => {
    expect(nomePais(codigo, "English name")).toBe(nome);
  });

  it("código fora da tabela: o nome da API e, sem ele, o código", () => {
    expect(nomePais("ZZZ", "Somewhere")).toBe("Somewhere");
    expect(nomePais("ZZZ", null)).toBe("ZZZ");
  });

  it("comNomesEmPortugues troca o nome dos países e deixa as UFs", () => {
    const mapa = {
      itens: [
        { codigo: "BRA", sigla: null, nome: "Brazil" },
        { codigo: "35", sigla: "SP", nome: "São Paulo" },
        { codigo: "ABW", sigla: null, nome: null },
      ],
    };
    expect(comNomesEmPortugues(mapa).itens.map((i) => i.nome)).toEqual(["Brasil", "São Paulo", "Aruba"]);
  });
});

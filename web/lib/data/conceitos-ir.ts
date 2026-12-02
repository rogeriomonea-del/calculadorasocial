/**
 * Os 11 conceitos de renda dos centis da Receita Federal (DIRPF 2025, ano-calendário 2024). O texto
 * `oficial` é a definição como a própria planilha a escreve (centis-br-ac2024.xlsx, linha 2 das abas
 * BRI a BRXI; cópia em data/raw/rfb_centis_br_ac2024.xlsx). O `simples` só reescreve essa definição em
 * linguagem corrente, sem acrescentar o que a fonte não diz.
 */

import type { ConceitoIR } from "@/lib/state/filtros";

export interface ConceitoInfo {
  /** Nome curto para o seletor. */
  nome: string;
  /** A definição como a Receita a publica. */
  oficial: string;
  /** A mesma definição em linguagem simples. */
  simples: string;
  /** Aba da planilha da Receita. */
  aba: string;
}

export const CONCEITOS_IR_INFO: Record<ConceitoIR, ConceitoInfo> = {
  RTB: {
    nome: "Renda tributável bruta",
    oficial: "Classificada pela Renda Tributável Bruta",
    simples: "Só a renda tributável bruta declarada: os rendimentos tributáveis, antes de qualquer dedução.",
    aba: "BRI",
  },
  RB1: {
    nome: "Tributável + sócio de MPE + lucros e dividendos",
    oficial:
      "RB1 = Renda Tributável Bruta + Rend. de sócio/titular de micro e pq empresa + Lucros e Dividendos isentos",
    simples: "A renda tributável mais o que se recebe como sócio ou titular de micro e pequena empresa e os lucros e dividendos isentos.",
    aba: "BRII",
  },
  RB2: {
    nome: "RB1 + tributação exclusiva",
    oficial:
      "RB2 = Renda Tributável Bruta + Rend. Sócio/titular MPE + Lucros e Dividendos isentos + Rend. Suj. Trib. Exclusiva/Definitiva",
    simples: "A RB1 mais os rendimentos com tributação exclusiva ou definitiva na fonte.",
    aba: "BRIII",
  },
  RB3: {
    nome: "RB2 + alguns rendimentos isentos",
    oficial:
      "RB3 = Renda Tributável Bruta + Rend. Sócio/titular MPE + Lucros e Dividendos isentos + Rend. Suj. Trib. Exclusiva/Definitiva + " +
      "Parcela isenta de proventos de aposentadoria, reserva remunerada, reforma e pensão de declarante com 65 anos ou mais + " +
      "Pensão, proventos de aposentadoria ou reforma por moléstia grave ou aposentadoria ou reforma por acidente em serviço + " +
      "Rendimentos de cadernetas de poupança, letras hipotecárias, letras de crédito do agronegócio e imobiliário (LCA e LCI) e " +
      "certificados de recebíveis do agronegócio e imobiliários (CRA e CRI) + Incorporação de reservas ao capital / Bonificações em ações + " +
      "Parcela isenta correspondente à atividade rural",
    simples:
      "A RB2 mais alguns rendimentos isentos listados pela Receita: a parcela isenta da aposentadoria de quem tem 65 anos ou mais, " +
      "aposentadoria por moléstia grave ou acidente em serviço, poupança, LCI, LCA, CRI, CRA, bonificações em ações e a parcela isenta da atividade rural.",
    aba: "BRIV",
  },
  RB4: {
    nome: "Renda total declarada",
    oficial:
      "RB4 = Renda Tributável Bruta + Rendimentos Isentos + Rendimentos Sujeitos à Tributação Exclusiva/Definitiva - Transferências Patrimoniais (doações e heranças)",
    simples: "Toda a renda declarada — tributável, isenta e com tributação exclusiva —, sem contar doações e heranças recebidas.",
    aba: "BRV",
  },
  RB5: {
    nome: "Lucros, dividendos e sócio de MPE",
    oficial:
      "RB5 = Lucros e dividendos recebidos + Rendimento de sócio ou titular de microempresa ou empresa de pequeno porte optante pelo Simples Nacional, exceto pro labore, aluguéis e serviços prestados",
    simples:
      "Só os lucros e dividendos recebidos e o que se recebe como sócio ou titular de empresa do Simples (sem pró-labore, aluguéis e serviços).",
    aba: "BRVI",
  },
  RB6: {
    nome: "Base de cálculo + renda de capital",
    oficial:
      "RB6 = Base de Cálculo do Imposto de Renda + Lucros e dividendos recebidos + Rend. de Aplicações Financeiras + Ganhos líquidos em renda variável + aluguéis recebidos",
    simples:
      "A base de cálculo do imposto mais lucros e dividendos, rendimentos de aplicações financeiras, ganhos líquidos em renda variável e aluguéis recebidos.",
    aba: "BRVII",
  },
  RB7: {
    nome: "RB6 + sócio de MPE",
    oficial:
      "RB7 = Base de Cálculo do Imposto de Renda + Lucros e dividendos recebidos + Rendimento de sócio ou titular de microempresa ou empresa de pequeno porte optante pelo Simples Nacional, exceto pro labore, aluguéis e serviços prestados + Rend. de Aplicações Financeiras + Ganhos líquidos em renda variável + aluguéis recebidos",
    simples: "A RB6 mais o que se recebe como sócio ou titular de empresa do Simples (sem pró-labore, aluguéis e serviços).",
    aba: "BRVIII",
  },
  RB8: {
    nome: "Base de cálculo do IR",
    oficial: "RB8 = Base de Cálculo do Imposto de Renda",
    simples: "Só a base de cálculo do imposto de renda declarada.",
    aba: "BRIX",
  },
  RB9: {
    nome: "Sócio de MPE do Simples",
    oficial:
      "RB9 = Rendimento de sócio ou titular de microempresa ou empresa de pequeno porte optante pelo Simples Nacional, exceto pro labore, aluguéis e serviços prestados",
    simples: "Só o que se recebe como sócio ou titular de empresa do Simples (sem pró-labore, aluguéis e serviços).",
    aba: "BRX",
  },
  RB10: {
    nome: "Desconto simplificado",
    oficial: "RB10 = Desconto Simplificado",
    simples: "Ordena os declarantes pelo valor do desconto simplificado, e não por uma renda.",
    aba: "BRXI",
  },
};

export const DOCUMENTO_CONCEITOS =
  "Receita Federal, Distribuição da Renda por Centis AC2024 (centis-br-ac2024.xlsx), linha 2 de cada aba";

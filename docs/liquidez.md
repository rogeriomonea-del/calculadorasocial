# Liquidez (patrimônio em investimentos)

Régua de "quanto tenho investido". No Brasil não há distribuição pública de pessoas por saldo investido, então
a régua brasileira é feita de **marcos e referências**; só os EUA têm percentil de verdade (SCF).

## Fontes (todas no release 2026-12-04)

- **ANBIMA Raio X do Investidor, 8ª ed.** (dados de 2024): 37% da população de 16 anos ou mais investe (cerca
  de 59 milhões, aproximado; inclui poupança), 20% só têm poupança. Cada indicador traz página e trecho.
- **ANBIMA Private** (out/2026): piso de capacidade financeira de R$ 5 milhões (critério avaliado pela
  instituição) e 212.368 CPFs distintos. Volume e contas incluem pessoas jurídicas.
- **ANBIMA Varejo** (out/2026): volume e contas por segmento e produto. Conta não é pessoa e há dupla
  contagem; o critério de alta renda é de cada instituição.
- **Receita Federal**: centis de renda (RB4) com a média de aplicações ("Financeiros") por declarante, e
  valor declarado por tipo de aplicação (Tab20), ano-calendário 2024, valor declarado em 31/12 ao custo.
- **Fed, SCF 2025**: distribuições de ativos financeiros (FIN, inclui aposentadoria) e de contas de transação
  (LIQ) das famílias americanas, em US$ de 2025.

## Rotas

- `GET /api/v1/liquidez`: marcos, varejo, centis da Receita, bens por tipo, percentis dos EUA (em US$ e em R$
  por PPC e por câmbio) e lacunas. Com cache/ETag.
- `POST /api/v1/liquidez/comparacao`: corpo `{perfil}`; usa o campo opcional `investimentos` do perfil (as
  outras camadas o ignoram). Sem cache, nada do perfil em log.

## O que a régua é e o que não é

- É uma lista de marcos e referências em universos separados. Não há percentil brasileiro de investimentos.
- A Receita ordena por **renda**, não por patrimônio; a média é de quem tem aquela renda e é puxada por poucos
  saldos altos (média, não mediana).
- O piso Private é capacidade financeira avaliada pela instituição, não saldo: atingir R$ 5 milhões não
  coloca ninguém no segmento.
- Os EUA são famílias, não pessoas, e FIN inclui contas de aposentadoria.
- A fração de adultos do Private usa a população de 16+ publicada no Raio X (160,1 milhões); é aproximada
  (anos diferentes, população arredondada).
- O censo de depósitos por faixa do FGC não foi obtido.

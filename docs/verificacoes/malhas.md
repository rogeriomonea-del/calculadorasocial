# Verificação — fonte `malhas`

Arquivos baixados em 2026-12-01 (`calc-data fetch --fonte malhas`).

| Arquivo | URL | bytes | sha256 |
|---|---|---|---|
| `ibge_malha_br_uf.geojson` | API de malhas v3 do IBGE, `paises/BR`, `qualidade=minima`, `intrarregiao=UF` | 98 502 | `07c671aa…7c0f` |
| `ne_110m_admin_0_countries.geojson` | Natural Earth 1:110m, branch `master` do GitHub | 838 726 | `6866c877…977f` |
| `ibge_localidades_estados.json` | API de localidades v1 do IBGE (a mesma da fonte `ufs`) | 2 446 | `7ca1368d…6596` |

## UFs (`malhas/br_ufs.geojson`)

- 27 features, `properties` só com `codarea` (de `11` a `53`); 22 `Polygon` e 5 `MultiPolygon`
  (16 AP, 21 MA, 33 RJ, 35 SP, 41 PR).
- Os 27 `codarea` são os 27 `id` da API de localidades; `sigla` e `nome` vêm de lá.
- Geometria copiada sem mudança (a API já entrega 4 casas decimais). Saída: 99 358 bytes.

## Mundo (`malhas/mundo.geojson`)

- 177 features (148 `Polygon`, 29 `MultiPolygon`), `BRA` e `USA` presentes.
- `ISO_A3 = "-99"` em 5 países; o código usado:

| NAME | ISO_A3 | ISO_A3_EH | ADM0_A3 | usado |
|---|---|---|---|---|
| Norway | -99 | NOR | NOR | NOR (ISO_A3_EH) |
| France | -99 | FRA | FRA | FRA (ISO_A3_EH) |
| N. Cyprus | -99 | -99 | CYN | CYN (ADM0_A3; não é código ISO) |
| Somaliland | -99 | -99 | SOL | SOL (ADM0_A3; não é código ISO) |
| Kosovo | -99 | -99 | KOS | KOS (ADM0_A3; não é código ISO) |

  Nos outros 172 países `ISO_A3` é usado como está. Outras três diferenças entre ISO_A3 e ADM0_A3
  não mudam nada aqui: W. Sahara (ESH × SAH), Palestine (PSE × PSX), S. Sudan (SSD × SDS).
- Coordenadas arredondadas a 2 casas; 59 posições consecutivas repetidas foram removidas.
- Um polígono some no arredondamento: o primeiro polígono da Coreia do Norte, um triângulo de
  ~1e-6 grau em (130.78, 42.22). Ele sai da geometria; o evento `malhas_poligono_removido` fica
  no log. Os outros polígonos do país seguem.
- Saída: 177 360 bytes, abaixo do alvo de 350 KB.

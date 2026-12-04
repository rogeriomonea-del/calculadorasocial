/**
 * Parte de mapas do ECharts, carregada só quando um mapa aparece (`import()` dinâmico): o
 * MapChart e as malhas GeoJSON (servidas de /maps, copiadas do release por
 * `scripts/copiar-malhas.mjs`) não entram no chunk inicial.
 */
import { MapChart } from "echarts/charts";

import { echarts } from "./echarts";

echarts.use([MapChart]);

export type NomeMalha = "br_ufs" | "mundo";

const carregadas = new Map<NomeMalha, Promise<void>>();

/** Baixa a malha e registra no ECharts (uma vez por sessão). */
export function carregarMalha(nome: NomeMalha): Promise<void> {
  let pendente = carregadas.get(nome);
  if (!pendente) {
    pendente = fetch(`/maps/${nome}.geojson`)
      .then((resp) => {
        if (!resp.ok) throw new Error(`Malha ${nome}: HTTP ${resp.status}`);
        return resp.json();
      })
      .then((geojson: { type: string; features: { properties?: Record<string, unknown> }[] }) => {
        // A Antártida não tem dado em nenhuma camada e ocupa um quarto da altura do mapa-múndi.
        const features = geojson.features.filter((f) => f.properties?.ISO_A3 !== "ATA");
        echarts.registerMap(nome, { ...geojson, features } as Parameters<typeof echarts.registerMap>[1]);
      });
    pendente.catch(() => carregadas.delete(nome));
    carregadas.set(nome, pendente);
  }
  return pendente;
}

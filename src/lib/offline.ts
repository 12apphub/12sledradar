// Offline maps: Mapbox map tiles for an area plus our OSM trails for the same area.
import Mapbox from '@rnmapbox/maps';

import { trailsFor } from '@/lib/trails';

export type Pack = { name: string; title: string; percentage: number; state: string; mb: number };

export async function listPacks(): Promise<Pack[]> {
  const packs = await Mapbox.offlineManager.getPacks();
  const out: Pack[] = [];
  for (const p of packs) {
    const s = await p.status().catch(() => null);
    const meta = (p.metadata ?? {}) as { title?: string };
    out.push({ name: p.name, title: meta.title ?? p.name, percentage: s ? Math.round(s.percentage) : 0, state: s && s.percentage >= 100 ? 'complete' : 'active', mb: s ? s.completedResourceSize / 1e6 : 0 });
  }
  return out;
}

export async function downloadArea(sw: number[], ne: number[], styleURL: string, title: string, onProgress: (pct: number) => void) {
  const name = 'area-' + Date.now();
  await Mapbox.offlineManager.createPack(
    { name, styleURL, bounds: [[ne[0], ne[1]], [sw[0], sw[1]]], minZoom: 9, maxZoom: 16, metadata: { title } },
    (_p, st) => onProgress(Math.round(st.percentage ?? 0)),
    () => onProgress(-1),
  );
  // Trails for the same area (up to about 40 × 40 km) are saved too.
  trailsFor([sw[0], sw[1]], [ne[0], ne[1]], fetch, 16).catch(() => null);
  return name;
}

export const deletePack = (name: string) => Mapbox.offlineManager.deletePack(name);

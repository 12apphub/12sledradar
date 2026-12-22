// Offline maps: Mapbox map tiles for an area plus our OSM trails for the same area.
import Mapbox from '@rnmapbox/maps';

import { deleteAreaTrails, offlineTrails as loadOffline, saveAreaTrails } from '@/lib/trails';

export const offlineTrails = loadOffline;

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
  // Trails for the same area (up to about 100 × 100 km) are saved on the phone too.
  await saveAreaTrails(name, [sw[0], sw[1]], [ne[0], ne[1]]).catch(() => 0);
  return name;
}

export const deletePack = async (name: string) => { deleteAreaTrails(name); await Mapbox.offlineManager.deletePack(name); };

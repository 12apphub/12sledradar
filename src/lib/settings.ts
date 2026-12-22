// App settings and the rider's garage, saved in the phone.
import { File, Paths } from 'expo-file-system';

import type { Mode } from '@/lib/theme';

export type Machine = { id: string; name: string; type: Mode };
export type Settings = { units: 'auto' | 'km' | 'mi'; garage: Machine[]; active: string | null; lastView: { sw: number[]; ne: number[]; zoom: number } | null };

const DEF: Settings = { units: 'auto', garage: [], active: null, lastView: null };
const file = () => new File(Paths.document, 'settings.json');
let st: Settings = DEF;
try { const f = file(); if (f.exists) st = { ...DEF, ...JSON.parse(f.textSync()) }; } catch { /* defaults */ }
const subs = new Set<() => void>();

export const settings = {
  get: () => st,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  set(n: Partial<Settings>, save = true) {
    st = { ...st, ...n };
    if (save) { try { file().write(JSON.stringify(st)); } catch { /* ignore */ } }
    subs.forEach((f) => f());
  },
  activeMachine: () => st.garage.find((m) => m.id === st.active) ?? null,
};

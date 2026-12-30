// App settings and the rider's garage, saved in the phone.
import { File, Paths } from 'expo-file-system';

import type { Mode } from '@/lib/theme';

export type Machine = { id: string; name: string; type: Mode };
// dev: random id of this phone, only for anti-spam limits on our server (no name, no account).
// shareRides: null = not asked yet; true/false = the rider's answer to "add my rides to the riding map".
export type Settings = { units: 'auto' | 'km' | 'mi'; garage: Machine[]; active: string | null; lastView: { sw: number[]; ne: number[]; zoom: number } | null;
  dev: string; shareRides: boolean | null; name: string };

const newId = () => Array.from({ length: 32 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
const DEF: Settings = { units: 'auto', garage: [], active: null, lastView: null, dev: '', shareRides: null, name: '' };
const file = () => new File(Paths.document, 'settings.json');
let st: Settings = DEF;
try { const f = file(); if (f.exists) st = { ...DEF, ...JSON.parse(f.textSync()) }; } catch { /* defaults */ }
if (!st.dev) { st = { ...st, dev: newId() }; try { file().write(JSON.stringify(st)); } catch { /* ignore */ } }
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

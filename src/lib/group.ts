// Group rides: friends join with a 6-letter code and see each other on the map; SOS reaches everyone.
// Positions go to our server (tiles.12apphub.com/api/group) every 10 s while the app is open, and every 20 s
// while a ride is being recorded with the screen off. A group and all its positions are deleted 24 h after last use.
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { AppState } from 'react-native';
import { File, Paths } from 'expo-file-system';

import { recorder } from '@/lib/recorder';
import { API } from '@/lib/riders';
import type { P } from '@/lib/rides';
import { settings } from '@/lib/settings';
import type { Mode } from '@/lib/theme';

export type Member = { mid: string; name: string; mode: Mode; lat: number | null; lon: number | null; ts: number | null; sos: boolean; me: boolean };
type Session = { code: string; mid: string; key: string };
export type GroupState = { session: Session | null; members: Member[]; sos: boolean; online: boolean; updated: number; error: string };

const file = () => new File(Paths.document, 'group.json');
let s: GroupState = { session: null, members: [], sos: false, online: true, updated: 0, error: '' };
try { const f = file(); if (f.exists) { const v = JSON.parse(f.textSync()); s = { ...s, session: v.session ?? null, sos: !!v.sos }; } } catch { /* none */ }
const subs = new Set<() => void>();
const set = (n: Partial<GroupState>) => {
  s = { ...s, ...n };
  try { file().write(JSON.stringify({ session: s.session, sos: s.sos })); } catch { /* ignore */ }
  subs.forEach((f) => f());
};
const seenSos = new Set<string>();
let onSos: (m: Member) => void = () => {};
let sosText = 'SOS';

async function call(path: string, body: Record<string, unknown>) {
  const r = await fetch(`${API}/group/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j: j as { code?: string; mid?: string; key?: string; error?: string; members?: Member[] } };
}

function got(members: Member[]) {
  for (const m of members) {
    if (m.sos && !m.me && !seenSos.has(m.mid)) {
      seenSos.add(m.mid);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => null);
      onSos(m);
      // With the phone in a pocket an alert on screen is not enough: a notification with sound.
      if (AppState.currentState !== 'active') {
        Notifications.scheduleNotificationAsync({ content: { title: `🆘 ${m.name}`, body: sosText, sound: 'default' }, trigger: null }).catch(() => null);
      }
    }
    if (!m.sos) seenSos.delete(m.mid);
  }
  set({ members, online: true, updated: Date.now(), error: '' });
}

let lastPos: [number, number] | null = null;
let lastPosAt = 0;
// The last group position, only while it is less than a minute old (never send an old place as "now").
const recentPos = () => (lastPos && Date.now() - lastPosAt < 60000 ? lastPos : null);
let lastSent = 0;
export async function position(): Promise<[number, number] | null> {
  const p = recorder.get().points.at(-1);
  if (p && Date.now() - p[3] < 60000) return [p[1], p[0]];
  try {
    const l = (await Location.getLastKnownPositionAsync({ maxAge: 30000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    if (l) return [l.coords.latitude, l.coords.longitude];
  } catch { /* none */ }
  return recentPos();
}

// One round: send my position (if known) and get everyone's.
// Rounds run one after another, so an older update can never overwrite a newer SOS on or off.
let queue: Promise<void> = Promise.resolve();
export function tick(pos?: [number, number] | null): Promise<void> {
  queue = queue.then(() => round(pos), () => round(pos));
  return queue;
}
async function round(pos?: [number, number] | null) {
  const ss = s.session;
  if (!ss) return;
  const at = pos === undefined ? await position() : pos;
  if (at && at !== lastPos) { lastPos = at; lastPosAt = Date.now(); }
  try {
    const mode = settings.activeMachine()?.type ?? recorder.get().mode;
    const r = at ? await call('pos', { ...ss, lat: +at[0].toFixed(5), lon: +at[1].toFixed(5), mode, sos: s.sos }) : await call('members', { ...ss, sos: s.sos });
    lastSent = Date.now();
    if (s.session !== ss) return; // left (or joined another group) while this was on the way
    if (r.status === 403) { set({ session: null, members: [], sos: false, error: 'ended' }); return; }
    if (r.j.members) got(r.j.members);
  } catch { if (s.session === ss) set({ online: false }); }
}

let timer: ReturnType<typeof setInterval> | null = null;
function loop(now = true) {
  if (timer) clearInterval(timer);
  timer = null;
  if (!s.session || AppState.currentState === 'background') return;
  if (now) tick().catch(() => null);
  timer = setInterval(() => { tick().catch(() => null); }, 10000);
}
AppState.addEventListener('change', () => loop());
// While recording with the screen off, the recorder's fixes keep friends up to date.
recorder.onFix((p: P) => {
  if (!s.session || AppState.currentState === 'active' || Date.now() - lastSent < 20000) return;
  lastSent = Date.now();
  tick([p[1], p[0]]).catch(() => null);
});

// Asked when joining a group, so an SOS can wake a phone in a pocket.
const askNotify = () => { Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } }).catch(() => null); };
Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

const errText = (status: number, e?: string) => (status === 404 ? 'nogroup' : status === 409 ? 'full' : e || 'net');

export const group = {
  get: () => s,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  onSos(f: (m: Member) => void, text: string) { onSos = f; sosText = text; },
  start: () => loop(),
  tick: () => tick(),
  async create(mode: Mode) {
    try {
      const r = await call('create', { name: settings.get().name, mode, dev: settings.get().dev });
      if (!r.j.code || !r.j.mid || !r.j.key) { set({ error: errText(r.status, r.j.error) }); return false; }
      set({ session: { code: r.j.code, mid: r.j.mid, key: r.j.key }, members: [], sos: false, error: '' });
      askNotify();
      await tick();
      loop(false);
      return true;
    } catch { set({ error: 'net' }); return false; }
  },
  async join(code: string, mode: Mode) {
    try {
      const r = await call('join', { code: code.trim().toUpperCase(), name: settings.get().name, mode, dev: settings.get().dev });
      if (!r.j.code || !r.j.mid || !r.j.key) { set({ error: errText(r.status, r.j.error) }); return false; }
      set({ session: { code: r.j.code, mid: r.j.mid, key: r.j.key }, members: [], sos: false, error: '' });
      askNotify();
      await tick();
      loop(false);
      return true;
    } catch { set({ error: 'net' }); return false; }
  },
  async leave() {
    const ss = s.session;
    set({ session: null, members: [], sos: false, error: '' });
    lastPos = null;
    loop(false);
    if (ss) await call('leave', { ...ss }).catch(() => null);
  },
  async setSos(on: boolean) { set({ sos: on }); await tick(); },
};

// Distance in metres between two lat/lon points.
export function metresBetween(a: [number, number], b: [number, number]) {
  const r = Math.PI / 180, dLa = (b[0] - a[0]) * r, dLo = (b[1] - a[1]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLo / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
// A fresh position for "send my location": recorder, then the phone's GPS, then the last group position.
export async function freshPosition(): Promise<[number, number] | null> {
  const p = recorder.get().points.at(-1);
  if (p && Date.now() - p[3] < 60000) return [p[1], p[0]];
  try {
    const l = (await Location.getLastKnownPositionAsync({ maxAge: 60000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
    if (l) return [l.coords.latitude, l.coords.longitude];
  } catch { /* none */ }
  return recentPos();
}
export const myLastPos = () => recentPos();

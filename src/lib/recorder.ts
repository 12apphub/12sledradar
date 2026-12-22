// Ride recorder.
// The button state changes at once; GPS starts behind it. Two sources feed the same track:
// a foreground watcher (instant points while the app is open) and a background task
// (keeps recording with the screen locked). Duplicate points are dropped by timestamp.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { File, Paths } from 'expo-file-system';

import { type P, type Ride, saveRide, stats } from '@/lib/rides';
import type { Mode } from '@/lib/theme';

const TASK = 'trailradar-record';
type State = { on: boolean; start: number; mode: Mode; points: P[] };
let st: State = { on: false, start: 0, mode: 'moto', points: [] };
const subs = new Set<() => void>();
// Immutable snapshot for React (useSyncExternalStore): a new object after every change.
let snap = { ...st, n: 0 };
const notify = () => { snap = { ...st, n: st.points.length }; subs.forEach((f) => f()); };
const cur = () => new File(Paths.document, 'recording.json');
let watcher: Location.LocationSubscription | null = null;
let sinceSave = 0;
let lastError = '';

function persist() {
  try { cur().write(JSON.stringify(st)); } catch { /* ignore */ }
  sinceSave = 0;
}

function add(locs: Location.LocationObject[]) {
  if (!st.on) return;
  let added = false;
  for (const l of locs) {
    if (l.coords.accuracy != null && l.coords.accuracy > 65) continue; // drop very bad fixes
    const p: P = [l.coords.longitude, l.coords.latitude, l.coords.altitude ?? 0, l.timestamp, l.coords.speed ?? -1];
    const last = st.points[st.points.length - 1];
    if (last && p[3] <= last[3]) continue;
    st.points.push(p);
    sinceSave++;
    added = true;
  }
  if (sinceSave >= 20) persist();
  if (added) notify();
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return;
  add(data.locations);
});

// Restore a recording that was running when the app was closed.
try {
  const f = cur();
  if (f.exists) { const s = JSON.parse(f.textSync()) as State; if (s.on) { st = s; snap = { ...st, n: st.points.length }; } }
} catch { /* ignore */ }

const BG: Location.LocationTaskOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  distanceInterval: 3,
  activityType: Location.ActivityType.OtherNavigation,
  pausesUpdatesAutomatically: false,
  showsBackgroundLocationIndicator: true,
  deferredUpdatesInterval: 0,
  deferredUpdatesDistance: 0,
  foregroundService: { notificationTitle: '12 TrailRadar', notificationBody: 'Recording your ride' },
};

async function startGps() {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) { lastError = 'permission'; return false; }
  // A first point right away, so even a very short recording has a position.
  Location.getLastKnownPositionAsync({ maxAge: 60000 }).then((l) => { if (l) add([{ ...l, timestamp: Date.now() }]); }).catch(() => null);
  if (!watcher) {
    watcher = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 3 }, (l) => add([l]))
      .catch((e) => { lastError = String(e); return null; });
  }
  try {
    if (!(await Location.hasStartedLocationUpdatesAsync(TASK))) await Location.startLocationUpdatesAsync(TASK, BG);
  } catch (e) { lastError = String(e); }
  return true;
}

async function stopGps() {
  watcher?.remove();
  watcher = null;
  try { if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK); } catch { /* ignore */ }
}

export const recorder = {
  get: () => snap,
  lastError: () => lastError,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },

  // Turns recording on immediately; returns false only if location access is denied.
  start(mode: Mode) {
    st = { on: true, start: Date.now(), mode, points: [] };
    persist();
    notify();
    return startGps().then((ok) => {
      if (!ok) { st = { on: false, start: 0, mode, points: [] }; try { cur().delete(); } catch { /* ignore */ } notify(); }
      return ok;
    });
  },

  async resumeIfNeeded() { if (st.on) await startGps(); },

  // Stops at once and saves whatever was recorded, however short.
  stop(): Ride {
    const end = Date.now();
    const { points, start, mode } = st;
    st = { on: false, start: 0, mode, points: [] };
    notify();
    stopGps();
    try { const f = cur(); if (f.exists) f.delete(); } catch { /* ignore */ }
    const d = new Date(start);
    const name = `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const ride: Ride = { id: String(start), name, mode, start, points, stats: stats(points, end) };
    if (!points.length) ride.stats.seconds = (end - start) / 1000;
    saveRide(ride);
    return ride;
  },
};

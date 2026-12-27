// Ride recorder.
// The button state changes at once; GPS starts behind it. Two sources feed the same track:
// a foreground watcher (instant points while the app is open) and a background task
// (keeps recording with the screen locked). Duplicate points are dropped by timestamp.
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { File, Paths } from 'expo-file-system';

import { dist, type P, type Ride, saveRide, stats } from '@/lib/rides';
import type { Mode } from '@/lib/theme';

const TASK = 'trailradar-record';
type State = { on: boolean; start: number; mode: Mode; points: P[] };
let st: State = { on: false, start: 0, mode: 'moto', points: [] };
const subs = new Set<() => void>();
// Immutable snapshot for React (useSyncExternalStore): a new object after every change.
// metres = live distance, counted point by point (the screen must never re-add the whole track: on a
// 4-hour ride that work grew with every point and iOS stopped the app in the background).
let metres = 0;
let snap = { ...st, n: 0, metres: 0 };
let lastNotify = 0;
let pending: ReturnType<typeof setTimeout> | null = null;
const emit = () => { pending = null; lastNotify = Date.now(); snap = { ...st, n: st.points.length, metres }; subs.forEach((f) => f()); };
// The screen is updated at most once a second, and not at all while the app is in the background.
const notify = (now = false) => {
  if (now) { if (pending) clearTimeout(pending); emit(); return; }
  if (AppState.currentState === 'background' || pending) return;
  const wait = 1000 - (Date.now() - lastNotify);
  if (wait <= 0) emit(); else pending = setTimeout(emit, wait);
};
AppState.addEventListener('change', (s) => { if (s === 'active') notify(true); else persist(); });
const cur = () => new File(Paths.document, 'recording.json');
let watcher: Location.LocationSubscription | null = null;
let lastSave = 0;
let lastError = '';

function persist() {
  try { cur().write(JSON.stringify(st)); } catch { /* ignore */ }
  lastSave = Date.now();
}

function add(locs: Location.LocationObject[]) {
  if (!st.on) return;
  let added = false;
  for (const l of locs) {
    if (l.coords.accuracy != null && l.coords.accuracy > 65) continue; // drop very bad fixes
    // Altitude 0 = unusable (missing or vertical error over 25 m); speed -1 = unknown.
    const va = l.coords.altitudeAccuracy;
    const alt = l.coords.altitude != null && (va == null || (va > 0 && va <= 25)) ? l.coords.altitude : 0;
    const p: P = [l.coords.longitude, l.coords.latitude, alt, l.timestamp, l.coords.speed != null && l.coords.speed >= 0 ? l.coords.speed : -1];
    const last = st.points[st.points.length - 1];
    if (last && p[3] <= last[3]) continue;
    if (last) {
      const d = dist(last, p), dt = (p[3] - last[3]) / 1000;
      if (p[4] >= 0 && p[4] < 0.5 && d < 20) continue; // standing still: GPS jitter
      if (d / dt > 105) continue; // a jump to a wrong position
      metres += d;
    }
    st.points.push(p);
    added = true;
  }
  // Saved to the phone every 30 seconds (and when the app goes to the background), so a crash loses little.
  if (added && Date.now() - lastSave > 30000) persist();
  if (added) notify();
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return;
  add(data.locations);
});

// Restore a recording that was running when the app was closed.
try {
  const f = cur();
  if (f.exists) { const s = JSON.parse(f.textSync()) as State; if (s.on) { st = s; metres = stats(s.points).metres; snap = { ...st, n: st.points.length, metres }; } }
} catch { /* ignore */ }

const BG: Location.LocationTaskOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  distanceInterval: 5,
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
    metres = 0;
    persist();
    notify(true);
    return startGps().then((ok) => {
      if (!ok) { st = { on: false, start: 0, mode, points: [] }; try { cur().delete(); } catch { /* ignore */ } notify(true); }
      return ok;
    });
  },

  async resumeIfNeeded() { if (st.on) await startGps(); },

  // Stops at once and saves whatever was recorded, however short.
  stop(): Ride {
    const end = Date.now();
    const { points, start, mode } = st;
    st = { on: false, start: 0, mode, points: [] };
    metres = 0;
    notify(true);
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

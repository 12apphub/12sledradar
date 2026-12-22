// Ride recorder. Uses background location updates so recording keeps going with the screen locked.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { File, Paths } from 'expo-file-system';

import { type P, type Ride, saveRide, stats } from '@/lib/rides';
import type { Mode } from '@/lib/theme';

const TASK = 'trailradar-record';
type State = { on: boolean; start: number; mode: Mode; points: P[] };
let st: State = { on: false, start: 0, mode: 'moto', points: [] };
const subs = new Set<() => void>();
const cur = () => new File(Paths.document, 'recording.json');
let sinceSave = 0;

function persist() {
  try { cur().write(JSON.stringify(st)); } catch { /* ignore */ }
  sinceSave = 0;
}

function add(locs: Location.LocationObject[]) {
  if (!st.on) return;
  for (const l of locs) {
    if (l.coords.accuracy != null && l.coords.accuracy > 50) continue; // drop bad fixes
    const p: P = [l.coords.longitude, l.coords.latitude, l.coords.altitude ?? 0, l.timestamp, l.coords.speed ?? -1];
    const last = st.points[st.points.length - 1];
    if (last && p[3] <= last[3]) continue;
    st.points.push(p);
    sinceSave++;
  }
  if (sinceSave >= 20) persist();
  subs.forEach((f) => f());
}

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return;
  add(data.locations);
});

// Restore a recording that was running when the app was closed.
try {
  const f = cur();
  if (f.exists) { const s = JSON.parse(f.textSync()) as State; if (s.on) st = s; }
} catch { /* ignore */ }

export const recorder = {
  get: () => st,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },

  async start(mode: Mode) {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (!fg.granted) return false;
    st = { on: true, start: Date.now(), mode, points: [] };
    persist();
    // "While using" permission is enough: iOS keeps recording with the screen locked and shows the blue location pill.
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.BestForNavigation,
      distanceInterval: 5,
      activityType: Location.ActivityType.OtherNavigation,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      foregroundService: { notificationTitle: '12 TrailRadar', notificationBody: 'Recording your ride' },
    });
    subs.forEach((f) => f());
    return true;
  },

  async resumeIfNeeded() {
    if (st.on && !(await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false))) {
      await Location.startLocationUpdatesAsync(TASK, {
        accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5,
        activityType: Location.ActivityType.OtherNavigation, pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
      }).catch(() => null);
    }
  },

  // Stops and saves. Returns the saved ride, or null when nothing was recorded.
  async stop(): Promise<Ride | null> {
    if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK);
    const end = Date.now();
    const { points, start, mode } = st;
    st = { on: false, start: 0, mode, points: [] };
    try { const f = cur(); if (f.exists) f.delete(); } catch { /* ignore */ }
    subs.forEach((f) => f());
    if (points.length < 2) return null;
    const d = new Date(start);
    const name = `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const ride: Ride = { id: String(start), name, mode, start, points, stats: stats(points, end) };
    saveRide(ride);
    return ride;
  },
};

// Route navigation: follows a saved route, measures progress and how far off the route you are.
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import type { Ride } from '@/lib/rides';

export const OFF_ROUTE_M = 40;
export const ARRIVED_M = 30;

type LL = [number, number]; // [lon, lat]

// Metres per degree near a latitude (good enough for distances under a few km between points).
const k = (lat: number) => ({ x: 111320 * Math.cos((lat * Math.PI) / 180), y: 110540 });

export type Progress = { offM: number; doneM: number; totalM: number; leftM: number; seg: number };

// Where along the line is `p`: nearest point on any segment, distance to it, and metres done / left.
export function progress(line: LL[], p: LL, hint = 0): Progress {
  const s = k(p[1]);
  const cum: number[] = [0];
  for (let i = 1; i < line.length; i++) {
    const dx = (line[i][0] - line[i - 1][0]) * s.x, dy = (line[i][1] - line[i - 1][1]) * s.y;
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  const totalM = cum[cum.length - 1] ?? 0;
  let best = { d: Infinity, done: 0, seg: 0 };
  // Prefer segments at or after the last known one, so a route that crosses itself does not jump back.
  for (let i = 1; i < line.length; i++) {
    const ax = line[i - 1][0] * s.x, ay = line[i - 1][1] * s.y, bx = line[i][0] * s.x, by = line[i][1] * s.y;
    const px = p[0] * s.x, py = p[1] * s.y;
    const vx = bx - ax, vy = by - ay, len2 = vx * vx + vy * vy;
    const tt = len2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2)) : 0;
    const d = Math.hypot(px - (ax + tt * vx), py - (ay + tt * vy)) + (i - 1 < hint ? 15 : 0);
    if (d < best.d) best = { d, done: cum[i - 1] + tt * Math.sqrt(len2), seg: i - 1 };
  }
  if (line.length === 1) {
    const d = Math.hypot((p[0] - line[0][0]) * s.x, (p[1] - line[0][1]) * s.y);
    best = { d, done: 0, seg: 0 };
  }
  const offM = best.seg < hint ? Math.max(0, best.d - 15) : best.d;
  return { offM, doneM: best.done, totalM, leftM: Math.max(0, totalM - best.done), seg: best.seg };
}

export type NavState = { route: Ride | null; line: LL[]; pos: LL | null; p: Progress | null; off: boolean; arrived: boolean };
let st: NavState = { route: null, line: [], pos: null, p: null, off: false, arrived: false };
const subs = new Set<() => void>();
const set = (n: Partial<NavState>) => { st = { ...st, ...n }; subs.forEach((f) => f()); };
let watcher: Location.LocationSubscription | null = null;
const TASK = 'trailradar-nav';

// Background updates keep the off-route warning working with the screen locked or the app in the background.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  const l = data.locations[data.locations.length - 1];
  onFix(l.coords.longitude, l.coords.latitude);
});

export function onFix(lon: number, lat: number) {
  if (!st.route) return;
  const pr = progress(st.line, [lon, lat], st.p?.seg ?? 0);
  const off = pr.offM > OFF_ROUTE_M;
  const arrived = st.arrived || (pr.leftM < ARRIVED_M && pr.offM < OFF_ROUTE_M && pr.totalM > ARRIVED_M);
  if (off && !st.off) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => null);
  if (arrived && !st.arrived) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => null);
  set({ pos: [lon, lat], p: pr, off, arrived });
}

export const nav = {
  get: () => st,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  start(route: Ride) {
    set({ route, line: route.points.map((q) => [q[0], q[1]] as LL), pos: null, p: null, off: false, arrived: false });
    activateKeepAwakeAsync('nav').catch(() => null); // screen stays on while navigating, like a handlebar GPS
    Location.requestForegroundPermissionsAsync().then(async (perm) => {
      if (!perm.granted || !st.route) return;
      watcher?.remove();
      watcher = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 3 },
        (l) => onFix(l.coords.longitude, l.coords.latitude)).catch(() => null);
      try {
        if (!(await Location.hasStartedLocationUpdatesAsync(TASK))) {
          await Location.startLocationUpdatesAsync(TASK, {
            accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 5, activityType: Location.ActivityType.OtherNavigation,
            pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true, deferredUpdatesInterval: 0, deferredUpdatesDistance: 0,
            foregroundService: { notificationTitle: '12 TrailRadar', notificationBody: 'Navigating' },
          });
        }
      } catch { /* foreground watcher still works */ }
    });
  },
  stop() {
    watcher?.remove();
    watcher = null;
    deactivateKeepAwake('nav');
    Location.hasStartedLocationUpdatesAsync(TASK).then((on) => (on ? Location.stopLocationUpdatesAsync(TASK) : null)).catch(() => null);
    set({ route: null, line: [], pos: null, p: null, off: false, arrived: false });
  },
};

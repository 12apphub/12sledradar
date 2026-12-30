// Drawing a route on the map: taps snap to the nearest trail and follow it between taps on the same trail;
// height comes from Open-Meteo's elevation service so the planned climb is known before riding.
import { dist, type P, type Ride, STATS_V, stats } from '@/lib/rides';
import type { Mode } from '@/lib/theme';

export type LL = [number, number]; // [lon, lat]
export type Snap = { at: LL; line: LL[] | null; seg: number }; // seg: index of the line segment the point lies on

const toP = (c: LL): P => [c[0], c[1], 0, 0, 0];
export const lengthOf = (pts: LL[]) => pts.reduce((a, c, i) => (i ? a + dist(toP(pts[i - 1]), toP(c)) : 0), 0);

// Nearest point on a segment, in a flat local projection (fine at trail scale).
function onSegment(p: LL, a: LL, b: LL): { at: LL; t: number } {
  const k = Math.cos((p[1] * Math.PI) / 180);
  const ax = a[0] * k, ay = a[1], bx = b[0] * k, by = b[1], px = p[0] * k, py = p[1];
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], t };
}

// Snaps a tap to the closest of the given trail lines, if one is within maxM metres.
export function snap(p: LL, lines: LL[][], maxM = 40): Snap {
  let best: Snap = { at: p, line: null, seg: -1 }, bestD = maxM;
  for (const line of lines) {
    for (let i = 0; i + 1 < line.length; i++) {
      const q = onSegment(p, line[i], line[i + 1]).at;
      const d = dist(toP(p), toP(q));
      if (d < bestD) { bestD = d; best = { at: q, line, seg: i }; }
    }
  }
  return best;
}

const sameLine = (a: LL[] | null, b: LL[] | null) => !!a && !!b && a.length === b.length && a[0][0] === b[0][0] && a[0][1] === b[0][1];

// The path from one snapped point to the next: along the trail when both lie on the same one, else straight.
export function leg(from: Snap, to: Snap): LL[] {
  if (!sameLine(from.line, to.line) || !to.line) return [to.at];
  const line = to.line;
  if (from.seg === to.seg) return [to.at];
  const out: LL[] = [];
  if (from.seg < to.seg) for (let i = from.seg + 1; i <= to.seg; i++) out.push(line[i]);
  else for (let i = from.seg; i > to.seg; i--) out.push(line[i]);
  out.push(to.at);
  return out;
}

// The whole drawn route from the snapped taps.
export function pathOf(snaps: Snap[]): LL[] {
  if (!snaps.length) return [];
  const out: LL[] = [snaps[0].at];
  for (let i = 1; i < snaps.length; i++) out.push(...leg(snaps[i - 1], snaps[i]));
  return out;
}

// Evenly spaced sample points along the path (for elevation), at most max of them.
export function sample(path: LL[], max = 300): LL[] {
  const total = lengthOf(path);
  if (path.length < 2 || total === 0) return path.slice();
  const step = Math.max(40, total / (max - 1));
  const out: LL[] = [path[0]];
  let need = step, acc = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], d = dist(toP(a), toP(b));
    while (acc + d >= need && out.length < max - 1) {
      const t = (need - acc) / d;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      need += step;
    }
    acc += d;
  }
  out.push(path[path.length - 1]);
  return out;
}

// Heights in metres for the points (Open-Meteo elevation, 100 per request). 0 where unknown.
export async function heights(pts: LL[]): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < pts.length; i += 100) {
    const part = pts.slice(i, i + 100);
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${part.map((p) => p[1].toFixed(5)).join(',')}&longitude=${part.map((p) => p[0].toFixed(5)).join(',')}`);
      const j = r.ok ? ((await r.json()) as { elevation?: number[] }) : {};
      out.push(...part.map((_, k) => (Number.isFinite(j.elevation?.[k]) ? (j.elevation![k] as number) || 0.1 : 0)));
    } catch { out.push(...part.map(() => 0)); }
  }
  return out;
}

// Total climb from sampled heights (10 m steps count, like recorded rides).
export function climbFrom(h: number[]) {
  let up = 0, ref: number | null = null;
  for (const v of h) {
    if (!v) continue;
    if (ref == null) ref = v;
    else if (v - ref >= 10) { up += v - ref; ref = v; } else if (ref - v >= 10) ref = v;
  }
  return up;
}

// A planned route saved like a ride, so it can be opened, shared as GPX and followed with Navigate.
export function planToRide(path: LL[], h: number[], pts: LL[], name: string, mode: Mode, now = Date.now()): Ride {
  // Heights belong to the sampled points; the saved track uses those (evenly spaced) points when available.
  const use = h.length === pts.length && pts.length > 1 ? pts : path;
  const points: P[] = use.map((c, i) => [c[0], c[1], use === pts ? h[i] : 0, now + i, -1]);
  const st = stats(points, now);
  st.metres = lengthOf(path);
  if (use === pts) st.climb = climbFrom(h);
  return { id: 'plan' + now, name, mode, start: now, points, stats: { ...st, seconds: 0, movingSeconds: 0, maxSpeed: 0, avgSpeed: 0 }, statsV: STATS_V, planned: true };
}

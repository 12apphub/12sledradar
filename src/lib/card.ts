// The picture of a ride for sharing: a Mapbox outdoor map with the track drawn on it (Static Images API).
import type { P } from '@/lib/rides';

// Google/Mapbox encoded polyline, precision 5 (lat, lon order).
export function encodePolyline(pts: [number, number][]) {
  let out = '', plat = 0, plon = 0;
  const enc = (v: number) => {
    let x = v < 0 ? ~(v << 1) : v << 1, s = '';
    while (x >= 0x20) { s += String.fromCharCode((0x20 | (x & 0x1f)) + 63); x >>= 5; }
    return s + String.fromCharCode(x + 63);
  };
  for (const [lon, lat] of pts) {
    const la = Math.round(lat * 1e5), lo = Math.round(lon * 1e5);
    out += enc(la - plat) + enc(lo - plon);
    plat = la; plon = lo;
  }
  return out;
}

// At most n points, evenly picked, always keeping the first and last.
export function thin(points: P[], n = 180): [number, number][] {
  if (points.length <= n) return points.map((p) => [p[0], p[1]]);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) { const p = points[Math.round((i * (points.length - 1)) / (n - 1))]; out.push([p[0], p[1]]); }
  return out;
}

export function cardMapUrl(points: P[], token: string, w = 540, h = 675) {
  const pts = thin(points);
  if (pts.length < 2) return null;
  const line = encodeURIComponent(encodePolyline(pts));
  const a = pts[0], z = pts[pts.length - 1];
  const f = (c: [number, number]) => `${c[0].toFixed(5)},${c[1].toFixed(5)}`;
  const overlay = `path-9+000000-0.45(${line}),path-5+ff7a1a-1(${line}),pin-s+4cd964(${f(a)}),pin-s+e5322d(${f(z)})`;
  return `https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/${overlay}/auto/${w}x${h}@2x?padding=70,50,240,50&logo=false&access_token=${token}`;
}

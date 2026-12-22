// Number formatting shared by the map and the ride list.
export const IMPERIAL = /-(US|LR|MM)\b/.test(Intl.NumberFormat().resolvedOptions().locale);

export function fmtDist(m: number) {
  if (IMPERIAL) return `${(m / 1609.34).toFixed(m < 16093 ? 2 : 1)} mi`;
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`;
}

export function fmtTime(sec: number) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
}

export const fmtSpeed = (ms: number) => (IMPERIAL ? `${Math.round(ms * 2.23694)} mph` : `${Math.round(ms * 3.6)} km/h`);
export const fmtClimb = (m: number) => (IMPERIAL ? `${Math.round(m * 3.28084)} ft` : `${Math.round(m)} m`);

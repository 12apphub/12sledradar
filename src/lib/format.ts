// Number formatting shared by the map and the ride list.
import { settings } from '@/lib/settings';

export const LOCALE_IMPERIAL = /-(US|LR|MM)\b/.test(Intl.NumberFormat().resolvedOptions().locale);
// Units: the rider's choice in Me, otherwise the phone's region.
export const imperial = () => { const u = settings.get().units; return u === 'mi' || (u === 'auto' && LOCALE_IMPERIAL); };

export function fmtDist(m: number) {
  if (imperial()) return `${(m / 1609.34).toFixed(m < 16093 ? 2 : 1)} mi`;
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`;
}

export function fmtTime(sec: number) {
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(mm)}:${p(ss)}` : `${mm}:${p(ss)}`;
}

export const fmtSpeed = (ms: number) => (imperial() ? `${Math.round(ms * 2.23694)} mph` : `${Math.round(ms * 3.6)} km/h`);
export const fmtClimb = (m: number) => (imperial() ? `${Math.round(m * 3.28084)} ft` : `${Math.round(m)} m`);
export const fmtTemp = (c: number) => (imperial() ? `${Math.round(c * 1.8 + 32)}°F` : `${Math.round(c)}°C`);
export const fmtWind = (kmh: number) => (imperial() ? `${Math.round(kmh / 1.609)} mph` : `${Math.round(kmh)} km/h`);
export const fmtRain = (mm: number) => (imperial() ? `${(mm / 25.4).toFixed(2)} in` : `${mm.toFixed(1)} mm`);

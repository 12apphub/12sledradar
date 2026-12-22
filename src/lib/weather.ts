// "Can I ride today?": a 1–10 score from Open-Meteo weather (mud from the last 48 h of rain, temperature, wind, storms).
// Open-Meteo free tier is for non-commercial use; the paid plan is needed before the app is sold.

export type Reason = { key: 'mud' | 'rainNow' | 'storm' | 'cold' | 'hot' | 'wind' | 'snow' | 'good'; minus: number; value?: number };
export type DayScore = { date: string; score: number; tmax: number; tmin: number; rain: number; gust: number; code: number; reasons: Reason[] };
export type Today = { score: number; reasons: Reason[]; temp: number; wind: number; gust: number; code: number; rain48: number; sunset: string; days: DayScore[] };

const STORM = (c: number) => c >= 95;
const SNOW = (c: number) => (c >= 71 && c <= 77) || c === 85 || c === 86;

export function mudPenalty(mm: number) { return mm >= 20 ? 4 : mm >= 10 ? 3 : mm >= 5 ? 2 : mm >= 2 ? 1 : 0; }
export function tempPenalty(c: number): Reason | null {
  if (c < 0) return { key: 'cold', minus: 2, value: c };
  if (c < 5) return { key: 'cold', minus: 1, value: c };
  if (c > 35) return { key: 'hot', minus: 2, value: c };
  if (c > 30) return { key: 'hot', minus: 1, value: c };
  return null;
}
export function windPenalty(g: number) { return g > 60 ? 3 : g > 45 ? 2 : g > 35 ? 1 : 0; }

function score(r: Reason[]) { return Math.max(1, Math.min(10, 10 - r.reduce((a, b) => a + b.minus, 0))); }

type OM = {
  current: { temperature_2m: number; wind_speed_10m: number; wind_gusts_10m: number; weather_code: number };
  hourly: { time: string[]; precipitation: number[]; weather_code: number[]; wind_gusts_10m: number[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[]; wind_gusts_10m_max: number[]; sunset: string[] };
};

// nowIso: the current local hour as Open-Meteo writes it ("2026-12-22T12:00"), so tests can fix the time.
export function compute(j: OM, nowIso: string): Today {
  const h = j.hourly;
  let i = h.time.findIndex((x) => x >= nowIso);
  if (i < 0) i = h.time.length - 1;
  const sum = (a: number, b: number) => h.precipitation.slice(Math.max(0, a), Math.max(0, b)).reduce((x, y) => x + (y || 0), 0);
  // Rain in the last 24 h counts fully, 24–48 h ago counts half: older rain has partly dried.
  const rain48 = sum(i - 24, i) + 0.5 * sum(i - 48, i - 24);
  const next3 = sum(i, i + 3);
  const codes6 = h.weather_code.slice(i, i + 6);
  const reasons: Reason[] = [];
  const mud = mudPenalty(rain48);
  if (mud) reasons.push({ key: 'mud', minus: mud, value: rain48 });
  if (next3 > 1) reasons.push({ key: 'rainNow', minus: 2, value: next3 });
  if (codes6.some(STORM)) reasons.push({ key: 'storm', minus: 4 });
  const tp = tempPenalty(j.current.temperature_2m);
  if (tp) reasons.push(tp);
  const wp = windPenalty(j.current.wind_gusts_10m);
  if (wp) reasons.push({ key: 'wind', minus: wp, value: j.current.wind_gusts_10m });
  if (SNOW(j.current.weather_code)) reasons.push({ key: 'snow', minus: 2 });
  if (!reasons.length) reasons.push({ key: 'good', minus: 0 });

  const d = j.daily;
  const today = nowIso.slice(0, 10);
  const days: DayScore[] = [];
  for (let k = 0; k < d.time.length; k++) {
    if (d.time[k] < today) continue;
    const r: Reason[] = [];
    const wet = (d.precipitation_sum[k] || 0) + 0.5 * (d.precipitation_sum[k - 1] || 0);
    const m = mudPenalty(wet);
    if (m) r.push({ key: 'mud', minus: m, value: wet });
    if (STORM(d.weather_code[k])) r.push({ key: 'storm', minus: 4 });
    const t2 = tempPenalty((d.temperature_2m_max[k] + d.temperature_2m_min[k]) / 2);
    if (t2) r.push(t2);
    const w2 = windPenalty(d.wind_gusts_10m_max[k]);
    if (w2) r.push({ key: 'wind', minus: w2, value: d.wind_gusts_10m_max[k] });
    if (SNOW(d.weather_code[k])) r.push({ key: 'snow', minus: 2 });
    days.push({ date: d.time[k], score: score(r), tmax: d.temperature_2m_max[k], tmin: d.temperature_2m_min[k], rain: d.precipitation_sum[k], gust: d.wind_gusts_10m_max[k], code: d.weather_code[k], reasons: r });
  }
  const ti = d.time.indexOf(today);
  return { score: score(reasons), reasons, temp: j.current.temperature_2m, wind: j.current.wind_speed_10m, gust: j.current.wind_gusts_10m,
    code: j.current.weather_code, rain48, sunset: ti >= 0 ? d.sunset[ti] : '', days: days.slice(0, 3) };
}

export async function fetchToday(lat: number, lon: number, fetcher: typeof fetch = fetch): Promise<Today> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
    '&current=temperature_2m,wind_speed_10m,wind_gusts_10m,weather_code' +
    '&hourly=precipitation,weather_code,wind_gusts_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max,sunset' +
    '&past_days=2&forecast_days=3&timezone=auto';
  const r = await fetcher(u);
  if (!r.ok) throw new Error('weather ' + r.status);
  const j = (await r.json()) as OM & { current: { time: string } };
  return compute(j, j.current.time.slice(0, 13) + ':00');
}

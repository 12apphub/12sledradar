import { expect, test } from '@jest/globals';

import { compute } from '../src/lib/weather';

function payload(rainPast: number[], opts: { temp?: number; gust?: number; code?: number; stormNext?: boolean } = {}) {
  const time: string[] = [];
  const start = Date.UTC(2026, 11, 20, 0);
  for (let i = 0; i < 24 * 5; i++) time.push(new Date(start + i * 3600e3).toISOString().slice(0, 13) + ':00');
  const now = 48 + 12; // 2026-12-22T12:00
  const precipitation = time.map((_, i) => (i < now ? rainPast[now - 1 - i] ?? 0 : 0));
  const weather_code = time.map((_, i) => (opts.stormNext && i >= now && i < now + 3 ? 95 : 1));
  return {
    j: {
      current: { temperature_2m: opts.temp ?? 15, wind_speed_10m: 10, wind_gusts_10m: opts.gust ?? 20, weather_code: opts.code ?? 1 },
      hourly: { time, precipitation, weather_code, wind_gusts_10m: time.map(() => 20) },
      daily: { time: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'], weather_code: [1, 1, 1, 1, 1],
        temperature_2m_max: [15, 15, 15, 15, 15], temperature_2m_min: [5, 5, 5, 5, 5], precipitation_sum: [0, 0, 0, 0, 0],
        wind_gusts_10m_max: [20, 20, 20, 20, 20], sunset: ['', '', '2026-12-22T17:00', '', ''] },
    },
    now: time[now],
  };
}

test('dry, mild day scores 10', () => {
  const { j, now } = payload([]);
  const r = compute(j, now);
  expect(r.score).toBe(10);
  expect(r.reasons[0].key).toBe('good');
  expect(r.days).toHaveLength(3);
  expect(r.sunset).toBe('2026-12-22T17:00');
});

test('heavy rain in the last day means mud', () => {
  const { j, now } = payload(Array(12).fill(2)); // 24 mm in the last 12 h
  const r = compute(j, now);
  expect(r.score).toBe(6);
  expect(r.reasons.find((x) => x.key === 'mud')?.minus).toBe(4);
});

test('storm, cold and wind add up, never below 1', () => {
  const { j, now } = payload(Array(24).fill(1), { temp: -5, gust: 70, stormNext: true });
  const r = compute(j, now);
  expect(r.reasons.map((x) => x.key).sort()).toEqual(['cold', 'mud', 'storm', 'wind']);
  expect(r.score).toBe(1);
});

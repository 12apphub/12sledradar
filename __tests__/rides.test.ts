import { describe, expect, it, jest } from '@jest/globals';
import { climbOf, maxSpeedOf, parseGpx, stats, type P } from '@/lib/rides';

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: { document: { uri: 'doc' }, cache: { uri: 'cache' } } }));

// A 100 km drive: 600 m -> 1000 m -> 800 m, GPS noise of +-8 m, altitude dropouts (0) and one 229 km/h spike.
function drive(): P[] {
  const pts: P[] = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const n = 4000;
  for (let i = 0; i < n; i++) {
    const f = i / n;
    const ground = f < 0.6 ? 600 + 400 * (f / 0.6) : 1000 - 200 * ((f - 0.6) / 0.4);
    const alt = i % 37 === 0 ? 0 : ground + rnd() * 16;
    const speed = i === 1500 ? 63.6 : 25 + rnd() * 4; // ~90 km/h, one wrong reading
    pts.push([23.3 + f * 1.25, 42.7, alt, i * 1000 * (100000 / n / 25), speed]);
  }
  return pts;
}

describe('ride stats', () => {
  const s = stats(drive());

  it('climb is close to the real 400 m, not thousands', () => {
    expect(s.climb).toBeGreaterThan(360);
    expect(s.climb).toBeLessThan(470);
  });

  it('a single wrong speed reading is not the top speed', () => {
    expect(s.maxSpeed * 3.6).toBeLessThan(110);
    expect(s.maxSpeed * 3.6).toBeGreaterThan(90);
  });

  it('distance and moving time are right', () => {
    expect(s.metres / 1000).toBeGreaterThan(100);
    expect(s.metres / 1000).toBeLessThan(105);
    expect(s.movingSeconds).toBeGreaterThan(s.seconds * 0.95);
  });

  it('standing still adds no distance and no climb', () => {
    const still: P[] = Array.from({ length: 300 }, (_, i) => [23.3 + (i % 3) * 0.00005, 42.7, 600 + (i % 5) * 3, i * 1000, 0.1]);
    const st = stats(still);
    expect(st.metres).toBeLessThan(1);
    expect(st.climb).toBe(0);
    expect(st.movingSeconds).toBe(0);
  });

  it('long gaps while driving (screen locked) still count as moving', () => {
    const pts: P[] = [[23.3, 42.7, 600, 0, 25], [23.3, 42.7, 600, 1000, 25], [23.0 + 0.3 + 0.0306, 42.7, 600, 121000, 25]];
    expect(stats(pts).movingSeconds).toBeGreaterThanOrEqual(120);
  });

  it('a planned GPX route without times keeps its distance and climb', () => {
    const pts = Array.from({ length: 60 }, (_, i) => `<rtept lat="42.7" lon="${(23.3 + i * 0.0122).toFixed(4)}"><ele>${i === 30 ? 1500 : 1200}</ele></rtept>`).join('');
    const r = parseGpx(`<gpx>${pts}</gpx>`, 'plan', 'moto');
    expect(r!.stats.metres / 1000).toBeGreaterThan(55);
    expect(r!.stats.climb).toBeGreaterThan(290);
  });

  it('one wrong first fix far away does not lose the ride or add fake distance', () => {
    const pts: P[] = [[23.7, 42.7, 600, 0, -1]]; // stale position ~33 km east
    for (let i = 1; i <= 300; i++) pts.push([23.3 + i * 0.0003, 42.7, 600, i * 1000, 20]);
    const st = stats(pts);
    expect(st.metres / 1000).toBeGreaterThan(7);
    expect(st.metres / 1000).toBeLessThan(8);
  });

  it('phones that report speed 0 without a real speed still count the movement', () => {
    const pts: P[] = Array.from({ length: 200 }, (_, i) => [23.3 + i * 0.00006, 42.7, 600, i * 1000, 0]);
    const st = stats(pts);
    expect(st.metres).toBeGreaterThan(900);
    expect(st.maxSpeed).toBeGreaterThan(4);
  });

  it('helpers', () => {
    expect(climbOf([[0, 0, 0, 0, -1], [0, 0, 0, 1, -1]])).toBe(0);
    expect(maxSpeedOf([10, 80, 10, 11, 12])).toBe(10);
  });
});

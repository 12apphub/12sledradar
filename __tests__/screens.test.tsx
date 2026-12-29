// Today and Me screens render real content (no "coming soon"), and the garage sets the active machine.
import { expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  const join = (...a: any[]) => a.map((x) => (typeof x === 'string' ? x : x.uri)).join('/');
  class File { uri: string; constructor(...a: any[]) { this.uri = join(...a); }
    get exists() { return mockFiles.has(this.uri); } get name() { return this.uri.split('/').pop(); }
    write(s: string) { mockFiles.set(this.uri, s); } textSync() { return mockFiles.get(this.uri) ?? ''; } delete() { mockFiles.delete(this.uri); } }
  class Directory { uri: string; constructor(...a: any[]) { this.uri = join(...a); }
    get exists() { return true; } create() {} list() { return [...mockFiles.keys()].filter((k) => k.startsWith(this.uri + '/')).map((k) => new File(k)); } }
  return { File, Directory, Paths: { document: { uri: 'doc' }, cache: { uri: 'cache' } } };
});
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getLastKnownPositionAsync: jest.fn(async () => ({ coords: { latitude: 42.6, longitude: 23.3 } })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 42.6, longitude: 23.3 } })),
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-router', () => ({ useFocusEffect: (f: () => void) => { const R = require('react'); R.useEffect(() => { f(); }, []); } }));
jest.mock('@rnmapbox/maps', () => ({ __esModule: true, default: { offlineManager: { getPacks: jest.fn(async () => []), createPack: jest.fn(), deletePack: jest.fn() } } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import Me from '../src/app/me';
import Today from '../src/app/today';
import { settings } from '../src/lib/settings';

const hours = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2026, 11, 20) + i * 3600e3).toISOString().slice(0, 13) + ':00');
const weather = {
  current: { time: '2026-12-22T12:00', temperature_2m: 14, wind_speed_10m: 8, wind_gusts_10m: 15, weather_code: 1 },
  hourly: { time: hours, precipitation: hours.map(() => 0), weather_code: hours.map(() => 1), wind_gusts_10m: hours.map(() => 15) },
  daily: { time: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'], weather_code: [1, 1, 1, 1, 1], temperature_2m_max: [15, 15, 15, 15, 15],
    temperature_2m_min: [5, 5, 5, 5, 5], precipitation_sum: [0, 0, 0, 0, 0], wind_gusts_10m_max: [15, 15, 15, 15, 15], sunset: ['', '', '2026-12-22T16:59', '', ''] },
};

test('Today shows the ride score, reasons and 3 days', async () => {
  globalThis.fetch = jest.fn(async () => ({ ok: true, json: async () => weather })) as unknown as typeof fetch;
  await render(<Today />);
  await waitFor(() => expect(screen.getByText('Great day to ride')).toBeTruthy());
  expect(screen.getAllByText('10').length).toBe(4); // today + 3 days
  expect(screen.getByText(/Dry trails/)).toBeTruthy();
  expect(screen.getByText(/Sunset 16:59/)).toBeTruthy();
  expect(screen.queryByText(/Coming/)).toBeNull();
});

test('Me: add a machine to the garage and it becomes active', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => { buttons?.find((b) => b.text === 'ATV')?.onPress?.(); });
  (Alert as unknown as { prompt: unknown }).prompt = jest.fn((_t: string, _m: unknown, cb: (v: string) => void) => cb('Can-Am Outlander'));
  await render(<Me />);
  expect(screen.getByText(/Add your bike/)).toBeTruthy();
  await fireEvent.press(screen.getByText('+ Add a machine'));
  expect(settings.activeMachine()?.name).toBe('Can-Am Outlander');
  expect(settings.activeMachine()?.type).toBe('atv');
  expect(screen.getByText(/Can-Am Outlander/)).toBeTruthy();
  expect(screen.getByText('Download the area on the map')).toBeTruthy();
});

test('Me: the rider can switch sharing rides to the riding map on and off', async () => {
  settings.set({ shareRides: null }, false);
  await render(<Me />);
  fireEvent.press(screen.getByText('Add my rides to the riding map'));
  expect(settings.get().shareRides).toBe(true);
  await waitFor(() => expect(screen.getByText('On')).toBeTruthy());
  fireEvent.press(screen.getByText('Add my rides to the riding map'));
  expect(settings.get().shareRides).toBe(false);
});

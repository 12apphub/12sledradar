import { expect, jest, test } from '@jest/globals';

jest.mock('expo-keep-awake', () => ({ activateKeepAwakeAsync: jest.fn(async () => undefined), deactivateKeepAwake: jest.fn() }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: { Warning: 'w', Success: 's' } }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: false })), hasStartedLocationUpdatesAsync: jest.fn(async () => false), Accuracy: {}, ActivityType: {} }));

import { nav, onFix, progress } from '../src/lib/nav';
import type { Ride } from '../src/lib/rides';

// A straight 1 km route going east at latitude 42.65 (about 0.01222° of longitude).
const line: [number, number][] = [[23.3, 42.65], [23.30611, 42.65], [23.31222, 42.65]];

test('progress: start, middle, end and off-route distance', () => {
  expect(Math.round(progress(line, [23.3, 42.65]).totalM / 10)).toBe(100);
  const mid = progress(line, [23.30611, 42.65]);
  expect(Math.round(mid.doneM / 10)).toBe(50);
  expect(Math.round(mid.leftM / 10)).toBe(50);
  expect(mid.offM).toBeLessThan(1);
  const off = progress(line, [23.30611, 42.6505]); // ~55 m north of the route
  expect(Math.round(off.offM)).toBe(55);
});

test('navigation: off-route warning and arrival', () => {
  const ride = { id: '1', name: 'r', mode: 'moto', start: 0, points: line.map(([a, b]) => [a, b, 0, 0, 0]), stats: {} } as unknown as Ride;
  nav.start(ride);
  onFix(23.303, 42.65);
  expect(nav.get().off).toBe(false);
  expect(nav.get().arrived).toBe(false);
  onFix(23.303, 42.6508); // ~89 m off
  expect(nav.get().off).toBe(true);
  onFix(23.3121, 42.65); // near the end
  expect(nav.get().off).toBe(false);
  expect(nav.get().arrived).toBe(true);
  nav.stop();
  expect(nav.get().route).toBeNull();
});

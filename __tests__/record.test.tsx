// Presses Record and Stop on the map screen and checks the button and saved ride react at once.
import { expect, jest, test } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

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
let mockWatch: ((l: any) => void) | null = null;
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  watchPositionAsync: jest.fn(async (_o: any, cb: any) => { mockWatch = cb; return { remove: jest.fn() }; }),
  hasStartedLocationUpdatesAsync: jest.fn(async () => false),
  startLocationUpdatesAsync: jest.fn(async () => undefined),
  stopLocationUpdatesAsync: jest.fn(async () => undefined),
  Accuracy: { BestForNavigation: 6 }, ActivityType: { OtherNavigation: 4 },
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-keep-awake', () => ({ activateKeepAwakeAsync: jest.fn(async () => undefined), deactivateKeepAwake: jest.fn() }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(async () => undefined), notificationAsync: jest.fn(async () => undefined), ImpactFeedbackStyle: { Medium: 'm' }, NotificationFeedbackType: { Warning: 'w', Success: 's' } }));
jest.mock('expo-blur', () => ({ BlurView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { mapboxToken: 'pk.test' } } }));
const mockProps: Record<string, any> = {};
jest.mock('@rnmapbox/maps', () => {
  const C = ({ children }: any) => children ?? null;
  const MapView = (p: any) => { mockProps.map = p; return p.children; };
  const ShapeSource = (p: any) => { mockProps['src_' + p.id] = p; return p.children ?? null; };
  return { __esModule: true, default: { setAccessToken: jest.fn() }, Camera: C, UserTrackingMode: { Follow: 'normal', FollowWithCourse: 'course' }, LineLayer: C, LocationPuck: C, MapView, RasterDemSource: C, ShapeSource, Terrain: C, VectorSource: C };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import * as Location from 'expo-location';
import MapScreen from '../src/app/index';
import { listRides } from '../src/lib/rides';

const fix = (lon: number, lat: number, ts: number) => ({ coords: { longitude: lon, latitude: lat, altitude: 600, accuracy: 5, speed: 5 }, timestamp: ts });

test('Record starts at once, Stop stops at once and saves even a very short ride', async () => {
  await render(<MapScreen />);
  expect(screen.getByText('Record')).toBeTruthy();

  await fireEvent.press(screen.getByText('Record'));
  expect(screen.getByText('Stop')).toBeTruthy();
  // Background updates keep recording with the screen locked.
  expect(Location.startLocationUpdatesAsync).toHaveBeenCalledWith('trailradar-record', expect.anything());

  await act(async () => { mockWatch?.(fix(23.3, 42.65, Date.now())); mockWatch?.(fix(23.301, 42.65, Date.now() + 5000)); });
  expect(screen.getByText(/82 m|0.05 mi/)).toBeTruthy(); // ~82 m between the two fixes

  await fireEvent.press(screen.getByText('Stop'));
  expect(screen.getByText('Record')).toBeTruthy();
  expect(screen.getByText(/Ride saved/)).toBeTruthy();
  expect(listRides()).toHaveLength(1);

  // A recording with no GPS fix at all is still saved, without any "too short" message.
  await fireEvent.press(screen.getByText('Record'));
  await fireEvent.press(screen.getByText('Stop'));
  expect(screen.getByText('Record')).toBeTruthy();
  expect(listRides()).toHaveLength(2);
});

test('Navigate: pick a saved route, see distance left, go off route, end', async () => {
  await render(<MapScreen />);
  await fireEvent.press(screen.getByText('Navigate'));
  expect(screen.getByText('Choose a route to follow')).toBeTruthy();
  await fireEvent.press(screen.getAllByText(/Moto ·/)[0]);
  expect(screen.getByText('End')).toBeTruthy();

  await act(async () => { mockWatch?.(fix(23.3, 42.65, Date.now())); });
  expect(screen.getByText(/left · 0%/)).toBeTruthy();
  expect(Location.startLocationUpdatesAsync).toHaveBeenCalledWith('trailradar-nav', expect.anything());
  await act(async () => { mockWatch?.(fix(23.3005, 42.6510, Date.now())); });
  expect(screen.getByText(/Off route/)).toBeTruthy();

  await fireEvent.press(screen.getByText('End'));
  expect(screen.getByText('Navigate')).toBeTruthy();
});

test('Trails: zoomed out asks to zoom in; zoomed in loads OSM trails onto the map', async () => {
  globalThis.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ elements: [
    { type: 'way', id: 7, tags: { highway: 'track', tracktype: 'grade4', surface: 'dirt' }, geometry: [{ lat: 42.6001, lon: 23.3001 }, { lat: 42.601, lon: 23.301 }] },
  ] }) })) as unknown as typeof fetch;
  await render(<MapScreen />);
  await act(async () => { mockProps.map.onMapIdle({ properties: { bounds: { ne: [23.31, 42.61], sw: [23.29, 42.59] }, zoom: 9 } }); });
  expect(screen.getByText('Zoom in to see trails')).toBeTruthy();
  await act(async () => { mockProps.map.onMapIdle({ properties: { bounds: { ne: [23.305, 42.605], sw: [23.299, 42.599] }, zoom: 14 } }); });
  expect(mockProps.src_trails.shape.features.length).toBeGreaterThan(0);
  expect(mockProps.src_trails.shape.features[0].properties.cls).toBe('atv');
  // Tapping a trail shows what it is.
  await act(async () => { mockProps.src_trails.onPress({ features: [mockProps.src_trails.shape.features[0]] }); });
  expect(screen.getByText('Track')).toBeTruthy();
  expect(screen.getByText(/Surface: dirt/)).toBeTruthy();
});

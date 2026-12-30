// Group tab: start a group, invite, see friends, SOS both ways, wrong code, leave.
import { afterAll, beforeEach, expect, jest, test } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, AppState, Linking, Share } from 'react-native';

const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  const join = (...a: any[]) => a.map((x) => (typeof x === 'string' ? x : x.uri)).join('/');
  class File { uri: string; constructor(...a: any[]) { this.uri = join(...a); }
    get exists() { return mockFiles.has(this.uri); } write(s: string) { mockFiles.set(this.uri, s); } textSync() { return mockFiles.get(this.uri) ?? ''; } delete() { mockFiles.delete(this.uri); } }
  class Directory { uri: string; constructor(...a: any[]) { this.uri = join(...a); } get exists() { return true; } create() {} list() { return []; } }
  return { File, Directory, Paths: { document: { uri: 'doc' }, cache: { uri: 'cache' } } };
});
jest.mock('expo-location', () => ({
  getLastKnownPositionAsync: jest.fn(async () => ({ coords: { latitude: 42.6, longitude: 23.3 } })),
  getCurrentPositionAsync: jest.fn(async () => null),
  Accuracy: { Balanced: 3, BestForNavigation: 6 }, ActivityType: { OtherNavigation: 4 },
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: { Warning: 'w', Error: 'e' } }));
const mockNotify = jest.fn(async (_x: any) => 'id');
jest.mock('expo-notifications', () => ({ scheduleNotificationAsync: (x: any) => mockNotify(x), requestPermissionsAsync: jest.fn(async () => ({ granted: true })), setNotificationHandler: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import Group from '../src/app/group';
import { group } from '../src/lib/group';
import { settings } from '../src/lib/settings';

let members: any[] = [];
let sent: { path: string; body: any }[] = [];
let mode: 'ok' | 'nogroup' | 'gone' = 'ok';
beforeEach(() => {
  sent = []; mode = 'ok';
  members = [{ mid: 'me1', name: 'Kaloyan', mode: 'moto', lat: 42.6, lon: 23.3, ts: Date.now(), sos: false, me: true },
    { mid: 'f1', name: 'Ivo', mode: 'atv', lat: 42.61, lon: 23.3, ts: Date.now() - 120000, sos: false, me: false }];
  globalThis.fetch = jest.fn(async (url: string, o: any) => {
    const path = url.split('/api/group/')[1], body = JSON.parse(o.body);
    sent.push({ path, body });
    if (mode === 'nogroup' && path === 'join') return { status: 404, json: async () => ({ error: 'nogroup' }) };
    if (mode === 'gone') return { status: 403, json: async () => ({ error: 'auth' }) };
    if (path === 'create' || path === 'join') return { status: 200, json: async () => ({ code: 'K7M2QX', mid: 'me1', key: 'secret' }) };
    return { status: 200, json: async () => ({ code: 'K7M2QX', members }) };
  }) as unknown as typeof fetch;
});

test('no placeholder: the tab explains itself and asks for a name first', async () => {
  settings.set({ name: '' }, false);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await render(<Group />);
  expect(screen.queryByText(/Coming/)).toBeNull();
  await fireEvent.press(screen.getByText('Start a group ride'));
  expect(alert).toHaveBeenCalledWith('Your name in the group', expect.stringContaining('name'));
  expect(sent.length).toBe(0);
  alert.mockRestore();
});

test('start a group: code, invite, friends with distance', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
  await render(<Group />);
  await fireEvent.changeText(screen.getByLabelText('Your name in the group'), 'Kaloyan');
  await fireEvent.press(screen.getByText('Start a group ride'));
  await waitFor(() => expect(screen.getByText('K7M2QX')).toBeTruthy());
  expect(sent[0]).toMatchObject({ path: 'create', body: { name: 'Kaloyan' } });
  await waitFor(() => expect(screen.getByText(/Ivo/)).toBeTruthy());
  expect(screen.getByText(/away/)).toBeTruthy();
  const pos = sent.find((x) => x.path === 'pos');
  expect(pos?.body).toMatchObject({ code: 'K7M2QX', mid: 'me1', key: 'secret', lat: 42.6, lon: 23.3, sos: false });
  await fireEvent.press(screen.getByText('Invite friends'));
  expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('K7M2QX') });
});

test('SOS: hold sends it to the group, cancel stops it; a friend SOS raises an alarm', async () => {
  const alarm = jest.fn();
  group.onSos(alarm, 'needs help');
  await render(<Group />);
  await fireEvent(screen.getByLabelText('Hold for SOS'), 'longPress');
  await waitFor(() => expect(screen.getByText(/SOS sent to your group/)).toBeTruthy());
  expect(sent.filter((x) => x.path === 'pos').at(-1)?.body.sos).toBe(true);
  await fireEvent.press(screen.getByText('I am OK, cancel SOS'));
  expect(sent.filter((x) => x.path === 'pos').at(-1)?.body.sos).toBe(false);
  members[1].sos = true;
  await act(async () => { await group.tick(); });
  expect(alarm).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ivo' }));
  await act(async () => { await group.tick(); });
  expect(alarm).toHaveBeenCalledTimes(1); // one alarm per SOS, not every 10 s
});

test('emergency call button dials the local number', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  await render(<Group />);
  await fireEvent.press(screen.getByText(/📞 Call emergency/));
  expect(open).toHaveBeenCalledWith(expect.stringMatching(/^tel:(112|911|000|111)$/));
});

test('leave, then a wrong code shows a clear message', async () => {
  await render(<Group />);
  await fireEvent.press(screen.getByText('Leave the group'));
  expect(sent.at(-1)?.path).toBe('leave');
  mode = 'nogroup';
  await fireEvent.changeText(screen.getByLabelText('Code from a friend'), 'abc12z');
  await fireEvent.press(screen.getByText('Join'));
  expect(sent.at(-1)?.body.code).toBe('ABC12Z');
  await waitFor(() => expect(screen.getByText(/No group with this code/)).toBeTruthy());
});

test('SOS gets through without GPS; a friend SOS with the phone locked makes a notification', async () => {
  const Location = require('expo-location');
  Location.getLastKnownPositionAsync.mockResolvedValueOnce(null);
  await act(async () => { await group.join('K7M2QX', 'moto'); });
  Location.getLastKnownPositionAsync.mockResolvedValueOnce(null);
  sent = [];
  await act(async () => { await group.setSos(true); });
  expect(sent.at(-1)).toMatchObject({ path: 'members', body: { sos: true } });
  await act(async () => { await group.setSos(false); });
  Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
  members[1].sos = false;
  await act(async () => { await group.tick(); });
  members[1].sos = true;
  await act(async () => { await group.tick(); });
  expect(mockNotify).toHaveBeenCalledWith(expect.objectContaining({ content: expect.objectContaining({ title: '🆘 Ivo', sound: 'default' }) }));
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
});

test('leaving while an update is on the way leaves no friends behind', async () => {
  members[1].sos = false;
  let release: () => void = () => {};
  globalThis.fetch = jest.fn(async (url: string) => {
    if (url.endsWith('/leave')) return { status: 200, json: async () => ({ ok: true }) };
    await new Promise<void>((r) => { release = r; });
    return { status: 200, json: async () => ({ code: 'K7M2QX', members }) };
  }) as unknown as typeof fetch;
  const pending = group.tick();
  await new Promise((r) => setTimeout(r, 10));
  await act(async () => { await group.leave(); });
  release();
  await act(async () => { await pending; });
  expect(group.get().session).toBeNull();
  expect(group.get().members).toEqual([]);
  expect(group.get().error).toBe('');
});

test('send my location asks the GPS even outside a group', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
  await render(<Group />);
  await fireEvent.press(screen.getByText(/📍 Send my location/));
  await waitFor(() => expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('maps.apple.com/?ll=42.60000,23.30000') }));
});

test('an ended group clears itself', async () => {
  mode = 'ok';
  await act(async () => { await group.join('K7M2QX', 'moto'); });
  expect(group.get().session?.code).toBe('K7M2QX');
  mode = 'gone';
  await act(async () => { await group.tick(); });
  expect(group.get().session).toBeNull();
  expect(group.get().error).toBe('ended');
});

afterAll(async () => { await group.leave(); });

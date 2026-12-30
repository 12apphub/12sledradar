// "Share picture" of a ride: map URL with the track, numbers on the card, image goes to the share sheet.
import { expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('expo-file-system', () => ({ File: class {}, Directory: class {}, Paths: {} }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { mapboxToken: 'pk.test' } } }));
const mockShare = jest.fn(async (..._a: any[]) => undefined);
jest.mock('expo-sharing', () => ({ shareAsync: (...a: any[]) => mockShare(...a) }));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(async () => 'file:///tmp/card.jpg') }));
jest.mock('expo-image', () => { const { View } = require('react-native'); return { Image: (p: any) => { setTimeout(() => p.onLoad?.(), 0); return <View testID="map-image" {...p} />; } }; });

import { RideCard } from '../src/components/ride-card';
import { cardMapUrl, encodePolyline, thin } from '../src/lib/card';
import type { P, Ride } from '../src/lib/rides';

test('polyline encoding matches the published example', () => {
  expect(encodePolyline([[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]])).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
});

test('long tracks are thinned for the map URL, keeping start and end', () => {
  const pts: P[] = Array.from({ length: 5000 }, (_, i) => [23 + i * 1e-4, 42, 0, i, 0]);
  const th = thin(pts, 180);
  expect(th.length).toBe(180);
  expect(th[0][0]).toBe(23);
  expect(th[179][0]).toBeCloseTo(23 + 4999e-4, 6);
  const url = cardMapUrl(pts, 'pk.test')!;
  expect(url).toContain('api.mapbox.com/styles/v1/mapbox/outdoors-v12/static/');
  expect(url).toContain('pin-s+4cd964(23.00000,42.00000)');
  expect(url.length).toBeLessThan(8000);
});

test('the card shows the ride numbers and shares a picture', async () => {
  const points: P[] = Array.from({ length: 50 }, (_, i) => [23.3 + i * 1e-3, 42.6, 600, 1e12 + i * 1000, 5]);
  const ride: Ride = { id: '1', name: 'Vitosha', mode: 'moto', start: 1e12, points,
    stats: { metres: 12400, seconds: 3600, movingSeconds: 3000, climb: 540, maxSpeed: 15, avgSpeed: 4 } };
  await render(<RideCard ride={ride} onClose={() => {}} />);
  expect(screen.getByText(/Vitosha/)).toBeTruthy();
  expect(screen.getByText(/540 m|1772 ft/)).toBeTruthy();
  expect(screen.getByText('12 TrailRadar')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Share picture')).toBeTruthy());
  await fireEvent.press(screen.getByText('Share picture'));
  await waitFor(() => expect(mockShare).toHaveBeenCalledWith('file:///tmp/card.jpg', expect.objectContaining({ mimeType: 'image/jpeg' })));
});

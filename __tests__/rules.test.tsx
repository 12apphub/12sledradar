// Off-road rules: every country is complete in both languages, and the card picks the rider's country.
import { expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

jest.mock('expo-location', () => ({
  getLastKnownPositionAsync: jest.fn(async () => ({ coords: { latitude: 45.5, longitude: 25.0 } })),
  reverseGeocodeAsync: jest.fn(async () => [{ isoCountryCode: 'ro' }]),
}));

import { RulesCard } from '../src/components/rules-card';
import { RULES, ruleFor } from '../src/lib/rules';

test('every country has a status, text in English and Bulgarian, and only https links', () => {
  expect(RULES.length).toBeGreaterThanOrEqual(20);
  const codes = new Set<string>();
  for (const r of RULES) {
    expect(codes.has(r.code)).toBe(false); codes.add(r.code);
    expect(['open', 'limited', 'strict']).toContain(r.status);
    expect(r.en.length).toBeGreaterThan(0);
    expect(r.bg.length).toBe(r.en.length);
    expect(r.name.bg && r.name.en).toBeTruthy();
    if (r.link) expect(r.link).toMatch(/^https:\/\//);
  }
  expect(ruleFor('bg')?.name.en).toBe('Bulgaria');
  expect(ruleFor('ZZ')).toBeNull();
});

test('the card shows the rules for where the rider is, and other countries on request', async () => {
  await render(<RulesCard />);
  await waitFor(() => expect(screen.getByText(/Romania/)).toBeTruthy());
  expect(screen.getByText('Mostly banned')).toBeTruthy();
  expect(screen.getByText(/Forest Code/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Other countries ›'));
  await fireEvent.press(screen.getByText(/Norway/));
  expect(screen.getByText(/outfield/)).toBeTruthy();
});

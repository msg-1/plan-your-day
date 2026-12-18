import { expect, test } from 'vitest';
import { metresBetween, parseCoords, ring } from './geo';
import { addPick, pickLabel } from './picks';

const at = { lng: 78.3731, lat: 17.4588 };

test('parseCoords accepts lat,lng and rejects text and out-of-range values', () => {
  expect(parseCoords('17.4588, 78.3731')).toEqual({ lat: 17.4588, lng: 78.3731 });
  expect(parseCoords(' -33.86 151.21 ')).toEqual({ lat: -33.86, lng: 151.21 });
  expect(parseCoords('95, 200')).toBeNull();
  expect(parseCoords('Kondapur 500084')).toBeNull();
});

test('ring is closed and every point sits at the asked radius', () => {
  const pts = ring(at, 500).geometry.coordinates;
  expect(pts[0][0]).toBeCloseTo(pts[64][0], 9);
  for (const [lng, lat] of pts) expect(Math.abs(metresBetween(at, { lng, lat }) - 500)).toBeLessThanOrEqual(2);
});

test('picks keep their number when an earlier pick is removed, and are added only once', () => {
  let list = addPick([], { ...at, id: 'x' });
  list = addPick(list, { ...at, id: 'y', name: 'Western Pearl' });
  list = addPick(list, { ...at, id: 'z' });
  expect(addPick(list, { ...at, id: 'x' })).toBe(list);
  list = list.filter(p => p.id !== 'x');
  expect(list.map(pickLabel)).toEqual(['Western Pearl', 'Building 3']);
  expect(addPick(list, { ...at, id: 'w' }).map(pickLabel)).toEqual(['Western Pearl', 'Building 3', 'Building 4']);
});

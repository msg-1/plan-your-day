import { expect, test } from 'vitest';
import { buildingsNear, resultsNear } from './results';
import type { Offer } from './offers';

const pin = { lng: 78.3731, lat: 17.4588 };
const M = 1 / 111320;                                  // one metre of latitude
const square = (lat: number, lng = 78.3731) => ({ type: 'Polygon', coordinates: [[[lng, lat], [lng + 10 * M, lat], [lng + 10 * M, lat + 10 * M], [lng, lat + 10 * M], [lng, lat]]] });
const feature = (id: string, lat: number, name?: string) => ({ properties: { id, '@name': name }, geometry: square(lat) });

test('buildings near the pin are found once each, with their centre and name, and far ones are left out', () => {
  const found = buildingsNear([feature('near', 17.4588 + 100 * M, 'Rose Villa'), feature('near', 17.4588 + 100 * M), feature('far', 17.4588 + 900 * M),
    { properties: { id: 'dot' }, geometry: { type: 'Point', coordinates: [78.3731, 17.4588] } }], pin, 500);
  expect(found.map(b => b.id)).toEqual(['near']);
  expect(found[0].name).toBe('Rose Villa');
  expect(found[0].lat).toBeCloseTo(17.4588 + 105 * M, 6);
  expect(found[0].footprintM2).toBe(95);   // 10 m north-south by 9.5 m east-west at this latitude
});

test('results are the buildings that have something on offer, nearest first, with the lowest price and how far they are', () => {
  const offer = (price: number): Offer => ({ id: 'o' + price, kind: 'rent', buildingId: 'x', ...pin, title: 'Flat', price, details: '', photos: ['p.jpg'], example: true });
  const offersOf = (b: { id: string }) => b.id === 'empty' ? [] : b.id === 'two' ? [offer(30000), offer(21000)] : [offer(15000)];
  const at = (id: string, metres: number) => ({ id, lng: pin.lng, lat: pin.lat + metres * M });
  const list = resultsNear([at('two', 300), at('empty', 50), at('one', 120)], pin, offersOf);
  expect(list.map(r => [r.building.id, r.metres, r.from, r.offers.length])).toEqual([['one', 120, 15000, 1], ['two', 300, 21000, 2]]);
});

import { expect, test } from 'vitest';
import { exampleOffers, isListed } from './examples';

const ids = Array.from({ length: 400 }, (_, i) => 'building-' + i);
const listed = ids.filter(isListed), [h, a] = listed;

const house = { id: h, lng: 78.37, lat: 17.45, footprintM2: 140 };
const apartments = { id: a, lng: 78.38, lat: 17.46, footprintM2: 900 };

test('an independent house shows one example to rent, with rent, size in square yards, contact and a video', () => {
  const [only, ...rest] = exampleOffers(house, 'rent');
  expect(rest).toEqual([]);
  expect(only).toMatchObject({ kind: 'rent', example: true, buildingId: h, title: 'Independent house' });
  expect(only.price).toBeGreaterThan(0);
  expect(only.plotSqYd).toBeGreaterThan(0);
  expect(only.contact).toBeTruthy();
  expect(only.video).toBeTruthy();
  expect(only.photos.length).toBeGreaterThan(1);
});

test('an apartment building shows several example vacancies, each on its own floor', () => {
  const list = exampleOffers(apartments, 'rent');
  expect(list.length).toBeGreaterThanOrEqual(2);
  expect(list.every(o => o.example && o.floor != null)).toBe(true);
  expect(new Set(list.map(o => o.floor)).size).toBe(list.length);
  expect(new Set(list.map(o => o.id)).size).toBe(list.length);
});

test('examples for sale carry a price and a size, and the same building always shows the same examples', () => {
  const sale = exampleOffers(house, 'sale');
  expect(sale.length).toBe(1);
  expect(sale[0]).toMatchObject({ kind: 'sale', example: true });
  expect(sale[0].plotSqYd).toBeGreaterThan(0);
  expect(exampleOffers(house, 'sale')).toEqual(sale);
  expect(exampleOffers(apartments, 'rent')).toEqual(exampleOffers(apartments, 'rent'));
});

test('only some buildings carry examples, so a list of results means something', () => {
  expect(listed.length).toBeGreaterThan(400 * 0.05);
  expect(listed.length).toBeLessThan(400 * 0.2);
  const plain = ids.find(id => !isListed(id))!;
  expect(exampleOffers({ id: plain, lng: 78.37, lat: 17.45, footprintM2: 900 }, 'rent')).toEqual([]);
});

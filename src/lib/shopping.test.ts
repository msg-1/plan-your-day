import { expect, test } from 'vitest';
import { catalogue, covers, mallsAmong, matches, offerFor, readShops, shopsNear, type Shop } from './shopping';

const kondapur = { lng: 78.3731, lat: 17.4588 };
const M = 1 / 111320;
// Rows as scripts/shops-snapshot.mjs writes them; the first three are real rows from the Hyderabad file.
const file = { area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, shops: [
  ['a1', 'U.S. Polo Assn.', 'fashion', 78.36318, 17.45703, ''],
  ['a2', 'Sarath City Capital Mall', 'mall', 78.36333, 17.45745, ''],
  ['a3', 'Max', 'fashion', 78.39, 17.49, 'Max Fashion'],
  ['bad', 'No position', 'fashion'], 'junk', ['odd', 'Unknown kind', 'cafe', 78.37, 17.45, ''],
] };

test('the shop file is read into shops, skipping rows that are not shops', () => {
  const { area, shops } = readShops(file);
  expect(shops.map(s => s.id)).toEqual(['a1', 'a2', 'a3']);
  expect(shops[2]).toEqual({ id: 'a3', name: 'Max', kind: 'fashion', lng: 78.39, lat: 17.49, brand: 'Max Fashion' });
  expect(covers(area, kondapur)).toBe(true);
  expect(covers(area, { lng: 77.59, lat: 12.97 })).toBe(false);            // Bengaluru is outside the file
  expect(readShops(null).shops).toEqual([]);
});

test('shops within the range come nearest first with their distance, and a search matches name or brand', () => {
  const { shops } = readShops(file), near = shopsNear(shops, kondapur, 2);
  expect(near.map(s => [s.name, s.km])).toEqual([['Sarath City Capital Mall', 1.0], ['U.S. Polo Assn.', 1.1]]);
  expect(shopsNear(shops, kondapur, 5).map(s => s.name)).toContain('Max');
  expect(shops.filter(s => matches(s, 'max fash')).map(s => s.id)).toEqual(['a3']);
  expect(shops.filter(s => matches(s, ' POLO ')).map(s => s.id)).toEqual(['a1']);
  expect(shops.filter(s => matches(s, '')).length).toBe(3);
});

test('a mall is a mall mark with at least five shops around it, and it knows the shops inside', () => {
  const shop = (id: string, metres: number, kind: Shop['kind'] = 'fashion', name = 'Shop ' + id) => ({ id, name, kind, brand: '', lng: 78.37, lat: 17.45 + metres * M });
  const inside = ['s1', 's2', 's3', 's4', 's5'].map((id, i) => shop(id, 20 + i * 20));
  const list = shopsNear([shop('big', 0, 'mall', 'Lakeside Mall'), shop('twin', 60, 'mall', 'Lakeside entrance'), ...inside,
    shop('lonely', 3000, 'mall', 'Corner Store Mall'), shop('far', 3020),
    shop('brand', 6000, 'mall', 'AX Armani Exchange'), ...['b1', 'b2', 'b3', 'b4', 'b5'].map((id, i) => shop(id, 6010 + i * 10))], { lng: 78.37, lat: 17.45 }, 10);
  const malls = mallsAmong(list);
  expect(malls.map(m => m.name)).toEqual(['Lakeside Mall']);               // the twin mark is the same building; the lonely one has no shops; a brand store mislabelled as a mall is not one
  expect(malls[0].inside.map(s => s.id).sort()).toEqual(['s1', 's2', 's3', 's4', 's5']);
});

test('example offers: about two shops in five, the same every time, never on a mall itself', () => {
  const ids = Array.from({ length: 500 }, (_, i) => 'shop-' + i), withOffer = ids.filter(id => offerFor({ id, kind: 'fashion' }));
  expect(withOffer.length).toBeGreaterThan(150);
  expect(withOffer.length).toBeLessThan(250);
  expect(offerFor({ id: withOffer[0], kind: 'fashion' })).toEqual(offerFor({ id: withOffer[0], kind: 'fashion' }));
  expect(offerFor({ id: withOffer[0], kind: 'fashion' })!.text).toMatch(/^(Flat|Up to) \d0% off$/);
  expect(ids.every(id => offerFor({ id, kind: 'mall' }) === null)).toBe(true);
});

test('a shop shows example items that suit it, and its offer lowers their prices', () => {
  const ids = Array.from({ length: 200 }, (_, i) => 'shop-' + i);
  const on = ids.find(id => offerFor({ id, kind: 'sports' }))!, off = ids.find(id => !offerFor({ id, kind: 'sports' }))!;
  const items = catalogue({ id: on, kind: 'sports' }), percent = offerFor({ id: on, kind: 'sports' })!.percent;
  expect([...new Set(items.map(i => i.group))]).toEqual(['Shoes', 'Clothing', 'Gear']);
  expect(items.every(i => i.now === Math.round(i.price * (100 - percent) / 100) && i.now < i.price)).toBe(true);
  expect(catalogue({ id: off, kind: 'sports' }).every(i => i.now === i.price)).toBe(true);
  expect(catalogue({ id: on, kind: 'fashion' }).map(i => i.group)).toContain('Jeans');
  expect(catalogue({ id: on, kind: 'mall' })).toEqual([]);
  expect(new Set(items.map(i => i.id)).size).toBe(items.length);
});

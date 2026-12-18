import { expect, test } from 'vitest';
import { menuOf, orderText, orderTotal, readFood, tableAt } from './food';
import { offerFor } from './shopping';

const ids = Array.from({ length: 300 }, (_, i) => 'eat-' + i);

test('the food file is read into restaurants and cafés, skipping anything else', () => {
  const { places } = readFood({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, shops: [
    ['r1', 'Swagath Grand Hotel', 'restaurant', 78.51, 17.44, ''], ['c1', 'Cafe Coffee Day', 'cafe', 78.4, 17.45, 'Cafe Coffee Day'], ['x', 'A shop', 'fashion', 78.4, 17.4, ''] ] });
  expect(places.map(p => [p.id, p.kind])).toEqual([['r1', 'restaurant'], ['c1', 'cafe']]);
});

test('a menu has every course, suits the kind of place, is the same every time, and an offer lowers its prices', () => {
  const on = ids.find(id => offerFor({ id, kind: 'restaurant' }))!, off = ids.find(id => !offerFor({ id, kind: 'restaurant' }))!;
  const menu = menuOf({ id: on, kind: 'restaurant' }), percent = offerFor({ id: on, kind: 'restaurant' })!.percent;
  expect([...new Set(menu.map(d => d.course))]).toEqual(['Starters', 'Main course', 'Desserts', 'Drinks']);
  expect(menuOf({ id: on, kind: 'restaurant' })).toEqual(menu);
  expect(menu.every(d => d.now === Math.round(d.price * (100 - percent) / 100))).toBe(true);
  expect(menuOf({ id: off, kind: 'restaurant' }).every(d => d.now === d.price)).toBe(true);
  expect(menuOf({ id: off, kind: 'cafe' }).some(d => d.name === 'Cappuccino' || d.name === 'Cold coffee' || d.name === 'Iced tea' || d.name === 'Hot chocolate')).toBe(true);
  expect(menu.some(d => !d.veg)).toBe(true);
});

test('an order adds up, and reads as counts of dishes', () => {
  const menu = menuOf({ id: ids.find(id => !offerFor({ id, kind: 'restaurant' }))!, kind: 'restaurant' }), [a, b] = menu;
  const order = { [a.id]: 2, [b.id]: 1, 'not-on-menu': 3 };
  expect(orderTotal(menu, order)).toBe(a.price * 2 + b.price);
  expect(orderText(menu, order)).toEqual([`2 × ${a.name}`, `1 × ${b.name}`]);
  expect(orderTotal(menu, {})).toBe(0);
});

test('a table is checked for the time and the number of people; when full, nearby free times are offered; closed hours have none', () => {
  const day = '2026-12-19', checks = ids.map(id => tableAt(id, day, '20:00', 2));
  expect(checks.filter(c => c.free).length).toBeGreaterThan(150);
  expect(checks.filter(c => !c.free).length).toBeGreaterThan(40);
  expect(tableAt(ids[0], day, '20:00', 2)).toEqual(checks[0]);
  const full = ids.find(id => !tableAt(id, day, '20:00', 2).free && tableAt(id, day, '20:00', 2).instead.length)!;
  for (const t of tableAt(full, day, '20:00', 2).instead) expect(tableAt(full, day, t, 2).free).toBe(true);
  expect(ids.filter(id => tableAt(id, day, '20:00', 8).free).length).toBeLessThan(checks.filter(c => c.free).length);
  expect(tableAt(ids[0], day, '03:00', 2)).toEqual({ free: false, closed: true, instead: [] });
});

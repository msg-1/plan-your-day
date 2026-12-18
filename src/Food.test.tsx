// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('./map/RangeMap', () => ({ RangeMap: (p: { points: unknown[] }) => <div data-testid="map" data-dots={p.points.length} /> }));
import { Food } from './Food';
import { menuOf, tableAt, type Eatery } from './lib/food';
import { offerFor } from './lib/shopping';
import type { PlanItem } from './lib/plan';

const now = () => new Date(2026, 11, 19, 8, 20);       // before kitchens open: the form suggests tomorrow, 1 pm
const DAY = '2026-12-20', M = 1 / 111320, here = { lng: 78.3731, lat: 17.4588 };
const ids = Array.from({ length: 400 }, (_, i) => 'eat-' + i);
const withOffer = (id: string) => !!offerFor({ id, kind: 'restaurant' });
// a place with an offer and a table for 2 at 1 pm; one without an offer; one that is full at 1 pm but has other free times
const good = ids.find(id => withOffer(id) && tableAt(id, DAY, '13:00', 2).free)!;
const plain = ids.find(id => !withOffer(id))!;
const full = ids.find(id => withOffer(id) && !tableAt(id, DAY, '13:00', 2).free && tableAt(id, DAY, '13:00', 2).instead.length > 0)!;
const at = (id: string, name: string, metres: number, kind: Eatery['kind'] = 'restaurant'): Eatery => ({ id, name, kind, brand: '', lng: here.lng, lat: here.lat + metres * M });
const places = [at(good, 'Spice Garden', 300), at(plain, 'Quiet Cup', 600, 'cafe'), at(full, 'Busy Biryani', 900)];
const load = async () => ({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, places });
const show = (over: object = {}) => render(<Food plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={load} {...over} />);
afterEach(cleanup);

test('it opens on places with offers within the distance; All places and a name search widen and narrow it', async () => {
  show();
  expect(await screen.findByText('2 places to eat with offers within 5 km')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Quiet Cup/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'All places' }));
  expect(screen.getByText('3 places to eat within 5 km')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Quiet Cup/ }).textContent).toContain('Café');
  fireEvent.click(screen.getByRole('button', { name: 'Cafés' }));
  expect(screen.getByText('1 café within 5 km')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Restaurants' }));
  expect(screen.getByText('2 restaurants within 5 km')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Both' }));
  fireEvent.change(screen.getByLabelText('Restaurant or café name'), { target: { value: 'biryani' } });
  expect(screen.getByText('1 place to eat within 5 km matching "biryani"')).toBeTruthy();
});

test('a restaurant shows how it looks and its menu by course; an order with a free table is paid first and only then added to the day', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await screen.findByText('2 places to eat with offers within 5 km');
  fireEvent.click(screen.getByRole('button', { name: /Spice Garden/ }));
  const r = within(screen.getByRole('complementary', { name: 'Restaurant: Spice Garden' }));
  expect(r.getAllByRole('img').length).toBe(3);
  fireEvent.click(r.getByRole('button', { name: 'Watch the video' }));
  expect(document.querySelector('.look video')!.getAttribute('src')).toBe('/examples/food-tour.webm');
  for (const course of ['Starters', 'Main course', 'Desserts', 'Drinks']) expect(r.getByRole('heading', { name: course })).toBeTruthy();
  expect(r.getByRole('status').textContent).toBe('A table for 2 is free at 1:00 pm.');
  const all = menuOf({ id: good, kind: 'restaurant' }), meat = all.find(d => !d.veg)!;
  expect(r.getByRole('button', { name: `Add ${meat.name}` })).toBeTruthy();
  fireEvent.click(r.getByLabelText('Vegetarian dishes only'));
  expect(r.queryByRole('button', { name: `Add ${meat.name}` })).toBeNull();
  expect(r.getByRole('button', { name: `Add ${all.find(d => d.veg)!.name}` })).toBeTruthy();
  fireEvent.click(r.getByLabelText('Vegetarian dishes only'));
  fireEvent.click(r.getByRole('button', { name: 'Continue to pay' }));
  expect(r.getByRole('alert').textContent).toBe('Choose at least one dish to order.');
  const menu = menuOf({ id: good, kind: 'restaurant' }), starter = menu.find(d => d.course === 'Starters')!, main = menu.find(d => d.course === 'Main course')!;
  fireEvent.click(r.getByRole('button', { name: `Add ${starter.name}` }));
  fireEvent.click(r.getByRole('button', { name: `Add ${main.name}` }));
  fireEvent.click(r.getByRole('button', { name: `Add ${main.name}` }));
  expect(r.getByText('3 dishes ordered')).toBeTruthy();
  fireEvent.click(r.getByRole('button', { name: 'Continue to pay' }));
  expect(r.getByText('Example payment. No money is taken.')).toBeTruthy();
  expect(onPlan).not.toHaveBeenCalled();
  fireEvent.click(r.getByRole('button', { name: `Pay ₹${(starter.now + main.now * 2).toLocaleString('en-IN')}` }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'food', placeId: good, title: 'Spice Garden', day: DAY, start: '13:00', minutes: 60, people: 2,
    order: [`1 × ${starter.name}`, `2 × ${main.name}`] }));
  expect(r.getByText('It is in your day')).toBeTruthy();
});

test('a full restaurant offers its free times and will not take payment until one is chosen; a clash with the day is refused', async () => {
  const instead = tableAt(full, DAY, '13:00', 2).instead[0], hour = +instead.slice(0, 2);
  const busy: PlanItem = { id: 'm', kind: 'movie', showId: 's', title: 'Seven Kites', place: 'Cinepolis', lng: 78.39, lat: 17.49, day: DAY, start: instead, minutes: 104 };
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ plan: [busy], onPlan });
  await screen.findByText('2 places to eat with offers within 5 km');
  fireEvent.click(screen.getByRole('button', { name: /Busy Biryani/ }));
  const r = within(screen.getByRole('complementary', { name: 'Restaurant: Busy Biryani' }));
  expect(r.getByRole('status').textContent).toMatch(/^No table for 2 at 1:00 pm\. Free at/);
  fireEvent.click(r.getByRole('button', { name: `Add ${menuOf({ id: full, kind: 'restaurant' })[0].name}` }));
  fireEvent.click(r.getByRole('button', { name: 'Continue to pay' }));
  expect(r.getByRole('alert').textContent).toBe('There is no table at that time. Choose one of the free times.');
  fireEvent.click(within(r.getByRole('status')).getByRole('button', { name: `${hour % 12 || 12}:${instead.slice(3)} ${hour < 12 ? 'am' : 'pm'}` }));
  expect(r.getByRole('status').textContent).toMatch(/^A table for 2 is free/);
  fireEvent.click(r.getByRole('button', { name: 'Continue to pay' }));
  expect(r.getByRole('alert').textContent).toMatch(/You already have "Seven Kites"/);
  expect(onPlan).not.toHaveBeenCalled();
});

// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Assistant } from './Assistant';
import type { Places } from './lib/assistant';
import type { PlanItem } from './lib/plan';

const now = () => new Date(2026, 11, 19, 8, 20);
const here = { lng: 78.3731, lat: 17.4588 }, M = 1 / 111320;
const ids = Array.from({ length: 300 }, (_, i) => 'p' + i), spot = (n: number) => ({ lng: here.lng, lat: here.lat + n * 400 * M });
const places: Places = {
  cinemas: ids.slice(0, 12).map((id, n) => ({ id, name: 'Cinema ' + n, ...spot(n), km: 0 })),
  food: ids.slice(20, 80).map((id, n) => ({ id, name: 'Eatery ' + n, kind: n % 4 === 0 ? 'cafe' as const : 'restaurant' as const, brand: '', ...spot(n % 10) })),
  shops: ids.slice(100, 140).map((id, n) => ({ id, name: 'Shop ' + n, kind: 'fashion' as const, brand: '', ...spot(n % 8) })),
  venues: ids.slice(150, 290).map((id, n) => ({ id, name: 'Venue ' + n, kind: n % 3 === 0 ? 'club' as const : 'hall' as const, brand: '', ...spot(n % 9) })),
};
const show = (over: object = {}) => render(<Assistant plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={async () => places} {...over} />);
const ask = async (text: string) => { const box = await screen.findByLabelText('What should your day hold?'); await vi.waitFor(() => expect((box as HTMLInputElement).disabled).toBe(false));
  fireEvent.change(box, { target: { value: text } }); fireEvent.click(screen.getByRole('button', { name: 'Ask' })); };
afterEach(cleanup);

test('it says it is not AI, and a request it cannot read gets the list of words it understands', async () => {
  show();
  expect(screen.getByText(/reads key words; it is not AI yet/)).toBeTruthy();
  await ask('what is the weather like');
  expect(screen.getByText(/^I did not catch what you want to do\. Tell me what you want in your day\. I understand: movie, breakfast, lunch/)).toBeTruthy();
});

test('asking for a day gives a place and a time for each thing, in order, and each can be booked from the chat at that time', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await ask('A movie, lunch and shopping with offers today');
  expect(screen.getByText('A movie, lunch and shopping with offers today')).toBeTruthy();
  expect(screen.getByText(/^Here is a day for Sat 19 Dec, within 10 km of Kondapur, Hyderabad, keeping to offers\./)).toBeTruthy();
  const cards = within(screen.getByRole('list')).getAllByRole('listitem');
  expect(cards.map(c => c.className).sort()).toEqual(['food', 'movie', 'shop']);
  const times = cards.map(c => c.querySelector('time')!.textContent!);
  expect(times.length).toBe(3);
  const lunch = cards.find(c => c.className === 'food')!, name = lunch.querySelector('b')!.textContent!, at = lunch.querySelector('time')!.textContent!.split(' to ')[0];
  fireEvent.click(within(lunch).getByRole('button', { name: new RegExp('^Book this') }));
  const r = within(screen.getByRole('complementary', { name: `Restaurant: ${name}` }));
  expect(r.getByRole('status').textContent).toBe(`A table for 2 is free at ${at}.`);             // opened at the suggested time
  expect(onPlan).not.toHaveBeenCalled();                                                           // nothing is added until it is paid for
});

test('a part that is already in the day is marked, not offered again', async () => {
  const { unmount } = show();
  await ask('shopping today');
  const card = within(screen.getByRole('list')).getByRole('listitem'), name = card.querySelector('b')!.textContent!;
  const shop = places.shops.find(s => s.name === name)!;
  unmount();
  show({ plan: [{ id: 's', kind: 'shopping', shopId: shop.id, items: [], title: name, place: '', lng: shop.lng, lat: shop.lat, day: '2026-12-19', start: '18:00', minutes: 30 }] });
  await ask('shopping today');
  const again = within(screen.getByRole('list')).getAllByRole('listitem');
  expect(again.some(c => c.textContent!.includes(name) && c.textContent!.includes('In your day')) || !again.some(c => c.textContent!.includes(name))).toBe(true);
});

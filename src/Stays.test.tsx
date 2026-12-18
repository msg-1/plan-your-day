// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('./map/RangeMap', () => ({ RangeMap: (p: { points: unknown[] }) => <div data-testid="map" data-dots={p.points.length} /> }));
import { Stays } from './Stays';
import { roomsOf, type Stay } from './lib/stays';
import type { PlanItem } from './lib/plan';

const now = () => new Date(2026, 11, 19, 8, 20), DAY = '2026-12-19';
const M = 1 / 111320, here = { lng: 78.3731, lat: 17.4588 };
const ids = Array.from({ length: 200 }, (_, i) => 'stay-' + i);
// a hotel with a free room that sleeps two, and a hostel
const hotelId = ids.find(id => roomsOf({ id, name: 'Hotel Sitara Grand', kind: 'hotel' }, DAY).some(r => r.left > 0 && r.sleeps >= 2))!;
const at = (id: string, name: string, metres: number, kind = 'hotel'): Stay => ({ id, name, kind, brand: '', lng: here.lng, lat: here.lat + metres * M });
const stays = [at(hotelId, 'Hotel Sitara Grand', 300), at('h2', 'Backpackers Hostel Madhapur', 600), at('h3', 'Lakeview Guest House', 900)];
const load = async () => ({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, stays });
const show = (over: object = {}) => render(<Stays plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={load} {...over} />);
afterEach(cleanup);

test('places to stay are listed with their kind and a price from, and narrow by kind', async () => {
  show();
  expect(await screen.findByText('3 places to stay within 5 km')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Hotel Sitara Grand/ }).textContent).toMatch(/Hotel · from ₹[\d,]+ a night/);
  fireEvent.click(screen.getByRole('button', { name: 'Hostels' }));
  expect(screen.getByText('1 hostel within 5 km')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Homestays and guest houses' }));
  expect(screen.getByRole('button', { name: /Lakeview Guest House/ })).toBeTruthy();
});

test('a stay is booked by choosing dates, a room and an arrival time, paid first, then its check-in goes into the day', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await screen.findByText('3 places to stay within 5 km');
  fireEvent.click(screen.getByRole('button', { name: /Hotel Sitara Grand/ }));
  const b = within(screen.getByRole('complementary', { name: 'Stay: Hotel Sitara Grand' }));
  expect(b.getAllByRole('img').length).toBe(3);
  fireEvent.change(b.getByLabelText('Nights'), { target: { value: '2' } });
  expect(b.getByText('Check out Mon 21 Dec by 11:00 am')).toBeTruthy();
  fireEvent.click(b.getByRole('button', { name: 'Continue to pay' }));
  expect(b.getByRole('alert').textContent).toBe('Choose a room.');
  const room = roomsOf({ id: hotelId, name: 'Hotel Sitara Grand', kind: 'hotel' }, DAY).find(r => r.left > 0 && r.sleeps >= 2)!;
  fireEvent.click(b.getByRole('button', { name: new RegExp('^' + room.name) }));
  fireEvent.change(b.getByLabelText('You will arrive at'), { target: { value: '12:00' } });
  fireEvent.click(b.getByRole('button', { name: 'Continue to pay' }));
  expect(b.getByRole('alert').textContent).toBe('Check-in opens at 2:00 pm. Choose that time or later.');
  fireEvent.change(b.getByLabelText('You will arrive at'), { target: { value: '15:00' } });
  fireEvent.click(b.getByRole('button', { name: 'Continue to pay' }));
  expect(onPlan).not.toHaveBeenCalled();
  fireEvent.click(b.getByRole('button', { name: `Pay ₹${(room.now * 2).toLocaleString('en-IN')}` }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'stay', stayId: hotelId, title: 'Hotel Sitara Grand', day: DAY, start: '15:00', minutes: 30, nights: 2,
    until: '2026-12-21', room: room.name, guests: 2, paid: room.now * 2 }));
  expect(b.getByText('It is in your day')).toBeTruthy();
});

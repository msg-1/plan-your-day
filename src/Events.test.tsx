// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('./map/RangeMap', () => ({ RangeMap: (p: { points: unknown[] }) => <div data-testid="map" data-dots={p.points.length} /> }));
import { Events } from './Events';
import { eventsAt, type Venue } from './lib/events';
import type { PlanItem } from './lib/plan';

const now = () => new Date(2026, 11, 19, 8, 20), DAY = '2026-12-19';
const M = 1 / 111320, here = { lng: 78.3731, lat: 17.4588 };
const ids = Array.from({ length: 400 }, (_, i) => 'venue-' + i);
// two halls with a show that day with tickets left, at different times; and a park
const withShow = ids.filter(id => { const [e] = eventsAt({ id, kind: 'hall' }, DAY); return e && !e.open && e.left > 1; });
const first = withShow[0], firstShow = eventsAt({ id: first, kind: 'hall' }, DAY)[0] as Extract<ReturnType<typeof eventsAt>[number], { start: string }>;
const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
// far enough apart in time that something clashing with one leaves room to reach the other
const second = withShow.find(id => { const e = eventsAt({ id, kind: 'hall' }, DAY)[0]; return !e.open && Math.abs(mins(e.start) - mins(firstShow.start)) >= 300; })!;
const secondShow = eventsAt({ id: second, kind: 'hall' }, DAY)[0] as typeof firstShow;
const park = ids[0], parkVisit = eventsAt({ id: park, kind: 'park' }, DAY)[0];
const at = (id: string, name: string, metres: number, kind: Venue['kind']): Venue => ({ id, name, kind, brand: '', lng: here.lng, lat: here.lat + metres * M });
const venues = [at(first, 'Tagore Auditorium', 400, 'hall'), at(second, 'Kala Kendra', 800, 'hall'), at(park, 'Lakeside Fun Park', 1200, 'park')];
const load = async () => ({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, venues });
const show = (over: object = {}) => render(<Events plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={load} {...over} />);
const time = (t: string) => `${+t.slice(0, 2) % 12 || 12}:${t.slice(3)} ${+t.slice(0, 2) < 12 ? 'am' : 'pm'}`;
afterEach(cleanup);

test('events and places to go within the distance are listed for the day, and narrow by kind and by name', async () => {
  show();
  expect(await screen.findByText('3 things to do today within 10 km')).toBeTruthy();
  expect(screen.getByRole('button', { name: new RegExp(firstShow.title) }).textContent).toContain(`${time(firstShow.start)} to`);
  expect(screen.getByRole('button', { name: /Lakeside Fun Park/ }).textContent).toContain(`Open ${time(parkVisit.open!.from)} to ${time(parkVisit.open!.until)}`);
  fireEvent.click(screen.getByRole('button', { name: 'Parks and fun' }));
  expect(screen.getByText('1 thing to do today within 10 km')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Everything' }));
  fireEvent.change(screen.getByLabelText('Event or venue name'), { target: { value: 'kala' } });
  expect(screen.getByText('1 thing to do today within 10 km')).toBeTruthy();
});

test('an event that clashes with the day is set aside with the reason, and cannot be opened', async () => {
  const busy: PlanItem = { id: 'v', kind: 'visit', category: 'rent', offerId: 'o', title: 'Flat visit', place: 'Rose Villa', ...here, day: DAY, start: secondShow.start, minutes: 30 };
  show({ plan: [busy] });
  expect(await screen.findByText('2 things to do today within 10 km that fit your day')).toBeTruthy();
  expect(screen.queryByRole('button', { name: new RegExp(secondShow.title + '.*Kala Kendra') })).toBeNull();
  expect(screen.getByText(/1 more does not fit/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Show them' }));
  const set = screen.getByRole('button', { name: /Kala Kendra/ }) as HTMLButtonElement;
  expect(set.disabled).toBe(true);
  expect(set.textContent).toContain('You already have "Flat visit"');
});

test('a show is booked by choosing tickets and paying, and only then goes into the day', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await screen.findByText('3 things to do today within 10 km');
  fireEvent.click(screen.getByRole('button', { name: new RegExp(firstShow.title) }));
  const b = within(screen.getByRole('complementary', { name: `Event: ${firstShow.title}` }));
  fireEvent.click(b.getByRole('button', { name: 'One ticket more' }));
  expect(b.getByText('2 tickets')).toBeTruthy();
  fireEvent.click(b.getByRole('button', { name: 'Continue to pay' }));
  expect(b.getByText('Example payment. No money is taken.')).toBeTruthy();
  expect(onPlan).not.toHaveBeenCalled();
  fireEvent.click(b.getByRole('button', { name: `Pay ₹${(firstShow.price * 2).toLocaleString('en-IN')}` }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'event', eventId: firstShow.id, title: firstShow.title, place: 'Tagore Auditorium', day: DAY,
    start: firstShow.start, minutes: firstShow.minutes, tickets: 2, paid: firstShow.price * 2 }));
  expect(b.getByText('It is in your day')).toBeTruthy();
});

test('a park is planned for a time of your choosing, which has to fall inside its opening hours', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await screen.findByText('3 things to do today within 10 km');
  fireEvent.click(screen.getByRole('button', { name: /Lakeside Fun Park/ }));
  const b = within(screen.getByRole('complementary', { name: 'Event: Lakeside Fun Park' }));
  fireEvent.change(b.getByLabelText('Arrive'), { target: { value: '07:00' } });
  fireEvent.click(b.getByRole('button', { name: 'Continue to pay' }));
  expect(b.getByRole('alert').textContent).toMatch(/^It is open from/);
  fireEvent.change(b.getByLabelText('Arrive'), { target: { value: parkVisit.open!.from } });
  fireEvent.change(b.getByLabelText('Stay'), { target: { value: '2' } });
  fireEvent.click(b.getByRole('button', { name: 'Continue to pay' }));
  fireEvent.click(b.getByRole('button', { name: /^Pay ₹/ }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'event', title: 'Lakeside Fun Park', place: 'Day visit', start: parkVisit.open!.from, minutes: 120, tickets: 1 }));
});

test('an event already in the day stays in the list, marked, and is not counted as clashing with itself', async () => {
  const mine: PlanItem = { id: 'e', kind: 'event', eventId: firstShow.id, title: firstShow.title, place: 'Tagore Auditorium', lng: here.lng, lat: here.lat + 400 * M, day: DAY,
    start: firstShow.start, minutes: firstShow.minutes, tickets: 2, paid: firstShow.price * 2 };
  show({ plan: [mine] });
  await screen.findByText(/things to do today within 10 km/);
  const row = screen.getByRole('button', { name: new RegExp(firstShow.title) }) as HTMLButtonElement;
  expect(row.textContent).toContain('in your day');
  expect(row.disabled).toBe(false);
});

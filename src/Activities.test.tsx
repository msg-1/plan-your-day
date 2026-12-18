// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('./map/RangeMap', () => ({ RangeMap: (p: { points: unknown[] }) => <div data-testid="map" data-dots={p.points.length} /> }));
import { Activities } from './Activities';
import { costOf, type Spot } from './lib/activities';
import type { PlanItem } from './lib/plan';

const now = () => new Date(2026, 11, 19, 8, 20);
const M = 1 / 111320, here = { lng: 78.3731, lat: 17.4588 };
const at = (id: string, name: string, metres: number, kind: Spot['kind']): Spot => ({ id, name, kind, brand: '', lng: here.lng, lat: here.lat + metres * M });
const spots = [at('b', 'Govardhan Badminton Academy', 300, 'sport'), at('c', 'Queenslea Cricket Academy', 700, 'sport'), at('g', 'S Fitness', 400, 'gym'), at('t', 'Sri Ellamma Devi Temple', 500, 'worship'), at('l', 'Durgam Cheruvu Lake', 900, 'outdoors')];
const load = async () => ({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, spots });
const show = (over: object = {}) => render(<Activities plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={load} {...over} />);
afterEach(cleanup);

test('sports places are listed with what they are for; other kinds and a sport by name narrow the list', async () => {
  show();
  expect(await screen.findByText('2 places for sports within 5 km')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Govardhan Badminton Academy/ }).textContent).toMatch(/Badminton · 6:00 am to 10:00 pm.*₹\d+ an hour/);
  fireEvent.change(screen.getByLabelText('Sport or place name'), { target: { value: 'cricket' } });
  expect(screen.getByText('1 place for sports within 5 km matching "cricket"')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Sport or place name'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Temples and worship' }));
  expect(screen.getByText('1 place for temples and worship within 5 km')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Sri Ellamma Devi Temple/ }).textContent).toContain('Free');
});

test('a court is booked for a time and a length inside its hours, paid first, then added to the day', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await screen.findByText('2 places for sports within 5 km');
  fireEvent.click(screen.getByRole('button', { name: /Govardhan Badminton Academy/ }));
  const b = within(screen.getByRole('complementary', { name: 'Activity: Govardhan Badminton Academy' }));
  fireEvent.change(b.getByLabelText('From'), { target: { value: '21:30' } });
  fireEvent.click(b.getByLabelText('1 hour 30 minutes'));
  fireEvent.click(b.getByRole('button', { name: 'Continue to pay' }));
  expect(b.getByRole('alert').textContent).toMatch(/^It is open from 6:00 am to 10:00 pm/);
  fireEvent.change(b.getByLabelText('From'), { target: { value: '18:00' } });
  fireEvent.click(b.getByRole('button', { name: 'Continue to pay' }));
  expect(onPlan).not.toHaveBeenCalled();
  const cost = costOf({ id: 'b', kind: 'sport' }, 90);
  fireEvent.click(b.getByRole('button', { name: `Pay ₹${cost.toLocaleString('en-IN')}` }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'activity', spotId: 'b', title: 'Govardhan Badminton Academy', place: 'Badminton', day: '2026-12-19', start: '18:00', minutes: 90, paid: cost }));
});

test('a temple is free: it is added to the day without a payment step', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await screen.findByText('2 places for sports within 5 km');
  fireEvent.click(screen.getByRole('button', { name: 'Temples and worship' }));
  fireEvent.click(screen.getByRole('button', { name: /Sri Ellamma Devi Temple/ }));
  const b = within(screen.getByRole('complementary', { name: 'Activity: Sri Ellamma Devi Temple' }));
  fireEvent.click(b.getByRole('button', { name: 'Add to my day' }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'activity', spotId: 't', place: 'Visit', minutes: 60 }));
  expect(onPlan.mock.calls[0][0]).not.toHaveProperty('paid');
  expect(b.getByText('It is in your day')).toBeTruthy();
});

test('running, jogging and cycling are planned at a park or a lake, and say so in the day', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await screen.findByText('2 places for sports within 5 km');
  fireEvent.click(screen.getByRole('button', { name: 'Running and cycling' }));
  expect(screen.getByText('1 place for running and cycling within 5 km')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Durgam Cheruvu Lake/ }));
  const b = within(screen.getByRole('complementary', { name: 'Activity: Durgam Cheruvu Lake' }));
  fireEvent.click(b.getByRole('button', { name: 'Add to my day' }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'activity', spotId: 'l', place: 'Run, jog or cycle', title: 'Durgam Cheruvu Lake' }));
});

// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('./map/MapView', () => ({ MapView: () => null }));
vi.mock('./map/RangeMap', () => ({ RangeMap: () => null }));
import { App } from './App';
import { Home } from './Home';
import { VisitPlanner } from './components/VisitPlanner';
import { OwnPlan } from './components/OwnPlan';
import type { Offer } from './lib/offers';
import type { PlanItem } from './lib/plan';

const now = () => new Date(2026, 11, 19, 8, 20);       // Saturday 19 December 2026, 8:20 am
const flat: Offer = { id: 'o1', kind: 'rent', buildingId: 'b1', lng: 78.37, lat: 17.45, title: '2 BHK flat', floor: 4, price: 28000, details: '', photos: [], example: true };
const visit: PlanItem = { id: 'v1', kind: 'visit', category: 'rent', title: '2 BHK flat, Floor 4', place: 'Rose Villa', lng: 78.37, lat: 17.45, offerId: 'o1',
  day: '2026-12-19', start: '10:00', minutes: 45 };
beforeEach(() => localStorage.clear());
afterEach(cleanup);

test('the app opens on the day planner with every category; Property holds rent and buy', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Let’s plan your day' })).toBeTruthy();
  expect(screen.getByText(/Nothing planned for today yet/)).toBeTruthy();
  for (const name of ['Movies', 'Shopping', 'Food', 'Events', 'Activities', 'Stays']) expect(screen.getByRole('button', { name: new RegExp('^' + name) })).toBeTruthy();
  expect(screen.queryByText('Travel')).toBeNull();
  expect(screen.queryByText('Coming soon')).toBeNull();
  expect(screen.queryByRole('button', { name: /Find a home to buy/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Property/ }));
  fireEvent.click(screen.getByRole('button', { name: /Find a home to buy/ }));
  expect(screen.getByRole('button', { name: 'Buy' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: /My day/ }));
  expect(screen.getByRole('heading', { name: 'Let’s plan your day' })).toBeTruthy();
});

test('a planned visit is still in the day after the app is opened again', () => {
  localStorage.setItem('plan', JSON.stringify([{ ...visit, day: new Date().toLocaleDateString('en-CA') }]));
  render(<App />);
  expect(screen.getByText('Visit: 2 BHK flat, Floor 4')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Change 2 BHK flat/ }));
  fireEvent.click(screen.getByRole('button', { name: /Cancel this plan|Take it out of my day/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Yes, cancel it' }));
  expect(JSON.parse(localStorage.getItem('plan')!)).toEqual([]);
});

test('planning a visit asks for the day, the time and how long, and puts that slot in the day', () => {
  const onPlan = vi.fn((_: PlanItem) => null);
  render(<VisitPlanner offer={flat} place="Rose Villa" plan={[]} onPlan={onPlan} now={now} />);
  fireEvent.click(screen.getByRole('button', { name: 'Plan a visit' }));
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '10:00' } });
  fireEvent.click(screen.getByLabelText('1 hour'));
  expect(screen.getByText(/The owner is not told yet/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Add to my day' }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'visit', category: 'rent', title: '2 BHK flat, Floor 4', place: 'Rose Villa',
    offerId: 'o1', day: '2026-12-19', start: '10:00', minutes: 60 }));
});

test('a time that has gone by or that clashes with the day is refused with the reason, and a planned visit is shown on the vacancy', () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => visit);
  render(<VisitPlanner offer={flat} place="Rose Villa" plan={[visit]} onPlan={onPlan} now={now} />);
  expect(screen.getByText('In your day: Sat 19 Dec, 10:00 am to 10:45 am')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Plan another visit' }));
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '07:00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to my day' }));
  expect(screen.getByRole('alert').textContent).toMatch(/already gone by/);
  expect(onPlan).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '10:15' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to my day' }));
  expect(screen.getByRole('alert').textContent).toBe('You already have "2 BHK flat, Floor 4" from 10:00 am to 10:45 am that day. Choose another time.');
});

test('the day is a timeline: hours down the side, each plan a block as long as its time, with a total', () => {
  const later: PlanItem = { ...visit, id: 'v2', title: 'Independent house', place: 'Building 3', start: '15:30', minutes: 30, category: 'sale' };
  const monday: PlanItem = { ...visit, id: 'v3', day: '2026-12-21' };
  render(<Home plan={[later, monday, visit]} onChoose={() => {}} onRemove={() => {}} now={now} />);
  expect(screen.getByText('2 things planned, 1 hour 15 minutes in all')).toBeTruthy();
  expect(screen.getByText('8 am')).toBeTruthy();
  expect(screen.getByText('7 pm')).toBeTruthy();
  const blocks = [...document.querySelectorAll<HTMLElement>('.block')];
  expect(blocks.map(b => b.textContent)).toEqual([expect.stringContaining('10:00 am to 10:45 am'), expect.stringContaining('3:30 pm to 4:00 pm')]);
  expect(blocks[0].textContent).toContain('Rose Villa');
  expect(blocks.map(b => [b.style.getPropertyValue('--at'), b.style.getPropertyValue('--long')])).toEqual([['120', '45'], ['450', '30']]);   // minutes after 8 am, and length
  expect(document.querySelector<HTMLElement>('.now')!.style.getPropertyValue('--at')).toBe('20');                                       // 8:20 am
  fireEvent.click(screen.getByRole('button', { name: /Mon 21 Dec/ }));
  expect(document.querySelectorAll('.block')).toHaveLength(1);
  expect(document.querySelector('.now')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Sun 20 Dec/ }));
  expect(screen.getByText(/Nothing planned for Sun 20 Dec yet/)).toBeTruthy();
});

test('Movies opens from the home screen, and a film in the plan shows in the day as a film', () => {
  localStorage.setItem('plan', JSON.stringify([{ id: 'm1', kind: 'movie', title: 'Seven Kites', place: 'Cinepolis', lng: 78.39, lat: 17.49, showId: 's1',
    day: new Date().toLocaleDateString('en-CA'), start: '19:30', minutes: 104 }]));
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ elements: [] }))));
  render(<App />);
  expect(document.querySelector('.block.movie')!.textContent).toContain('Film: Seven Kites');
  expect(screen.getByText('1 thing planned, 1 hour 44 minutes in all')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Movies/ }));
  expect(screen.getByText('How far will you go?')).toBeTruthy();
  vi.unstubAllGlobals();
});

test('the day shows the trip between two plans at different places, and counts it', () => {
  const film: PlanItem = { id: 'm', kind: 'movie', showId: 's', title: 'Seven Kites', place: 'Cinepolis', lng: 78.3731, lat: 17.4588, day: '2026-12-19', start: '10:00', minutes: 120 };
  const lunch: PlanItem = { id: 'f', kind: 'food', placeId: 'p', title: 'Spice Garden', place: '5.6 km away', lng: 78.3810, lat: 17.4239, day: '2026-12-19', start: '13:00', minutes: 60, people: 2, order: ['1 × Veg biryani'] };
  render(<Home plan={[lunch, film]} onChoose={() => {}} onRemove={() => {}} now={now} />);
  const leg = document.querySelector<HTMLElement>('.leg')!;
  expect(leg.textContent).toBe('25 minutes to get there10 to get going, about 15 on the road (5.6 km) · arrive about 12:25 pm');
  expect([leg.style.getPropertyValue('--at'), leg.style.getPropertyValue('--long')]).toEqual(['240', '25']);      // starts when the film ends, 12:00
  expect(screen.getByText('2 things planned, 3 hours in all, plus about 25 minutes getting between them')).toBeTruthy();
});

test('planning a visit too soon after something elsewhere is refused with the earliest possible time', () => {
  const film: PlanItem = { id: 'm', kind: 'movie', showId: 's', title: 'Seven Kites', place: 'Cinepolis', lng: 78.3810, lat: 17.4239, day: '2026-12-19', start: '10:00', minutes: 120 };
  const onPlan = vi.fn((_: PlanItem) => null);
  render(<VisitPlanner offer={{ ...flat, lng: 78.3731, lat: 17.4588 }} place="Rose Villa" plan={[film]} onPlan={onPlan} now={now} />);
  fireEvent.click(screen.getByRole('button', { name: 'Plan a visit' }));
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '12:05' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to my day' }));
  expect(screen.getByRole('alert').textContent).toMatch(/^You cannot be there by 12:05 pm\. "Seven Kites" ends at 12:00 pm.*The earliest you can start here is 12:25 pm\.$/);
  expect(onPlan).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: '12:25' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add to my day' }));
  expect(onPlan).toHaveBeenCalledOnce();
});

const meal: PlanItem = { id: 'f', kind: 'food', placeId: 'p', title: 'Spice Garden', place: '1 km away', lng: 78.3731, lat: 17.4588, day: '2026-12-19', start: '20:00', minutes: 60,
  people: 2, order: ['1 × Veg biryani'], paid: 918 };
const ticket: PlanItem = { id: 'm', kind: 'movie', showId: 's', title: 'Seven Kites', place: 'Cinepolis', lng: 78.3731, lat: 17.4588, day: '2026-12-19', start: '16:00', minutes: 104, seats: ['F7'], paid: 220 };

test('a film ticket can be taken out of the day but not moved, and the loss is spelled out before confirming', () => {
  const onRemove = vi.fn();
  render(<Home plan={[ticket]} onChoose={() => {}} onRemove={onRemove} now={now} />);
  fireEvent.click(screen.getByRole('button', { name: /Change Seven Kites/ }));
  const sheet = within(screen.getByRole('dialog', { name: 'Change Seven Kites' }));
  expect(sheet.getByText(/Film tickets cannot be cancelled or moved/)).toBeTruthy();
  expect(sheet.queryByRole('button', { name: 'Move to another time' })).toBeNull();
  fireEvent.click(sheet.getByRole('button', { name: 'Cancel this plan' }));
  expect(sheet.getByRole('alert').textContent).toBe('Cancel and lose the ₹220 you paid?');
  expect(onRemove).not.toHaveBeenCalled();
  fireEvent.click(sheet.getByRole('button', { name: 'Yes, cancel it' }));
  expect(onRemove).toHaveBeenCalledWith('m');
});

test('a meal cancelled inside two hours keeps a quarter for the restaurant; well ahead it is free and can be moved', () => {
  const late = () => new Date(2026, 11, 19, 18, 30);
  const { unmount } = render(<Home plan={[meal]} onChoose={() => {}} onRemove={() => {}} now={late} />);
  fireEvent.click(screen.getByRole('button', { name: /Change Spice Garden/ }));
  let sheet = within(screen.getByRole('dialog'));
  expect(sheet.getByText(/table has been held/)).toBeTruthy();
  expect(sheet.getByText('₹688 comes back, ₹230 is kept')).toBeTruthy();
  expect(sheet.queryByRole('button', { name: 'Move to another time' })).toBeNull();
  unmount();
  render(<Home plan={[meal]} onChoose={() => {}} onRemove={() => {}} now={now} />);
  fireEvent.click(screen.getByRole('button', { name: /Change Spice Garden/ }));
  sheet = within(screen.getByRole('dialog'));
  expect(sheet.getByText('₹918 comes back')).toBeTruthy();
  expect(sheet.getByRole('button', { name: 'Move to another time' })).toBeTruthy();
});

test('a visit can be moved to another time, unless the new time breaks the day', () => {
  const onMove = vi.fn();
  render(<Home plan={[visit, { ...ticket, lng: 78.3810, lat: 17.4239 }]} onChoose={() => {}} onRemove={() => {}} onMove={onMove} now={now} />);
  fireEvent.click(screen.getByRole('button', { name: /Change 2 BHK flat/ }));
  const sheet = within(screen.getByRole('dialog'));
  expect(sheet.getByText('Free to move or cancel. Nothing was paid.')).toBeTruthy();
  fireEvent.click(sheet.getByRole('button', { name: 'Move to another time' }));
  fireEvent.change(sheet.getByLabelText('New time'), { target: { value: '15:00' } });      // ends 3:45 pm, 5.6 km from a 4:00 pm film
  fireEvent.click(sheet.getByRole('button', { name: 'Move it' }));
  expect(sheet.getByRole('alert').textContent).toMatch(/^You would not reach "Seven Kites" by 4:00 pm/);
  expect(onMove).not.toHaveBeenCalled();
  fireEvent.change(sheet.getByLabelText('New time'), { target: { value: '13:00' } });
  fireEvent.click(sheet.getByRole('button', { name: 'Move it' }));
  expect(onMove).toHaveBeenCalledWith({ ...visit, start: '13:00' });
});

test('your own plan is added from the day with a title and times; a place is optional and is looked up', async () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '+ Add your own plan' }));
  const form = within(screen.getByRole('dialog', { name: 'Add your own plan' }));
  fireEvent.click(form.getByRole('button', { name: 'Add to my day' }));
  expect(form.getByRole('alert').textContent).toBe('Say what it is.');
  fireEvent.change(form.getByLabelText('What is it?'), { target: { value: 'Call with Amma' } });
  fireEvent.change(form.getByLabelText('Day'), { target: { value: '2099-01-05' } });
  fireEvent.change(form.getByLabelText('From'), { target: { value: '18:00' } });
  fireEvent.change(form.getByLabelText('Until'), { target: { value: '18:30' } });
  fireEvent.click(form.getByRole('button', { name: 'Add to my day' }));
  expect(await screen.findByText('1 thing planned, 30 minutes in all')).toBeTruthy();
  expect(document.querySelector('.block.own')!.textContent).toContain('Call with Amma');
  expect(JSON.parse(localStorage.getItem('plan')!)[0]).toMatchObject({ kind: 'own', title: 'Call with Amma', nowhere: true, day: '2099-01-05', start: '18:00', minutes: 30 });
});

test('a place on your own plan is found by name, counted for travel, and a wrong name is reported', async () => {
  const film: PlanItem = { id: 'm', kind: 'movie', showId: 's', title: 'Seven Kites', place: 'Cinepolis', lng: 78.3731, lat: 17.4588, day: '2026-12-19', start: '10:00', minutes: 120 };
  const onAdd = vi.fn(), find = vi.fn(async (q: string) => q === 'nowhere at all' ? [] : [{ lng: 78.3810, lat: 17.4239, label: 'Hitec City', full: 'Hitec City, Hyderabad' }]);
  render(<OwnPlan day="2026-12-19" plan={[film]} now={now} onAdd={onAdd} onClose={() => {}} find={find} />);
  const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  set('What is it?', 'Gym'); set('From', '12:05'); set('Until', '13:00'); set('Where (optional)', 'nowhere at all');
  fireEvent.click(screen.getByRole('button', { name: 'Add to my day' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/^No place found for "nowhere at all"/);
  set('Where (optional)', 'Hitec City');
  fireEvent.click(screen.getByRole('button', { name: 'Add to my day' }));
  expect((await screen.findByText(/The earliest you can start here is 12:25 pm/))).toBeTruthy();
  set('From', '12:30');
  fireEvent.click(screen.getByRole('button', { name: 'Add to my day' }));
  await vi.waitFor(() => expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ kind: 'own', title: 'Gym', place: 'Hitec City', lng: 78.3810, lat: 17.4239, start: '12:30', minutes: 30 })));
  expect(onAdd.mock.calls[0][0].nowhere).toBeUndefined();
});

test('the app asks for a location and plans around it; without it, around the fixed spot, with a way to share', () => {
  const ask = vi.fn((ok: (p: { coords: { longitude: number; latitude: number } }) => void) => ok({ coords: { longitude: 78.48, latitude: 17.38 } }));
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: ask } });
  const { unmount } = render(<App />);
  expect(ask).toHaveBeenCalledOnce();
  expect(screen.getByText('Planning around your location.')).toBeTruthy();
  unmount(); vi.unstubAllGlobals();
  vi.stubGlobal('navigator', { ...navigator, geolocation: { getCurrentPosition: (_: unknown, no: () => void) => no() } });
  render(<App />);
  expect(screen.getByText(/Planning around Kondapur, Hyderabad\. Your location is not shared\./)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Use my location' })).toBeTruthy();
  vi.unstubAllGlobals();
});

test('on the days a stay covers, the day says where the person is staying, and when to check out', () => {
  const stay: PlanItem = { id: 's', kind: 'stay', stayId: 'h', title: 'Hotel Sitara Grand', place: 'Hotel', lng: 78.37, lat: 17.45, day: '2026-12-19', start: '14:00', minutes: 30,
    nights: 2, until: '2026-12-21', room: 'Deluxe room', guests: 2, paid: 5200 };
  render(<Home plan={[stay]} onChoose={() => {}} onRemove={() => {}} now={now} />);
  expect(document.querySelector('.block.stay')!.textContent).toContain('Check in: Hotel Sitara Grand');
  expect(document.querySelector('.block.stay')!.textContent).toContain('Deluxe room · 2 nights · check out Mon 21 Dec');
  fireEvent.click(screen.getByRole('button', { name: /Sun 20 Dec/ }));
  expect(screen.getByText('You are staying at Hotel Sitara Grand tonight.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Mon 21 Dec/ }));
  expect(screen.getByText('Check out of Hotel Sitara Grand by 11:00 am.')).toBeTruthy();
});

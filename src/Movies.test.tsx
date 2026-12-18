// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('./map/RangeMap', () => ({ RangeMap: (p: { points: unknown[]; km: number }) => <div data-testid="map" data-pins={p.points.length} data-km={p.km} /> }));
import { Movies } from './Movies';
import { FILMS, fromOverpass, seatMap, showsAt } from './lib/movies';
import type { PlanItem } from './lib/plan';

const now = () => new Date(2026, 11, 19, 8, 20);
// Recorded from Overpass (amenity=cinema near Kondapur), trimmed.
const recorded = { elements: [
  { type: 'node', id: 1344433412, lat: 17.4954057, lon: 78.3533726, tags: { amenity: 'cinema', name: 'Cine Town & Laxmi 70 MM' } },
  { type: 'node', id: 2579737598, lat: 17.4899688, lon: 78.3927279, tags: { amenity: 'cinema', name: 'Cinepolis' } },
  { type: 'way', id: 265212777, center: { lat: 17.4991994, lon: 78.3906008 }, tags: { amenity: 'cinema', name: 'Asian GPR Multiplex' } },
] };
const ids = ['node/2579737598', 'node/1344433412', 'way/265212777'];
const far = { type: 'node', id: 77, lat: 17.56, lon: 78.3731, tags: { amenity: 'cinema', name: 'Far Talkies' } };       // about 11 km north
const kondapur = { lng: 78.3731, lat: 17.4588 };
const load = async () => ({ cinemas: fromOverpass({ elements: [...recorded.elements, far] }, kondapur), partial: false });
afterEach(cleanup);

test('the cinemas within the chosen distance are counted and pinned, and a wider distance shows more without asking again', async () => {
  const once = vi.fn(load);
  render(<Movies plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={once} />);
  expect(await screen.findByText('3 cinemas within 5 km')).toBeTruthy();
  expect(screen.getByTestId('map').dataset.pins).toBe('3');
  fireEvent.click(screen.getByRole('button', { name: '20 km' }));
  expect(screen.getByText('4 cinemas within 20 km')).toBeTruthy();
  expect(screen.getByTestId('map').dataset.km).toBe('20');
  expect(screen.getByTestId('map').dataset.pins).toBe('4');
  expect(once).toHaveBeenCalledTimes(1);
});

test('choosing a film lists the cinemas showing it with distance and show times, and a show goes into the day', async () => {
  // a film that at least one recorded cinema is showing with a seat free after 8:20 am
  const film = FILMS.find(f => ids.some(id => showsAt(id, f, '2026-12-19').some(s => s.seatsLeft > 0)))!;
  const cinemaId = ids.find(id => showsAt(id, film, '2026-12-19').some(s => s.seatsLeft > 0))!;
  const show = showsAt(cinemaId, film, '2026-12-19').find(s => s.seatsLeft > 0)!;
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  render(<Movies plan={[]} onPlan={onPlan} onHome={() => {}} now={now} load={load} />);
  await screen.findByText('3 cinemas within 5 km');
  fireEvent.change(screen.getByLabelText('Which film?'), { target: { value: film.title.slice(0, 6).toUpperCase() } });
  fireEvent.click(screen.getByRole('button', { name: new RegExp(film.title) }));
  const showingAt = ids.filter(id => showsAt(id, film, '2026-12-19').length);
  expect(screen.getByText(`Showing at ${showingAt.length} of them`)).toBeTruthy();
  const rows = within(screen.getByRole('list')).getAllByRole('listitem');
  expect(rows).toHaveLength(showingAt.length);
  expect(rows[0].textContent).toMatch(/\d(\.\d)? km away/);
  const row = rows[showingAt.indexOf(cinemaId)], hour = +show.start.slice(0, 2);
  fireEvent.click(within(row).getByRole('button', { name: new RegExp(`^${hour % 12 || 12}:${show.start.slice(3)} ${hour < 12 ? 'am' : 'pm'}`) }));
  expect(onPlan).not.toHaveBeenCalled();
  // seats open for that show; nothing reaches the day until payment
  const seats = within(screen.getByRole('complementary', { name: 'Seats for this show' }));
  const free = seatMap(show).flatMap(r => r.seats.map(x => ({ ...x, price: r.price }))).filter(x => !x.taken).slice(0, 2);
  for (const seat of free) fireEvent.click(seats.getByRole('button', { name: new RegExp(`^Seat ${seat.id},`) }));
  expect(seats.getByText(`2 seats: ${free[0].id}, ${free[1].id}`)).toBeTruthy();
  fireEvent.click(seats.getByRole('button', { name: 'Continue to pay' }));
  expect(seats.getByText('Example payment. No money is taken.')).toBeTruthy();
  expect(onPlan).not.toHaveBeenCalled();
  fireEvent.click(seats.getByRole('button', { name: `Pay ₹${free[0].price + free[1].price}` }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'movie', title: film.title, showId: show.id, day: '2026-12-19', start: show.start,
    minutes: film.minutes, seats: [free[0].id, free[1].id], paid: free[0].price + free[1].price }));
  expect(onPlan.mock.calls[0][0].place).toBe(recorded.elements.find(e => `${e.type}/${e.id}` === cinemaId)!.tags.name);
  expect(seats.getByText('It is in your day')).toBeTruthy();
});

test('taken seats cannot be chosen, and a show that collides with the day is stopped before paying', async () => {
  const film = FILMS.find(f => ids.some(id => showsAt(id, f, '2026-12-19').some(s => s.seatsLeft > 0 && s.seatsLeft < s.seats)))!;
  const cinemaId = ids.find(id => showsAt(id, film, '2026-12-19').some(s => s.seatsLeft > 0 && s.seatsLeft < s.seats))!;
  const show = showsAt(cinemaId, film, '2026-12-19').find(s => s.seatsLeft > 0 && s.seatsLeft < s.seats)!;
  const busy: PlanItem = { id: 'v', kind: 'visit', category: 'rent', title: 'Flat visit', place: 'Rose Villa', lng: 78.37, lat: 17.45, offerId: 'o', day: '2026-12-19', start: show.start, minutes: 30 };
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  render(<Movies plan={[busy]} onPlan={onPlan} onHome={() => {}} now={now} load={load} />);
  await screen.findByText('3 cinemas within 5 km');
  fireEvent.click(screen.getByRole('button', { name: new RegExp(film.title) }));
  const row = within(screen.getByRole('list')).getAllByRole('listitem')[ids.filter(id => showsAt(id, film, '2026-12-19').length).indexOf(cinemaId)], hour = +show.start.slice(0, 2);
  fireEvent.click(within(row).getByRole('button', { name: new RegExp(`^${hour % 12 || 12}:${show.start.slice(3)} ${hour < 12 ? 'am' : 'pm'}`) }));
  const seats = within(screen.getByRole('complementary', { name: 'Seats for this show' })), all = seatMap(show).flatMap(r => r.seats);
  expect((seats.getByRole('button', { name: new RegExp(`^Seat ${all.find(x => x.taken)!.id},.*taken`) }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(seats.getByRole('button', { name: new RegExp(`^Seat ${all.find(x => !x.taken)!.id},`) }));
  fireEvent.click(seats.getByRole('button', { name: 'Continue to pay' }));
  expect(seats.getByRole('alert').textContent).toMatch(/You already have "Flat visit"/);
  expect(seats.queryByText(/Example payment/)).toBeNull();
  expect(onPlan).not.toHaveBeenCalled();
});

test('sold-out shows cannot be chosen, and the page says the films are examples and nothing is booked', async () => {
  render(<Movies plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={load} />);
  await screen.findByText('3 cinemas within 5 km');
  expect(screen.getByText(/Films, show times and seats are examples.*no money is taken/)).toBeTruthy();
  for (const film of FILMS) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(film.title) }));
    for (const b of screen.queryAllByRole('button', { name: /Sold out/ })) expect((b as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Change film' }));
  }
});

test('when the cinema service fails, the page says so', async () => {
  render(<Movies plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={async () => { throw new Error('busy'); }} />);
  expect(await screen.findByText(/Cinemas could not be loaded/)).toBeTruthy();
});

test('a partial list says so, and Try again asks for the full list', async () => {
  const tries = vi.fn(load).mockResolvedValueOnce({ cinemas: fromOverpass({ elements: [recorded.elements[0]] }, kondapur), partial: true });
  render(<Movies plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={tries} />);
  expect(await screen.findByText('1 cinema within 5 km')).toBeTruthy();
  expect(screen.getByText(/only part of the list/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('3 cinemas within 5 km')).toBeTruthy();
  expect(screen.queryByText(/only part of the list/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

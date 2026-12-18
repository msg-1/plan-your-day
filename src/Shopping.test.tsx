// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

vi.mock('./map/RangeMap', () => ({ RangeMap: (p: { points: { tone: string }[] }) => <div data-testid="map" data-dots={p.points.length} data-gold={p.points.filter(x => x.tone === 'gold').length} /> }));
import { Shopping } from './Shopping';
import { catalogue, offerFor, type Shop } from './lib/shopping';
import type { PlanItem } from './lib/plan';

const now = () => new Date(2026, 11, 19, 8, 20);
const M = 1 / 111320, here = { lng: 78.3731, lat: 17.4588 };
const ids = Array.from({ length: 300 }, (_, i) => 'shop-' + i);
const deal = ids.filter(id => offerFor({ id, kind: 'fashion' })), plain = ids.filter(id => !offerFor({ id, kind: 'fashion' }));
const at = (id: string, name: string, metres: number, kind: Shop['kind'] = 'fashion', brand = ''): Shop => ({ id, name, kind, brand, lng: here.lng, lat: here.lat + metres * M });
// one street shop with an offer, one without, and a mall 1 km away holding five shops (two with offers)
const shops = [at(deal[0], 'Corner Denim', 300), at(plain[0], 'Plain Threads', 500, 'fashion', 'Threadworks'), at('mall', 'Lakeside Mall', 1000, 'mall'),
  at(deal[1], 'Mall Tees', 1010), at(deal[2], 'Mall Kurtas', 1020), at(plain[1], 'Mall Shirts', 1030), at(plain[2], 'Mall Shoes', 1040), at(plain[3], 'Mall Sports', 1050, 'sports')];
const load = async () => ({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, shops });
const show = (over: object = {}) => render(<Shopping plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={load} {...over} />);
afterEach(cleanup);

test('it opens on offers within the distance; All shops shows the rest; typing a brand narrows it', async () => {
  show();
  expect(await screen.findByText('3 shops with offers within 5 km')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Corner Denim/ }).textContent).toMatch(/(Flat|Up to) \d0% off/);
  expect(screen.queryByRole('button', { name: /Plain Threads/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'All shops' }));
  expect(screen.getByText('7 shops within 5 km')).toBeTruthy();
  expect(screen.getByTestId('map').dataset.dots).toBe('8');                 // seven shops and the mall
  fireEvent.change(screen.getByLabelText('Brand or shop name'), { target: { value: 'threadworks' } });
  expect(screen.getByText('1 shop within 5 km matching "threadworks"')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Plain Threads/ })).toBeTruthy();
});

test('a mall shows how many shops and offers it holds, and opens to the shops inside it', async () => {
  show();
  await screen.findByText('3 shops with offers within 5 km');
  const mall = screen.getByRole('button', { name: /Lakeside Mall/ });
  expect(mall.textContent).toContain('5 shops inside · 2 with offers');
  fireEvent.click(mall);
  expect(screen.getByText('2 shops with offers in this mall')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Corner Denim/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'All shops' }));
  expect(screen.getByText('5 shops in this mall')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'All of the area' }));
  expect(screen.getByRole('button', { name: /Corner Denim/ })).toBeTruthy();
});

test('a shop opens to its items; choosing some and a time puts the visit in the day with those items', async () => {
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ onPlan });
  await screen.findByText('3 shops with offers within 5 km');
  fireEvent.click(screen.getByRole('button', { name: /Corner Denim/ }));
  const shop = within(screen.getByRole('complementary', { name: 'Shop: Corner Denim' }));
  expect(shop.getByText(/Example items and prices, and an example offer/)).toBeTruthy();
  const [first, second] = catalogue({ id: deal[0], kind: 'fashion' });
  fireEvent.click(shop.getByRole('button', { name: new RegExp(first.name) }));
  fireEvent.click(shop.getByRole('button', { name: new RegExp(second.name) }));
  expect(shop.getByText('2 items to see')).toBeTruthy();
  // at 8:20 am the shops are not open yet, so the form suggests tomorrow late morning, never an impossible slot
  expect([shop.getByLabelText<HTMLInputElement>('Day').value, shop.getByLabelText<HTMLInputElement>('From').value, shop.getByLabelText<HTMLInputElement>('Until').value]).toEqual(['2026-12-20', '11:00', '12:00']);
  fireEvent.change(shop.getByLabelText('Day'), { target: { value: '2026-12-19' } });
  fireEvent.change(shop.getByLabelText('From'), { target: { value: '11:00' } });
  fireEvent.change(shop.getByLabelText('Until'), { target: { value: '10:00' } });
  fireEvent.click(shop.getByRole('button', { name: 'Add to my day' }));
  expect(shop.getByRole('alert').textContent).toBe('The end time has to be after the start time.');
  fireEvent.change(shop.getByLabelText('Until'), { target: { value: '12:30' } });
  fireEvent.click(shop.getByRole('button', { name: 'Add to my day' }));
  expect(onPlan).toHaveBeenCalledWith(expect.objectContaining({ kind: 'shopping', shopId: deal[0], title: 'Corner Denim', day: '2026-12-19', start: '11:00', minutes: 90,
    items: [first.name, second.name] }));
  expect(shop.getByText('It is in your day')).toBeTruthy();
  expect(shop.getByText(/The shop is not told yet/)).toBeTruthy();
});

test('a visit that collides with the day is refused, and a place outside the shop data says so', async () => {
  const busy: PlanItem = { id: 'm', kind: 'movie', showId: 's', title: 'Seven Kites', place: 'Cinepolis', lng: 78.39, lat: 17.49, day: '2026-12-19', start: '11:30', minutes: 104 };
  const onPlan = vi.fn((_: PlanItem): PlanItem | null => null);
  show({ plan: [busy], onPlan });
  await screen.findByText('3 shops with offers within 5 km');
  fireEvent.click(screen.getByRole('button', { name: /Corner Denim/ }));
  const shop = within(screen.getByRole('complementary', { name: 'Shop: Corner Denim' }));
  fireEvent.change(shop.getByLabelText('Day'), { target: { value: '2026-12-19' } });
  fireEvent.change(shop.getByLabelText('From'), { target: { value: '11:00' } });
  fireEvent.change(shop.getByLabelText('Until'), { target: { value: '12:00' } });
  fireEvent.click(shop.getByRole('button', { name: 'Add to my day' }));
  expect(shop.getByRole('alert').textContent).toMatch(/You already have "Seven Kites"/);
  expect(onPlan).not.toHaveBeenCalled();
  cleanup();
  render(<Shopping plan={[]} onPlan={() => null} onHome={() => {}} now={now} load={async () => ({ area: { name: 'Hyderabad', west: 0, south: 0, east: 1, north: 1 }, shops })} />);
  expect(await screen.findByText(/Shop data covers Hyderabad only for now/)).toBeTruthy();
});

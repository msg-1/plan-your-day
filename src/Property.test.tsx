// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// A stand-in map: reports the buildings it was told are near the pin, and shows the card it is given.
const near = vi.hoisted(() => ({ list: [] as { id: string; lng: number; lat: number; footprintM2: number }[] }));
vi.mock('./map/MapView', async () => {
  const { useEffect } = await import('react');
  return { MapView: (p: { onNearby(l: unknown[]): void; card: unknown; offered: string[] }) => {
    useEffect(() => p.onNearby(near.list), []);
    return <div data-testid="map" data-offered={p.offered.join(' ')}>{p.card as never}</div>;
  } };
});
import { Property } from './Property';

const App = () => <Property start="rent" plan={[]} onPlan={() => null} onHome={() => {}} />;
import { isListed } from './lib/examples';

afterEach(() => { cleanup(); near.list = []; });

test('the map key button folds and unfolds the legend', () => {
  const { container } = render(<App />);
  const key = screen.getByRole('button', { name: 'Map key' }), legend = container.querySelector('.legend')!;
  expect(key.getAttribute('aria-expanded')).toBe('false');
  expect(legend.classList.contains('open')).toBe(false);
  fireEvent.click(key);
  expect(key.getAttribute('aria-expanded')).toBe('true');
  expect(legend.classList.contains('open')).toBe(true);
});

test('the category switch starts on Rent and moves to Buy', () => {
  render(<App />);
  const rent = screen.getByRole('button', { name: 'Rent' }), buy = screen.getByRole('button', { name: 'Buy' });
  expect(rent.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(buy);
  expect(buy.getAttribute('aria-pressed')).toBe('true');
  expect(rent.getAttribute('aria-pressed')).toBe('false');
});

test('after a search the places with something to rent are listed nearest first, marked on the map, and open from the list', () => {
  const ids = Array.from({ length: 300 }, (_, i) => 'building-' + i);
  const [a, b] = ids.filter(isListed), plain = ids.find(id => !isListed(id))!;
  const at = (id: string, metres: number) => ({ id, lng: 78.3731, lat: 17.4588 + metres / 111320, footprintM2: 120 });
  near.list = [at(b, 300), at(plain, 20), at(a, 90)];
  render(<App />);
  expect(screen.getByText('2 places to rent within 500 m')).toBeTruthy();
  const rows = screen.getAllByRole('listitem').map(li => li.textContent);
  expect(rows[0]).toContain('90 m');
  expect(rows[1]).toContain('300 m');
  expect(rows[0]).toContain('example');
  expect(screen.getByTestId('map').dataset.offered).toBe(`${a} ${b}`);
  fireEvent.click(screen.getAllByRole('listitem')[1].querySelector('button')!);
  expect(screen.getByTitle('Street view of this place').getAttribute('src')).toContain('cbll=' + (17.4588 + 300 / 111320));
  fireEvent.click(screen.getByRole('button', { name: 'Buy' }));
  expect(screen.getByText('2 places for sale within 500 m')).toBeTruthy();
});

test('when nothing is on offer near the pin, the list says so', () => {
  const plain = Array.from({ length: 50 }, (_, i) => 'building-' + i).find(id => !isListed(id))!;
  near.list = [{ id: plain, lng: 78.3731, lat: 17.4588, footprintM2: 120 }];
  render(<App />);
  expect(screen.getByText('Nothing to rent within 500 m of the pin')).toBeTruthy();
});

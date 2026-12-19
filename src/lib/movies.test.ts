// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { cinemasNear, FILMS, fromOverpass, seatMap, seatsText, showsAt, totalFor } from './movies';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });
const none = async () => null;                         // no shipped cinema file: the public service is asked

const kondapur = { lng: 78.3731, lat: 17.4588 };
// Recorded from Overpass (amenity=cinema within 5 km of Kondapur), trimmed to four entries.
const recorded = { elements: [
  { type: 'node', id: 1344433412, lat: 17.4954057, lon: 78.3533726, tags: { amenity: 'cinema', name: 'Cine Town & Laxmi 70 MM', screen: '3' } },
  { type: 'node', id: 2579737598, lat: 17.4899688, lon: 78.3927279, tags: { amenity: 'cinema', name: 'Cinepolis' } },
  { type: 'way', id: 265212777, center: { lat: 17.4991994, lon: 78.3906008 }, tags: { amenity: 'cinema', name: 'Asian GPR Multiplex' } },
  { type: 'way', id: 759760236, center: { lat: 17.458518, lon: 78.3550893 }, tags: { amenity: 'cinema' } },
] };

test('cinemas come out nearest first with their distance, unnamed ones are left out, and bad data gives none', () => {
  const list = fromOverpass(recorded, kondapur);
  expect(list.map(c => [c.name, c.km])).toEqual([['Cinepolis', 4.0], ['Cine Town & Laxmi 70 MM', 4.6], ['Asian GPR Multiplex', 4.9]]);
  expect(list[0]).toMatchObject({ id: 'node/2579737598', lat: 17.4899688, lng: 78.3927279 });
  expect(fromOverpass({}, kondapur)).toEqual([]);
  expect(fromOverpass(null, kondapur)).toEqual([]);
});

test('example show times are the same every time for a cinema, film and day, in time order, each with seats left', () => {
  const film = FILMS[0], a = showsAt('node/1', film, '2026-12-19');
  expect(showsAt('node/1', film, '2026-12-19')).toEqual(a);
  expect(a.map(s => s.start)).toEqual([...a.map(s => s.start)].sort());
  expect(a.every(s => s.seatsLeft >= 0 && s.seatsLeft <= s.seats && /^\d\d:\d\d$/.test(s.start))).toBe(true);
  const all = Array.from({ length: 60 }, (_, i) => showsAt('node/' + i, film, '2026-12-19'));
  expect(all.some(s => s.length === 0)).toBe(true);                       // not every cinema shows every film
  expect(all.some(s => s.length > 1)).toBe(true);
  expect(all.flat().some(s => s.seatsLeft === 0)).toBe(true);             // some shows are sold out
});

test('how full a show is reads plainly', () => {
  expect(seatsText({ seats: 180, seatsLeft: 0 })).toBe('Sold out');
  expect(seatsText({ seats: 180, seatsLeft: 12 })).toBe('12 seats left');
  expect(seatsText({ seats: 180, seatsLeft: 120 })).toBe('Seats available');
});

test('a busy cinema service is tried again, one request covers every distance, and the answer is kept for next time', async () => {
  const fetch = vi.fn<(u: string) => Promise<Response>>().mockResolvedValueOnce(new Response('', { status: 502 })).mockResolvedValue(new Response(JSON.stringify(recorded)));
  vi.stubGlobal('fetch', fetch);
  const waits: number[] = [], pause = async (ms: number) => { waits.push(ms); };
  const first = await cinemasNear(kondapur, pause, none);
  expect(first.partial).toBe(false);
  expect(first.cinemas.map(c => c.name)).toEqual(['Cinepolis', 'Cine Town & Laxmi 70 MM', 'Asian GPR Multiplex']);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(waits).toEqual([0, 1500]);
  expect(decodeURIComponent(fetch.mock.calls[0][0])).toContain('around:30000,17.4588,78.3731');
  expect((await cinemasNear(kondapur, pause, none)).cinemas.length).toBe(3);
  expect(fetch).toHaveBeenCalledTimes(2);                                  // second time comes from the device
});

// Recorded from Photon (osm_tag=amenity:cinema around Hyderabad), trimmed to two entries.
const photon = { features: [
  { geometry: { coordinates: [78.4484007, 17.418803] }, properties: { name: 'INOX Cinema', osm_type: 'N', osm_id: 890312487 } },
  { geometry: { coordinates: [78.4923783, 17.4474334] }, properties: { name: 'Tivoli Extreme Cinema', osm_type: 'W', osm_id: 79911348 } },
  { geometry: { coordinates: [79.9, 17.4] }, properties: { name: 'Too Far Talkies', osm_type: 'N', osm_id: 1 } },
] };

test('when the full list cannot be loaded, a shorter list from a second source is shown as partial and not kept', async () => {
  const fetch = vi.fn(async (u: string) => u.includes('photon') ? new Response(JSON.stringify(photon)) : new Response('<html>busy</html>'));
  vi.stubGlobal('fetch', fetch);
  const got = await cinemasNear(kondapur, async () => {}, none);
  expect(got.partial).toBe(true);
  expect(got.cinemas.map(c => [c.id, c.name, c.km])).toEqual([['node/890312487', 'INOX Cinema', 9.2], ['way/79911348', 'Tivoli Extreme Cinema', 12.7]]);
  expect(fetch).toHaveBeenCalledTimes(4);                                  // three tries, then the second source
  await cinemasNear(kondapur, async () => {}, none);
  expect(fetch).toHaveBeenCalledTimes(8);                                  // a partial list is asked for again next time
});

test('when both sources fail the failure is reported', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>busy</html>')));
  await expect(cinemasNear(kondapur, async () => {}, none)).rejects.toThrow();
});

test('a show has a seat map: rows of seats, exactly as many free as the show says, the same every time, dearer at the back', () => {
  const show = { id: 'node/1|f1|2026-12-19|19:30', start: '19:30', seats: 150, seatsLeft: 37 };
  const rows = seatMap(show), all = rows.flatMap(r => r.seats);
  expect(all).toHaveLength(150);
  expect(all.filter(s => !s.taken)).toHaveLength(37);
  expect(new Set(all.map(s => s.id)).size).toBe(150);
  expect(rows[0].seats[0].id).toBe('A1');
  expect(seatMap(show)).toEqual(rows);
  expect(rows[0].price).toBeLessThan(rows[rows.length - 1].price);
  expect(seatMap({ ...show, seatsLeft: 0 }).flatMap(r => r.seats).every(s => s.taken)).toBe(true);
  expect(totalFor(rows, ['A1', 'A2', rows[rows.length - 1].seats[0].id])).toBe(rows[0].price * 2 + rows[rows.length - 1].price);
});

test('inside the city the app ships a cinema file for, that file answers at once and the public service is not asked', async () => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch);
  const file = async () => ({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, places: [
    { id: 'c2', name: 'Far Talkies', kind: 'cinema' as const, brand: '', lng: 78.3731, lat: 17.5488 }, { id: 'c1', name: 'AMB Cinemas', kind: 'cinema' as const, brand: '', lng: 78.3631, lat: 17.4575 } ] });
  const got = await cinemasNear(kondapur, async () => {}, file);
  expect(got).toEqual({ partial: false, cinemas: [{ id: 'c1', name: 'AMB Cinemas', lng: 78.3631, lat: 17.4575, km: 1.1 }, { id: 'c2', name: 'Far Talkies', lng: 78.3731, lat: 17.5488, km: 10 }] });
  expect(fetch).not.toHaveBeenCalled();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>busy</html>')));
  await expect(cinemasNear({ lng: 77.59, lat: 12.97 }, async () => {}, file)).rejects.toThrow();       // Bengaluru is outside the file, so the service is asked (and here it fails)
});

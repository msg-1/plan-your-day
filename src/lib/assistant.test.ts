import { expect, test } from 'vitest';
import { suggest, understand, type Places } from './assistant';
import { eventsAt } from './events';
import { FILMS, showsAt } from './movies';
import { whyNot, type PlanItem } from './plan';
import { offerFor } from './shopping';

const morning = new Date(2026, 11, 19, 8, 20);                   // Saturday 19 December 2026
const here = { lng: 78.3731, lat: 17.4588 }, M = 1 / 111320;

test('a request is read for what it asks for and the preferences it mentions', () => {
  const ask = understand('I want a movie, lunch, dinner, shopping with offers and a pub tomorrow. I am vegetarian, within 5 km. Movie: Seven Kites', morning);
  expect(ask.wishes).toEqual(['lunch', 'shopping', 'movie', 'dinner', 'party']);
  expect(ask).toMatchObject({ offers: true, veg: true, day: '2026-12-20', km: 5 });
  expect(ask.film!.title).toBe('Seven Kites');
  expect(understand('coffee and some live music on friday', morning)).toMatchObject({ wishes: ['coffee', 'music'], day: '2026-12-25', offers: false, veg: false, km: 10, film: null });
  expect(understand('non-veg dinner today', morning)).toMatchObject({ wishes: ['dinner'], veg: false, day: '2026-12-19' });
  expect(understand('what is the weather', morning).wishes).toEqual([]);
});

// A small town: places spread over a few kilometres, ids chosen so that the example data has something on.
const ids = Array.from({ length: 300 }, (_, i) => 'p' + i);
const spot = (n: number) => ({ lng: here.lng, lat: here.lat + n * 400 * M });
const places: Places = {
  cinemas: ids.slice(0, 12).map((id, n) => ({ id, name: 'Cinema ' + n, ...spot(n), km: 0 })),
  food: ids.slice(20, 80).map((id, n) => ({ id, name: 'Eatery ' + n, kind: n % 4 === 0 ? 'cafe' as const : 'restaurant' as const, brand: '', ...spot(n % 10) })),
  shops: ids.slice(100, 140).map((id, n) => ({ id, name: 'Shop ' + n, kind: 'fashion' as const, brand: '', ...spot(n % 8) })),
  venues: ids.slice(150, 290).map((id, n) => ({ id, name: 'Venue ' + n, kind: n % 3 === 0 ? 'club' as const : 'hall' as const, brand: '', ...spot(n % 9) })),
};

test('the suggested day has a real place and time for each wish, in time order, and every part fits with the others', () => {
  const s = suggest(understand('movie, lunch, shopping, dinner and a pub today', morning), places, [], here, morning);
  expect(s.missed).toEqual([]);
  expect(s.ideas.map(i => i.wish).sort()).toEqual(['dinner', 'lunch', 'movie', 'party', 'shopping']);
  expect(s.ideas.map(i => i.start)).toEqual([...s.ideas.map(i => i.start)].sort());
  const day: PlanItem[] = [];
  for (const idea of s.ideas) { expect(whyNot(day, idea.draft)).toBeNull(); day.push({ ...idea.draft, id: idea.wish }); }       // overlap and travel time both hold
  const film = s.ideas.find(i => i.wish === 'movie')!, party = s.ideas.find(i => i.wish === 'party')!;
  expect(film.open.kind === 'movie' && showsAt(film.open.cinema.id, film.open.film, '2026-12-19').some(x => x.id === (film.open as { show: { id: string } }).show.id)).toBe(true);
  expect(party.open.kind === 'event' && eventsAt(party.open.venue, '2026-12-19').some(e => e.id === (party.open as { event: { id: string } }).event.id)).toBe(true);
  const lunchAt = s.ideas.find(i => i.wish === 'lunch')!.start;
  expect(lunchAt >= '11:00' && lunchAt <= '15:00').toBe(true);          // around one o'clock, earlier or later as the film allows
});

test('asking for offers keeps to places that have one, and what is planned already is worked around', () => {
  const busy: PlanItem = { id: 'own', kind: 'own', title: 'Family lunch', place: '', lng: 0, lat: 0, nowhere: true, day: '2026-12-19', start: '12:30', minutes: 120 };
  const s = suggest(understand('lunch and shopping with offers', morning), places, [busy], here, morning);
  const lunch = s.ideas.find(i => i.wish === 'lunch')!, shop = s.ideas.find(i => i.wish === 'shopping')!;
  expect(lunch.open.kind === 'food' && !!offerFor(lunch.open.place)).toBe(true);
  expect(shop.open.kind === 'shop' && !!offerFor(shop.open.shop)).toBe(true);
  expect(lunch.start >= '14:30').toBe(true);                       // after the family lunch that was already planned
  const day: PlanItem[] = [busy];
  for (const idea of s.ideas) { expect(whyNot(day, idea.draft)).toBeNull(); day.push({ ...idea.draft, id: idea.wish }); }
});

test('a film named in the request is the film suggested', () => {
  const s = suggest(understand(`I want to watch ${FILMS[3].title} today`, morning), places, [], here, morning);
  expect(s.ideas.map(i => i.title)).toEqual([FILMS[3].title]);
});

test('what cannot be found is said plainly, with the reason', () => {
  const s = suggest(understand('movie and dinner today', morning), { ...places, cinemas: [], food: [] }, [], here, morning);
  expect(s.ideas).toEqual([]);
  expect(s.missed).toEqual([{ wish: 'movie', why: 'The cinema list could not be loaded just now.' }, { wish: 'dinner', why: 'No place has a free table that fits within two hours of 7:30 pm.' }]);
  const late = new Date(2026, 11, 19, 22, 30);
  expect(suggest(understand('lunch today', late), places, [], here, late).missed.map(m => m.wish)).toEqual(['lunch']);
});

test('lunch moves earlier when a film sits on its usual hour', () => {
  const film: PlanItem = { id: 'm', kind: 'movie', showId: 's', title: 'Seven Kites', place: 'Cinema 0', ...here, day: '2026-12-19', start: '13:30', minutes: 120 };
  const s = suggest(understand('lunch today', morning), places, [film], here, morning);
  expect(s.missed).toEqual([]);
  expect(s.ideas[0].start < '13:30').toBe(true);
  expect(whyNot([film], s.ideas[0].draft)).toBeNull();
});

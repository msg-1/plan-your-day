import type { LngLat } from './geo';
import { readPlaceFile, type Area } from './shopping';

export type VenueKind = 'hall' | 'club' | 'park';
export type Venue = LngLat & { id: string; name: string; kind: VenueKind; brand: string };
export type VenueData = { area: Area; venues: Venue[] };
export const EVENT_RANGES_KM = [5, 10, 20, 30];
export const TYPES = [{ id: 'music', label: 'Music' }, { id: 'comedy', label: 'Comedy' }, { id: 'workshop', label: 'Workshops' }, { id: 'social', label: 'Meetups' },
  { id: 'party', label: 'Parties' }, { id: 'outing', label: 'Parks and fun' }] as const;
export type EventType = typeof TYPES[number]['id'];

export function readVenues(json: unknown): VenueData { const { area, places } = readPlaceFile(json, ['hall', 'club', 'park'] as const); return { area, venues: places }; }
let kept: Promise<VenueData> | undefined;
export const loadVenues = () => kept ??= fetch('/data/venues.json').then(r => { if (!r.ok) throw new Error('venues failed: ' + r.status); return r.json(); }).then(readVenues)
  .catch(e => { kept = undefined; throw e; });

// Everything below is example data, labelled as such on screen: no free source lists real events, tickets or opening hours.
// The venues are real. Replace `eventsAt` to connect real listings.
function seed(text: string) { let h = 19; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; }

/** One thing to go to. A fixed event has a set start and length. An open one (a park, a museum) has opening hours and you choose when to be there. */
export type Happening = { id: string; type: EventType; title: string; about: string; price: number; left: number }
  & ({ open?: undefined; start: string; minutes: number } | { open: { from: string; until: string } });

const SHOWS: Record<Exclude<EventType, 'party' | 'outing'>, { titles: string[]; about: string; starts: string[]; minutes: number[]; from: number }> = {
  music: { titles: ['Sufi and ghazal evening', 'Indie bands night', 'Carnatic fusion concert', 'Open-air acoustic set'], about: 'Live music. Doors open 30 minutes before.', starts: ['18:30', '19:30', '20:00'], minutes: [120, 150], from: 499 },
  comedy: { titles: ['Stand-up showcase', 'Telugu comedy night', 'Open mic comedy'], about: 'Stand-up comedy. For ages 16 and above.', starts: ['19:00', '20:30'], minutes: [90], from: 399 },
  workshop: { titles: ['Pottery for beginners', 'Weekend photography walk-through', 'Public speaking workshop', 'Intro to product design'], about: 'A hands-on session. Materials are provided.', starts: ['10:30', '11:00', '15:00'], minutes: [120, 180], from: 299 },
  social: { titles: ['Board games meetup', 'Startup founders mixer', 'Book club evening', 'Language exchange'], about: 'A relaxed meetup. Come alone or with friends.', starts: ['16:00', '17:30', '18:00'], minutes: [120], from: 149 },
};
const two = (n: number) => String(n).padStart(2, '0');
const pick = <T,>(list: T[], h: number) => list[h % list.length];

/** The example happenings at a venue on a day. Halls host a show on some days, clubs a party on some nights, parks are open every day. */
export function eventsAt(v: Pick<Venue, 'id' | 'kind'>, day: string): Happening[] {
  const h = seed(v.id + day), id = `${v.id}|${day}`;
  if (v.kind === 'park') { const s = seed(v.id); return [{ id, type: 'outing', title: 'Day visit', about: 'Open all day. Come when you like and stay as long as you like within the opening hours.',
    price: 150 + (s % 8) * 100, left: 200, open: { from: `${two(9 + s % 3)}:00`, until: `${two(17 + s % 3)}:00` } }]; }
  if (v.kind === 'club') return h % 5 < 2 ? [{ id, type: 'party', title: pick(['Bollywood night', 'Retro night', 'DJ night', 'Ladies night'], h >>> 3),
    about: 'A club night. Entry for ages 21 and above; carry a photo ID.', price: 500 + (h >>> 5) % 4 * 250, left: h % 9 === 0 ? 0 : 20 + (h >>> 7) % 120, start: '21:00', minutes: 180 }] : [];
  if (h % 9 > 3) return [];                                                 // a hall hosts something on about four days in nine
  const type = pick(['music', 'comedy', 'workshop', 'social'] as const, h >>> 4), show = SHOWS[type];
  return [{ id, type, title: pick(show.titles, h >>> 6), about: show.about, price: show.from + (h >>> 8) % 5 * 100, left: h % 11 === 0 ? 0 : 8 + (h >>> 10) % 90,
    start: pick(show.starts, h >>> 12), minutes: pick(show.minutes, h >>> 14) }];
}
export const STAYS_HOURS = [2, 3, 4];
/** Can someone arrive at `arrive` and stay `hours` within a place's opening hours? */
export function within(open: { from: string; until: string }, arrive: string, hours: number) {
  const m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
  return m(arrive) >= m(open.from) && m(arrive) + hours * 60 <= m(open.until);
}
export const leftText = (left: number) => left === 0 ? 'Sold out' : left < 20 ? `${left} tickets left` : 'Tickets available';

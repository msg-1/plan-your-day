import type { LngLat } from './geo';
import { offerFor, readPlaceFile, type Area } from './shopping';

export type StayType = 'hotel' | 'resort' | 'hostel' | 'home' | 'apartment';
export type Stay = LngLat & { id: string; name: string; kind: string; brand: string };
export type StayData = { area: Area; stays: Stay[] };
export const STAY_RANGES_KM = [5, 10, 20, 30];
export const STAY_TYPES: { id: StayType; label: string; one: string }[] = [{ id: 'hotel', label: 'Hotels', one: 'Hotel' }, { id: 'home', label: 'Homestays and guest houses', one: 'Homestay or guest house' },
  { id: 'hostel', label: 'Hostels', one: 'Hostel' }, { id: 'apartment', label: 'Serviced apartments', one: 'Serviced apartment' }, { id: 'resort', label: 'Resorts', one: 'Resort' }];
export const CHECK_IN = '14:00', CHECK_OUT = '11:00', MAX_NIGHTS = 7;

export function readStays(json: unknown): StayData { const { area, places } = readPlaceFile(json, ['hotel', 'resort', 'home'] as const); return { area, stays: places }; }
let kept: Promise<StayData> | undefined;
export const loadStays = () => kept ??= fetch('/data/stays.json').then(r => { if (!r.ok) throw new Error('stays failed: ' + r.status); return r.json(); }).then(readStays)
  .catch(e => { kept = undefined; throw e; });

/** What sort of place to stay this is. The source's own categories are unreliable (budget hotels marked as resorts), so the name decides first. */
export function typeOf(s: Pick<Stay, 'name' | 'kind'>): StayType {
  const n = s.name.toLowerCase();
  if (/hostel|dorm|\bpg\b|paying guest/.test(n)) return 'hostel';
  if (/resort/.test(n)) return 'resort';
  if (/home ?stay|guest ?house|villa|cottage|b&b|bnb|\bstay\b|farm ?house/.test(n) || s.kind === 'home') return 'home';
  if (/apartment|serviced|\bsuites\b|studio/.test(n)) return 'apartment';
  return 'hotel';
}

// Everything below is example data, labelled as such on screen: no free source has real rooms, prices or availability.
// The places are real. Replace `roomsOf` to connect real ones.
function seed(text: string) { let h = 29; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; }
export type Room = { id: string; name: string; sleeps: number; price: number; now: number; left: number };
const ROOMS: Record<StayType, [name: string, sleeps: number, from: number][]> = {
  hotel: [['Standard room', 2, 1800], ['Deluxe room', 2, 2600], ['Family suite', 4, 4200]],
  resort: [['Garden room', 2, 4500], ['Pool-view room', 2, 6000], ['Villa', 4, 9500]],
  hostel: [['Bed in a shared dorm', 1, 450], ['Private room', 2, 1400]],
  home: [['Private room', 2, 1500], ['Entire home', 4, 3800]],
  apartment: [['Studio', 2, 2400], ['One-bedroom apartment', 3, 3400]],
};
/** The example rooms of a place for a check-in day, with the nightly price (lowered by its offer) and how many are left. */
export function roomsOf(s: Pick<Stay, 'id' | 'name' | 'kind'>, day: string): Room[] {
  const offer = offerFor({ id: s.id, kind: 'stay' });
  return ROOMS[typeOf(s)].map(([name, sleeps, from]) => {
    const price = from + (seed(s.id + name) % 6) * 200, h = seed(s.id + name + day);
    return { id: `${s.id}|${name}`, name, sleeps, price, now: offer ? Math.round(price * (100 - offer.percent) / 100 / 10) * 10 : price, left: h % 6 === 0 ? 0 : 1 + h % 5 };
  });
}
const two = (n: number) => String(n).padStart(2, '0');
/** The day a stay ends: `nights` after the check-in day. */
export function checkoutDay(day: string, nights: number) {
  const [y, m, d] = day.split('-').map(Number), out = new Date(y, m - 1, d + nights);
  return `${out.getFullYear()}-${two(out.getMonth() + 1)}-${two(out.getDate())}`;
}

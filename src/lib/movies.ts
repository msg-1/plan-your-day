import { metresBetween, type LngLat } from './geo';
import { covers, readPlaceFile, type Area } from './shopping';

export type Cinema = LngLat & { id: string; name: string; km: number };
export const RANGES_KM = [5, 10, 20, 30];

/** Cinemas from an OpenStreetMap (Overpass) answer, nearest first. Entries without a name or a position are left out. */
export function fromOverpass(json: unknown, at: LngLat): Cinema[] {
  const rows: unknown[] = (json as { elements?: unknown[] } | null)?.elements ?? [];
  return rows.flatMap(r => {
    const e = r as { type?: string; id?: number; lat?: number; lon?: number; center?: { lat?: number; lon?: number }; tags?: { name?: string } };
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon, name = e.tags?.name;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !name) return [];
    return [{ id: `${e.type}/${e.id}`, name, lat, lng, km: Math.round(metresBetween(at, { lat, lng }) / 100) / 10 }];
  }).sort((a, b) => a.km - b.km);
}

const FURTHEST_KM = RANGES_KM[RANGES_KM.length - 1];
const DAY_MS = 24 * 60 * 60 * 1000;

// shortcut: the public Overpass server is free, shared and sometimes answers 502 or 504; move to a hosted copy of the
// data before real traffic. Until then: one request per starting point for the widest range, three tries, and the
// answer is kept on the device for a day so changing the distance or coming back never asks again.
export type Cinemas = { cinemas: Cinema[]; partial: boolean };

/** The cinema file that ships with the app (one city, written by scripts/shops-snapshot.mjs), or null where it cannot be read. */
type Shipped = { area: Area; places: (LngLat & { id: string; name: string })[] };
let shipped: Promise<Shipped | null> | undefined;
const shippedCinemas = () => shipped ??= fetch('/data/cinemas.json').then(r => r.ok ? r.json() : null)
  .then((j: unknown): Shipped | null => j ? readPlaceFile(j, ['cinema'] as const) : null, () => null);

/** Cinemas within the widest range of a point. Inside the city the app ships a file for, that file answers at once; elsewhere the public service is asked. */
export async function cinemasNear(at: LngLat, pause = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), file = shippedCinemas): Promise<Cinemas> {
  const own = await file();
  if (own && covers(own.area, at)) return { partial: false, cinemas: own.places.map(c => ({ id: c.id, name: c.name, lng: c.lng, lat: c.lat, km: Math.round(metresBetween(at, c) / 100) / 10 }))
    .filter(c => c.km <= FURTHEST_KM).sort((a, b) => a.km - b.km) };
  const key = `cinemas:${at.lat.toFixed(3)},${at.lng.toFixed(3)}`;
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (kept && Date.now() - kept.at < DAY_MS && Array.isArray(kept.list)) return { cinemas: kept.list, partial: false };
  } catch { /* nothing kept, or storage is unavailable */ }
  const q = `[out:json][timeout:25];nwr["amenity"="cinema"](around:${FURTHEST_KM * 1000},${at.lat},${at.lng});out center tags;`;
  for (const wait of [0, 1500, 3000]) {
    await pause(wait);
    try {
      const r = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q));
      if (!r.ok) throw new Error('cinemas failed: ' + r.status);
      const list = fromOverpass(await r.json(), at);
      try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), list })); } catch { /* fine without */ }
      return { cinemas: list, partial: false };
    } catch { /* try again */ }
  }
  return { cinemas: await somecinemasNear(at), partial: true };
}

/** A second, steadier source that knows only some cinemas (those with "cinema" in what it indexes). Used when the full list fails. */
async function somecinemasNear(at: LngLat): Promise<Cinema[]> {
  const d = FURTHEST_KM / 111.32, dx = d / Math.cos(at.lat * Math.PI / 180);
  const r = await fetch(`https://photon.komoot.io/api/?q=cinema&osm_tag=amenity:cinema&lat=${at.lat}&lon=${at.lng}&limit=200`
    + `&bbox=${at.lng - dx},${at.lat - d},${at.lng + dx},${at.lat + d}`);
  if (!r.ok) throw new Error('cinemas failed: ' + r.status);
  const kinds: Record<string, string> = { N: 'node', W: 'way', R: 'relation' };
  const rows: unknown[] = ((await r.json()) as { features?: unknown[] } | null)?.features ?? [];
  return fromOverpass({ elements: rows.map(f => {
    const g = f as { geometry?: { coordinates?: number[] }; properties?: { name?: string; osm_type?: string; osm_id?: number } };
    return { type: kinds[g.properties?.osm_type ?? ''], id: g.properties?.osm_id, lon: g.geometry?.coordinates?.[0], lat: g.geometry?.coordinates?.[1], tags: { name: g.properties?.name } };
  }) }, at).filter(c => c.km <= FURTHEST_KM);
}

// Made-up films and show times, so the flow can be seen working before real listings exist. The cinemas are real.
// Everything from here down is example data and is labelled as such on screen. Replace `showsAt` to connect real listings.
export type Film = { id: string; title: string; language: string; minutes: number; kind: string };
export const FILMS: Film[] = [
  { id: 'f1', title: 'Monsoon Letters', language: 'Telugu', minutes: 148, kind: 'Drama' },
  { id: 'f2', title: 'The Last Local to Lingampally', language: 'Telugu', minutes: 132, kind: 'Comedy' },
  { id: 'f3', title: 'Charminar After Dark', language: 'Hindi', minutes: 126, kind: 'Thriller' },
  { id: 'f4', title: 'Seven Kites', language: 'English', minutes: 104, kind: 'Family' },
  { id: 'f5', title: 'Golconda Echo', language: 'Telugu', minutes: 156, kind: 'Action' },
];
export type Show = { id: string; start: string; seats: number; seatsLeft: number };

const TIMES = ['10:15', '13:30', '16:45', '19:30', '22:15'];
function seed(text: string) { let h = 11; for (const c of text) h = (h * 33 + c.charCodeAt(0)) >>> 0; return h; }

export function showsAt(cinemaId: string, film: Film, day: string): Show[] {
  const h = seed(cinemaId + film.id);
  if (h % 4 === 0) return [];                                        // this cinema is not showing this film
  return TIMES.filter((_, i) => (h >> i) % 2 === 0 || i === h % 5).map(start => {
    const s = seed(cinemaId + film.id + day + start), seats = 120 + (h % 4) * 30, left = s % 7 === 0 ? 0 : s % 5 === 0 ? 4 + (s % 20) : 30 + (s % (seats - 30));
    return { id: `${cinemaId}|${film.id}|${day}|${start}`, start, seats, seatsLeft: left };
  });
}
export const seatsText = (s: Pick<Show, 'seats' | 'seatsLeft'>) => s.seatsLeft === 0 ? 'Sold out' : s.seatsLeft < 25 ? `${s.seatsLeft} seats left` : 'Seats available';

export type Seat = { id: string; taken: boolean };
export type SeatRow = { row: string; price: number; tier: string; seats: Seat[] };
const PER_ROW = 15;
export const MAX_SEATS = 8;

/** The example seating for a show: rows A, B, C… from the screen back, with exactly `seatsLeft` seats free. */
export function seatMap(show: Show): SeatRow[] {
  const ids = Array.from({ length: show.seats }, (_, i) => `${String.fromCharCode(65 + Math.floor(i / PER_ROW))}${i % PER_ROW + 1}`);
  // stir the number well, so free seats are scattered through the hall the way they are in a real one
  const stir = (id: string) => { let h = seed(show.id + id); h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
  const free = new Set([...ids].sort((a, b) => stir(a) - stir(b)).slice(0, show.seatsLeft));
  const rows = Math.ceil(show.seats / PER_ROW);
  return Array.from({ length: rows }, (_, r) => {
    const back = r >= rows - 2, front = r < 2;
    return { row: String.fromCharCode(65 + r), price: back ? 350 : front ? 150 : 220, tier: back ? 'Recliner' : front ? 'Front' : 'Classic',
      seats: ids.slice(r * PER_ROW, (r + 1) * PER_ROW).map(id => ({ id, taken: !free.has(id) })) };
  });
}
export const totalFor = (rows: SeatRow[], chosen: string[]) => rows.reduce((sum, r) => sum + r.price * r.seats.filter(s => chosen.includes(s.id)).length, 0);

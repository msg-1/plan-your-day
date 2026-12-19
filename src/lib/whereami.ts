import type { LngLat } from './geo';

export type Found = LngLat & { label: string; exact: boolean; note: string };
type Position = { coords: { longitude: number; latitude: number; accuracy?: number } };
type Device = { getCurrentPosition(ok: (p: Position) => void, no: (e: { code: number }) => void, options?: object): void };

// Why the device could not give a position, in words a person can act on. Codes are the browser's: 1 blocked, 2 unavailable, 3 too slow.
const WHY: Record<number, string> = {
  1: 'Location is blocked for this site. Allow it from the icon at the left of the address bar.',
  2: 'This computer could not work out where it is. On a Mac that usually means Location Services are off for the browser (System Settings, Privacy & Security, Location Services).',
  3: 'Finding your location took too long.',
};

// shortcut: the approximate position comes from a free service that reads the internet connection's address. It is good to
// the city, not the street; a paid service or the device's own position is needed for more.
async function roughly(): Promise<LngLat & { city: string }> {
  const r = await fetch('https://ipwho.is/?fields=success,city,latitude,longitude');
  const d: unknown = r.ok ? await r.json() : null, o = d as { success?: boolean; city?: string; latitude?: number; longitude?: number } | null;
  if (!o?.success || typeof o.latitude !== 'number' || typeof o.longitude !== 'number') throw new Error('no approximate position');
  return { lng: o.longitude, lat: o.latitude, city: typeof o.city === 'string' && o.city ? o.city : 'your area' };
}

/** Where the person is: the device's own position when it will give one, otherwise roughly, from the internet connection. Rejects with words when neither works. */
export function findMe(device: Device | undefined = globalThis.navigator?.geolocation, rough = roughly): Promise<Found> {
  const fallback = async (why: string): Promise<Found> => {
    try { const p = await rough(); return { lng: p.lng, lat: p.lat, label: `${p.city}, roughly`, exact: false, note: `${why} Using your rough area, ${p.city}, for now.` }; }
    catch { throw new Error(`${why} Search for a place instead.`); }
  };
  if (!device) return fallback('This browser cannot share a location.');
  return new Promise((done, fail) => device.getCurrentPosition(
    p => done({ lng: p.coords.longitude, lat: p.coords.latitude, label: 'your location', exact: true, note: '' }),
    e => fallback(WHY[e.code] ?? 'Your location could not be found.').then(done, fail),
    { timeout: 12000, maximumAge: 10 * 60000 }));
}

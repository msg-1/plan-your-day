import type { LngLat } from './geo';

export type Place = LngLat & { label: string; full: string };

// shortcut: public Nominatim allows about 1 request a second; move to a paid or self-hosted geocoder before real traffic.
export async function searchPlaces(q: string): Promise<Place[]> {
  const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(q));
  if (!r.ok) throw new Error('search failed: ' + r.status);
  const hits: { display_name: string; lat: string; lon: string }[] = await r.json();
  return hits.map(h => ({
    lng: +h.lon, lat: +h.lat, full: h.display_name,
    label: h.display_name.split(', ').slice(0, 3).join(', '),
  }));
}

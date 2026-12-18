import type { LngLat } from './geo';

/** What a person is looking for. More categories will be added to this list. */
export const CATEGORIES = [
  { id: 'rent', label: 'Rent', one: 'vacancy', many: 'vacancies', found: 'to rent', none: 'Nothing to rent in this building right now.' },
  { id: 'sale', label: 'Buy', one: 'property for sale', many: 'properties for sale', found: 'for sale', none: 'Nothing for sale in this building right now.' },
] as const;
export type Category = typeof CATEGORIES[number]['id'];

type Common = LngLat & {
  id: string; buildingId: string; title: string; price: number; details: string;
  photos: string[];          // addresses the browser can show: stored pictures, or files that ship with the app
  video?: string; areaSqFt?: number; plotSqYd?: number; floor?: number; contact?: string;
  example: boolean;          // true for a made-up offer shown only to demonstrate the card
};
export type Offer = Common & ({ kind: 'rent'; bedrooms?: number; deposit?: number } | { kind: 'sale' });

const rupees = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });

export function priceText(o: Pick<Offer, 'kind' | 'price'>): string {
  if (o.kind === 'rent') return `${rupees(o.price)} a month`;
  if (o.price >= 1e7) return `${rupees(o.price / 1e7)} crore`;
  if (o.price >= 1e6) return `${rupees(o.price / 1e5)} lakh`;
  return rupees(o.price);
}

export type Video = { kind: 'embed' | 'file'; url: string };

/** A YouTube link or a direct video file; anything else cannot play in the card. */
export function videoSource(link: string): Video | null {
  const file = /\.(mp4|webm|mov)(\?.*)?$/i;
  if (link.startsWith('/') && file.test(link)) return { kind: 'file', url: link };
  let u: URL;
  try { u = new URL(link); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^www\./, '');
  const id = host === 'youtu.be' ? u.pathname.slice(1) : host === 'youtube.com' ? u.searchParams.get('v') : null;
  if (id && /^[\w-]{6,}$/.test(id)) return { kind: 'embed', url: 'https://www.youtube-nocookie.com/embed/' + id };
  return file.test(u.pathname) ? { kind: 'file', url: link } : null;
}

type Ring = number[][];
const M = 111320;
function ringArea(ring: Ring) {
  const k = Math.cos(ring[0][1] * Math.PI / 180);
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return Math.abs(sum / 2) * M * M * k;
}
const polygonArea = (rings: Ring[]) => rings.slice(1).reduce((a, hole) => a - ringArea(hole), ringArea(rings[0]));

/** Area of a building outline in whole square metres, or null when the shape is not an outline. */
export function footprintArea(g: { type: string; coordinates: unknown }): number | null {
  if (g.type === 'Polygon') return Math.round(polygonArea(g.coordinates as Ring[]));
  if (g.type === 'MultiPolygon') return Math.round((g.coordinates as Ring[][]).reduce((a, p) => a + polygonArea(p), 0));
  return null;
}

export const SQFT_PER_M2 = 10.7639;

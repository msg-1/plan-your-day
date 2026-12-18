import { metresBetween, type LngLat } from './geo';
import { footprintArea, type Offer } from './offers';

export type Place = LngLat & { id: string; name?: string; footprintM2?: number };
export type Result<B extends Place = Place> = { building: B; offers: Offer[]; metres: number; from: number };

type Feature = { properties: Record<string, unknown> | null; geometry: { type: string; coordinates: unknown } };

/** Buildings from the map data whose centre lies within `radius` metres of a point, once each. */
export function buildingsNear(features: Feature[], at: LngLat, radius: number): Place[] {
  const seen = new Map<string, Place>();
  for (const f of features) {
    const id = f.properties?.id, g = f.geometry;
    if (typeof id !== 'string' || seen.has(id) || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) continue;
    const ring = (g.type === 'Polygon' ? g.coordinates : (g.coordinates as unknown[])[0]) as number[][][];
    const outline = ring[0].slice(0, -1);
    const centre = { lng: outline.reduce((a, p) => a + p[0], 0) / outline.length, lat: outline.reduce((a, p) => a + p[1], 0) / outline.length };
    if (metresBetween(at, centre) > radius) continue;
    const name = f.properties?.['@name'];
    seen.set(id, { id, ...centre, name: typeof name === 'string' && name ? name : undefined, footprintM2: footprintArea(g) ?? undefined });
  }
  return [...seen.values()];
}

/** The buildings that have something on offer, nearest to the point first. */
export function resultsNear<B extends Place>(buildings: B[], at: LngLat, offersOf: (b: B) => Offer[]): Result<B>[] {
  return buildings.flatMap(building => {
    const offers = offersOf(building);
    return offers.length ? [{ building, offers, metres: metresBetween(at, building), from: Math.min(...offers.map(o => o.price)) }] : [];
  }).sort((a, b) => a.metres - b.metres);
}

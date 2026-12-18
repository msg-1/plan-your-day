export type LngLat = { lng: number; lat: number };

const M_PER_DEG = 111320;

/** Circle of radius `m` metres around a point, as a GeoJSON line. */
export function ring({ lng, lat }: LngLat, m: number) {
  const dLat = m / M_PER_DEG, dLng = dLat / Math.cos(lat * Math.PI / 180);
  const coordinates = Array.from({ length: 65 }, (_, i) => {
    const a = i / 64 * 2 * Math.PI;
    return [lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)];
  });
  return { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates } };
}

/** "17.45, 78.37" or "17.45 78.37" -> point; anything else, or out of range -> null. */
export function parseCoords(q: string): LngLat | null {
  const m = q.trim().match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m || Math.abs(+m[1]) > 90 || Math.abs(+m[2]) > 180) return null;
  return { lat: +m[1], lng: +m[2] };
}

/** Distance in metres; flat-earth maths, accurate enough within a neighbourhood. */
export function metresBetween(a: LngLat, b: LngLat) {
  const dy = (a.lat - b.lat) * M_PER_DEG;
  const dx = (a.lng - b.lng) * M_PER_DEG * Math.cos(a.lat * Math.PI / 180);
  return Math.round(Math.hypot(dx, dy));
}

// shortcut: this is Google's own Street View player through its key-free embed address, which Google does not document.
// It can stop working without notice; the supported route is the Maps Embed API with a key.
export const streetViewUrl = ({ lng, lat }: LngLat) => `https://maps.google.com/maps?q=&layer=c&cbll=${lat},${lng}&cbp=11,0,0,0,0&output=svembed`;

import type { LngLat } from './geo';
import type { Category, Offer } from './offers';

// Made-up offers, so the card can be seen working before real ones exist. Every one is labelled as an example.
// The pictures and the video are drawings that ship with the app. Delete this file and its one use to remove them.
const media = { photos: ['/examples/room-1.svg', '/examples/room-2.svg', '/examples/room-3.svg'], video: '/examples/tour.webm' };
const APARTMENTS_FROM_M2 = 250;   // a footprint this large is treated as an apartment building, for the examples only

/** About one building in ten carries examples, so a list of results looks like a real neighbourhood. */
export const isListed = (id: string) => seed(id) % 10 === 0;

function seed(id: string) { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }

export function exampleOffers(building: LngLat & { id: string; footprintM2?: number }, kind: Category): Offer[] {
  if (!isListed(building.id)) return [];
  const h = Math.floor(seed(building.id) / 10), spot = { buildingId: building.id, lng: building.lng, lat: building.lat, example: true, ...media };
  const apartments = (building.footprintM2 ?? 0) >= APARTMENTS_FROM_M2;
  const contact = (who: string) => `${who}: name and phone number will show here`;

  if (!apartments) {
    const yards = 120 + (h % 5) * 30, built = yards * 7;
    return [kind === 'rent'
      ? { ...spot, id: `example-rent-${building.id}`, kind, title: 'Independent house', price: 18000 + (h % 8) * 2000, bedrooms: 2 + (h % 2),
          deposit: (18000 + (h % 8) * 2000) * 2, plotSqYd: yards, areaSqFt: built,
          details: 'Ground floor portion with a small yard. Two-wheeler and car parking. Water all day. Families preferred.', contact: contact('Owner') }
      : { ...spot, id: `example-sale-${building.id}`, kind, title: 'Independent house', price: yards * (70000 + (h % 4) * 10000), plotSqYd: yards, areaSqFt: built,
          details: `Plot about 30 ft wide, ${h % 2 ? 'east' : 'north'} facing. Ground plus one floor. Papers available to view.`, contact: contact('Seller') }];
  }
  const count = 2 + (h % 3), top = 2 + count + (h % 4);
  return Array.from({ length: kind === 'rent' ? count : Math.min(2, count) }, (_, i): Offer => {
    const beds = 1 + ((h + i) % 3), size = 550 + beds * 320, floor = top - i * (1 + (h % 2));
    const common = { ...spot, id: `example-${kind}-${building.id}-${i}`, title: `${beds} BHK flat`, floor: Math.max(1, floor), areaSqFt: size };
    return kind === 'rent'
      ? { ...common, kind, price: 9000 + beds * 7000 + (h % 4) * 1000, bedrooms: beds, deposit: (9000 + beds * 7000) * 2,
          details: 'Lift, covered parking, power backup, water all day. Maintenance extra.', contact: contact('Owner') }
      : { ...common, kind, price: size * (6500 + (h % 5) * 500),
          details: `${beds} bedrooms, lift, covered parking. Ready to move in.`, contact: contact('Seller') };
  });
}

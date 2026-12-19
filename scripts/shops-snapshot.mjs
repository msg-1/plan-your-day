// One-time data step: reads shops, eating places, event venues, activity places and places to stay for a city from Overture Maps "places" tiles and writes the compact
// files the app ships with (public/data/shops.json, food.json, venues.json, activities.json, stays.json, cinemas.json). Run: node scripts/shops-snapshot.mjs
// Overture places: https://docs.overturemaps.org/guides/places/ (credit required: "© Overture Maps Foundation").
import { writeFileSync, mkdirSync } from 'node:fs';
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';

const RELEASE = '2026-12-16.0';
const AREA = { name: 'Hyderabad', west: 78.25, south: 17.30, east: 78.56, north: 17.56 };
// One output file per activity: which Overture categories it keeps, under which of our kinds, and how sure the source must be.
const FILES = [
  { file: 'shops.json', min: 0.6, keep: { fashion_and_apparel_store: 'fashion', department_store: 'department', sporting_goods_store: 'sports', shopping_mall: 'mall' } },
  { file: 'food.json', min: 0.75, keep: { restaurant: 'restaurant', casual_eatery: 'restaurant', coffee_shop: 'cafe' } },
  { file: 'venues.json', min: 0.6, keep: { event_venue: 'hall', music_venue: 'hall', performing_arts_venue: 'hall', cultural_center: 'hall', theatre_venue: 'hall',
    dance_club: 'club', amusement_park: 'park', zoo: 'park', gaming_venue: 'park', museum: 'park' } },
  { file: 'cinemas.json', min: 0.75, keep: { movie_theater: 'cinema' } },
  { file: 'stays.json', min: 0.75, keep: { hotel: 'hotel', motel: 'hotel', lodge: 'hotel', accommodation: 'hotel', resort: 'resort', hostel: 'hostel', guest_house: 'home',
    bed_and_breakfast: 'home', holiday_rental_home: 'home', vacation_rental: 'home', homestay: 'home', service_apartment: 'apartment', serviced_apartment: 'apartment', apartment_hotel: 'apartment' } },
  // A kind can come with a pattern the name must match, where the source category is too mixed to trust on its own.
  { file: 'activities.json', min: 0.75, keep: { gym: 'gym', sport_or_fitness_facility: 'sport', sport_court: 'sport', sport_league: 'sport', swimming_pool: 'sport', golf_course: 'sport',
    sport_or_recreation_club: 'sport', fitness_studio: 'yoga', wellness_service: ['wellness', /\bspa\b|massage|ayurved|wellness spa|sauna|jacuzzi/i],
    hindu_place_of_worship: 'worship', christian_place_of_worship: 'worship', muslim_place_of_worship: 'worship', buddhist_place_of_worship: 'worship', place_of_worship: 'worship',
    park: 'outdoors', lake: 'outdoors', garden: 'outdoors', national_park: 'outdoors' } },
];

const Z = 14, n = 2 ** Z;
const col = lng => Math.floor((lng + 180) / 360 * n), row = lat => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n);
const tiles = [];
for (let x = col(AREA.west); x <= col(AREA.east); x++) for (let y = row(AREA.north); y <= row(AREA.south); y++) tiles.push([x, y]);

const source = new PMTiles(`https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/${RELEASE}/places.pmtiles`);
const seen = FILES.map(() => new Map()), categories = {};
let done = 0;
async function read([x, y]) {
  const t = await source.getZxy(Z, x, y);
  if (t) {
    const layer = new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.place;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i), p = f.properties;
      categories[p.basic_category] = (categories[p.basic_category] ?? 0) + 1;
      const n = FILES.findIndex(o => o.keep[p.basic_category]), out = FILES[n], name = p['@name'];
      if (!out || !name || !(p.confidence >= out.min) || p.operating_status === 'permanently_closed' || seen[n].has(p.id)) continue;
      const rule = out.keep[p.basic_category], kind = Array.isArray(rule) ? rule[0] : rule;
      if (Array.isArray(rule) && !rule[1].test(name)) continue;
      const [lng, lat] = f.toGeoJSON(x, y, Z).geometry.coordinates;
      if (lng < AREA.west || lng > AREA.east || lat < AREA.south || lat > AREA.north) continue;
      let brand; try { brand = JSON.parse(p.brand ?? 'null')?.names?.primary; } catch { /* no brand */ }
      seen[n].set(p.id, [p.id, name, kind, +lng.toFixed(5), +lat.toFixed(5), brand ?? '']);
    }
  }
  if (++done % 40 === 0) console.log(`${done} of ${tiles.length} tiles`);
}
const queue = [...tiles];
await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await read(queue.pop()); }));

mkdirSync('public/data', { recursive: true });
FILES.forEach((o, n) => {
  writeFileSync(`public/data/${o.file}`, JSON.stringify({ area: AREA, release: RELEASE, fields: ['id', 'name', 'kind', 'lng', 'lat', 'brand'], shops: [...seen[n].values()] }));
  console.log(`${o.file}: ${seen[n].size} places (` + Object.entries(o.keep).map(([c, k]) => `${c} ${categories[c] ?? 0} seen → ${Array.isArray(k) ? k[0] : k}`).join(', ') + ')');
});

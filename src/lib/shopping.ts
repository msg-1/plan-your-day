import { metresBetween, type LngLat } from './geo';

export type ShopKind = 'fashion' | 'department' | 'sports' | 'mall';
export type Shop = LngLat & { id: string; name: string; kind: ShopKind; brand: string };
export type Nearby = Shop & { km: number };
export type Area = { name: string; west: number; south: number; east: number; north: number };
export type ShopData = { area: Area; shops: Shop[] };
export const SHOP_RANGES_KM = [2, 5, 10];
export const KIND_WORDS: Record<ShopKind, string> = { fashion: 'Clothing', department: 'Department store', sports: 'Sports', mall: 'Mall' };

/** A place file that ships with the app (written by scripts/shops-snapshot.mjs): rows of [id, name, kind, lng, lat, brand]. */
export function readPlaceFile<K extends string>(json: unknown, kinds: readonly K[]): { area: Area; places: (LngLat & { id: string; name: string; kind: K; brand: string })[] } {
  const d = json as { area?: Area; shops?: unknown[] } | null;
  const places = (d?.shops ?? []).flatMap(r => {
    if (!Array.isArray(r)) return [];
    const [id, name, kind, lng, lat, brand] = r;
    return typeof id === 'string' && typeof name === 'string' && typeof lng === 'number' && typeof lat === 'number' && kinds.includes(kind)
      ? [{ id, name, kind: kind as K, lng, lat, brand: typeof brand === 'string' ? brand : '' }] : [];
  });
  return { area: d?.area ?? { name: '', west: 0, south: 0, east: 0, north: 0 }, places };
}
export function readShops(json: unknown): ShopData {
  const { area, places } = readPlaceFile(json, Object.keys(KIND_WORDS) as ShopKind[]);
  return { area, shops: places };
}
let kept: Promise<ShopData> | undefined;
export const loadShops = () => kept ??= fetch('/data/shops.json').then(r => { if (!r.ok) throw new Error('shops failed: ' + r.status); return r.json(); }).then(readShops)
  .catch(e => { kept = undefined; throw e; });

export const covers = (a: Area, p: LngLat) => p.lng >= a.west && p.lng <= a.east && p.lat >= a.south && p.lat <= a.north;

export function shopsNear<P extends LngLat>(all: P[], at: LngLat, km: number): (P & { km: number })[] {
  return all.map(s => ({ ...s, km: Math.round(metresBetween(at, s) / 100) / 10 })).filter(s => s.km <= km).sort((a, b) => a.km - b.km);
}
/** Does a shop match what was typed: part of its name or its brand, any letter case. */
export const matches = (s: Pick<Shop, 'name' | 'brand'>, typed: string) => { const q = typed.trim().toLowerCase(); return !q || s.name.toLowerCase().includes(q) || s.brand.toLowerCase().includes(q); };

const INSIDE_M = 150, MALL_MIN_SHOPS = 5, MALL_NAME = /mall|plaza|centre|center|square|market|arcade|complex|galleria/i;
export type Mall = Nearby & { inside: Nearby[] };
/** Malls among the shops: a place marked as a mall with at least five other shops within 150 m. Two marks for one building become one mall. */
export function mallsAmong(list: Nearby[]): Mall[] {
  const malls: Mall[] = [];
  // the source data marks some single brand stores as malls, so the name has to read like a shopping place too
  const marks = list.filter(s => s.kind === 'mall' && MALL_NAME.test(s.name)).map(m => ({ ...m, inside: list.filter(s => s.kind !== 'mall' && metresBetween(m, s) <= INSIDE_M) }))
    .filter(m => m.inside.length >= MALL_MIN_SHOPS).sort((a, b) => +/mall/i.test(b.name) - +/mall/i.test(a.name) || b.inside.length - a.inside.length);
  for (const m of marks) if (!malls.some(x => metresBetween(x, m) <= INSIDE_M * 2)) malls.push(m);
  return malls.sort((a, b) => a.km - b.km);
}

// Everything below is example data, labelled as such on screen: no free source lists real offers or a shop's stock.
// The shops themselves are real. Replace `offerFor` and `catalogue` to connect real ones.
function seed(text: string) { let h = 13; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; }

export type Offer = { percent: number; text: string };
export function offerFor(s: { id: string; kind: string }): Offer | null {
  const h = seed(s.id);
  if (s.kind === 'mall' || h % 5 > 1) return null;                       // about two shops in five have an offer
  const percent = [10, 20, 30, 40, 50, 60][(h >>> 4) % 6];
  return { percent, text: (h >>> 8) % 3 === 0 ? `Flat ${percent}% off` : `Up to ${percent}% off` };
}

export type Item = { id: string; name: string; group: string; price: number; now: number; colour: string };
const STOCK: Record<Exclude<ShopKind, 'mall'>, [group: string, names: string[], from: number][]> = {
  fashion: [['T-shirts', ['Crew-neck tee', 'Polo tee', 'Oversized tee'], 499], ['Jeans', ['Slim-fit jeans', 'Straight jeans', 'Relaxed jeans'], 1299],
    ['Shirts', ['Linen shirt', 'Checked shirt', 'Oxford shirt'], 999], ['Dresses and kurtas', ['Printed kurta', 'Midi dress', 'Cotton kurta set'], 1499]],
  sports: [['Shoes', ['Running shoes', 'Training shoes', 'Trail shoes'], 2499], ['Clothing', ['Dry-fit tee', 'Track pants', 'Running shorts'], 699],
    ['Gear', ['Yoga mat', 'Badminton racquet', 'Gym bag'], 899]],
  department: [['Clothing', ['Everyday tee', 'Chinos', 'Cotton kurta'], 699], ['Footwear', ['Sneakers', 'Sandals', 'Formal shoes'], 1499],
    ['Home', ['Bedsheet set', 'Cushion covers', 'Dinner set'], 999]],
};
const COLOURS = ['#ff5a36', '#2bb3a3', '#ffd08a', '#7c9cf5', '#e98bb6', '#9ad17a'];
/** The example items a shop shows. Prices fall by the shop's offer where it has one. */
export function catalogue(s: Pick<Shop, 'id' | 'kind'>): Item[] {
  if (s.kind === 'mall') return [];
  const offer = offerFor(s);
  return STOCK[s.kind].flatMap(([group, names, from]) => names.map((name, i) => {
    const h = seed(s.id + name), price = from + (h % 8) * 100;
    return { id: `${s.id}|${name}`, name, group, price, now: offer ? Math.round(price * (100 - offer.percent) / 100) : price, colour: COLOURS[(h >>> 5) % COLOURS.length] };
  }));
}

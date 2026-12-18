import type { LngLat } from './geo';
import { offerFor, readPlaceFile, type Area } from './shopping';

export type EatKind = 'restaurant' | 'cafe';
export type Eatery = LngLat & { id: string; name: string; kind: EatKind; brand: string };
export type FoodData = { area: Area; places: Eatery[] };
export const EAT_WORDS: Record<EatKind, string> = { restaurant: 'Restaurant', cafe: 'Café' };
export const FOOD_RANGES_KM = [2, 5, 10];
export const PARTY_SIZES = [1, 2, 3, 4, 6, 8];

export const readFood = (json: unknown): FoodData => readPlaceFile(json, ['restaurant', 'cafe'] as const);
let kept: Promise<FoodData> | undefined;
export const loadFood = () => kept ??= fetch('/data/food.json').then(r => { if (!r.ok) throw new Error('food failed: ' + r.status); return r.json(); }).then(readFood)
  .catch(e => { kept = undefined; throw e; });

// Everything below is example data, labelled as such on screen: no free source has real menus, prices or free tables.
// The eating places themselves are real. Replace `menuOf` and `tableAt` to connect real ones.
function seed(text: string) { let h = 17; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; }

export const COURSES = ['Starters', 'Main course', 'Desserts', 'Drinks'] as const;
export type Dish = { id: string; name: string; course: typeof COURSES[number]; veg: boolean; price: number; now: number };
const DISHES: Record<EatKind, Record<typeof COURSES[number], [name: string, veg: boolean, from: number][]>> = {
  restaurant: {
    'Starters': [['Paneer tikka', true, 260], ['Chicken 65', false, 280], ['Crispy corn', true, 210], ['Apollo fish', false, 340], ['Veg manchurian', true, 220]],
    'Main course': [['Chicken dum biryani', false, 320], ['Veg biryani', true, 260], ['Butter chicken with naan', false, 380], ['Dal tadka with jeera rice', true, 240], ['Paneer butter masala with roti', true, 300]],
    'Desserts': [['Double ka meetha', true, 140], ['Qubani ka meetha', true, 160], ['Gulab jamun', true, 110]],
    'Drinks': [['Sweet lassi', true, 90], ['Fresh lime soda', true, 80], ['Masala chaas', true, 70]],
  },
  cafe: {
    'Starters': [['Garlic bread', true, 160], ['Loaded fries', true, 190], ['Chicken wings', false, 280]],
    'Main course': [['Grilled sandwich', true, 220], ['Chicken burger', false, 260], ['Penne arrabbiata', true, 290], ['Margherita pizza', true, 320]],
    'Desserts': [['Chocolate brownie', true, 170], ['Cheesecake slice', true, 210], ['Waffle with honey', true, 190]],
    'Drinks': [['Cappuccino', true, 160], ['Cold coffee', true, 180], ['Iced tea', true, 140], ['Hot chocolate', true, 190]],
  },
};
/** The example menu of a place, course by course. Its offer, where it has one, lowers every price. */
export function menuOf(p: Pick<Eatery, 'id' | 'kind'>): Dish[] {
  const offer = offerFor(p);
  return COURSES.flatMap(course => DISHES[p.kind][course].filter((_, i) => seed(p.id + course + i) % 4 !== 0 || i === 0).map(([name, veg, from]) => {
    const price = from + (seed(p.id + name) % 5) * 20;
    return { id: `${p.id}|${name}`, name, course, veg, price, now: offer ? Math.round(price * (100 - offer.percent) / 100) : price };
  }));
}

export type Order = Record<string, number>;                         // dish id -> how many
export const orderLines = (menu: Dish[], order: Order) => menu.filter(d => order[d.id] > 0).map(d => ({ dish: d, count: order[d.id] }));
export const orderTotal = (menu: Dish[], order: Order) => orderLines(menu, order).reduce((a, l) => a + l.dish.now * l.count, 0);
export const orderText = (menu: Dish[], order: Order) => orderLines(menu, order).map(l => `${l.count} × ${l.dish.name}`);

const two = (n: number) => String(n).padStart(2, '0');
const shift = (time: string, by: number) => { const m = +time.slice(0, 2) * 60 + +time.slice(3) + by; return `${two(Math.floor(m / 60))}:${two(m % 60)}`; };
export const OPEN = { from: '11:00', until: '22:30' };
/** Is there an example table for this many people at this time? When not, the nearest times that have one. */
export function tableAt(placeId: string, day: string, time: string, people: number): { free: boolean; closed?: true; instead: string[] } {
  if (time < OPEN.from || time > OPEN.until) return { free: false, closed: true, instead: [] };
  const free = (t: string) => seed(placeId + day + t) % 10 >= (people > 4 ? 5 : 3);             // bigger groups find fewer tables
  if (free(time)) return { free: true, instead: [] };
  const instead = [-30, 30, -60, 60, 90].map(by => shift(time, by)).filter(t => t >= OPEN.from && t <= OPEN.until && free(t)).slice(0, 2).sort();
  return { free: false, instead };
}

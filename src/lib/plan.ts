import type { Category } from './offers';
import { metresBetween, type LngLat } from './geo';

/** One thing in a person's day: a slot of time, and what kind of thing fills it. Each category adds its kind. */
type Slot = {
  id: string; title: string; place: string; lng: number; lat: number;
  day: string;      // YYYY-MM-DD, the person's local date
  start: string;    // HH:mm, 24-hour
  minutes: number;
};
export type PlanItem = Slot & ({ kind: 'visit'; category: Category; offerId: string } | { kind: 'movie'; showId: string; seats?: string[]; paid?: number }
  | { kind: 'shopping'; shopId: string; items: string[] }
  | { kind: 'food'; placeId: string; people: number; order: string[]; paid?: number }
  | { kind: 'event'; eventId: string; tickets: number; paid?: number }
  | { kind: 'activity'; spotId: string; paid?: number }
  | { kind: 'stay'; stayId: string; nights: number; until: string; room: string; guests: number; paid?: number }      // the slot is the check-in; `until` is the check-out day
  | { kind: 'own'; note?: string; nowhere?: true });      // the person's own plan; `nowhere` when it has no place
export const DURATIONS = [30, 45, 60];

const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
const two = (n: number) => String(n).padStart(2, '0');

export const endOf = (i: Pick<PlanItem, 'start' | 'minutes'>) => { const m = mins(i.start) + i.minutes; return `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`; };

/** "17:05" -> "5:05 pm" */
export function clock(t: string) {
  const h = +t.slice(0, 2);
  return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'am' : 'pm'}`;
}

export const dayOf = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const isPast = (day: string, start: string, now: Date) => day < dayOf(now) || (day === dayOf(now) && mins(start) <= now.getHours() * 60 + now.getMinutes());

export const LEAVE_MINUTES = 10;       // getting out and going: the walk to the parking, starting the bike
const SAME_PLACE_M = 150, ROAD_FACTOR = 1.4, RUSH_KMH = 15, USUAL_KMH = 24;
const hhmm = (m: number) => `${two(Math.floor(m / 60) % 24)}:${two(m % 60)}`;

// shortcut: travel time is an estimate from straight-line distance and typical city speeds, not live traffic.
// A routing service with traffic (paid) would replace this one function.
/** About how long it takes to get from one place to another when leaving at `leaveAt`. `gap` adds the time to get going. */
export function travel(from: LngLat & { nowhere?: true }, to: LngLat & { nowhere?: true }, leaveAt: string) {
  const metres = metresBetween(from, to);
  if (from.nowhere || to.nowhere || metres < SAME_PLACE_M) return { km: 0, minutes: 0, gap: 0 };      // a plan with no place needs no trip
  const km = Math.round(metres * ROAD_FACTOR / 100) / 10, hour = +leaveAt.slice(0, 2);
  const rush = (hour >= 8 && hour < 11) || (hour >= 17 && hour < 21);
  const minutes = Math.max(5, Math.ceil(km / (rush ? RUSH_KMH : USUAL_KMH) * 60 / 5) * 5);
  return { km, minutes, gap: minutes + LEAVE_MINUTES };
}
type Trip = ReturnType<typeof travel>;
type Rush = Trip & ({ after: PlanItem; earliest: string } | { before: PlanItem; latest: string });

/** Adds an item unless its time overlaps something that day, or leaves too little time to travel from or to its neighbours. */
export function addToPlan(plan: PlanItem[], item: PlanItem): { plan: PlanItem[] } | { clash: PlanItem } | { rush: Rush } {
  const from = mins(item.start), to = from + item.minutes, sameDay = dayItems(plan, item.day);
  const clash = sameDay.find(p => mins(p.start) < to && from < mins(p.start) + p.minutes);
  if (clash) return { clash };
  for (const p of sameDay) {
    const pFrom = mins(p.start), pTo = pFrom + p.minutes;
    if (pTo <= from) { const t = travel(p, item, endOf(p)); if (pTo + t.gap > from) return { rush: { after: p, ...t, earliest: hhmm(pTo + t.gap) } }; }
    else { const t = travel(item, p, endOf(item)); if (to + t.gap > pFrom) return { rush: { before: p, ...t, latest: hhmm(pFrom - t.gap) } }; }
  }
  return { plan: [...plan, item] };
}

/** Why an item cannot go into the plan, in words for the person, or null when it can. */
export function whyNot(plan: PlanItem[], item: PlanItem): string | null {
  const r = addToPlan(plan, item);
  if ('plan' in r) return null;
  if ('clash' in r) return `You already have "${r.clash.title}" from ${slotText(r.clash)} that day. Choose another time.`;
  const t = r.rush, road = `about ${LEAVE_MINUTES} minutes to get going and ${t.minutes} minutes on the road (${t.km} km)`;
  return 'after' in t
    ? `You cannot be there by ${clock(item.start)}. "${t.after.title}" ends at ${clock(endOf(t.after))}, then it is ${road}. The earliest you can start here is ${clock(t.earliest)}.`
    : `You would not reach "${t.before.title}" by ${clock(t.before.start)}. From here it is ${road}, so this has to end by ${clock(t.latest)}.`;
}

/** The trips a day needs: one between each plan and the next, where they are at different places. */
export function legs(items: PlanItem[]) {
  const order = [...items].sort((a, b) => mins(a.start) - mins(b.start));
  return order.slice(1).flatMap((to, i) => { const from = order[i], t = travel(from, to, endOf(from)); return t.gap ? [{ from, to, start: endOf(from), ...t }] : []; });
}

export function dayItems(plan: PlanItem[], day: string) { return plan.filter(i => i.day === day).sort((a, b) => mins(a.start) - mins(b.start)); }

/** Reads a plan saved as text. Whatever does not look like a plan item is left out. */
export function readPlan(text: string | null): PlanItem[] {
  let data: unknown;
  try { data = JSON.parse(text ?? '[]'); } catch { return []; }
  if (!Array.isArray(data)) return [];
  const str = (v: unknown): v is string => typeof v === 'string';
  return data.filter((i): i is PlanItem => !!i && typeof i === 'object'
    && ((i.kind === 'visit' && (i.category === 'rent' || i.category === 'sale') && str(i.offerId)) || (i.kind === 'movie' && str(i.showId))
      || (i.kind === 'shopping' && str(i.shopId) && Array.isArray(i.items) && i.items.every(str))
      || i.kind === 'own' || (i.kind === 'activity' && str(i.spotId))
      || (i.kind === 'stay' && str(i.stayId) && typeof i.nights === 'number' && str(i.until) && str(i.room))
      || (i.kind === 'event' && str(i.eventId) && typeof i.tickets === 'number')
      || (i.kind === 'food' && str(i.placeId) && typeof i.people === 'number' && Array.isArray(i.order) && i.order.every(str)))
    && [i.id, i.title, i.place].every(str) && typeof i.lng === 'number' && typeof i.lat === 'number'
    && str(i.day) && /^\d{4}-\d\d-\d\d$/.test(i.day) && str(i.start) && /^([01]\d|2[0-3]):[0-5]\d$/.test(i.start)
    && typeof i.minutes === 'number' && i.minutes > 0);
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-12-19" -> "Sat 19 Dec" */
export function dayLabel(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return `${DAYS[new Date(y, m - 1, d).getDay()]} ${d} ${MONTHS[m - 1]}`;
}
export const slotText = (i: Pick<PlanItem, 'start' | 'minutes'>) => `${clock(i.start)} to ${clock(endOf(i))}`;

/** The hours a day's timeline shows: 8 am to 8 pm, wider when something is planned outside that. */
export function dayHours(items: PlanItem[]) {
  const starts = items.map(i => mins(i.start)), ends = items.map(i => mins(i.start) + i.minutes);
  return { from: Math.min(8, ...starts.map(m => Math.floor(m / 60))), to: Math.min(24, Math.max(20, ...ends.map(m => Math.ceil(m / 60)))) };
}
export const minutesInto = (start: string, fromHour: number) => mins(start) - fromHour * 60;

/** 105 -> "1 hour 45 minutes" */
export function lengthText(m: number) {
  const h = Math.floor(m / 60), rest = m % 60;
  return [h && `${h} hour${h === 1 ? '' : 's'}`, rest && `${rest} minutes`].filter(Boolean).join(' ');
}
export const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 || h === 24 ? 'am' : 'pm'}`;

/** How a plan item reads in the day: what it is, and where. */
export function describe(i: PlanItem) {
  if (i.kind === 'stay') return { what: `Check in: ${i.title}`, where: `${i.room} · ${i.nights} ${i.nights === 1 ? 'night' : 'nights'} · check out ${dayLabel(i.until)}`, tone: 'stay' };
  if (i.kind === 'activity') return { what: `${i.place}: ${i.title}`, where: i.paid ? `₹${i.paid.toLocaleString('en-IN')} paid` : 'Free to go', tone: 'activity' };
  if (i.kind === 'own') return { what: i.title, where: [i.place, i.note].filter(Boolean).join(' · ') || 'Your own plan', tone: 'own' };
  if (i.kind === 'event') return { what: `Event: ${i.title}`, where: `${i.place} · ${i.tickets} ${i.tickets === 1 ? 'ticket' : 'tickets'}`, tone: 'event' };
  if (i.kind === 'food') return { what: `Food: ${i.title}`, where: `Table for ${i.people} · ordered and paid: ${i.order.join(', ')}`, tone: 'food' };
  if (i.kind === 'shopping') return { what: `Shopping: ${i.title}`, where: i.items.length ? `${i.items.length} ${i.items.length === 1 ? 'item' : 'items'} to see: ${i.items.join(', ')}` : i.place, tone: 'shopping' };
  return i.kind === 'visit' ? { what: `Visit: ${i.title}`, where: `${i.place} · ${i.category === 'rent' ? 'to rent' : 'to buy'}`, tone: i.category }
    : { what: `Film: ${i.title}`, where: i.seats?.length ? `${i.place} · ${i.seats.length === 1 ? 'seat' : 'seats'} ${i.seats.join(', ')}` : i.place, tone: 'movie' };
}

// Cancelling and moving. The food terms are a starting point, the same for every restaurant, until restaurants set their own:
// free until 2 hours before; then a quarter is kept, because the table was held and others may have been turned away;
// within 30 minutes nothing comes back, because the kitchen has started cooking for this order.
export const FOOD_FREE_UNTIL_MIN = 120, FOOD_COOKING_MIN = 30, FOOD_HOLD_SHARE = 0.25, EVENT_FREE_UNTIL_MIN = 24 * 60, SLOT_FREE_UNTIL_MIN = 120;
export type Terms = { move: boolean; started: boolean; paid: number; back: number; kept: number; why: string };

/** What happens if this plan is cancelled now, and whether it can be moved to another time. */
export function terms(item: PlanItem, now: Date): Terms {
  const [y, m, d] = item.day.split('-').map(Number);
  const until = (new Date(y, m - 1, d, +item.start.slice(0, 2), +item.start.slice(3)).getTime() - now.getTime()) / 60000;
  const started = until <= 0, paid = item.kind === 'movie' || item.kind === 'food' || item.kind === 'event' || item.kind === 'activity' || item.kind === 'stay' ? item.paid ?? 0 : 0;
  const t = (move: boolean, kept: number, why: string): Terms => ({ move: move && !started, started, paid, back: paid - kept, kept, why });
  if (item.kind === 'movie') return t(false, paid, 'Film tickets cannot be cancelled or moved. You can take it out of your day, but nothing is refunded.');
  if (item.kind === 'stay') return until >= EVENT_FREE_UNTIL_MIN
    ? t(false, 0, 'A stay can be cancelled for a full refund until 24 hours before check-in. To change the dates, cancel and book again.')
    : t(false, Math.round(paid / item.nights), 'Within 24 hours of check-in the first night is kept; the rest comes back.');
  if (item.kind === 'activity' && paid > 0) return until >= SLOT_FREE_UNTIL_MIN
    ? t(true, 0, 'A booked slot is free to cancel or move until 2 hours before. Everything you paid comes back.')
    : t(false, paid, 'Within 2 hours the slot can no longer be given to someone else, so nothing is refunded.');
  if (item.kind === 'event') return until >= EVENT_FREE_UNTIL_MIN
    ? t(false, 0, 'Event tickets can be cancelled for a full refund until 24 hours before. They cannot be moved: the event has its own time.')
    : t(false, paid, 'Within 24 hours of an event its tickets are not refunded. You can take it out of your day.');
  if (item.kind === 'food') {
    if (until >= FOOD_FREE_UNTIL_MIN) return t(true, 0, 'Free to cancel or move until 2 hours before. Everything you paid comes back.');
    if (until >= FOOD_COOKING_MIN) return t(false, Math.round(paid * FOOD_HOLD_SHARE), 'Within 2 hours the table has been held for you and others may have been turned away, so the restaurant keeps a quarter. It can no longer be moved.');
    return t(false, paid, 'Within 30 minutes the kitchen has started cooking for you, so nothing is refunded.');
  }
  return t(true, 0, item.kind === 'own' ? 'Your own plan: move it or remove it whenever you like.' : 'Free to move or cancel. Nothing was paid.');
}

/** The stays that cover a day after their check-in day: a night spent there, or the morning of checking out. */
export function stayingOn(plan: PlanItem[], day: string) {
  return plan.flatMap(i => i.kind === 'stay' && i.day < day && day <= i.until ? [{ stay: i, leaving: day === i.until }] : []);
}

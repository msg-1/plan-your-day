import type { LngLat } from './geo';
import { eventsAt, type EventType, type Happening, type Venue } from './events';
import { tableAt, type Eatery } from './food';
import { FILMS, showsAt, type Cinema, type Film, type Show } from './movies';
import { clock, dayOf, isPast, whyNot, type PlanItem } from './plan';
import { offerFor, shopsNear, type Shop } from './shopping';

// shortcut: this is a key-word reader, not a language model. `understand` is the one piece a model would replace:
// it turns what the person typed into an Ask; everything after that (finding places, fitting the day) stays the same.
export type Wish = 'breakfast' | 'shopping' | 'lunch' | 'movie' | 'coffee' | 'dinner' | 'music' | 'comedy' | 'workshop' | 'social' | 'party';
export type Ask = { wishes: Wish[]; offers: boolean; veg: boolean; day: string; km: number; film: Film | null };

// In the order a day naturally runs; flexible things are placed in this order so an earlier one is never squeezed out by a later one.
const WORDS: [Wish, RegExp][] = [['breakfast', /breakfast|tiffin/], ['lunch', /lunch/], ['shopping', /shop|mall|clothes|buy /], ['movie', /movie|film|cinema/],
  ['coffee', /coffee|cafe|café|chai|tea\b/], ['dinner', /dinner|supper/], ['music', /music|concert|gig|band/], ['comedy', /comedy|stand-?up/],
  ['workshop', /workshop|class\b|learn/], ['social', /meetup|meet-up|meet people|mixer/], ['party', /pub|party|club|night ?life|bar\b|dance/]];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Reads a request for the things it asks for, in the order a day naturally runs, and the preferences it mentions. */
export function understand(text: string, now: Date): Ask {
  const t = ' ' + text.toLowerCase() + ' ';
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const named = DAYS.findIndex(d => t.includes(d));
  if (t.includes('tomorrow')) day.setDate(day.getDate() + 1);
  else if (named >= 0) day.setDate(day.getDate() + ((named - day.getDay() + 7) % 7 || 7));
  const km = +(t.match(/(\d+)\s*(km|kilomet)/)?.[1] ?? 0);
  const film = FILMS.find(f => t.includes(f.title.toLowerCase())) ?? null;
  return { wishes: WORDS.filter(([w, re]) => re.test(t) || (w === 'movie' && film)).map(([w]) => w), offers: /offer|discount|deal|sale\b/.test(t), veg: /\bveg\b|vegetarian/.test(t) && !/non-?\s?veg/.test(t),
    day: dayOf(day), km: km >= 1 && km <= 30 ? km : 10, film };
}

export type Open = { kind: 'movie'; cinema: Cinema; film: Film; show: Show } | { kind: 'food'; place: Eatery & { km: number } }
  | { kind: 'shop'; shop: Shop & { km: number } } | { kind: 'event'; venue: Venue & { km: number }; event: Happening };
export type Idea = { wish: Wish; title: string; where: string; km: number; start: string; minutes: number; extra: string; open: Open; draft: PlanItem };
export type Suggestion = { ask: Ask; ideas: Idea[]; missed: { wish: Wish; why: string }[] };
export type Places = { cinemas: Cinema[]; food: Eatery[]; shops: Shop[]; venues: Venue[] };

const two = (n: number) => String(n).padStart(2, '0');
const later = (t: string, by: number) => { const m = +t.slice(0, 2) * 60 + +t.slice(3) + by; return `${two(Math.floor(m / 60))}:${two(m % 60)}`; };
const MEAL: Partial<Record<Wish, { at: string; kind?: Eatery['kind'] }>> = { breakfast: { at: '09:00' }, lunch: { at: '13:00' }, coffee: { at: '17:00', kind: 'cafe' }, dinner: { at: '19:30' } };
const NEAREST = 25;                                         // look at the nearest 25 places
// A flexible thing (a meal, shopping) is tried at its usual time, then a quarter of an hour later, earlier, and so on, up to two hours either way.
const SHIFTS = [0, ...Array.from({ length: 8 }, (_, n) => [(n + 1) * 15, -(n + 1) * 15]).flat()];
const WORD: Record<Wish, string> = { breakfast: 'breakfast', shopping: 'shopping', lunch: 'lunch', movie: 'a film', coffee: 'coffee', dinner: 'dinner', music: 'live music',
  comedy: 'comedy', workshop: 'a workshop', social: 'a meetup', party: 'a pub or party night' };
export const wishWord = (w: Wish) => WORD[w];

/** Turns an ask into a day: for each wish, a real place and a time, each fitting what is already planned and what was suggested before it. */
export function suggest(ask: Ask, places: Places, plan: PlanItem[], from: LngLat, now: Date): Suggestion {
  const ideas: Idea[] = [], missed: Suggestion['missed'] = [];
  const fits = (draft: PlanItem) => !isPast(ask.day, draft.start, now) && whyNot([...plan, ...ideas.map(i => i.draft)], draft) === null;
  const base = (p: LngLat, title: string, place: string, start: string, minutes: number) => ({ id: 'idea', title, place, lng: p.lng, lat: p.lat, day: ask.day, start, minutes });
  const add = (idea: Idea) => { ideas.push(idea); ideas.sort((a, b) => a.start.localeCompare(b.start)); };

  // Things with their own time first (films, events), then the flexible ones are fitted around them.
  for (const wish of ask.wishes) {
    if (wish === 'movie') {
      const films = ask.film ? [ask.film] : FILMS;
      const found = shopsNear(places.cinemas, from, ask.km).slice(0, NEAREST).flatMap(c => films.flatMap(film => showsAt(c.id, film, ask.day).filter(s => s.seatsLeft > 1).map(show => ({ c, film, show }))))
        .map(x => ({ ...x, draft: { ...base(x.c, x.film.title, x.c.name, x.show.start, x.film.minutes), kind: 'movie' as const, showId: x.show.id } }))
        .filter(x => x.show.start >= '11:00' && x.show.start <= '18:30').find(x => fits(x.draft));
      if (found) add({ wish, title: found.film.title, where: found.c.name, km: found.c.km, start: found.show.start, minutes: found.film.minutes, extra: `${found.show.seatsLeft} seats left`,
        open: { kind: 'movie', cinema: found.c, film: found.film, show: found.show }, draft: found.draft });
      else missed.push({ wish, why: places.cinemas.length ? 'No show with seats fits that day.' : 'The cinema list could not be loaded just now.' });
    }
    if (wish === 'music' || wish === 'comedy' || wish === 'workshop' || wish === 'social' || wish === 'party') {
      const type: EventType = wish;
      const found = shopsNear(places.venues, from, ask.km).flatMap(v => eventsAt(v, ask.day).filter((e): e is Extract<Happening, { start: string }> => !e.open && e.type === type && e.left > 1).map(e => ({ v, e })))
        .map(x => ({ ...x, draft: { ...base(x.v, x.e.title, x.v.name, x.e.start, x.e.minutes), kind: 'event' as const, eventId: x.e.id, tickets: 1 } })).find(x => fits(x.draft));
      if (found) add({ wish, title: found.e.title, where: found.v.name, km: found.v.km, start: found.e.start, minutes: found.e.minutes, extra: `₹${found.e.price} a ticket`,
        open: { kind: 'event', venue: found.v, event: found.e }, draft: found.draft });
      else missed.push({ wish, why: `Nothing of that kind within ${ask.km} km fits that day.` });
    }
  }
  for (const wish of ask.wishes) {
    const meal = MEAL[wish];
    if (meal) {
      const near = shopsNear(places.food, from, ask.km).filter(p => (!meal.kind || p.kind === meal.kind) && (!ask.offers || offerFor(p))).slice(0, NEAREST);
      let found: Idea | undefined;
      for (const by of SHIFTS) { if (found) break; for (const p of near) {
        const start = later(meal.at, by), draft: PlanItem = { ...base(p, p.name, `${p.km} km away`, start, 60), kind: 'food', placeId: p.id, people: 2, order: [] };
        if (tableAt(p.id, ask.day, start, 2).free && fits(draft)) { found = { wish, title: p.name, where: `${p.km} km away`, km: p.km, start, minutes: 60,
          extra: [offerFor(p)?.text, 'table for 2 is free', ask.veg && 'vegetarian dishes are marked on the menu'].filter(Boolean).join(' · '), open: { kind: 'food', place: p }, draft }; break; }
      } }
      if (found) add(found); else missed.push({ wish, why: `No place ${ask.offers ? 'with an offer ' : ''}has a free table that fits within two hours of ${clock(meal.at)}.` });
    }
    if (wish === 'shopping') {
      const near = shopsNear(places.shops, from, ask.km).filter(s => s.kind !== 'mall' && (!ask.offers || offerFor(s))).slice(0, NEAREST);
      let found: Idea | undefined;
      for (const by of SHIFTS) { if (found) break; for (const s of near) {
        const start = later('15:00', by), draft: PlanItem = { ...base(s, s.name, `${s.km} km away`, start, 60), kind: 'shopping', shopId: s.id, items: [] };
        if (fits(draft)) { found = { wish, title: s.name, where: `${s.km} km away`, km: s.km, start, minutes: 60, extra: offerFor(s)?.text ?? 'no offer today', open: { kind: 'shop', shop: s }, draft }; break; }
      } }
      if (found) add(found); else missed.push({ wish, why: `No shop ${ask.offers ? 'with an offer ' : ''}within ${ask.km} km fits that day.` });
    }
  }
  return { ask, ideas, missed };
}

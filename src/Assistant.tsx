import { useEffect, useRef, useState, type FormEvent } from 'react';
import { suggest, understand, wishWord, type Idea, type Places, type Suggestion } from './lib/assistant';
import { loadVenues } from './lib/events';
import { loadFood } from './lib/food';
import { cinemasNear } from './lib/movies';
import { clock, dayLabel, endOf, whyNot, type PlanItem } from './lib/plan';
import { loadShops } from './lib/shopping';
import { EventBook } from './components/EventBook';
import { FoodOrder } from './components/FoodOrder';
import { SeatPicker } from './components/SeatPicker';
import { ShopVisit } from './components/ShopVisit';
import { FALLBACK, type From } from './components/WhereFrom';

type Props = { plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onHome(): void; from?: From; now?: () => Date; load?: (at: From) => Promise<Places> };
type Message = { who: 'me'; text: string } | { who: 'helper'; text: string; day?: Suggestion };
const TRY = ['A movie, lunch and shopping with offers tomorrow', 'Dinner and a pub tonight within 5 km', 'Coffee and live music on Saturday'];
const HELP = 'Tell me what you want in your day. I understand: movie, breakfast, lunch, coffee, dinner, shopping, music, comedy, workshop, meetup, pub or party. '
  + 'You can add: offers, vegetarian, today, tomorrow, a weekday, "within 5 km", or the name of a film.';

async function everything(at: From): Promise<Places> {
  const [food, shops, venues, cinemas] = await Promise.all([loadFood(), loadShops(), loadVenues(), cinemasNear(at).then(c => c.cinemas, () => [])]);
  return { food: food.places, shops: shops.shops, venues: venues.venues, cinemas };
}
const inDay = (plan: PlanItem[], i: Idea) => plan.some(p => p.day === i.draft.day && (
  (p.kind === 'movie' && i.open.kind === 'movie' && p.showId === i.open.show.id) || (p.kind === 'food' && i.open.kind === 'food' && p.placeId === i.open.place.id)
  || (p.kind === 'shopping' && i.open.kind === 'shop' && p.shopId === i.open.shop.id) || (p.kind === 'event' && i.open.kind === 'event' && p.eventId === i.open.event.id)));

/** Planning by conversation: say what the day should hold, get a day that fits, book each part from here. Key words today; a language model later. */
export function Assistant({ plan, onPlan, onHome, from = FALLBACK, now = () => new Date(), load = everything }: Props) {
  const [places, setPlaces] = useState<Places | 'loading' | 'failed'>('loading');
  const [talk, setTalk] = useState<Message[]>([{ who: 'helper', text: 'What should your day hold? ' + HELP }]);
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState<Idea | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { load(from).then(setPlaces, () => setPlaces('failed')); }, [load, from.lng, from.lat]);
  useEffect(() => { end.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' }); }, [talk]);

  function say(text: string) {
    if (!text.trim() || typeof places === 'string') return;
    const ask = understand(text, now());
    const reply: Message = !ask.wishes.length ? { who: 'helper', text: 'I did not catch what you want to do. ' + HELP }
      : (() => { const day = suggest(ask, places, plan, from, now());
        return { who: 'helper' as const, day, text: day.ideas.length ? `Here is a day for ${dayLabel(ask.day)}, within ${ask.km} km of ${from.label}${ask.offers ? ', keeping to offers' : ''}. Each part leaves time to travel from the one before.`
          : `I could not fit any of that on ${dayLabel(ask.day)}.` }; })();
    setTalk(t => [...t, { who: 'me', text: text.trim() }, reply]); setTyped('');
  }
  const submit = (e: FormEvent) => { e.preventDefault(); say(typed); };
  const o = open?.open;

  return <main className="chat-page">
    <header>
      <button type="button" className="home" onClick={onHome}>‹ My day{plan.length > 0 && <b>{plan.length}</b>}</button>
      <h1>Plan it by asking</h1>
      <p className="muted">This helper reads key words; it is not AI yet. The places are real; films, menus, offers and events are examples.</p>
    </header>
    <div className="talk" aria-live="polite">
      {talk.map((m, n) => <div key={n} className={`say ${m.who}`}>
        <p>{m.text}</p>
        {m.who === 'helper' && m.day && <>
          <ol className="ideas">
            {m.day.ideas.map(i => <li key={i.wish} className={i.open.kind}>
              <time>{clock(i.start)} to {clock(endOf(i))}</time>
              <b>{i.title}</b>
              <span>{wishWord(i.wish)} · {i.where === `${i.km} km away` ? i.where : `${i.where} · ${i.km} km away`}</span>
              {i.extra && <span>{i.extra}</span>}
              {inDay(plan, i) ? <em>In your day</em>
                : <button type="button" className="main" onClick={() => setOpen(i)}>{i.open.kind === 'shop' ? 'Plan this visit' : 'Book this'}<span className="sr"> {i.title}</span></button>}
            </li>)}
          </ol>
          {m.day.missed.map(x => <p key={x.wish} className="miss">For {wishWord(x.wish)}: {x.why}</p>)}
        </>}
      </div>)}
      {n0(talk) && <div className="tries">{TRY.map(t => <button key={t} type="button" onClick={() => say(t)} disabled={typeof places === 'string'}>{t}</button>)}</div>}
      <div ref={end} />
    </div>
    <form className="ask" onSubmit={submit}>
      <label htmlFor="ask" className="sr">What should your day hold?</label>
      <input id="ask" autoComplete="off" value={typed} onChange={e => setTyped(e.target.value)}
        placeholder={places === 'loading' ? 'Getting places ready…' : places === 'failed' ? 'Places could not be loaded. Reload to try again.' : 'A movie, lunch, shopping with offers…'} disabled={typeof places === 'string'} />
      <button className="main" disabled={typeof places === 'string'}>Ask</button>
    </form>

    {open && o?.kind === 'movie' && <SeatPicker film={o.film} cinema={o.cinema} show={o.show} day={open.draft.day} onClose={() => setOpen(null)}
      check={() => whyNot(plan, open.draft)} onPaid={(seats, paid) => onPlan({ ...open.draft, id: crypto.randomUUID(), kind: 'movie', showId: o.show.id, seats, paid })} />}
    {open && o?.kind === 'food' && <FoodOrder place={o.place} plan={plan} onPlan={onPlan} onClose={() => setOpen(null)} now={now} at={{ day: open.draft.day, time: open.start }} />}
    {open && o?.kind === 'shop' && <ShopVisit shop={o.shop} plan={plan} onPlan={onPlan} onClose={() => setOpen(null)} now={now} at={{ day: open.draft.day, from: open.start, until: endOf(open) }} />}
    {open && o?.kind === 'event' && <EventBook venue={o.venue} event={o.event} day={open.draft.day} plan={plan} onPlan={onPlan} onClose={() => setOpen(null)} now={now} />}
  </main>;
}
const n0 = (talk: Message[]) => talk.length === 1;

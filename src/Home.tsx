import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Category } from './lib/offers';
import { PlanChange } from './components/PlanChange';
import { OwnPlan } from './components/OwnPlan';
import { clock, dayHours, endOf, dayItems, dayLabel, dayOf, describe, hourLabel, LEAVE_MINUTES, legs, lengthText, minutesInto, slotText, stayingOn, type PlanItem } from './lib/plan';

export type Activity = Category | 'movies' | 'shopping' | 'food' | 'events' | 'activities' | 'stays' | 'assistant';
type Props = { plan: PlanItem[]; onChoose(c: Activity): void; onRemove(id: string): void; onMove?(item: PlanItem): void; onAdd?(item: PlanItem): void; now?: () => Date;
  /** Where planning starts from, and whether that is the person's own location. */ around?: { label: string; live: boolean; note?: string }; onLocate?(): void };

const icon = (d: ReactNode) => <svg viewBox="0 0 48 48" aria-hidden="true">{d}</svg>;
/** The first screen: the kinds of thing you can plan, and what your day looks like so far. */
export function Home({ plan, onChoose, onRemove, onMove = () => {}, onAdd = () => {}, now = () => new Date(), around, onLocate }: Props) {
  const today = dayOf(now());
  const week = Array.from({ length: 7 }, (_, i) => { const d = now(); d.setDate(d.getDate() + i); return dayOf(d); });
  const days = [...new Set([...week, ...plan.map(i => i.day).filter(d => d > week[6])])].sort();
  const [day, setDay] = useState(today);
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const change = plan.find(i => i.id === changing);
  const items = dayItems(plan, day), hours = dayHours(items);
  const total = items.reduce((a, i) => a + i.minutes, 0), travelling = legs(items).reduce((a, l) => a + l.gap, 0);
  const nowAt = now().getHours() * 60 + now().getMinutes() - hours.from * 60;
  const at = (minutes: number, long?: number) => ({ '--at': String(minutes), ...(long != null && { '--long': String(long) }) }) as CSSProperties;

  return <main className="home-page">
    <header>
      <h1>Let&rsquo;s plan your day</h1>
      <p>Pick what you want to do. Everything you plan takes its place in your day.</p>
      {around && <p className="around">Planning around {around.label}.{!around.live && <> {around.note || 'Your location is not shared.'} <button type="button" onClick={onLocate}>Use my location</button></>}</p>}
      <button type="button" className="ask-open" onClick={() => onChoose('assistant')}>Or just say what you want, and get a day suggested ›</button>
    </header>

    <section className="kinds" aria-label="What are you planning?">
      <h2>What are you planning?</h2>
      <div className="tiles">
        <div className={open ? 'tile property open' : 'tile property'}>
          <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>
            {icon(<><path d="M6 24 24 8l18 16" /><path d="M11 21v19h26V21" /><path d="M20 40V28h8v12" /></>)}
            <b>Property</b><span>Homes to rent or buy: see the street, see what is on offer, plan a visit.</span>
          </button>
          {open && <div className="inside">
            <button type="button" onClick={() => onChoose('rent')}>Find a home to rent<i>›</i></button>
            <button type="button" onClick={() => onChoose('sale')}>Find a home to buy<i>›</i></button>
          </div>}
        </div>
        <button type="button" className="tile movies" onClick={() => onChoose('movies')}>
          {icon(<><rect x="6" y="12" width="36" height="26" rx="3" /><path d="M6 20h36M14 12l-3 8M24 12l-3 8M34 12l-3 8" /></>)}
          <b>Movies</b><span>Cinemas within the distance you choose, what is showing, and a show time that fits your day.</span>
        </button>
        <button type="button" className="tile shopping" onClick={() => onChoose('shopping')}>
          {icon(<><path d="M10 16h28l-3 24H13z" /><path d="M18 16v-3a6 6 0 0 1 12 0v3" /></>)}
          <b>Shopping</b><span>Shops, malls and offers within your distance. Pick what you want to see and when you will be there.</span>
        </button>
        <button type="button" className="tile food" onClick={() => onChoose('food')}>
          {icon(<><path d="M14 6v14a5 5 0 0 0 10 0V6M19 6v36M34 42V6c-5 4-7 10-7 18h7" /></>)}
          <b>Food</b><span>Restaurants and cafés within your distance. See the menu, order and pay ahead, and have a table at your time.</span>
        </button>
        <button type="button" className="tile events" onClick={() => onChoose('events')}>
          {icon(<><path d="M24 6l5 11 12 1-9 8 3 12-11-7-11 7 3-12-9-8 12-1z" /></>)}
          <b>Events</b><span>Music, comedy, workshops, meetups, parties and parks within your distance, kept to what fits your day.</span>
        </button>
        <button type="button" className="tile activities" onClick={() => onChoose('activities')}>
          {icon(<><circle cx="30" cy="9" r="4" /><path d="M14 22l9-6 7 4 5 8M23 16l-3 12 8 6 2 10M20 28l-8 4-4 8" /></>)}
          <b>Activities</b><span>Sports, gym, yoga, a spa, a temple, a park or a lake: pick the place and the time you will be there.</span>
        </button>
        <button type="button" className="tile stays" onClick={() => onChoose('stays')}>
          {icon(<><path d="M6 36V14M6 28h36v8M42 36V24a6 6 0 0 0-6-6H20v10" /><circle cx="13" cy="22" r="3" /></>)}
          <b>Stays</b><span>Hotels, homestays, hostels, apartments and resorts for your dates, with check-in placed in your day.</span>
        </button>
      </div>
    </section>

    <section className="day" aria-label="Your day">
      <h2>Your day</h2>
      <button type="button" className="own-add" onClick={() => setAdding(true)}>+ Add your own plan</button>
      <div className="days" role="group" aria-label="Choose a day">
        {days.map(d => <button key={d} type="button" aria-pressed={d === day} onClick={() => setDay(d)}>
          {d === today ? 'Today' : dayLabel(d)}{dayItems(plan, d).length > 0 && <i>{dayItems(plan, d).length}</i>}
        </button>)}
      </div>
      <p className="sum">{items.length === 0
        ? `Nothing planned for ${day === today ? 'today' : dayLabel(day)} yet. Pick something above and give it a time.`
        : `${items.length} ${items.length === 1 ? 'thing' : 'things'} planned, ${lengthText(total)} in all${travelling ? `, plus about ${lengthText(travelling)} getting between them` : ''}`}</p>
      {stayingOn(plan, day).map(({ stay, leaving }) => <p key={stay.id} className="staying">{leaving ? `Check out of ${stay.title} by 11:00 am.` : `You are staying at ${stay.title} tonight.`}</p>)}
      <div className="timeline" style={{ '--hours': String(hours.to - hours.from) } as CSSProperties}>
        {Array.from({ length: hours.to - hours.from }, (_, i) => <span key={i} className="hour" style={at(i * 60)}>{hourLabel(hours.from + i)}</span>)}
        {day === today && nowAt >= 0 && nowAt <= (hours.to - hours.from) * 60 && <span className="now" style={at(nowAt)}>now</span>}
        {legs(items).map(l => <p key={l.to.id} className="leg" style={at(minutesInto(l.start, hours.from), l.gap)}>
          <b>{l.gap} minutes to get there</b><span>{LEAVE_MINUTES} to get going, about {l.minutes} on the road ({l.km} km) · arrive about {clock(endOf({ start: l.start, minutes: l.gap }))}</span>
        </p>)}
        {items.map(i => <article key={i.id} className={`block ${describe(i).tone}${i.minutes <= 30 ? ' short' : ''}`} style={at(minutesInto(i.start, hours.from), i.minutes)}>
          <time>{slotText(i)}</time>
          <b>{describe(i).what}</b>
          <span>{describe(i).where}</span>
          <button type="button" aria-label={`Change ${i.title} at ${slotText(i)}`} onClick={() => setChanging(i.id)}>Change</button>
        </article>)}
      </div>
    </section>
    {adding && <OwnPlan day={day} plan={plan} now={now} onClose={() => setAdding(false)} onAdd={item => { onAdd(item); setAdding(false); setDay(item.day); }} />}
    {change && <PlanChange item={change} plan={plan} now={now} onClose={() => setChanging(null)}
      onCancel={id => { onRemove(id); setChanging(null); }} onMove={moved => { onMove(moved); setChanging(null); setDay(moved.day); }} />}
  </main>;
}

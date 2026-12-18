import { useEffect, useMemo, useState } from 'react';
import { useStart, WhereFrom, type From } from './components/WhereFrom';
import { EventBook } from './components/EventBook';
import { RangeMap, type Point } from './map/RangeMap';
import { EVENT_RANGES_KM, eventsAt, leftText, loadVenues, TYPES, type EventType, type Happening, type Venue, type VenueData } from './lib/events';
import { covers, shopsNear } from './lib/shopping';
import { clock, dayLabel, dayOf, endOf, isPast, whyNot, type PlanItem } from './lib/plan';

type Props = { plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onHome(): void; from?: From; onFrom?(f: From): void; now?: () => Date; load?: () => Promise<VenueData> };
type Loaded = { state: 'loading' } | { state: 'failed' } | ({ state: 'done' } & VenueData);
type Row = { venue: Venue & { km: number }; e: Happening; no: string | null };
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

/** Planning an outing: events and places to go within the distance you will travel, on a day, kept to those that fit that day. */
export function Events({ plan, onPlan, onHome, from: given, onFrom, now = () => new Date(), load = loadVenues }: Props) {
  const [from, setFrom] = useStart(given, onFrom);
  const [km, setKm] = useState(EVENT_RANGES_KM[1]);
  const [data, setData] = useState<Loaded>({ state: 'loading' });
  const days = Array.from({ length: 7 }, (_, i) => { const d = now(); d.setDate(d.getDate() + i); return dayOf(d); });
  const [day, setDay] = useState(days[0]);
  const [type, setType] = useState<EventType | null>(null);
  const [typed, setTyped] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => { load().then(d => setData({ state: 'done', ...d }), () => setData({ state: 'failed' })); }, [load]);
  useEffect(() => setOpenId(null), [from, km, day]);

  const near = useMemo(() => data.state === 'done' ? shopsNear(data.venues, from, km) : [], [data, from, km]);
  const q = typed.trim().toLowerCase();
  // Why a happening cannot be planned: it has started, it is sold out, or it does not fit the day (overlap or travel time). Open places are judged when a time is chosen.
  const booked = (e: Happening) => plan.some(i => i.kind === 'event' && i.eventId === e.id);
  const reason = (venue: Row['venue'], e: Happening): string | null => e.open || booked(e) ? null       // what is already in the day does not clash with itself
    : isPast(day, e.start, now()) ? 'It has already started.'
    : e.left === 0 ? 'It is sold out.'
    : whyNot(plan, { id: 'try', kind: 'event', eventId: e.id, title: e.title, place: venue.name, lng: venue.lng, lat: venue.lat, day, start: e.start, minutes: e.minutes, tickets: 1 });
  const rows: Row[] = near.flatMap(venue => eventsAt(venue, day).map(e => ({ venue, e, no: reason(venue, e) })))
    .filter(r => (!type || r.e.type === type) && (!q || r.e.title.toLowerCase().includes(q) || r.venue.name.toLowerCase().includes(q)));
  const fits = rows.filter(r => !r.no), misfits = rows.filter(r => r.no);
  const open = rows.find(r => r.e.id === openId && !r.no) ?? null;
  const outside = data.state === 'done' && !covers(data.area, from);
  const points = fits.map((r): Point => ({ ...r.venue, label: r.venue.name, tone: r.e.open ? 'teal' : 'coral' }));
  const dayWord = day === days[0] ? 'today' : `on ${dayLabel(day)}`;

  const line = (r: Row) => <li key={r.e.id} className={r.no ? 'no' : ''}>
    <button type="button" disabled={!!r.no} aria-pressed={r.e.id === openId} onClick={() => setOpenId(r.e.id)} onMouseEnter={() => setHint(r.venue.id)} onMouseLeave={() => setHint(null)}>
      <span className="what"><b>{r.e.open ? r.venue.name : r.e.title}</b>
        <span>{r.e.open ? `Open ${clock(r.e.open.from)} to ${clock(r.e.open.until)}` : `${clock(r.e.start)} to ${clock(endOf(r.e))} · ${r.venue.name}`}</span>
        <span>{TYPES.find(t => t.id === r.e.type)!.label} · {rupees(r.e.price)} · {booked(r.e) ? 'in your day' : leftText(r.e.left)}</span>
        {r.no && <span className="why">{r.no}</span>}
      </span>
      <span className="far">{r.venue.km} km</span>
    </button>
  </li>;

  return <>
    <RangeMap from={from} km={km} points={points} chosen={open?.venue.id ?? hint} onChoose={id => setOpenId(fits.find(r => r.venue.id === id)?.e.id ?? null)} />
    <div className="panel movies shopping">
      <button type="button" className="home" onClick={onHome}>‹ My day{plan.length > 0 && <b>{plan.length}</b>}</button>
      <WhereFrom from={from} onFrom={setFrom} km={km} onKm={setKm} ranges={EVENT_RANGES_KM} />
      <div className="days" role="group" aria-label="Which day?">
        {days.map((d, i) => <button key={d} type="button" aria-pressed={d === day} onClick={() => setDay(d)}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayLabel(d)}</button>)}
      </div>
      <fieldset className="range kinds-of">
        <legend>What kind?</legend>
        <button type="button" aria-pressed={type === null} onClick={() => setType(null)}>Everything</button>
        {TYPES.map(t => <button key={t.id} type="button" aria-pressed={t.id === type} onClick={() => setType(t.id)}>{t.label}</button>)}
      </fieldset>
      <label htmlFor="ev" className="sr">Event or venue name</label>
      <input id="ev" className="wide" placeholder="Event or venue name" value={typed} onChange={e => setTyped(e.target.value)} />

      {data.state === 'loading' && <p className="count">Loading events…</p>}
      {data.state === 'failed' && <p className="count">Events could not be loaded. Check your connection and reload.</p>}
      {outside && <p className="count">Event data covers {data.state === 'done' && data.area.name} only for now. Choose a starting point there.</p>}
      {data.state === 'done' && !outside && <>
        <p className="count" aria-live="polite">{fits.length} {fits.length === 1 ? 'thing' : 'things'} to do {dayWord} within {km} km{fits.length > 0 && plan.some(i => i.day === day) ? ' that fit your day' : ''}</p>
        <ol className="shops happenings">{fits.map(line)}</ol>
        {misfits.length > 0 && <>
          <p className="misfit">{misfits.length} more {misfits.length === 1 ? 'does' : 'do'} not fit: sold out, already started, or clashing with your day.
            <button type="button" aria-expanded={showAll} onClick={() => setShowAll(s => !s)}>{showAll ? 'Hide them' : 'Show them'}</button></p>
          {showAll && <ol className="shops happenings">{misfits.map(line)}</ol>}
        </>}
      </>}
      <p className="muted">The venues are real, from Overture Maps. Events, opening hours, prices, tickets and payment are examples until organisers are connected: no money is taken and nothing is booked.</p>
    </div>
    {open && <EventBook key={open.e.id} venue={open.venue} event={open.e} day={day} plan={plan} onPlan={onPlan} onClose={() => setOpenId(null)} now={now} />}
  </>;
}

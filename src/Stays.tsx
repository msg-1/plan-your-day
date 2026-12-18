import { useEffect, useMemo, useState } from 'react';
import { useStart, WhereFrom, type From } from './components/WhereFrom';
import { StayBook } from './components/StayBook';
import { RangeMap, type Point } from './map/RangeMap';
import { loadStays, MAX_NIGHTS, roomsOf, STAY_RANGES_KM, STAY_TYPES, typeOf, type StayData, type StayType } from './lib/stays';
import { covers, matches, offerFor, shopsNear } from './lib/shopping';
import { dayOf, type PlanItem } from './lib/plan';

type Props = { plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onHome(): void; from?: From; onFrom?(f: From): void; now?: () => Date; load?: () => Promise<StayData> };
type Loaded = { state: 'loading' } | { state: 'failed' } | ({ state: 'done' } & StayData);
const MODES = [{ id: 'offers', label: 'Offers' }, { id: 'all', label: 'All stays' }] as const;
const SHOWN = 60;
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

/** Planning a stay: hotels, homestays, hostels, apartments and resorts within the distance you choose, for your dates. */
export function Stays({ plan, onPlan, onHome, from: given, onFrom, now = () => new Date(), load = loadStays }: Props) {
  const [from, setFrom] = useStart(given, onFrom);
  const [km, setKm] = useState(STAY_RANGES_KM[0]);
  const [data, setData] = useState<Loaded>({ state: 'loading' });
  const [mode, setMode] = useState<typeof MODES[number]['id']>('all');
  const [type, setType] = useState<StayType | null>(null);
  const [typed, setTyped] = useState('');
  const [day, setDay] = useState(dayOf(now()));
  const [nights, setNights] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => { load().then(d => setData({ state: 'done', ...d }), () => setData({ state: 'failed' })); }, [load]);
  useEffect(() => setOpenId(null), [from, km]);

  const near = useMemo(() => data.state === 'done' ? shopsNear(data.stays, from, km) : [], [data, from, km]);
  const offer = (id: string) => offerFor({ id, kind: 'stay' });
  const list = near.filter(s => matches(s, typed) && (mode === 'all' || !!offer(s.id)) && (!type || typeOf(s) === type));
  const stay = near.find(s => s.id === openId) ?? null;
  const outside = data.state === 'done' && !covers(data.area, from);
  const booked = (id: string) => plan.some(i => i.kind === 'stay' && i.stayId === id);
  const chosen = STAY_TYPES.find(t => t.id === type);
  const word = chosen ? (list.length === 1 ? chosen.one : chosen.label).toLowerCase() : list.length === 1 ? 'place to stay' : 'places to stay';

  return <>
    <RangeMap from={from} km={km} points={list.map((s): Point => ({ ...s, label: s.name, tone: offer(s.id) ? 'coral' : 'teal' }))} chosen={openId ?? hint} onChoose={setOpenId} />
    <div className="panel movies shopping">
      <button type="button" className="home" onClick={onHome}>‹ My day{plan.length > 0 && <b>{plan.length}</b>}</button>
      <WhereFrom from={from} onFrom={setFrom} km={km} onKm={setKm} ranges={STAY_RANGES_KM} />
      <div className="dates">
        <label>Check in<input type="date" value={day} min={dayOf(now())} onChange={e => setDay(e.target.value)} /></label>
        <label>Nights<select value={nights} onChange={e => setNights(+e.target.value)}>{Array.from({ length: MAX_NIGHTS }, (_, n) => <option key={n}>{n + 1}</option>)}</select></label>
      </div>
      <fieldset className="range modes">
        <legend>What are you looking for?</legend>
        {MODES.map(m => <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>{m.label}</button>)}
      </fieldset>
      <fieldset className="range kinds-of">
        <legend>What kind of stay?</legend>
        <button type="button" aria-pressed={type === null} onClick={() => setType(null)}>Any</button>
        {STAY_TYPES.map(t => <button key={t.id} type="button" aria-pressed={t.id === type} onClick={() => setType(t.id)}>{t.label}</button>)}
      </fieldset>
      <label htmlFor="stay" className="sr">Name of the place</label>
      <input id="stay" className="wide" placeholder="Name of the hotel or stay" value={typed} onChange={e => setTyped(e.target.value)} />

      {data.state === 'loading' && <p className="count">Loading places to stay…</p>}
      {data.state === 'failed' && <p className="count">Places to stay could not be loaded. Check your connection and reload.</p>}
      {outside && <p className="count">Stay data covers {data.state === 'done' && data.area.name} only for now. Choose a starting point there.</p>}
      {data.state === 'done' && !outside && <>
        <p className="count" aria-live="polite">{list.length} {word} {mode === 'offers' ? 'with offers ' : ''}within {km} km{typed.trim() && ` matching "${typed.trim()}"`}</p>
        <ol className="shops">
          {list.slice(0, SHOWN).map(s => { const o = offer(s.id), rooms = roomsOf(s, day), free = rooms.filter(r => r.left > 0); return <li key={s.id}>
            <button type="button" aria-pressed={s.id === openId} onClick={() => setOpenId(s.id)} onMouseEnter={() => setHint(s.id)} onMouseLeave={() => setHint(null)}>
              <span className="what"><b>{s.name}</b><span>{STAY_TYPES.find(t => t.id === typeOf(s))!.one} · {booked(s.id) ? 'in your day' : free.length ? `from ${rupees(Math.min(...free.map(r => r.now)))} a night` : 'full for that day'}</span></span>
              {o && <span className="deal">{o.text}</span>}
              <span className="far">{s.km} km</span>
            </button>
          </li>; })}
        </ol>
        {list.length > SHOWN && <p className="muted">Showing the nearest {SHOWN}. Type a name, choose a kind, or a smaller distance, to see the others.</p>}
      </>}
      <p className="muted">The places are real, from Overture Maps. Rooms, prices, availability, offers and payment are examples until places are connected: no money is taken and no room is held.</p>
    </div>
    {stay && <StayBook key={stay.id} stay={stay} plan={plan} onPlan={onPlan} onClose={() => setOpenId(null)} now={now} at={{ day, nights }} />}
  </>;
}

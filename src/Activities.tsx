import { useEffect, useMemo, useState } from 'react';
import { useStart, WhereFrom, type From } from './components/WhereFrom';
import { ActivityBook } from './components/ActivityBook';
import { RangeMap, type Point } from './map/RangeMap';
import { activityOf, CHOICES, DO_RANGES_KM, loadSpots, termsOf, type SpotData } from './lib/activities';
import { covers, shopsNear } from './lib/shopping';
import { clock, type PlanItem } from './lib/plan';

type Props = { plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onHome(): void; from?: From; onFrom?(f: From): void; now?: () => Date; load?: () => Promise<SpotData> };
type Loaded = { state: 'loading' } | { state: 'failed' } | ({ state: 'done' } & SpotData);
const SHOWN = 60;

/** Planning something to do: sports, gym, yoga, a spa, a temple, a park, within the distance you will travel, at a time that fits your day. */
export function Activities({ plan, onPlan, onHome, from: given, onFrom, now, load = loadSpots }: Props) {
  const [from, setFrom] = useStart(given, onFrom);
  const [km, setKm] = useState(DO_RANGES_KM[1]);
  const [data, setData] = useState<Loaded>({ state: 'loading' });
  const [choice, setChoice] = useState(CHOICES[0]);
  const kind = choice.at;
  const [typed, setTyped] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => { load().then(d => setData({ state: 'done', ...d }), () => setData({ state: 'failed' })); }, [load]);
  useEffect(() => setOpenId(null), [from, km, choice]);

  const near = useMemo(() => data.state === 'done' ? shopsNear(data.spots, from, km) : [], [data, from, km]);
  const q = typed.trim().toLowerCase();
  const list = near.filter(s => s.kind === kind && (!q || s.name.toLowerCase().includes(q) || activityOf(s).toLowerCase().includes(q)));
  const spot = near.find(s => s.id === openId) ?? null;
  const outside = data.state === 'done' && !covers(data.area, from);
  const word = choice.label.toLowerCase();
  const booked = (id: string) => plan.some(i => i.kind === 'activity' && i.spotId === id);

  return <>
    <RangeMap from={from} km={km} points={list.map((s): Point => ({ ...s, label: s.name, tone: 'teal' }))} chosen={openId ?? hint} onChoose={setOpenId} />
    <div className="panel movies shopping">
      <button type="button" className="home" onClick={onHome}>‹ My day{plan.length > 0 && <b>{plan.length}</b>}</button>
      <WhereFrom from={from} onFrom={setFrom} km={km} onKm={setKm} ranges={DO_RANGES_KM} />
      <fieldset className="range kinds-of">
        <legend>What do you want to do?</legend>
        {CHOICES.map(c => <button key={c.id} type="button" aria-pressed={c === choice} onClick={() => setChoice(c)}>{c.label}</button>)}
      </fieldset>
      <label htmlFor="act" className="sr">Sport or place name</label>
      <input id="act" className="wide" placeholder={kind === 'sport' ? 'Badminton, cricket, tennis, swimming…' : 'Name of the place'} value={typed} onChange={e => setTyped(e.target.value)} />

      {data.state === 'loading' && <p className="count">Loading places…</p>}
      {data.state === 'failed' && <p className="count">Places could not be loaded. Check your connection and reload.</p>}
      {outside && <p className="count">Activity data covers {data.state === 'done' && data.area.name} only for now. Choose a starting point there.</p>}
      {data.state === 'done' && !outside && <>
        <p className="count" aria-live="polite">{list.length} {list.length === 1 ? 'place' : 'places'} for {word} within {km} km{q && ` matching "${typed.trim()}"`}</p>
        <ol className="shops">
          {list.slice(0, SHOWN).map(s => { const t = termsOf(s); return <li key={s.id}>
            <button type="button" aria-pressed={s.id === openId} onClick={() => setOpenId(s.id)} onMouseEnter={() => setHint(s.id)} onMouseLeave={() => setHint(null)}>
              <span className="what"><b>{s.name}</b><span>{choice.as ?? activityOf(s)} · {clock(t.open.from)} to {clock(t.open.until)}{booked(s.id) && ' · in your day'}</span></span>
              <span className="deal quiet">{t.perHour ? `₹${t.perHour} an hour` : 'Free'}</span>
              <span className="far">{s.km} km</span>
            </button>
          </li>; })}
        </ol>
        {list.length > SHOWN && <p className="muted">Showing the nearest {SHOWN}. Type a name, or choose a smaller distance, to see the others.</p>}
      </>}
      <p className="muted">The places are real, from Overture Maps. Opening hours, prices and payment are examples until places are connected: no money is taken and the place is not told.</p>
    </div>
    {spot && <ActivityBook key={spot.id} spot={spot} plan={plan} onPlan={onPlan} onClose={() => setOpenId(null)} now={now} what={choice.as} />}
  </>;
}

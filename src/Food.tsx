import { useEffect, useMemo, useState } from 'react';
import { useStart, WhereFrom, type From } from './components/WhereFrom';
import { FoodOrder } from './components/FoodOrder';
import { RangeMap, type Point } from './map/RangeMap';
import { EAT_WORDS, FOOD_RANGES_KM, loadFood, type EatKind, type FoodData } from './lib/food';
import { covers, matches, offerFor, shopsNear } from './lib/shopping';
import type { PlanItem } from './lib/plan';

type Props = { plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onHome(): void; from?: From; onFrom?(f: From): void; now?: () => Date; load?: () => Promise<FoodData> };
type Loaded = { state: 'loading' } | { state: 'failed' } | ({ state: 'done' } & FoodData);
const MODES = [{ id: 'offers', label: 'Offers' }, { id: 'all', label: 'All places' }] as const;
const SHOWN = 60;

/** Planning a meal: eating places within the distance you will travel, their offers, and an order paid ahead for a table at your time. */
export function Food({ plan, onPlan, onHome, from: given, onFrom, now, load = loadFood }: Props) {
  const [from, setFrom] = useStart(given, onFrom);
  const [km, setKm] = useState(FOOD_RANGES_KM[1]);
  const [data, setData] = useState<Loaded>({ state: 'loading' });
  const [mode, setMode] = useState<typeof MODES[number]['id']>('offers');
  const [typed, setTyped] = useState('');
  const [which, setWhich] = useState<EatKind | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => { load().then(d => setData({ state: 'done', ...d }), () => setData({ state: 'failed' })); }, [load]);
  useEffect(() => setOpenId(null), [from, km]);

  const near = useMemo(() => data.state === 'done' ? shopsNear(data.places, from, km) : [], [data, from, km]);
  const list = near.filter(p => matches(p, typed) && (mode === 'all' || !!offerFor(p)) && (!which || p.kind === which));
  const place = near.find(p => p.id === openId) ?? null;
  const outside = data.state === 'done' && !covers(data.area, from);
  const points = list.map((p): Point => ({ ...p, label: p.name, tone: offerFor(p) ? 'coral' : 'teal' }));
  const booked = (id: string) => plan.some(i => i.kind === 'food' && i.placeId === id);

  return <>
    <RangeMap from={from} km={km} points={points} chosen={openId ?? hint} onChoose={setOpenId} />
    <div className="panel movies shopping">
      <button type="button" className="home" onClick={onHome}>‹ My day{plan.length > 0 && <b>{plan.length}</b>}</button>
      <WhereFrom from={from} onFrom={setFrom} km={km} onKm={setKm} ranges={FOOD_RANGES_KM} />
      <fieldset className="range modes">
        <legend>What are you looking for?</legend>
        {MODES.map(m => <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>{m.label}</button>)}
      </fieldset>
      <fieldset className="range kinds-of">
        <legend>What kind of place?</legend>
        <button type="button" aria-pressed={which === null} onClick={() => setWhich(null)}>Both</button>
        <button type="button" aria-pressed={which === 'restaurant'} onClick={() => setWhich('restaurant')}>Restaurants</button>
        <button type="button" aria-pressed={which === 'cafe'} onClick={() => setWhich('cafe')}>Cafés</button>
      </fieldset>
      <label htmlFor="eat" className="sr">Restaurant or café name</label>
      <input id="eat" className="wide" placeholder="Restaurant or café name" value={typed} onChange={e => setTyped(e.target.value)} />

      {data.state === 'loading' && <p className="count">Loading places to eat…</p>}
      {data.state === 'failed' && <p className="count">Places to eat could not be loaded. Check your connection and reload.</p>}
      {outside && <p className="count">Food data covers {data.state === 'done' && data.area.name} only for now. Choose a starting point there.</p>}
      {data.state === 'done' && !outside && <>
        <p className="count" aria-live="polite">{list.length} {which === 'cafe' ? (list.length === 1 ? 'café' : 'cafés') : which === 'restaurant' ? (list.length === 1 ? 'restaurant' : 'restaurants') : `${list.length === 1 ? 'place' : 'places'} to eat`} {mode === 'offers' ? 'with offers ' : ''}within {km} km{typed.trim() && ` matching "${typed.trim()}"`}</p>
        <ol className="shops">
          {list.slice(0, SHOWN).map(p => { const offer = offerFor(p); return <li key={p.id}>
            <button type="button" aria-pressed={p.id === openId} onClick={() => setOpenId(p.id)} onMouseEnter={() => setHint(p.id)} onMouseLeave={() => setHint(null)}>
              <span className="what"><b>{p.name}</b><span>{EAT_WORDS[p.kind]}{booked(p.id) && ' · in your day'}</span></span>
              {offer && <span className="deal">{offer.text}</span>}
              <span className="far">{p.km} km</span>
            </button>
          </li>; })}
        </ol>
        {list.length > SHOWN && <p className="muted">Showing the nearest {SHOWN}. Type a name, or choose a smaller distance, to see the others.</p>}
      </>}
      <p className="muted">The restaurants and cafés are real, from Overture Maps. Offers, menus, prices, tables and payment are examples until restaurants are connected: no money is taken and the restaurant is not told.</p>
    </div>
    {place && <FoodOrder key={place.id} place={place} plan={plan} onPlan={onPlan} onClose={() => setOpenId(null)} now={now} />}
  </>;
}

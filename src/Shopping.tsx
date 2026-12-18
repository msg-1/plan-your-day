import { useEffect, useMemo, useState } from 'react';
import { useStart, WhereFrom, type From } from './components/WhereFrom';
import { ShopVisit } from './components/ShopVisit';
import { RangeMap, type Point } from './map/RangeMap';
import { covers, KIND_WORDS, loadShops, mallsAmong, matches, offerFor, SHOP_RANGES_KM, shopsNear, type Mall, type Nearby, type ShopData } from './lib/shopping';
import type { PlanItem } from './lib/plan';

type Props = { plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onHome(): void; from?: From; onFrom?(f: From): void; now?: () => Date; load?: () => Promise<ShopData> };
type Loaded = { state: 'loading' } | { state: 'failed' } | ({ state: 'done' } & ShopData);
const MODES = [{ id: 'offers', label: 'Offers' }, { id: 'all', label: 'All shops' }] as const;
const SHOWN = 60;

/** Planning a shopping trip: shops and malls within the distance you will travel, their offers, and a visit with the items you want to see. */
export function Shopping({ plan, onPlan, onHome, from: given, onFrom, now, load = loadShops }: Props) {
  const [from, setFrom] = useStart(given, onFrom);
  const [km, setKm] = useState(SHOP_RANGES_KM[1]);
  const [data, setData] = useState<Loaded>({ state: 'loading' });
  const [mode, setMode] = useState<typeof MODES[number]['id']>('offers');
  const [typed, setTyped] = useState('');
  const [mallId, setMallId] = useState<string | null>(null);
  const [shopId, setShopId] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => { load().then(d => setData({ state: 'done', ...d }), () => setData({ state: 'failed' })); }, [load]);
  useEffect(() => { setMallId(null); setShopId(null); }, [from, km]);

  const near = useMemo(() => data.state === 'done' ? shopsNear(data.shops, from, km) : [], [data, from, km]);
  const malls = useMemo(() => mallsAmong(near), [near]);
  const wanted = (s: Nearby) => matches(s, typed) && (mode === 'all' || !!offerFor(s));
  const mall = malls.find(m => m.id === mallId) ?? null;
  const stores = (mall ? mall.inside : near.filter(s => s.kind !== 'mall')).filter(wanted);
  const mallRows = mall ? [] : malls.map(m => ({ mall: m, offers: m.inside.filter(s => offerFor(s)).length }))
    .filter(r => (matches(r.mall, typed) || r.mall.inside.some(s => matches(s, typed))) && (mode === 'all' || r.offers > 0));
  const shop = near.find(s => s.id === shopId) ?? null;
  const outside = data.state === 'done' && !covers(data.area, from);
  const points: Point[] = [...stores.map((s): Point => ({ ...s, label: s.name, tone: offerFor(s) ? 'coral' : 'teal' })), ...mallRows.map((r): Point => ({ ...r.mall, label: r.mall.name, tone: 'gold' }))];
  const open = (id: string) => malls.some(m => m.id === id) ? setMallId(id) : setShopId(id);
  const booked = (s: Nearby) => plan.some(i => i.kind === 'shopping' && i.shopId === s.id);

  const row = (s: Nearby) => { const offer = offerFor(s); return <li key={s.id}>
    <button type="button" aria-pressed={s.id === shopId} onClick={() => setShopId(s.id)} onMouseEnter={() => setHint(s.id)} onMouseLeave={() => setHint(null)}>
      <span className="what"><b>{s.name}</b><span>{KIND_WORDS[s.kind]}{booked(s) && ' · in your day'}</span></span>
      {offer && <span className="deal">{offer.text}</span>}
      <span className="far">{s.km} km</span>
    </button>
  </li>; };

  return <>
    <RangeMap from={from} km={km} points={points} chosen={shopId ?? mallId ?? hint} onChoose={open} />
    <div className="panel movies shopping">
      <button type="button" className="home" onClick={onHome}>‹ My day{plan.length > 0 && <b>{plan.length}</b>}</button>
      <WhereFrom from={from} onFrom={setFrom} km={km} onKm={setKm} ranges={SHOP_RANGES_KM} />

      <fieldset className="range modes">
        <legend>What are you looking for?</legend>
        {MODES.map(m => <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>{m.label}</button>)}
      </fieldset>
      <label htmlFor="brand" className="sr">Brand or shop name</label>
      <input id="brand" className="wide" placeholder="Brand or shop name, like Max or Levi’s" value={typed} onChange={e => setTyped(e.target.value)} />

      {data.state === 'loading' && <p className="count">Loading shops…</p>}
      {data.state === 'failed' && <p className="count">Shops could not be loaded. Check your connection and reload.</p>}
      {outside && <p className="count">Shop data covers {data.state === 'done' && data.area.name} only for now. Choose a starting point there.</p>}

      {data.state === 'done' && !outside && (mall ? <>
        <div className="film-on mall-on">
          <div><b>{mall.name}</b><span>{mall.inside.length} shops inside · {mall.inside.filter(s => offerFor(s)).length} with offers · {mall.km} km away</span></div>
          <button type="button" onClick={() => setMallId(null)}>All of the area</button>
        </div>
        <p className="count" aria-live="polite">{stores.length} {stores.length === 1 ? 'shop' : 'shops'} {mode === 'offers' ? 'with offers ' : ''}in this mall{typed.trim() && ` matching "${typed.trim()}"`}</p>
        <ol className="shops">{stores.map(row)}</ol>
      </> : <>
        <p className="count" aria-live="polite">{stores.length} {stores.length === 1 ? 'shop' : 'shops'} {mode === 'offers' ? 'with offers ' : ''}within {km} km{typed.trim() && ` matching "${typed.trim()}"`}</p>
        {mallRows.length > 0 && <>
          <h3 className="sub">Malls</h3>
          <ol className="shops malls">{mallRows.slice(0, 12).map(({ mall: m, offers }) => <li key={m.id}>
            <button type="button" onClick={() => setMallId(m.id)} onMouseEnter={() => setHint(m.id)} onMouseLeave={() => setHint(null)}>
              <span className="what"><b>{m.name}</b><span>{m.inside.length} shops inside · {offers} with offers</span></span>
              <span className="far">{m.km} km</span>
            </button>
          </li>)}</ol>
        </>}
        <h3 className="sub">Shops</h3>
        <ol className="shops">{stores.slice(0, SHOWN).map(row)}</ol>
        {stores.length > SHOWN && <p className="muted">Showing the nearest {SHOWN}. Type a brand, or choose a smaller distance, to see the others.</p>}
      </>)}
      <p className="muted">The shops and malls are real, from Overture Maps. Offers, items and prices are examples until shops are connected. Planning a visit saves it in your day; the shop is not told yet.</p>
    </div>
    {shop && <ShopVisit key={shop.id} shop={shop} plan={plan} onPlan={onPlan} onClose={() => setShopId(null)} now={now} />}
  </>;
}

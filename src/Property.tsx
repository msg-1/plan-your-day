import { useState, type FormEvent } from 'react';
import { parseCoords, type LngLat } from './lib/geo';
import { searchPlaces, type Place } from './lib/places';
import { MapView, type Building } from './map/MapView';
import { BuildingCard } from './components/BuildingCard';
import { addPick, pickLabel, type Pick } from './lib/picks';
import { CATEGORIES, type Category } from './lib/offers';
import { exampleOffers } from './lib/examples';
import { resultsNear, type Place as Nearby } from './lib/results';
import { priceText } from './lib/offers';
import type { PlanItem } from './lib/plan';
import type { From } from './components/WhereFrom';

const START: LngLat = { lng: 78.3731, lat: 17.4588 };   // Kondapur, Hyderabad

type Props = { start: Category; near?: From; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onHome(): void };

/** Finding a home: the map, the search, what is on offer around the pin. */
export function Property({ start, near, plan, onPlan, onHome }: Props) {
  const [target, setTarget] = useState<LngLat>(near ?? START);
  const [status, setStatus] = useState(`Showing ${near?.label ?? 'Kondapur, Hyderabad'}.`);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);   // the map key folds away on phones only
  const [category, setCategory] = useState<Category>(start);
  const [nearby, setNearby] = useState<Nearby[]>([]);
  const [hinted, setHinted] = useState<string | null>(null);
  const active = picks.find(b => b.id === activeId) ?? null;
  // No real offers exist yet, so buildings show labelled examples. Real ones will replace this one function.
  const offersOf = (b: Nearby) => exampleOffers(b, category);
  const found = resultsNear(nearby, target, offersOf);
  const words = CATEGORIES.find(c => c.id === category)!;


  const show = (p: LngLat, label: string) => { setTarget({ lng: p.lng, lat: p.lat }); setResults([]); setStatus(`Showing ${label}.`); };

  async function find(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setResults([]);
    const point = parseCoords(q);
    if (point) return show(point, q);
    setStatus('Searching…');
    try {
      const hits = await searchPlaces(q);
      if (!hits.length) setStatus(`No place found for "${q}". Try a nearby landmark or area name.`);
      else if (hits.length === 1) show(hits[0], hits[0].label);
      else { setResults(hits); setStatus('Choose a place:'); }
    } catch { setStatus('Search is unavailable right now. Check your connection and try again.'); }
  }

  function locate() {
    if (!navigator.geolocation) return setStatus('This browser cannot share a location. Search for a place instead.');
    setStatus('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      p => show({ lng: p.coords.longitude, lat: p.coords.latitude }, `your location, accurate to about ${Math.round(p.coords.accuracy)} m`),
      err => setStatus(err.code === 1
        ? 'Location permission was denied. Allow it in the browser\'s site settings, or search for a place instead.'
        : 'Couldn\'t get your location. Try again, or search for a place instead.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }

  const pick = (b: Building) => { setPicks(list => addPick(list, b)); setActiveId(b.id); };
  const remove = (id: string) => { setPicks(list => list.filter(b => b.id !== id)); setActiveId(a => a === id ? null : a); };

  return <>
    <MapView target={target} selected={picks} active={active} offered={found.map(r => r.building.id)} hinted={hinted} onNearby={setNearby}
      onGround={p => show(p, 'the pinned spot')} onBuilding={pick} onActivate={setActiveId}
      onFail={() => setStatus('The map could not start. Reload the page; if it keeps failing, check your connection.')}
      card={active && <BuildingCard building={active} title={pickLabel(active)} category={category} offers={offersOf(active)} plan={plan} onPlan={onPlan}
        onRemove={() => remove(active.id)} />} />

    <form className="panel" onSubmit={find}>
      <button type="button" className="home" onClick={onHome}>‹ My day{plan.length > 0 && <b>{plan.length}</b>}</button>
      <div className="cats" role="group" aria-label="What are you looking for?" data-on={category}>
        {CATEGORIES.map(c => <button key={c.id} type="button" aria-pressed={c.id === category} onClick={() => setCategory(c.id)}>{c.label}</button>)}
      </div>
      <label htmlFor="q">Where do you want to look?</label>
      <div className="row">
        <input id="q" autoComplete="off" placeholder="Area, landmark or 17.4588, 78.3731" value={query} onChange={e => setQuery(e.target.value)} />
        <button className="main">Find</button>
      </div>
      <div className="row two">
        <button type="button" onClick={locate}>Use my location</button>
      </div>
      {results.length > 0 && <ul className="results">
        {results.map(r => <li key={r.full}><button type="button" onClick={() => show(r, r.label)}>{r.full}</button></li>)}
      </ul>}
      <p className="status" role="status">{status}</p>
      {nearby.length > 0 && <section className="found" aria-label="Results">
        <h2>{found.length ? `${found.length} ${found.length === 1 ? 'place' : 'places'} ${words.found} within 500 m` : `Nothing ${words.found} within 500 m of the pin`}</h2>
        <ol>
          {found.map((r, i) => <li key={r.building.id} style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
            <button type="button" aria-pressed={r.building.id === activeId} onClick={() => pick(r.building)}
              onMouseEnter={() => setHinted(r.building.id)} onMouseLeave={() => setHinted(null)} onFocus={() => setHinted(r.building.id)} onBlur={() => setHinted(null)}>
              <img src={r.offers[0].photos[0]} alt="" loading="lazy" />
              <span className="what">
                <b>{r.building.name ?? r.offers[0].title}</b>
                <span>{r.offers.length > 1 ? `${r.offers.length} ${words.many}` : r.offers[0].title}{r.offers[0].example && ' · example'}</span>
                <span className="cost">{r.offers.length > 1 && 'from '}{priceText({ kind: category, price: r.from })}</span>
              </span>
              <span className="far">{r.metres} m</span>
            </button>
          </li>)}
        </ol>
      </section>}
      {picks.length > 0 && <>
        <p className="muted">Your picks. Choose one here, or <span className="mouse">click</span><span className="touch">tap</span> its red outline, to see it.</p>
        <ul className="picks">
          {picks.map(b => <li key={b.id}>
            <button type="button" aria-pressed={b.id === activeId} onClick={() => setActiveId(b.id)}>{pickLabel(b)}</button>
          </li>)}
        </ul>
      </>}
      <p className="muted"><span className="mouse">Click a building to see what is on offer there, or the ground to move the pin.</span>
        <span className="touch">Tap a building to see what is on offer there, or the ground to move the pin.</span></p>
    </form>

    <div className={keyOpen ? 'legend open' : 'legend'}>
      <button type="button" className="key" aria-expanded={keyOpen} onClick={() => setKeyOpen(o => !o)}>Map key</button>
      <div className="items">
        <div><span className="sw picked" />Picked by you</div>
        <div><span className="sw offered" />Something {words.found} here</div>
        <div><span className="sw ringed" />500 m around the pin</div>
      </div>
    </div>
  </>;
}

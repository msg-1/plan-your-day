import { useEffect, useState } from 'react';
import { Home, type Activity } from './Home';
import { Movies } from './Movies';
import { Shopping } from './Shopping';
import { Food } from './Food';
import { Events } from './Events';
import { Assistant } from './Assistant';
import { Activities } from './Activities';
import { Stays } from './Stays';
import { FALLBACK, type From } from './components/WhereFrom';
import { Property } from './Property';
import { addToPlan, readPlan, type PlanItem } from './lib/plan';
import { findMe } from './lib/whereami';

const KEY = 'plan';
function saved(): PlanItem[] { try { return readPlan(localStorage.getItem(KEY)); } catch { return []; } }

/** The whole app: the day being planned, and the one activity open at the moment (none means the home screen). */
export function App() {
  const [plan, setPlan] = useState(saved);
  const [doing, setDoing] = useState<Activity | null>(null);
  // Planning starts from where the person is. Until they share that (or if they will not), it starts from a fixed spot.
  const [from, setFrom] = useState<From>(FALLBACK);
  const [live, setLive] = useState(false);
  const [locNote, setLocNote] = useState('');
  function locate() {
    findMe().then(f => { setFrom({ lng: f.lng, lat: f.lat, label: f.label }); setLive(f.exact); setLocNote(f.note); }, (e: Error) => setLocNote(e.message));
  }
  useEffect(() => { if (navigator.geolocation) locate(); }, []);      // every browser has this; asking is what brings up the permission prompt
  const start = (f: From) => { setFrom(f); setLive(f.label === 'your location'); };
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(plan)); } catch { /* the plan still works for this visit */ } }, [plan]);

  /** Adds to the day. Every screen checks first and explains a refusal itself, so a refusal here just leaves the day as it is. */
  function add(item: PlanItem) {
    const r = addToPlan(plan, item);
    if ('plan' in r) setPlan(r.plan);
    return 'clash' in r ? r.clash : null;
  }
  const home = () => setDoing(null);
  const place = { from, onFrom: start };
  return doing === 'movies' ? <Movies plan={plan} onPlan={add} onHome={home} {...place} />
    : doing === 'shopping' ? <Shopping plan={plan} onPlan={add} onHome={home} {...place} />
    : doing === 'food' ? <Food plan={plan} onPlan={add} onHome={home} {...place} />
    : doing === 'events' ? <Events plan={plan} onPlan={add} onHome={home} {...place} />
    : doing === 'activities' ? <Activities plan={plan} onPlan={add} onHome={home} {...place} />
    : doing === 'stays' ? <Stays plan={plan} onPlan={add} onHome={home} {...place} />
    : doing === 'assistant' ? <Assistant plan={plan} onPlan={add} onHome={home} from={from} />
    : doing ? <Property start={doing} near={from} plan={plan} onPlan={add} onHome={home} />
    : <Home plan={plan} onChoose={setDoing} onRemove={id => setPlan(p => p.filter(i => i.id !== id))}
      onMove={moved => setPlan(p => p.map(i => i.id === moved.id ? moved : i))} onAdd={add} around={{ label: from.label, live, note: locNote }} onLocate={locate} />;
}

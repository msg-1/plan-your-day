import { useEffect, useState } from 'react';
import type { LngLat } from './lib/geo';
import { useStart, WhereFrom, type From } from './components/WhereFrom';
import { cinemasNear, FILMS, RANGES_KM, seatsText, showsAt, type Cinema, type Cinemas, type Film, type Show } from './lib/movies';
import { clock, dayLabel, dayOf, isPast, lengthText, whyNot, type PlanItem } from './lib/plan';
import { SeatPicker } from './components/SeatPicker';
import { RangeMap, type Point } from './map/RangeMap';

type Props = { plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onHome(): void; from?: From; onFrom?(f: From): void; now?: () => Date; load?: (at: LngLat) => Promise<Cinemas> };
type Found = { state: 'loading' } | { state: 'failed' } | ({ state: 'done' } & Cinemas);

/** Planning a film: cinemas within the distance you will travel, what is showing, and a show time for your day. */
export function Movies({ plan, onPlan, onHome, from: given, onFrom, now = () => new Date(), load = cinemasNear }: Props) {
  const [from, setFrom] = useStart(given, onFrom);
  const [km, setKm] = useState(RANGES_KM[0]);
  const [found, setFound] = useState<Found>({ state: 'loading' });
  const [title, setTitle] = useState('');
  const [film, setFilm] = useState<Film | null>(null);
  const days = [0, 1, 2].map(i => { const d = now(); d.setDate(d.getDate() + i); return dayOf(d); });
  const [day, setDay] = useState(days[0]);
  const [pick, setPick] = useState<{ cinema: Cinema; show: Show } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let stale = false;
    setFound({ state: 'loading' });
    load(from).then(got => { if (!stale) setFound({ state: 'done', ...got }); }, () => { if (!stale) setFound({ state: 'failed' }); });
    return () => { stale = true; };
  }, [from.lng, from.lat, load, again]);
  useEffect(() => setPick(null), [film, day, km, from]);

  const item = (seats?: string[], paid?: number): PlanItem | null => pick && film && { id: crypto.randomUUID(), kind: 'movie', showId: pick.show.id, title: film.title,
    place: pick.cinema.name, lng: pick.cinema.lng, lat: pick.cinema.lat, day, start: pick.show.start, minutes: film.minutes, seats, paid };
  /** Before paying: would this show collide with the day, or leave too little time to travel? */
  function clash() { const it = item(); return it && whyNot(plan, it); }
  function paid(seats: string[], total: number) { const it = item(seats, total); if (it) onPlan(it); }

  const cinemas = found.state === 'done' ? found.cinemas.filter(c => c.km <= km) : [];   // everything within the widest range is loaded once
  const films = FILMS.filter(f => f.title.toLowerCase().includes(title.trim().toLowerCase()));
  const showing = film ? cinemas.map(c => ({ cinema: c, shows: showsAt(c.id, film, day) })).filter(r => r.shows.length) : [];
  const planned = (s: Show) => plan.some(i => i.kind === 'movie' && i.showId === s.id);

  return <>
    <RangeMap from={from} km={km} points={(film ? showing.map(r => r.cinema) : cinemas).map((c): Point => ({ ...c, label: c.name, tone: 'gold' }))} chosen={chosen} onChoose={setChosen} />
    <div className="panel movies">
      <button type="button" className="home" onClick={onHome}>‹ My day{plan.length > 0 && <b>{plan.length}</b>}</button>
      <WhereFrom from={from} onFrom={setFrom} km={km} onKm={setKm} ranges={RANGES_KM} />
      <p className="count" aria-live="polite">{found.state === 'loading' ? 'Looking for cinemas…'
        : found.state === 'failed' ? 'Cinemas could not be loaded. Check your connection, or try again in a minute.'
        : `${cinemas.length} ${cinemas.length === 1 ? 'cinema' : 'cinemas'} within ${km} km`}</p>
      {found.state === 'done' && found.partial && <p className="partial">This is only part of the list: the full list of cinemas is busy right now.</p>}
      {(found.state === 'failed' || (found.state === 'done' && found.partial)) && <button type="button" className="retry" onClick={() => setAgain(n => n + 1)}>Try again</button>}

      {!film ? <>
        <label htmlFor="film">Which film?</label>
        <input id="film" className="wide" placeholder="Search films" value={title} onChange={e => setTitle(e.target.value)} />
        <ul className="films">
          {films.map(f => <li key={f.id}><button type="button" onClick={() => setFilm(f)}>
            <b>{f.title}</b><span>{f.language} · {f.kind} · {lengthText(f.minutes)}</span>
          </button></li>)}
          {films.length === 0 && <li className="muted">No film matches "{title}".</li>}
        </ul>
      </> : <>
        <div className="film-on">
          <div><b>{film.title}</b><span>{film.language} · {film.kind} · {lengthText(film.minutes)}</span></div>
          <button type="button" onClick={() => setFilm(null)}>Change film</button>
        </div>
        <div className="days" role="group" aria-label="Which day?">
          {days.map((d, i) => <button key={d} type="button" aria-pressed={d === day} onClick={() => setDay(d)}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayLabel(d)}</button>)}
        </div>
        {found.state === 'done' && <p className="count">{showing.length ? `Showing at ${showing.length} of them` : `No cinema within ${km} km is showing it. Try a wider distance.`}</p>}
        <ol className="cinemas">
          {showing.map(({ cinema, shows }) => <li key={cinema.id} className={cinema.id === chosen ? 'on' : ''} onMouseEnter={() => setChosen(cinema.id)}>
            <div className="where"><b>{cinema.name}</b><span>{cinema.km} km away</span></div>
            <div className="times">
              {shows.map(s => { const gone = s.seatsLeft === 0 || isPast(day, s.start, now());
                return <button key={s.id} type="button" disabled={gone} aria-pressed={pick?.show.id === s.id} className={s.seatsLeft < 25 ? 'few' : ''}
                  onClick={() => { setPick({ cinema, show: s }); setChosen(cinema.id); }}>
                  <b>{clock(s.start)}</b><span>{planned(s) ? 'In your day' : s.seatsLeft === 0 ? 'Sold out' : isPast(day, s.start, now()) ? 'Started' : seatsText(s)}</span>
                </button>; })}
            </div>
          </li>)}
        </ol>
      </>}
      <p className="muted">The cinemas are real, from OpenStreetMap. Films, show times and seats are examples until real listings are connected. Paying is an example too: no money is taken and no seat is held at the cinema.</p>
    </div>
    {pick && film && <SeatPicker key={pick.show.id} film={film} cinema={pick.cinema} show={pick.show} day={day} check={clash} onPaid={paid} onClose={() => setPick(null)} />}
  </>;
}

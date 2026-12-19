import { useState, type FormEvent } from 'react';
import { parseCoords, type LngLat } from '../lib/geo';
import { searchPlaces } from '../lib/places';
import { findMe } from '../lib/whereami';

export type From = LngLat & { label: string };
/** Where planning starts when the person's own location is not known. */
export const FALLBACK: From = { lng: 78.3731, lat: 17.4588, label: 'Kondapur, Hyderabad' };
/** The starting point an activity works from: the one the app shares between activities when given, otherwise its own. */
export function useStart(given?: From, onFrom?: (f: From) => void): [From, (f: From) => void] {
  const [own, setOwn] = useState<From>(FALLBACK);
  return [given ?? own, onFrom ?? setOwn];
}
type Props = { from: From; onFrom(f: From): void; km: number; onKm(km: number): void; ranges: number[] };

/** Where the person is starting from, and how far they will travel. Shared by the activities that search around a point. */
export function WhereFrom({ from, onFrom, km, onKm, ranges }: Props) {
  const [query, setQuery] = useState('');
  const [note, setNote] = useState('');

  async function find(e: FormEvent) {
    e.preventDefault();
    const q = query.trim(); if (!q) return;
    const point = parseCoords(q);
    if (point) return (onFrom({ ...point, label: q }), setNote(''));
    setNote('Searching…');
    try {
      const [hit] = await searchPlaces(q);
      if (hit) { onFrom({ lng: hit.lng, lat: hit.lat, label: hit.label }); setNote(''); } else setNote(`No place found for "${q}".`);
    } catch { setNote('Search is unavailable right now. Try again.'); }
  }
  function locate() {
    setNote('Finding your location…');
    findMe().then(f => { onFrom({ lng: f.lng, lat: f.lat, label: f.label }); setNote(f.note); }, (e: Error) => setNote(e.message));
  }

  return <>
    <form onSubmit={find}>
      <label htmlFor="from">Where are you starting from?</label>
      <div className="row">
        <input id="from" autoComplete="off" placeholder="Area, landmark or 17.4588, 78.3731" value={query} onChange={e => setQuery(e.target.value)} />
        <button className="main">Find</button>
      </div>
      <div className="row two"><button type="button" onClick={locate}>Use my location</button></div>
    </form>
    <p className="status" role="status">{note && !note.startsWith('Finding') && !note.startsWith('Searching') ? `${note} ` : note}{(!note || note.includes('for now')) && `Starting from ${from.label}.`}</p>
    <fieldset className="range">
      <legend>How far will you go?</legend>
      {ranges.map(r => <button key={r} type="button" aria-pressed={r === km} onClick={() => onKm(r)}>{r} km</button>)}
    </fieldset>
  </>;
}

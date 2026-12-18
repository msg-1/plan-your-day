import { useState, type FormEvent } from 'react';
import { searchPlaces } from '../lib/places';
import { dayOf, isPast, whyNot, type PlanItem } from '../lib/plan';

type Props = { day: string; plan: PlanItem[]; now: () => Date; onAdd(item: PlanItem): void; onClose(): void; find?: typeof searchPlaces };
const two = (n: number) => String(n).padStart(2, '0');

/** Something of the person's own for the day, as in a calendar: what, when, and optionally where. */
export function OwnPlan({ day, plan, now, onAdd, onClose, find = searchPlaces }: Props) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const next = Math.min(22, now().getHours() + 1);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), text = (k: string) => String(f.get(k) ?? '').trim();
    const title = text('title'), on = text('day'), from = text('from'), until = text('until'), where = text('where'), note = text('note');
    const minutes = (+until.slice(0, 2) * 60 + +until.slice(3)) - (+from.slice(0, 2) * 60 + +from.slice(3));
    if (!title) return setError('Say what it is.');
    if (!on || !from || !until) return setError('Choose the day and both times.');
    if (!(minutes > 0)) return setError('The end time has to be after the start time.');
    if (isPast(on, from, now())) return setError('That time has already gone by. Choose a later one.');
    let spot: { lng: number; lat: number; place: string; nowhere?: true } = { lng: 0, lat: 0, place: '', nowhere: true };
    if (where) {
      setBusy(true);
      try { const [hit] = await find(where); if (!hit) return setError(`No place found for "${where}". Try another name, or leave the place empty.`); spot = { lng: hit.lng, lat: hit.lat, place: hit.label }; }
      catch { return setError('The place could not be looked up right now. Try again, or leave the place empty.'); }
      finally { setBusy(false); }
    }
    const item: PlanItem = { id: crypto.randomUUID(), kind: 'own', title, ...spot, day: on, start: from, minutes, ...(note && { note }) };
    const why = whyNot(plan, item);
    if (why) return setError(why);
    onAdd(item);
  }

  return <div className="sheet-back" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="sheet" role="dialog" aria-label="Add your own plan">
      <h2>Add your own plan</h2>
      <form onSubmit={submit} noValidate>
        <label>What is it?<input name="title" placeholder="Gym, call with a friend, haircut…" autoFocus /></label>
        <label>Day<input name="day" type="date" defaultValue={day < dayOf(now()) ? dayOf(now()) : day} min={dayOf(now())} /></label>
        <div className="pair">
          <label>From<input name="from" type="time" defaultValue={`${two(next)}:00`} step={900} /></label>
          <label>Until<input name="until" type="time" defaultValue={`${two(next + 1)}:00`} step={900} /></label>
        </div>
        <label>Where (optional)<input name="where" placeholder="Area or landmark, so travel time is counted" /></label>
        <label>Note (optional)<input name="note" /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="pair"><button className="main" disabled={busy}>{busy ? 'Looking up the place…' : 'Add to my day'}</button><button type="button" onClick={onClose}>Cancel</button></div>
      </form>
    </section>
  </div>;
}

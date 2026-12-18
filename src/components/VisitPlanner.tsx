import { useState, type FormEvent } from 'react';
import type { Offer } from '../lib/offers';
import { DURATIONS, dayLabel, dayOf, isPast, slotText, whyNot, type PlanItem } from '../lib/plan';

type Props = { offer: Offer; place: string; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; now?: () => Date };

/** Puts a visit to this home into the person's day. Returns of onPlan: the item it clashes with, or null when added. */
export function VisitPlanner({ offer, place, plan, onPlan, now = () => new Date() }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const planned = plan.filter(i => i.kind === 'visit' && i.offerId === offer.id);
  const soon = new Date(now().getTime() + 60 * 60000);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), day = String(f.get('day')), start = String(f.get('start')), minutes = +String(f.get('minutes'));
    if (!day || !start) return setError('Choose a day and a time.');
    if (isPast(day, start, now())) return setError('That time has already gone by. Choose a later one.');
    const item: PlanItem = { id: crypto.randomUUID(), kind: 'visit', category: offer.kind, title: offer.floor != null ? `${offer.title}, Floor ${offer.floor}` : offer.title,
      place, lng: offer.lng, lat: offer.lat, offerId: offer.id, day, start, minutes };
    const why = whyNot(plan, item);
    if (why) return setError(why);
    onPlan(item);
    setError(''); setOpen(false);
  }

  return <div className="visit">
    {planned.map(i => <p key={i.id} className="booked">In your day: {dayLabel(i.day)}, {slotText(i)}</p>)}
    {open
      ? <form onSubmit={submit} noValidate>
        <div className="pair">
          <label>Day<input name="day" type="date" defaultValue={dayOf(soon)} min={dayOf(now())} /></label>
          <label>Time<input name="start" type="time" defaultValue={`${String(soon.getHours()).padStart(2, '0')}:00`} step={900} /></label>
        </div>
        <fieldset>
          <legend>How long will you need there?</legend>
          {DURATIONS.map(m => <label key={m}><input type="radio" name="minutes" value={m} defaultChecked={m === 45} />{m === 60 ? '1 hour' : `${m} minutes`}</label>)}
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="pair">
          <button className="main">Add to my day</button>
          <button type="button" onClick={() => { setOpen(false); setError(''); }}>Cancel</button>
        </div>
        <p className="muted">This saves the visit in your day. The owner is not told yet; that part is still to come.</p>
      </form>
      : <button type="button" className="main" onClick={() => setOpen(true)}>{planned.length ? 'Plan another visit' : 'Plan a visit'}</button>}
  </div>;
}

import { useState, type FormEvent } from 'react';
import { clock, dayLabel, dayOf, describe, isPast, slotText, terms, whyNot, type PlanItem } from '../lib/plan';
import { tableAt } from '../lib/food';

type Props = { item: PlanItem; plan: PlanItem[]; now: () => Date; onCancel(id: string): void; onMove(item: PlanItem): void; onClose(): void };
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

/** One plan, opened from the day: what cancelling it costs, moving it where that is allowed, or keeping it. */
export function PlanChange({ item, plan, now, onCancel, onMove, onClose }: Props) {
  const t = terms(item, now());
  const [moving, setMoving] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');

  function move(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), moved = { ...item, day: String(f.get('day')), start: String(f.get('start')) };
    if (!moved.day || !moved.start) return setError('Choose the day and the time.');
    if (isPast(moved.day, moved.start, now())) return setError('That time has already gone by. Choose a later one.');
    if (moved.kind === 'food' && !tableAt(moved.placeId, moved.day, moved.start, moved.people).free) return setError(`There is no table for ${moved.people} at ${clock(moved.start)} that day. Try another time.`);
    const why = whyNot(plan.filter(p => p.id !== item.id), moved);
    if (why) return setError(why);
    onMove(moved);
  }

  return <div className="sheet-back" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className="sheet" role="dialog" aria-label={`Change ${item.title}`}>
      <h2>{describe(item).what}</h2>
      <p className="muted">{dayLabel(item.day)}, {slotText(item)} · {describe(item).where}</p>
      <p className="terms">{t.started ? 'This has already started or is over. You can take it out of your day.' : t.why}</p>
      {t.paid > 0 && <dl>
        <dt>You paid</dt><dd>{rupees(t.paid)} (example payment)</dd>
        <dt>If you cancel now</dt><dd>{t.back > 0 ? `${rupees(t.back)} comes back` : 'nothing comes back'}{t.kept > 0 && t.back > 0 && `, ${rupees(t.kept)} is kept`}</dd>
      </dl>}

      {moving ? <form onSubmit={move} noValidate>
        <div className="pair">
          <label>New day<input name="day" type="date" defaultValue={item.day} min={dayOf(now())} /></label>
          <label>New time<input name="start" type="time" defaultValue={item.start} step={900} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="pair"><button className="main">Move it</button><button type="button" onClick={() => { setMoving(false); setError(''); }}>Back</button></div>
      </form> : sure ? <>
        <p className="error" role="alert">{t.paid > 0 ? (t.back > 0 ? `Cancel and get ${rupees(t.back)} back${t.kept ? `, losing ${rupees(t.kept)}` : ''}?` : `Cancel and lose the ${rupees(t.paid)} you paid?`) : 'Take this out of your day?'}</p>
        <div className="pair"><button type="button" className="main" onClick={() => onCancel(item.id)}>Yes, cancel it</button><button type="button" onClick={() => setSure(false)}>No, keep it</button></div>
      </> : <div className="acts">
        {t.move && <button type="button" className="main" onClick={() => setMoving(true)}>Move to another time</button>}
        <button type="button" onClick={() => setSure(true)}>{t.started ? 'Take it out of my day' : 'Cancel this plan'}</button>
        <button type="button" onClick={onClose}>Keep it as it is</button>
      </div>}
    </section>
  </div>;
}

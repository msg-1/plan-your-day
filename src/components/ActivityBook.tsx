import { useState } from 'react';
import { activityOf, costOf, STAY_MINUTES, termsOf, type Spot } from '../lib/activities';
import { within } from '../lib/events';
import { clock, dayLabel, dayOf, endOf, isPast, lengthText, whyNot, type PlanItem } from '../lib/plan';

type Props = { spot: Spot & { km: number }; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onClose(): void; now?: () => Date;
  /** What the person is going there to do, when it is not simply what the place is for (a run at a park). */ what?: string };
const METHODS = ['UPI', 'Card', 'Net banking'];
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');
const two = (n: number) => String(n).padStart(2, '0');

/** One place to do something: when you will be there and for how long, inside its hours. A paid slot is paid first (an example); a free place is simply added. */
export function ActivityBook({ spot, plan, onPlan, onClose, now = () => new Date(), what: asked }: Props) {
  const { open } = termsOf(spot), what = asked ?? activityOf(spot);
  const next = new Date(now().getTime() + 60 * 60000), today = `${two(next.getHours())}:00`;
  const sameDay = dayOf(next) === dayOf(now()) && today >= open.from && today < open.until;
  const [day, setDay] = useState(sameDay ? dayOf(now()) : dayOf(new Date(now().getFullYear(), now().getMonth(), now().getDate() + 1)));
  const [start, setStart] = useState(sameDay ? today : open.from < '07:00' ? '07:00' : open.from);
  const [minutes, setMinutes] = useState(60);
  const [step, setStep] = useState<'pick' | 'pay' | 'done'>('pick');
  const [method, setMethod] = useState(METHODS[0]);
  const [error, setError] = useState('');
  const cost = costOf(spot, minutes);
  const item = (): PlanItem => ({ id: crypto.randomUUID(), kind: 'activity', spotId: spot.id, title: spot.name, place: what, lng: spot.lng, lat: spot.lat, day, start, minutes, ...(cost > 0 && { paid: cost }) });
  const when = `${dayLabel(day)}, ${clock(start)} to ${clock(endOf({ start, minutes }))}`;

  function go() {
    if (!day || !start) return setError('Choose the day and the time.');
    if (!within(open, start, minutes / 60)) return setError(`It is open from ${clock(open.from)} to ${clock(open.until)}. Choose a time and a length that fit inside that.`);
    if (isPast(day, start, now())) return setError('That time has already gone by. Choose a later one.');
    const why = whyNot(plan, item());
    if (why) return setError(why);
    setError('');
    if (cost > 0) return setStep('pay');
    onPlan(item()); setStep('done');
  }

  return <aside className="seating activity" aria-label={`Activity: ${spot.name}`}>
    <header>
      <button type="button" className="close" aria-label="Close activity" onClick={onClose}>×</button>
      <h2>{spot.name}</h2>
      <p>{what} · open {clock(open.from)} to {clock(open.until)} · {spot.km} km away</p>
    </header>

    {step === 'pick' && <>
      <div className="hall goods">
        <p className="example">Example opening hours{cost > 0 || termsOf(spot).perHour > 0 ? ' and prices' : ''}. The place is real.</p>
        <section className="table">
          <h3>When will you be there?</h3>
          <div className="trio two">
            <label>Day<input type="date" value={day} min={dayOf(now())} onChange={e => { setDay(e.target.value); setError(''); }} /></label>
            <label>From<input type="time" value={start} step={900} onChange={e => { setStart(e.target.value); setError(''); }} /></label>
          </div>
        </section>
        <fieldset className="lengths">
          <legend>For how long?</legend>
          {STAY_MINUTES.map(m => <label key={m}><input type="radio" name="minutes" checked={m === minutes} onChange={() => { setMinutes(m); setError(''); }} />{lengthText(m)}</label>)}
        </fieldset>
      </div>
      <footer>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="sum"><b>{when}</b><span>{cost > 0 ? rupees(cost) : 'Free'}</span></p>
        <button type="button" className="main" onClick={go}>{cost > 0 ? 'Continue to pay' : 'Add to my day'}</button>
      </footer>
    </>}

    {step === 'pay' && <div className="pay">
      <p className="example">Example payment. No money is taken.</p>
      <dl><dt>What</dt><dd>{what} at {spot.name}</dd><dt>When</dt><dd>{when}</dd><dt>To pay</dt><dd className="amount">{rupees(cost)}</dd></dl>
      <fieldset>
        <legend>How would you pay?</legend>
        {METHODS.map(m => <label key={m}><input type="radio" name="method" checked={m === method} onChange={() => setMethod(m)} />{m}</label>)}
      </fieldset>
      <button type="button" className="main" onClick={() => { onPlan(item()); setStep('done'); }}>Pay {rupees(cost)}</button>
      <button type="button" onClick={() => setStep('pick')}>Back</button>
      <p className="muted">A booked slot can be cancelled or moved for free until 2 hours before. Real payment is not connected yet, so nothing is charged and the place is not told.</p>
    </div>}

    {step === 'done' && <div className="pay done">
      <p className="tick" aria-hidden="true">✓</p>
      <h3>It is in your day</h3>
      <p>{what} at {spot.name}<br />{when}<br />{cost > 0 ? `${rupees(cost)} by ${method} (example payment)` : 'Free to go'}</p>
      <button type="button" className="main" onClick={onClose}>Done</button>
    </div>}
  </aside>;
}

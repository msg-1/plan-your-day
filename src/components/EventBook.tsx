import { useState } from 'react';
import { leftText, STAYS_HOURS, TYPES, within, type Happening, type Venue } from '../lib/events';
import { clock, dayLabel, endOf, isPast, whyNot, type PlanItem } from '../lib/plan';

type Props = { venue: Venue & { km: number }; event: Happening; day: string; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onClose(): void; now?: () => Date };
const METHODS = ['UPI', 'Card', 'Net banking'], MAX_TICKETS = 8;
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

/** One event or day visit: what it is, how many tickets, (for a place with opening hours) when you will be there, paying, done. Paying is an example. */
export function EventBook({ venue, event: e, day, plan, onPlan, onClose, now = () => new Date() }: Props) {
  const [tickets, setTickets] = useState(1);
  const [arrive, setArrive] = useState(e.open?.from ?? '');
  const [hours, setHours] = useState(STAYS_HOURS[1]);
  const [step, setStep] = useState<'pick' | 'pay' | 'done'>('pick');
  const [method, setMethod] = useState(METHODS[0]);
  const [error, setError] = useState('');
  const start = e.open ? arrive : e.start, minutes = e.open ? hours * 60 : e.minutes, total = e.price * tickets, most = Math.min(MAX_TICKETS, e.left);
  const item = (): PlanItem => ({ id: crypto.randomUUID(), kind: 'event', eventId: e.id, title: e.open ? venue.name : e.title, place: e.open ? 'Day visit' : venue.name,
    lng: venue.lng, lat: venue.lat, day, start, minutes, tickets, paid: total });
  const when = `${dayLabel(day)}, ${clock(start)} to ${clock(endOf({ start, minutes }))}`;

  function toPay() {
    if (e.open && !within(e.open, arrive, hours)) return setError(`It is open from ${clock(e.open.from)} to ${clock(e.open.until)}. Choose an arrival time and a stay that fit inside that.`);
    if (isPast(day, start, now())) return setError('That time has already gone by.');
    const why = whyNot(plan, item());
    if (why) return setError(why);
    setError(''); setStep('pay');
  }

  return <aside className="seating event" aria-label={`Event: ${e.open ? venue.name : e.title}`}>
    <header>
      <button type="button" className="close" aria-label="Close event" onClick={onClose}>×</button>
      <h2>{e.open ? venue.name : e.title}</h2>
      <p>{TYPES.find(t => t.id === e.type)!.label} · {e.open ? `open ${clock(e.open.from)} to ${clock(e.open.until)}` : venue.name} · {venue.km} km away</p>
    </header>

    {step === 'pick' && <>
      <div className="hall goods">
        <p className="example">An example event{e.open ? ' with example opening hours' : ''}, price and tickets. The venue is real.</p>
        <p className="about">{e.about}</p>
        <dl className="facts-list">
          <dt>When</dt><dd>{e.open ? `${dayLabel(day)}, any time between ${clock(e.open.from)} and ${clock(e.open.until)}` : `${dayLabel(day)}, ${clock(e.start)} to ${clock(endOf(e))}`}</dd>
          <dt>Where</dt><dd>{venue.name}</dd>
          <dt>Ticket</dt><dd>{rupees(e.price)} each · {leftText(e.left)}</dd>
        </dl>
        {e.open && <section className="table">
          <h3>When will you be there?</h3>
          <div className="trio two">
            <label>Arrive<input type="time" value={arrive} step={900} onChange={ev => { setArrive(ev.target.value); setError(''); }} /></label>
            <label>Stay<select value={hours} onChange={ev => { setHours(+ev.target.value); setError(''); }}>{STAYS_HOURS.map(h => <option key={h} value={h}>{h} hours</option>)}</select></label>
          </div>
        </section>}
        <section>
          <h3>How many tickets?</h3>
          <div className="qty big">
            <button type="button" aria-label="One ticket less" disabled={tickets <= 1} onClick={() => setTickets(n => n - 1)}>−</button>
            <span className="n" aria-live="polite">{tickets}</span>
            <button type="button" aria-label="One ticket more" disabled={tickets >= most} onClick={() => setTickets(n => n + 1)}>+</button>
          </div>
        </section>
      </div>
      <footer>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="sum"><b>{tickets} {tickets === 1 ? 'ticket' : 'tickets'}</b><span>{rupees(total)}</span></p>
        <button type="button" className="main" onClick={toPay}>Continue to pay</button>
      </footer>
    </>}

    {step === 'pay' && <div className="pay">
      <p className="example">Example payment. No money is taken.</p>
      <dl>
        <dt>Event</dt><dd>{e.open ? `Day visit, ${venue.name}` : `${e.title}, ${venue.name}`}</dd>
        <dt>When</dt><dd>{when}</dd>
        <dt>Tickets</dt><dd>{tickets} × {rupees(e.price)}</dd>
        <dt>To pay</dt><dd className="amount">{rupees(total)}</dd>
      </dl>
      <fieldset>
        <legend>How would you pay?</legend>
        {METHODS.map(m => <label key={m}><input type="radio" name="method" checked={m === method} onChange={() => setMethod(m)} />{m}</label>)}
      </fieldset>
      <button type="button" className="main" onClick={() => { onPlan(item()); setStep('done'); }}>Pay {rupees(total)}</button>
      <button type="button" onClick={() => setStep('pick')}>Back</button>
      <p className="muted">Tickets can be cancelled for a full refund until 24 hours before. Real payment and real tickets are not connected yet, so nothing is charged.</p>
    </div>}

    {step === 'done' && <div className="pay done">
      <p className="tick" aria-hidden="true">✓</p>
      <h3>It is in your day</h3>
      <p>{e.open ? venue.name : `${e.title} at ${venue.name}`}<br />{when}<br />{tickets} {tickets === 1 ? 'ticket' : 'tickets'} · {rupees(total)} by {method} (example payment)</p>
      <button type="button" className="main" onClick={onClose}>Done</button>
    </div>}
  </aside>;
}

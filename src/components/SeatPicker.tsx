import { Fragment, useState } from 'react';
import { MAX_SEATS, seatMap, totalFor, type Cinema, type Film, type Show } from '../lib/movies';
import { clock, dayLabel, endOf } from '../lib/plan';

type Props = {
  film: Film; cinema: Cinema; show: Show; day: string;
  /** Says why these seats cannot go ahead (a clash in the day), or null when they can. */
  check(): string | null;
  onPaid(seats: string[], total: number): void; onClose(): void;
};
const METHODS = ['UPI', 'Card', 'Net banking'];
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

/** Seats for one show, then paying, then done. Paying is an example: no money moves and no details are asked for. */
export function SeatPicker({ film, cinema, show, day, check, onPaid, onClose }: Props) {
  const [step, setStep] = useState<'seats' | 'pay' | 'done'>('seats');
  const [chosen, setChosen] = useState<string[]>([]);
  const [method, setMethod] = useState(METHODS[0]);
  const [error, setError] = useState('');
  const rows = seatMap(show), total = totalFor(rows, chosen);
  const when = `${dayLabel(day)}, ${clock(show.start)} to ${clock(endOf({ start: show.start, minutes: film.minutes }))}`;
  const count = `${chosen.length} ${chosen.length === 1 ? 'seat' : 'seats'}`;

  function toggle(id: string) {
    setError('');
    setChosen(list => list.includes(id) ? list.filter(x => x !== id) : list.length >= MAX_SEATS ? (setError(`You can choose up to ${MAX_SEATS} seats at a time.`), list) : [...list, id]);
  }
  function toPay() { const why = check(); if (why) return setError(why); setStep('pay'); }
  function pay() { onPaid(chosen, total); setStep('done'); }

  return <aside className="seating" aria-label="Seats for this show">
    <header>
      <button type="button" className="close" aria-label="Close seats" onClick={onClose}>×</button>
      <h2>{film.title}</h2>
      <p>{cinema.name} · {when}</p>
    </header>

    {step === 'seats' && <>
      <div className="hall">
        <div className="screen">Screen this way</div>
        {rows.map((r, i) => <Fragment key={r.row}>
          {(i === 0 || rows[i - 1].tier !== r.tier) && <p className="tier">{r.tier} · {rupees(r.price)}</p>}
          <div className="row">
            <span className="letter">{r.row}</span>
            {r.seats.map((s, n) => <button key={s.id} type="button" className={n === 3 || n === 11 ? 'aisle' : ''} disabled={s.taken} aria-pressed={chosen.includes(s.id)}
              aria-label={`Seat ${s.id}, ${r.tier}, ${rupees(r.price)}${s.taken ? ', taken' : ''}`} onClick={() => toggle(s.id)}>{s.id.slice(1)}</button>)}
          </div>
        </Fragment>)}
      </div>
      <p className="key"><i className="free" />Free <i className="mine" />Yours <i className="gone" />Taken</p>
      <footer>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="sum">{chosen.length ? <><b>{count}: {chosen.join(', ')}</b><span>{rupees(total)}</span></> : 'Choose your seats.'}</p>
        <button type="button" className="main" disabled={!chosen.length} onClick={toPay}>Continue to pay</button>
      </footer>
    </>}

    {step === 'pay' && <div className="pay">
      <p className="example">Example payment. No money is taken.</p>
      <dl>
        <dt>Seats</dt><dd>{count}: {chosen.join(', ')}</dd>
        <dt>Show</dt><dd>{when}</dd>
        <dt>To pay</dt><dd className="amount">{rupees(total)}</dd>
      </dl>
      <fieldset>
        <legend>How would you pay?</legend>
        {METHODS.map(m => <label key={m}><input type="radio" name="method" checked={m === method} onChange={() => setMethod(m)} />{m}</label>)}
      </fieldset>
      <button type="button" className="main" onClick={pay}>Pay {rupees(total)}</button>
      <button type="button" onClick={() => setStep('seats')}>Back to seats</button>
      <p className="muted">Real payment and real tickets are not connected yet, so nothing is charged and no seat is held at the cinema.</p>
    </div>}

    {step === 'done' && <div className="pay done">
      <p className="tick" aria-hidden="true">✓</p>
      <h3>It is in your day</h3>
      <p>{film.title} at {cinema.name}<br />{when}<br />{count}: {chosen.join(', ')} · {rupees(total)} by {method} (example payment)</p>
      <button type="button" className="main" onClick={onClose}>Done</button>
    </div>}
  </aside>;
}

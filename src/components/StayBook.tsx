import { useState } from 'react';
import { CHECK_IN, CHECK_OUT, checkoutDay, MAX_NIGHTS, roomsOf, STAY_TYPES, typeOf, type Stay } from '../lib/stays';
import { offerFor } from '../lib/shopping';
import { clock, dayLabel, dayOf, isPast, whyNot, type PlanItem } from '../lib/plan';

type Props = { stay: Stay & { km: number }; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onClose(): void; now?: () => Date; at?: { day: string; nights: number } };
const METHODS = ['UPI', 'Card', 'Net banking'], PHOTOS = ['/examples/room-1.svg', '/examples/room-2.svg', '/examples/room-3.svg'], VIDEO = '/examples/tour.webm';
const CHECK_IN_MINUTES = 30;
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');

/** One place to stay: how it looks, the dates, a room, when you will arrive, paying, done. Paying is an example. */
export function StayBook({ stay, plan, onPlan, onClose, now = () => new Date(), at }: Props) {
  const offer = offerFor({ id: stay.id, kind: 'stay' }), what = STAY_TYPES.find(t => t.id === typeOf(stay))!.one;
  const [day, setDay] = useState(at?.day ?? dayOf(now()));
  const [nights, setNights] = useState(at?.nights ?? 1);
  const [guests, setGuests] = useState(2);
  const [arrive, setArrive] = useState(CHECK_IN);
  const rooms = roomsOf(stay, day);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [step, setStep] = useState<'pick' | 'pay' | 'done'>('pick');
  const [method, setMethod] = useState(METHODS[0]);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const room = rooms.find(r => r.id === roomId) ?? null, total = room ? room.now * nights : 0, out = checkoutDay(day, nights);
  const item = (): PlanItem => ({ id: crypto.randomUUID(), kind: 'stay', stayId: stay.id, title: stay.name, place: what, lng: stay.lng, lat: stay.lat, day, start: arrive, minutes: CHECK_IN_MINUTES,
    nights, until: out, room: room!.name, guests, paid: total });
  const dates = `${dayLabel(day)} to ${dayLabel(out)}, ${nights} ${nights === 1 ? 'night' : 'nights'}`;

  function toPay() {
    if (!room) return setError('Choose a room.');
    if (room.left === 0) return setError('That room is full for these dates. Choose another.');
    if (guests > room.sleeps) return setError(`That room sleeps ${room.sleeps}. Choose a larger one, or fewer guests.`);
    if (arrive < CHECK_IN) return setError(`Check-in opens at ${clock(CHECK_IN)}. Choose that time or later.`);
    if (isPast(day, arrive, now())) return setError('That arrival time has already gone by. Choose a later one.');
    const why = whyNot(plan, item());
    if (why) return setError(why);
    setError(''); setStep('pay');
  }

  return <aside className="seating stay" aria-label={`Stay: ${stay.name}`}>
    <header>
      <button type="button" className="close" aria-label="Close stay" onClick={onClose}>×</button>
      <h2>{stay.name}</h2>
      <p>{what} · {stay.km} km away{offer && <b className="deal">{offer.text}</b>}</p>
    </header>

    {step === 'pick' && <>
      <div className="hall goods">
        <p className="example">Example pictures, video, rooms, prices and availability. The place itself is real.</p>
        <div className="look">
          {playing ? <video src={VIDEO} controls autoPlay playsInline /> : PHOTOS.map((src, i) => <img key={src} src={src} alt={`Example picture ${i + 1} of ${PHOTOS.length}`} loading="lazy" />)}
        </div>
        <button type="button" className="watch" onClick={() => setPlaying(p => !p)}>{playing ? 'Back to pictures' : 'Watch the video'}</button>

        <section className="table">
          <h3>When are you staying?</h3>
          <div className="trio">
            <label>Check in<input type="date" value={day} min={dayOf(now())} onChange={e => { setDay(e.target.value); setRoomId(null); setError(''); }} /></label>
            <label>Nights<select value={nights} onChange={e => { setNights(+e.target.value); setError(''); }}>{Array.from({ length: MAX_NIGHTS }, (_, n) => <option key={n}>{n + 1}</option>)}</select></label>
            <label>Guests<select value={guests} onChange={e => { setGuests(+e.target.value); setError(''); }}>{[1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}</select></label>
          </div>
          <div className="trio two">
            <label>You will arrive at<input type="time" value={arrive} step={900} onChange={e => { setArrive(e.target.value); setError(''); }} /></label>
            <p className="note">Check out {dayLabel(out)} by {clock(CHECK_OUT)}</p>
          </div>
        </section>

        <section>
          <h3>Choose a room</h3>
          <ul className="rooms">
            {rooms.map(r => <li key={r.id}>
              <button type="button" aria-pressed={r.id === roomId} disabled={r.left === 0} onClick={() => { setRoomId(r.id); setError(''); }}>
                <span className="dish"><b>{r.name}</b><span>Sleeps {r.sleeps} · {r.left === 0 ? 'full for these dates' : r.left === 1 ? 'last one' : `${r.left} left`}</span></span>
                <span className="night">{r.now < r.price && <s>{rupees(r.price)}</s>} <b>{rupees(r.now)}</b> a night</span>
              </button>
            </li>)}
          </ul>
        </section>
      </div>
      <footer>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="sum">{room ? <><b>{room.name}, {nights} {nights === 1 ? 'night' : 'nights'}</b><span>{rupees(total)}</span></> : 'Choose a room to see the total.'}</p>
        <button type="button" className="main" onClick={toPay}>Continue to pay</button>
      </footer>
    </>}

    {step === 'pay' && room && <div className="pay">
      <p className="example">Example payment. No money is taken.</p>
      <dl>
        <dt>Stay</dt><dd>{stay.name}</dd><dt>Room</dt><dd>{room.name}, {guests} {guests === 1 ? 'guest' : 'guests'}</dd>
        <dt>Dates</dt><dd>{dates}</dd><dt>Arriving</dt><dd>{clock(arrive)}</dd><dt>To pay</dt><dd className="amount">{rupees(total)}</dd>
      </dl>
      <fieldset>
        <legend>How would you pay?</legend>
        {METHODS.map(m => <label key={m}><input type="radio" name="method" checked={m === method} onChange={() => setMethod(m)} />{m}</label>)}
      </fieldset>
      <button type="button" className="main" onClick={() => { onPlan(item()); setStep('done'); }}>Pay {rupees(total)}</button>
      <button type="button" onClick={() => setStep('pick')}>Back</button>
      <p className="muted">Free to cancel until 24 hours before check-in. Real payment and real bookings are not connected yet: nothing is charged and no room is held.</p>
    </div>}

    {step === 'done' && room && <div className="pay done">
      <p className="tick" aria-hidden="true">✓</p>
      <h3>It is in your day</h3>
      <p>{stay.name}<br />{room.name} · {dates}<br />Check in {dayLabel(day)} at {clock(arrive)}<br />{rupees(total)} by {method} (example payment)</p>
      <button type="button" className="main" onClick={onClose}>Done</button>
    </div>}
  </aside>;
}

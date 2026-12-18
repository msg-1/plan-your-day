import { useState } from 'react';
import { COURSES, EAT_WORDS, menuOf, OPEN, orderLines, orderText, orderTotal, PARTY_SIZES, tableAt, type Eatery, type Order } from '../lib/food';
import { offerFor } from '../lib/shopping';
import { clock, dayLabel, dayOf, endOf, isPast, whyNot, type PlanItem } from '../lib/plan';

type Props = { place: Eatery & { km: number }; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onClose(): void; now?: () => Date;
  /** A day and time to start from, when the person arrives here from a suggestion. */ at?: { day: string; time: string } };
const METHODS = ['UPI', 'Card', 'Net banking'];
const PHOTOS = ['/examples/food-1.svg', '/examples/food-2.svg', '/examples/food-3.svg'], VIDEO = '/examples/food-tour.webm';
const STAY_MINUTES = 60;
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');
const two = (n: number) => String(n).padStart(2, '0');

/** One eating place: how it looks, its menu, a table for your time, your order, paying, done. Paying is an example. */
export function FoodOrder({ place, plan, onPlan, onClose, now = () => new Date(), at }: Props) {
  const menu = menuOf(place), offer = offerFor(place);
  // Suggest the next full hour while kitchens are open; otherwise tomorrow at lunch.
  const next = new Date(now().getTime() + 60 * 60000), open = next.getHours() >= 11 && next.getHours() <= 21 && dayOf(next) === dayOf(now());
  const soon = open ? next : new Date(now().getFullYear(), now().getMonth(), now().getDate() + 1, 13);
  const [day, setDay] = useState(at?.day ?? dayOf(soon));
  const [time, setTime] = useState(at?.time ?? `${two(soon.getHours())}:00`);
  const [people, setPeople] = useState(2);
  const [order, setOrder] = useState<Order>({});
  const [step, setStep] = useState<'menu' | 'pay' | 'done'>('menu');
  const [method, setMethod] = useState(METHODS[0]);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const [vegOnly, setVegOnly] = useState(false);

  const table = tableAt(place.id, day, time, people), total = orderTotal(menu, order), lines = orderLines(menu, order);
  const dishes = lines.reduce((a, l) => a + l.count, 0);
  const item = (): PlanItem => ({ id: crypto.randomUUID(), kind: 'food', placeId: place.id, title: place.name, place: `${place.km} km away`, lng: place.lng, lat: place.lat,
    day, start: time, minutes: STAY_MINUTES, people, order: orderText(menu, order), paid: total });
  const add = (id: string, by: number) => { setError(''); setOrder(o => ({ ...o, [id]: Math.max(0, Math.min(9, (o[id] ?? 0) + by)) })); };

  function toPay() {
    if (!dishes) return setError('Choose at least one dish to order.');
    if (isPast(day, time, now())) return setError('That time has already gone by. Choose a later one.');
    if (!table.free) return setError('There is no table at that time. Choose one of the free times.');
    const why = whyNot(plan, item());
    if (why) return setError(why);
    setError(''); setStep('pay');
  }
  function pay() { onPlan(item()); setStep('done'); }
  const when = `${dayLabel(day)}, ${clock(time)} to ${clock(endOf({ start: time, minutes: STAY_MINUTES }))}`;

  return <aside className="seating food" aria-label={`Restaurant: ${place.name}`}>
    <header>
      <button type="button" className="close" aria-label="Close restaurant" onClick={onClose}>×</button>
      <h2>{place.name}</h2>
      <p>{EAT_WORDS[place.kind]} · {place.km} km away{offer && <b className="deal">{offer.text}</b>}</p>
    </header>

    {step === 'menu' && <>
      <div className="hall goods">
        <p className="example">Example pictures, video, menu, prices and tables. The place itself is real.</p>
        <div className="look">
          {playing ? <video src={VIDEO} controls autoPlay playsInline /> : PHOTOS.map((src, i) => <img key={src} src={src} alt={`Example picture ${i + 1} of ${PHOTOS.length}`} loading="lazy" />)}
        </div>
        <button type="button" className="watch" onClick={() => setPlaying(p => !p)}>{playing ? 'Back to pictures' : 'Watch the video'}</button>

        <section className="table">
          <h3>When will you get there?</h3>
          <div className="trio">
            <label>Day<input type="date" value={day} min={dayOf(now())} onChange={e => { setDay(e.target.value); setError(''); }} /></label>
            <label>Time<input type="time" value={time} step={900} onChange={e => { setTime(e.target.value); setError(''); }} /></label>
            <label>People<select value={people} onChange={e => setPeople(+e.target.value)}>{PARTY_SIZES.map(n => <option key={n}>{n}</option>)}</select></label>
          </div>
          <p className={table.free ? 'free' : 'full'} role="status">
            {table.free ? `A table for ${people} is free at ${clock(time)}.`
              : table.closed ? `The kitchen is open from ${clock(OPEN.from)} to ${clock(OPEN.until)}.`
              : table.instead.length ? <>No table for {people} at {clock(time)}. Free at {table.instead.map(t => <button key={t} type="button" onClick={() => setTime(t)}>{clock(t)}</button>)}</>
              : `No table for ${people} around ${clock(time)}. Try another time.`}
          </p>
        </section>

        <label className="veg-only"><input type="checkbox" checked={vegOnly} onChange={e => setVegOnly(e.target.checked)} /><span className="dot veg" />Vegetarian dishes only</label>
        {COURSES.map(course => <section key={course}>
          <h3>{course}</h3>
          <ul className="menu">
            {menu.filter(d => d.course === course && (!vegOnly || d.veg)).map(d => <li key={d.id}>
              <span className={d.veg ? 'dot veg' : 'dot'} title={d.veg ? 'Vegetarian' : 'Non-vegetarian'} />
              <span className="dish"><b>{d.name}</b><span>{d.now < d.price && <s>{rupees(d.price)}</s>} {rupees(d.now)}</span></span>
              <span className="qty">
                {(order[d.id] ?? 0) > 0 && <><button type="button" aria-label={`One less ${d.name}`} onClick={() => add(d.id, -1)}>−</button><span className="n">{order[d.id]}</span></>}
                <button type="button" aria-label={`Add ${d.name}`} onClick={() => add(d.id, 1)}>+</button>
              </span>
            </li>)}
          </ul>
        </section>)}
      </div>
      <footer>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="sum">{dishes ? <><b>{dishes} {dishes === 1 ? 'dish' : 'dishes'} ordered</b><span>{rupees(total)}</span></> : 'Add dishes to order them ahead.'}</p>
        <button type="button" className="main" onClick={toPay}>Continue to pay</button>
      </footer>
    </>}

    {step === 'pay' && <div className="pay">
      <p className="example">Example payment. No money is taken.</p>
      <dl>
        <dt>Table</dt><dd>For {people} · {when}</dd>
        <dt>Order</dt><dd>{lines.map(l => <span key={l.dish.id} className="line">{l.count} × {l.dish.name}<i>{rupees(l.dish.now * l.count)}</i></span>)}</dd>
        <dt>To pay</dt><dd className="amount">{rupees(total)}</dd>
      </dl>
      <fieldset>
        <legend>How would you pay?</legend>
        {METHODS.map(m => <label key={m}><input type="radio" name="method" checked={m === method} onChange={() => setMethod(m)} />{m}</label>)}
      </fieldset>
      <button type="button" className="main" onClick={pay}>Pay {rupees(total)}</button>
      <button type="button" onClick={() => setStep('menu')}>Back to the menu</button>
      <p className="muted">Paying first is the rule here, so a restaurant never cooks for someone who does not come. Real payment is not connected yet: nothing is charged and the restaurant is not told.</p>
    </div>}

    {step === 'done' && <div className="pay done">
      <p className="tick" aria-hidden="true">✓</p>
      <h3>It is in your day</h3>
      <p>{place.name}<br />Table for {people} · {when}<br />{orderText(menu, order).join(', ')}<br />{rupees(total)} by {method} (example payment)</p>
      <button type="button" className="main" onClick={onClose}>Done</button>
    </div>}
  </aside>;
}

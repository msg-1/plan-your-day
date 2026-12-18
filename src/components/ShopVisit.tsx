import { useState, type FormEvent } from 'react';
import { catalogue, KIND_WORDS, offerFor, type Nearby } from '../lib/shopping';
import { clock, dayLabel, dayOf, endOf, isPast, whyNot, type PlanItem } from '../lib/plan';

type Props = { shop: Nearby; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onClose(): void; now?: () => Date;
  /** A day and times to start from, when the person arrives here from a suggestion. */ at?: { day: string; from: string; until: string } };
const rupees = (n: number) => '₹' + n.toLocaleString('en-IN');
const two = (n: number) => String(n).padStart(2, '0');

/** One shop: browse what it has, choose what you want to see, and say when you will be there. */
export function ShopVisit({ shop, plan, onPlan, onClose, now = () => new Date(), at }: Props) {
  const items = catalogue(shop), offer = offerFor(shop), groups = [...new Set(items.map(i => i.group))];
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<PlanItem | null>(null);
  // Suggest the next full hour while shops are open; otherwise tomorrow late morning.
  const next = new Date(now().getTime() + 60 * 60000), open = next.getHours() >= 10 && next.getHours() <= 20 && dayOf(next) === dayOf(now());
  const soon = open ? next : new Date(now().getFullYear(), now().getMonth(), now().getDate() + 1, 11);
  const picked = items.filter(i => chosen.includes(i.id));
  const toggle = (id: string) => { setError(''); setChosen(list => list.includes(id) ? list.filter(x => x !== id) : [...list, id]); };

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), day = String(f.get('day')), from = String(f.get('from')), until = String(f.get('until'));
    const minutes = (+until.slice(0, 2) * 60 + +until.slice(3)) - (+from.slice(0, 2) * 60 + +from.slice(3));
    if (!day || !from || !until) return setError('Choose the day and both times.');
    if (!(minutes > 0)) return setError('The end time has to be after the start time.');
    if (isPast(day, from, now())) return setError('That time has already gone by. Choose a later one.');
    const item: PlanItem = { id: crypto.randomUUID(), kind: 'shopping', shopId: shop.id, title: shop.name, place: `${shop.km} km away`, lng: shop.lng, lat: shop.lat,
      day, start: from, minutes, items: picked.map(i => i.name) };
    const why = whyNot(plan, item);
    if (why) return setError(why);
    onPlan(item); setAdded(item); setError('');
  }

  return <aside className="seating shop" aria-label={`Shop: ${shop.name}`}>
    <header>
      <button type="button" className="close" aria-label="Close shop" onClick={onClose}>×</button>
      <h2>{shop.name}</h2>
      <p>{KIND_WORDS[shop.kind]} · {shop.km} km away{offer && <b className="deal">{offer.text}</b>}</p>
    </header>

    {added ? <div className="pay done">
      <p className="tick" aria-hidden="true">✓</p>
      <h3>It is in your day</h3>
      <p>{shop.name}<br />{dayLabel(added.day)}, {clock(added.start)} to {clock(endOf(added))}<br />
        {picked.length ? `${picked.length} ${picked.length === 1 ? 'item' : 'items'} to see: ${picked.map(i => i.name).join(', ')}` : 'No items chosen; just the visit.'}</p>
      <p className="muted">The shop is not told yet. Keeping your items ready comes with the shop’s side of the app.</p>
      <button type="button" className="main" onClick={onClose}>Done</button>
    </div> : <>
      <div className="hall goods">
        <p className="example">Example items and prices{offer ? ', and an example offer' : ''}. The shop itself is real.</p>
        {groups.map(g => <section key={g}>
          <h3>{g}</h3>
          <div className="shelf">
            {items.filter(i => i.group === g).map(i => <button key={i.id} type="button" aria-pressed={chosen.includes(i.id)} onClick={() => toggle(i.id)}>
              <span className="swatch" style={{ background: i.colour }} />
              <b>{i.name}</b>
              <span>{i.now < i.price && <s>{rupees(i.price)}</s>} {rupees(i.now)}</span>
            </button>)}
          </div>
        </section>)}
      </div>
      <form className="when" onSubmit={submit} noValidate>
        <p className="sum">{picked.length ? <><b>{picked.length} {picked.length === 1 ? 'item' : 'items'} to see</b><span>{rupees(picked.reduce((a, i) => a + i.now, 0))}</span></> : 'Choose what you want to see, or just plan the visit.'}</p>
        <div className="trio">
          <label>Day<input name="day" type="date" defaultValue={at?.day ?? dayOf(soon)} min={dayOf(now())} /></label>
          <label>From<input name="from" type="time" defaultValue={at?.from ?? `${two(soon.getHours())}:00`} step={900} /></label>
          <label>Until<input name="until" type="time" defaultValue={at?.until ?? `${two(Math.min(23, soon.getHours() + 1))}:00`} step={900} /></label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="main">Add to my day</button>
      </form>
    </>}
  </aside>;
}

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Building } from '../map/MapView';
import { CATEGORIES, priceText, type Category, type Offer } from '../lib/offers';
import { OfferView } from './OfferView';
import { streetViewUrl } from '../lib/geo';
import type { PlanItem } from '../lib/plan';

type Props = { building: Building; title: string; category: Category; offers: Offer[]; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null; onRemove(): void };

/** How one building looks from the street, and what is on offer in it. A viewer's card: nothing is posted or changed from here. */
export function BuildingCard({ building, title, category, offers, plan, onPlan, onRemove }: Props) {
  const [chosen, setChosen] = useState(0);
  const [big, setBig] = useState(false);
  const words = CATEGORIES.find(c => c.id === category)!;
  useEffect(() => setChosen(0), [building.id, category]);
  useEffect(() => setBig(false), [building.id]);
  const offer = offers[Math.min(chosen, offers.length - 1)];

  // Made bigger, the view sits on the page above the map; inside the card it would be clipped to the card's box.
  const street = <div className={big ? 'street big' : 'street'}>
    <iframe key={building.id} src={streetViewUrl(building)} title="Street view of this place" loading="lazy" allow="accelerometer; gyroscope; fullscreen" allowFullScreen referrerPolicy="no-referrer-when-downgrade" />
    <button type="button" onClick={() => setBig(b => !b)}>{big ? 'Make street view smaller' : 'Make street view bigger'}</button>
  </div>;

  return <div className="card">
    <h2>{title}</h2>
    {big ? createPortal(street, document.body) : street}
    <p className="muted">Google Street View from the nearest road. Drag to look around; click the arrows to move.</p>
    {offers.length === 0 && <p>{words.none}</p>}
    {offers.length > 1 && <>
      <p className="muted">{offers.length} {words.many} in this building</p>
      <div className="choices">
        {offers.map((o, i) => <button key={o.id} type="button" aria-pressed={o === offer} onClick={() => setChosen(i)}>
          <b>{words.one === 'vacancy' ? 'Vacancy' : 'Property'} {i + 1}</b>
          <span>{o.floor != null ? `Floor ${o.floor}` : o.title}</span>
          <span>{priceText(o)}</span>
        </button>)}
      </div>
    </>}
    {offer && <OfferView key={offer.id} offer={offer} place={title} plan={plan} onPlan={onPlan} />}
    <button type="button" onClick={onRemove}>Remove from my picks</button>
  </div>;
}

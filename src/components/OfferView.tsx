import { useRef, useState } from 'react';
import { priceText, videoSource, type Offer } from '../lib/offers';
import type { PlanItem } from '../lib/plan';
import { VisitPlanner } from './VisitPlanner';

const n = (x: number) => x.toLocaleString('en-IN');

export function OfferView({ offer, place, plan, onPlan }: { offer: Offer; place: string; plan: PlanItem[]; onPlan(item: PlanItem): PlanItem | null }) {
  const [shot, setShot] = useState(0);
  const [playing, setPlaying] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const video = offer.video ? videoSource(offer.video) : null;
  const count = offer.photos.length;

  function go(i: number) {
    const next = Math.max(0, Math.min(count - 1, i));
    setShot(next);
    const el = strip.current;
    el?.scrollTo?.({ left: next * el.clientWidth, behavior: 'smooth' });
  }
  const facts = [
    offer.floor != null && `Floor ${offer.floor}`,
    offer.kind === 'rent' && offer.bedrooms != null && `${offer.bedrooms} bedroom${offer.bedrooms === 1 ? '' : 's'}`,
    offer.plotSqYd != null && `${n(offer.plotSqYd)} sq yd plot`,
    offer.areaSqFt != null && `${n(offer.areaSqFt)} sq ft`,
    offer.kind === 'rent' && offer.deposit != null && `Deposit ₹${n(offer.deposit)}`,
  ].filter(Boolean);

  return <article className="offer">
    {offer.example && <p className="example">Example, not a real offer</p>}
    {count > 0 && <div className="shots">
      <div className="strip" ref={strip} tabIndex={0} aria-label="Pictures"
        onKeyDown={e => { if (e.key === 'ArrowRight') go(shot + 1); if (e.key === 'ArrowLeft') go(shot - 1); }}
        onScroll={e => { const el = e.currentTarget; if (el.clientWidth) setShot(Math.round(el.scrollLeft / el.clientWidth)); }}>
        {offer.photos.map((src, i) => <img key={src} src={src} alt={`Picture ${i + 1} of ${count}`} loading={i ? 'lazy' : undefined} />)}
      </div>
      {count > 1 && <>
        <button type="button" className="prev" aria-label="Previous picture" disabled={shot === 0} onClick={() => go(shot - 1)}>‹</button>
        <button type="button" className="next" aria-label="Next picture" disabled={shot === count - 1} onClick={() => go(shot + 1)}>›</button>
      </>}
      <span className="count">Picture {shot + 1} of {count}</span>
    </div>}
    <p className="price">{priceText(offer)}</p>
    <h3>{offer.title}</h3>
    {facts.length > 0 && <ul className="facts">{facts.map(f => <li key={String(f)}>{f}</li>)}</ul>}
    {offer.details && <p>{offer.details}</p>}
    {offer.contact && <p className="contact">{offer.contact}</p>}
    {video && (playing
      ? video.kind === 'embed'
        ? <iframe className="film" src={video.url} title="Video of this place" allow="autoplay; encrypted-media; fullscreen" />
        : <video className="film" src={video.url} controls autoPlay playsInline />
      : <button type="button" className="main" onClick={() => setPlaying(true)}>Watch the video</button>)}
    <VisitPlanner offer={offer} place={place} plan={plan} onPlan={onPlan} />
  </article>;
}

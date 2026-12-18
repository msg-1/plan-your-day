import { expect, test } from 'vitest';
import { stayingOn, terms, addToPlan, clock, dayHours, dayItems, endOf, isPast, legs, lengthText, readPlan, travel, whyNot, type PlanItem } from './plan';

const visit = (over: object = {}): PlanItem => ({ id: 'v1', kind: 'visit', category: 'rent', title: '2 BHK flat, Floor 4', place: 'Rose Villa',
  lng: 78.37, lat: 17.45, offerId: 'o1', day: '2026-12-19', start: '10:00', minutes: 45, ...over } as PlanItem);

test('a visit takes its slot: it ends when its time is up, and times read the everyday way', () => {
  expect(endOf(visit())).toBe('10:45');
  expect(endOf(visit({ start: '11:30', minutes: 60 }))).toBe('12:30');
  expect(clock('10:00')).toBe('10:00 am');
  expect(clock('12:30')).toBe('12:30 pm');
  expect(clock('00:15')).toBe('12:15 am');
  expect(clock('17:05')).toBe('5:05 pm');
});

test('adding to the plan refuses a slot that overlaps something already planned that day, and names it', () => {
  const first = visit(), plan = [first];
  expect(addToPlan(plan, visit({ id: 'v2', start: '10:30', minutes: 30 }))).toEqual({ clash: first });
  expect(addToPlan(plan, visit({ id: 'v2', start: '09:30', minutes: 45 }))).toEqual({ clash: first });
  const after = visit({ id: 'v2', start: '10:45', minutes: 30 }), otherDay = visit({ id: 'v3', day: '2026-12-20' });
  expect(addToPlan(plan, after)).toEqual({ plan: [first, after] });
  expect(addToPlan(plan, otherDay)).toEqual({ plan: [first, otherDay] });
});

test('a day shows only its own items, earliest first', () => {
  const late = visit({ id: 'a', start: '16:00' }), early = visit({ id: 'b', start: '09:15' }), tomorrow = visit({ id: 'c', day: '2026-12-20' });
  expect(dayItems([late, tomorrow, early], '2026-12-19').map(i => i.id)).toEqual(['b', 'a']);
});

test('a time that has already gone by cannot be planned', () => {
  const now = new Date(2026, 11, 19, 10, 30);
  expect(isPast('2026-12-19', '10:00', now)).toBe(true);
  expect(isPast('2026-12-19', '11:00', now)).toBe(false);
  expect(isPast('2026-12-18', '23:00', now)).toBe(true);
  expect(isPast('2026-12-20', '08:00', now)).toBe(false);
});

test('a saved plan is read back, and anything damaged in storage is dropped instead of breaking the app', () => {
  const good = visit(), film = { id: 'm1', kind: 'movie', title: 'Seven Kites', place: 'Cinepolis', lng: 78.39, lat: 17.49, showId: 's1', day: '2026-12-19', start: '19:30', minutes: 104 };
  const trip = { id: 's1', kind: 'shopping', title: 'Corner Denim', place: '0.3 km away', lng: 78.37, lat: 17.46, shopId: 'x', items: ['Slim-fit jeans'], day: '2026-12-19', start: '11:00', minutes: 90 };
  expect(readPlan(JSON.stringify([good, film, trip, { ...film, id: 'no-show', showId: undefined }, { ...trip, id: 'no-items', items: 'jeans' }]))).toEqual([good, film, trip]);
  const meal = { id: 'f1', kind: 'food', title: 'Spice Garden', place: '0.3 km away', lng: 78.37, lat: 17.46, placeId: 'p', people: 2, order: ['2 × Veg biryani'], day: '2026-12-19', start: '13:00', minutes: 60 };
  expect(readPlan(JSON.stringify([meal, { ...meal, id: 'no-people', people: 'two' }]))).toEqual([meal]);
  expect(readPlan(JSON.stringify([good, { id: 'x', kind: 'visit' }, 'junk', { ...good, id: 'bad-time', start: '25:99' }]))).toEqual([good]);
  expect(readPlan('not json')).toEqual([]);
  expect(readPlan(null)).toEqual([]);
});

test('the timeline runs from 8 am to 8 pm, and stretches to hold anything earlier or later', () => {
  expect(dayHours([])).toEqual({ from: 8, to: 20 });
  expect(dayHours([visit({ start: '10:00' })])).toEqual({ from: 8, to: 20 });
  expect(dayHours([visit({ start: '06:30' }), visit({ start: '20:30', minutes: 60 })])).toEqual({ from: 6, to: 22 });
});

test('lengths of time read plainly', () => {
  expect(lengthText(30)).toBe('30 minutes');
  expect(lengthText(60)).toBe('1 hour');
  expect(lengthText(105)).toBe('1 hour 45 minutes');
  expect(lengthText(120)).toBe('2 hours');
});

// Two real spots in Hyderabad about 4 km apart in a straight line: Kondapur and Hitec City station.
const kondapur = { lng: 78.3731, lat: 17.4588 }, hitec = { lng: 78.3810, lat: 17.4239 };

test('getting from one place to the next is estimated from the distance, slower at rush hour, and nothing for the same place', () => {
  expect(travel(kondapur, hitec, '13:00')).toEqual({ km: 5.6, minutes: 15, gap: 25 });        // 5.6 km by road at 24 km/h, plus 10 minutes to get going
  expect(travel(kondapur, hitec, '18:30')).toEqual({ km: 5.6, minutes: 25, gap: 35 });        // 15 km/h in the evening rush
  expect(travel(kondapur, { lng: 78.3731, lat: 17.4589 }, '13:00')).toEqual({ km: 0, minutes: 0, gap: 0 });
});

test('a plan cannot start before you could get there from the one before it, and the refusal says when you could', () => {
  const film = visit({ id: 'film', title: 'Seven Kites', ...kondapur, start: '10:00', minutes: 120 });
  const lunch = (start: string) => visit({ id: 'lunch', title: 'Spice Garden', ...hitec, start, minutes: 60 });
  expect(addToPlan([film], lunch('12:01'))).toEqual({ rush: { after: film, km: 5.6, minutes: 15, gap: 25, earliest: '12:25' } });
  expect(whyNot([film], lunch('12:01'))).toBe('You cannot be there by 12:01 pm. "Seven Kites" ends at 12:00 pm, then it is about 10 minutes to get going and 15 minutes on the road (5.6 km). The earliest you can start here is 12:25 pm.');
  expect(addToPlan([film], lunch('12:25'))).toEqual({ plan: [film, lunch('12:25')] });
  expect(whyNot([film], lunch('12:25'))).toBeNull();
});

test('a plan also has to end early enough to reach the one after it', () => {
  const film = visit({ id: 'film', title: 'Seven Kites', ...kondapur, start: '14:00', minutes: 120 });
  const lunch = (start: string) => visit({ id: 'lunch', title: 'Spice Garden', ...hitec, start, minutes: 60 });
  expect(whyNot([film], lunch('12:50'))).toBe('You would not reach "Seven Kites" by 2:00 pm. From here it is about 10 minutes to get going and 15 minutes on the road (5.6 km), so this has to end by 1:35 pm.');
  expect(whyNot([film], lunch('12:35'))).toBeNull();
  expect(whyNot([film], lunch('14:30'))).toBe('You already have "Seven Kites" from 2:00 pm to 4:00 pm that day. Choose another time.');
  expect(whyNot([film], { ...lunch('12:50'), day: '2026-12-20' })).toBeNull();
});

test('the day knows the trips between its plans', () => {
  const film = visit({ id: 'film', ...kondapur, start: '10:00', minutes: 120 }), lunch = visit({ id: 'lunch', ...hitec, start: '13:00', minutes: 60 });
  const next = visit({ id: 'next', ...hitec, start: '14:00', minutes: 30 });
  expect(legs([lunch, next, film])).toEqual([{ from: film, to: lunch, start: '12:00', km: 5.6, minutes: 15, gap: 25 }]);   // none between two things at the same place
});

test('what cancelling or moving a plan costs depends on what it is and how close it is', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 19, h, m);
  const base = { id: 'x', title: 'T', place: 'P', lng: 78.37, lat: 17.45, day: '2026-12-19', start: '20:00', minutes: 60 };
  const viewing: PlanItem = { ...base, kind: 'visit', category: 'rent', offerId: 'o' };
  const trip: PlanItem = { ...base, kind: 'shopping', shopId: 's', items: [] };
  const film: PlanItem = { ...base, kind: 'movie', showId: 's', paid: 450 };
  const meal: PlanItem = { ...base, kind: 'food', placeId: 'p', people: 2, order: ['1 × Veg biryani'], paid: 918 };

  expect(terms(viewing, at(19, 50))).toMatchObject({ move: true, paid: 0, back: 0, kept: 0 });
  expect(terms(trip, at(9))).toMatchObject({ move: true, paid: 0, kept: 0 });
  expect(terms(film, at(9))).toMatchObject({ move: false, paid: 450, back: 0, kept: 450 });
  expect(terms(film, at(9)).why).toMatch(/cannot be cancelled or moved/);

  expect(terms(meal, at(17, 59))).toMatchObject({ move: true, paid: 918, back: 918, kept: 0 });      // more than 2 hours before
  expect(terms(meal, at(18, 1))).toMatchObject({ move: false, paid: 918, back: 688, kept: 230 });    // table held: a quarter is kept
  expect(terms(meal, at(19, 31))).toMatchObject({ move: false, paid: 918, back: 0, kept: 918 });     // cooking has started
  expect(terms(meal, at(18, 1)).why).toMatch(/table has been held/);
  expect(terms(meal, at(19, 31)).why).toMatch(/started cooking/);
  const gig: PlanItem = { ...base, kind: 'event', eventId: 'e', tickets: 2, paid: 998 };
  expect(terms(gig, new Date(2026, 11, 18, 19, 0))).toMatchObject({ move: false, back: 998, kept: 0 });  // more than a day ahead
  expect(terms(gig, at(9))).toMatchObject({ move: false, back: 0, kept: 998 });
  expect(terms(viewing, at(21))).toMatchObject({ move: false, started: true });                        // already under way or over
});

test('your own plan without a place blocks its time but asks for no travel; with a place it follows the travel rule', () => {
  const film = visit({ id: 'film', title: 'Seven Kites', ...kondapur, start: '10:00', minutes: 120 });
  const call: PlanItem = { id: 'c', kind: 'own', title: 'Call with Amma', place: '', lng: 0, lat: 0, nowhere: true, day: '2026-12-19', start: '12:00', minutes: 30 };
  const gym: PlanItem = { id: 'g', kind: 'own', title: 'Gym', place: 'Hitec City', ...hitec, day: '2026-12-19', start: '12:05', minutes: 60 };
  expect(whyNot([film], call)).toBeNull();
  expect(whyNot([film], { ...call, start: '11:30' })).toMatch(/^You already have "Seven Kites"/);
  expect(whyNot([film], gym)).toMatch(/The earliest you can start here is 12:25 pm\.$/);
  expect(legs([film, call])).toEqual([]);
  expect(readPlan(JSON.stringify([call, gym, { ...call, id: 'bad', title: 5 }]))).toEqual([call, gym]);
  expect(terms(call, new Date(2026, 11, 19, 9))).toMatchObject({ move: true, paid: 0 });
});

test('a stay is its check-in on the first day, and is remembered on the days it covers', () => {
  const stay: PlanItem = { id: 's', kind: 'stay', stayId: 'h', title: 'Hotel Sitara Grand', place: 'Hotel', lng: 78.37, lat: 17.45, day: '2026-12-19', start: '14:00', minutes: 30,
    nights: 2, until: '2026-12-21', room: 'Deluxe room', guests: 2, paid: 5200 };
  expect(readPlan(JSON.stringify([stay, { ...stay, id: 'bad', until: undefined }]))).toEqual([stay]);
  expect(stayingOn([stay], '2026-12-19')).toEqual([]);                                  // the check-in itself is on the timeline that day
  expect(stayingOn([stay], '2026-12-20')).toEqual([{ stay, leaving: false }]);
  expect(stayingOn([stay], '2026-12-21')).toEqual([{ stay, leaving: true }]);
  expect(stayingOn([stay], '2026-12-22')).toEqual([]);
  expect(terms(stay, new Date(2026, 11, 17, 9))).toMatchObject({ move: false, back: 5200, kept: 0 });
  expect(terms(stay, new Date(2026, 11, 19, 9))).toMatchObject({ move: false, back: 2600, kept: 2600 });    // inside a day: the first night is kept
});

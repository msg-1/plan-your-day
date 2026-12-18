import { expect, test } from 'vitest';
import { eventsAt, leftText, readVenues, within } from './events';

const ids = Array.from({ length: 300 }, (_, i) => 'venue-' + i), day = '2026-12-19';

test('the venue file is read into halls, clubs and parks', () => {
  const { venues } = readVenues({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, shops: [
    ['z', 'Nehru Zoological Park', 'park', 78.45, 17.35, ''], ['h', 'Tagore Auditorium', 'hall', 78.5, 17.4, ''], ['c', 'Klub Trinity', 'club', 78.4, 17.43, ''], ['x', 'A cafe', 'cafe', 78.4, 17.4, ''] ] });
  expect(venues.map(v => [v.id, v.kind])).toEqual([['z', 'park'], ['h', 'hall'], ['c', 'club']]);
});

test('a hall hosts a show on some days only, with a set time, length, price and tickets left; the same every time', () => {
  const all = ids.map(id => eventsAt({ id, kind: 'hall' }, day)), on = all.filter(e => e.length);
  expect(on.length).toBeGreaterThan(90);
  expect(on.length).toBeLessThan(180);
  expect(eventsAt({ id: ids[0], kind: 'hall' }, day)).toEqual(all[0]);
  const events = on.flat();
  expect(new Set(events.map(e => e.type))).toEqual(new Set(['music', 'comedy', 'workshop', 'social']));
  expect(events.every(e => !e.open && /^\d\d:\d\d$/.test(e.start) && e.minutes >= 90 && e.price > 0 && e.left >= 0)).toBe(true);
  expect(events.some(e => e.left === 0)).toBe(true);
  expect(eventsAt({ id: on.length ? ids[all.findIndex(e => e.length)] : '', kind: 'hall' }, '2026-12-20')).not.toEqual(on[0]);     // another day, another programme
});

test('a club has a party on some nights at 9 pm; a park is open every day with hours, not a set time', () => {
  const parties = ids.flatMap(id => eventsAt({ id, kind: 'club' }, day));
  expect(parties.length).toBeGreaterThan(60);
  expect(parties.length).toBeLessThan(180);
  expect(parties.every(e => e.type === 'party' && !e.open && e.start === '21:00')).toBe(true);
  for (const id of ids.slice(0, 40)) {
    const [visit, ...more] = eventsAt({ id, kind: 'park' }, day);
    expect(more).toEqual([]);
    expect(visit.type).toBe('outing');
    expect(visit.open!.from < visit.open!.until).toBe(true);
    expect(eventsAt({ id, kind: 'park' }, '2026-12-25')[0].open).toEqual(visit.open);         // the same hours every day
  }
});

test('a stay has to fall inside the opening hours, and tickets left read plainly', () => {
  const open = { from: '10:00', until: '18:00' };
  expect(within(open, '10:00', 4)).toBe(true);
  expect(within(open, '14:00', 4)).toBe(true);
  expect(within(open, '15:00', 4)).toBe(false);
  expect(within(open, '09:30', 2)).toBe(false);
  expect([leftText(0), leftText(7), leftText(80)]).toEqual(['Sold out', '7 tickets left', 'Tickets available']);
});

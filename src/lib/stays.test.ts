import { expect, test } from 'vitest';
import { checkoutDay, readStays, roomsOf, typeOf } from './stays';
import { offerFor } from './shopping';

test('places to stay are read from the file, and the kind of place is told from its name', () => {
  const { stays } = readStays({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, shops: [
    ['a', 'Hotel Sitara Grand', 'hotel', 78.5, 17.4, ''], ['b', 'OYO 11676 Nakshatra Grand', 'resort', 78.5, 17.4, ''], ['c', 'Leonia Holistic Resort', 'resort', 78.5, 17.5, ''],
    ['d', 'Backpackers Hostel Madhapur', 'hotel', 78.4, 17.44, ''], ['e', 'Lakeview Guest House', 'hotel', 78.4, 17.4, ''], ['f', 'Skyla Serviced Apartments', 'hotel', 78.4, 17.4, ''],
    ['g', 'A bed and breakfast', 'home', 78.4, 17.4, ''], ['x', 'A cafe', 'cafe', 78.4, 17.4, ''] ] });
  expect(stays.map(typeOf)).toEqual(['hotel', 'hotel', 'resort', 'hostel', 'home', 'apartment', 'home']);    // a budget hotel marked "resort" in the source is a hotel
});

test('a place has rooms that suit it, a nightly price, rooms left for the day, and its offer lowers the price', () => {
  const ids = Array.from({ length: 200 }, (_, i) => 'stay-' + i);
  const on = ids.find(id => offerFor({ id, kind: 'stay' }))!, off = ids.find(id => !offerFor({ id, kind: 'stay' }))!;
  const hostel = roomsOf({ id: off, name: 'City Hostel', kind: 'hotel' }, '2026-12-19');
  expect(hostel.map(r => r.name)).toEqual(['Bed in a shared dorm', 'Private room']);
  expect(hostel.every(r => r.now === r.price && r.left >= 0 && r.left <= 5)).toBe(true);
  expect(roomsOf({ id: off, name: 'City Hostel', kind: 'hotel' }, '2026-12-19')).toEqual(hostel);
  const hotel = roomsOf({ id: on, name: 'Hotel Grand', kind: 'hotel' }, '2026-12-19');
  expect(hotel.map(r => r.name)).toEqual(['Standard room', 'Deluxe room', 'Family suite']);
  expect(hotel.every(r => r.now < r.price)).toBe(true);
  expect(ids.flatMap(id => roomsOf({ id, name: 'Hotel', kind: 'hotel' }, '2026-12-19')).some(r => r.left === 0)).toBe(true);
});

test('a stay ends the given number of nights after check-in, across a month or a year end', () => {
  expect(checkoutDay('2026-12-19', 2)).toBe('2026-12-21');
  expect(checkoutDay('2026-12-30', 3)).toBe('2027-01-02');
});

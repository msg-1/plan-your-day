import { expect, test } from 'vitest';
import { activityOf, costOf, readSpots, termsOf } from './activities';

test('the activity file is read into places to do things, and a place says what it is for', () => {
  const { spots } = readSpots({ area: { name: 'Hyderabad', west: 78.25, south: 17.3, east: 78.56, north: 17.56 }, shops: [
    ['a', 'Govardhan Badminton Academy', 'sport', 78.4, 17.4, ''], ['b', 'HIGH VIEW Swimming Pool', 'sport', 78.4, 17.4, ''], ['c', 'HI5 Sports Zone', 'sport', 78.4, 17.4, ''],
    ['d', 'S Fitness', 'gym', 78.4, 17.4, ''], ['e', 'Sri Ellamma Devi Temple', 'worship', 78.4, 17.4, ''], ['f', 'Shamirpet Lake', 'outdoors', 78.4, 17.4, ''], ['x', 'A cafe', 'cafe', 78.4, 17.4, ''] ] });
  expect(spots.map(activityOf)).toEqual(['Badminton', 'Swimming', 'Sports', 'Gym', 'Visit', 'Outdoors']);
});

test('places have opening hours and an hourly cost; temples, parks and lakes are free', () => {
  expect(termsOf({ id: 'a', kind: 'worship' })).toEqual({ open: { from: '06:00', until: '20:30' }, perHour: 0 });
  expect(costOf({ id: 'a', kind: 'outdoors' }, 120)).toBe(0);
  const court = termsOf({ id: 'a', kind: 'sport' });
  expect(court.perHour).toBeGreaterThanOrEqual(300);
  expect(termsOf({ id: 'a', kind: 'sport' })).toEqual(court);
  expect(costOf({ id: 'a', kind: 'sport' }, 90)).toBe(Math.round(court.perHour * 1.5 / 10) * 10);
  expect(costOf({ id: 'a', kind: 'wellness' }, 60)).toBeGreaterThanOrEqual(1200);
});

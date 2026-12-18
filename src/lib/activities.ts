import type { LngLat } from './geo';
import { readPlaceFile, type Area } from './shopping';

export type DoKind = 'sport' | 'gym' | 'yoga' | 'wellness' | 'worship' | 'outdoors';
export type Spot = LngLat & { id: string; name: string; kind: DoKind; brand: string };
export type SpotData = { area: Area; spots: Spot[] };
export const DO_RANGES_KM = [2, 5, 10];
/** What a person can choose to do. Most choices are a kind of place; running, jogging and cycling happen at the same parks and lakes as a walk does. */
export const CHOICES: { id: string; label: string; at: DoKind; as?: string }[] = [{ id: 'sport', label: 'Sports', at: 'sport' }, { id: 'run', label: 'Running and cycling', at: 'outdoors', as: 'Run, jog or cycle' },
  { id: 'gym', label: 'Gym', at: 'gym' }, { id: 'yoga', label: 'Yoga', at: 'yoga' }, { id: 'wellness', label: 'Spa and wellness', at: 'wellness' },
  { id: 'worship', label: 'Temples and worship', at: 'worship' }, { id: 'outdoors', label: 'Parks and lakes', at: 'outdoors' }];
const KINDS: DoKind[] = ['sport', 'gym', 'yoga', 'wellness', 'worship', 'outdoors'];

export function readSpots(json: unknown): SpotData { const { area, places } = readPlaceFile(json, KINDS); return { area, spots: places }; }
let kept: Promise<SpotData> | undefined;
export const loadSpots = () => kept ??= fetch('/data/activities.json').then(r => { if (!r.ok) throw new Error('activities failed: ' + r.status); return r.json(); }).then(readSpots)
  .catch(e => { kept = undefined; throw e; });

const SPORTS: [string, RegExp][] = [['Badminton', /badminton|shuttle/i], ['Cricket', /cricket/i], ['Tennis', /tennis/i], ['Swimming', /swim|pool/i], ['Snooker', /snooker|billiard/i],
  ['Golf', /golf/i], ['Football', /football|futsal|soccer/i], ['Karting', /kart/i], ['Martial arts', /karate|mma|martial|boxing|taekwondo|shaolin/i], ['Skating', /skat/i]];
/** What a place is for, in a word or two: the sport its name gives away, or its kind. */
export function activityOf(s: Pick<Spot, 'name' | 'kind'>): string {
  if (s.kind === 'sport') return SPORTS.find(([, re]) => re.test(s.name))?.[0] ?? 'Sports';
  return { gym: 'Gym', yoga: 'Yoga', wellness: 'Spa and wellness', worship: 'Visit', outdoors: 'Outdoors' }[s.kind];
}

// Everything below is example data, labelled as such on screen: no free source has real opening hours, prices or free slots.
// The places are real. Replace `termsOf` to connect real ones.
function seed(text: string) { let h = 23; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; }
const HOURS: Record<DoKind, [string, string]> = { sport: ['06:00', '22:00'], gym: ['05:30', '22:30'], yoga: ['06:00', '20:00'], wellness: ['10:00', '21:00'], worship: ['06:00', '20:30'], outdoors: ['05:30', '18:30'] };
const RATE: Record<DoKind, [from: number, step: number]> = { sport: [300, 100], gym: [150, 50], yoga: [200, 50], wellness: [1200, 300], worship: [0, 0], outdoors: [0, 0] };
export const STAY_MINUTES = [30, 60, 90, 120];

/** A place's example opening hours and what an hour there costs (nothing for a temple, a park or a lake). */
export function termsOf(s: Pick<Spot, 'id' | 'kind'>) {
  const [from, until] = HOURS[s.kind], [base, step] = RATE[s.kind];
  return { open: { from, until }, perHour: base + (seed(s.id) % 5) * step };
}
export const costOf = (s: Pick<Spot, 'id' | 'kind'>, minutes: number) => Math.round(termsOf(s).perHour * minutes / 60 / 10) * 10;

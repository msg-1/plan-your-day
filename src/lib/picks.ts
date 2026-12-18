import type { Building } from '../map/MapView';

/** A picked building with a number that stays the same while it is picked. */
export type Pick = Building & { no: number };

/** Adds a building once; its number is one more than the highest number in the list. */
export function addPick(list: Pick[], b: Building): Pick[] {
  if (list.some(p => p.id === b.id)) return list;
  return [...list, { ...b, no: Math.max(0, ...list.map(p => p.no)) + 1 }];
}

export const pickLabel = (p: Pick) => p.name ?? `Building ${p.no}`;

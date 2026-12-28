// What each kind of thing does when it gets hot. A new object only needs a line here.
import type { Look, Matter, Stuff } from './parts';

export const MATTER: Partial<Record<Look, Matter>> & { tree: Matter } = {
  wood: { catches: 0.9, lasts: 75, size: 1, slow: 3, kindling: true },
  crate: { catches: 0.9, lasts: 14, size: 1.3, slow: 4, holds: true },
  fuel: { catches: 0.8, lasts: 1.4, size: 1.2, slow: 4, fuels: true }, // and then it goes off
  food: { catches: 99, lasts: 0, size: 0, slow: 1.5, edible: true }, // cooks instead
  bucket: { catches: 99, lasts: 0, size: 0, slow: 3 },
  mop: { catches: 0.9, lasts: 30, size: 0.8, slow: 3 },
  rope: { catches: 0.7, lasts: 9, size: 0.5, slow: 1.5 },
  beam: { catches: 1.1, lasts: 150, size: 1.9, slow: 8 },
  slab: { catches: 99, lasts: 0, size: 0, slow: 9 },
  cart: { catches: 1, lasts: 25, size: 1.5, slow: 5 },
  van: { catches: 1.1, lasts: 12, size: 1.6, slow: 2.5 },
  bike: { catches: 1, lasts: 8, size: 0.8, slow: 1.5 },
  hauler: { catches: 1.3, lasts: 20, size: 2.2, slow: 4 },
  tree: { catches: 0.8, lasts: 24, size: 2.4, slow: 4 },
  trunk: { catches: 0.8, lasts: 60, size: 1.8, slow: 4 },
  person: { catches: 1.5, lasts: 6, size: 0.8, slow: 1.1 },
  goblin: { catches: 0.8, lasts: 7, size: 0.7, slow: 1 },
  brute: { catches: 1.5, lasts: 9, size: 1.5, slow: 2 },
  mimic: { catches: 1, lasts: 8, size: 1.1, slow: 2 },
  guard: { catches: 99, lasts: 0, size: 0, slow: 3, machine: true },
};

export function stuff(look: Look | 'tree'): Stuff | undefined {
  const matter = MATTER[look];
  return matter && { ...matter, heat: 0, burning: false, left: matter.lasts, done: 0, wet: 0, by: null };
}
/** Seconds on the heat until food is good, and until it is ruined. */
export const COOKED = 6,
  BURNT = 22;

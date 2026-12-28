// What each kind of thing does when it gets hot. A new object only needs a line here.
// Without dense, it is the living, who float or sink by their weight.
import type { Look, Matter, Stuff } from './parts';

export const MATTER: Partial<Record<Look, Matter>> & { tree: Matter } = {
  wood: { catches: 0.9, lasts: 75, size: 1, slow: 3, dense: 0.5, kindling: true },
  crate: { catches: 0.9, lasts: 14, size: 1.3, slow: 4, dense: 0.3, holds: true },
  fuel: { catches: 0.8, lasts: 1.4, size: 1.2, slow: 4, dense: 0.9, fuels: true }, // and then it goes off
  food: { catches: 99, lasts: 0, size: 0, slow: 1.5, dense: 0.9, edible: true }, // cooks instead
  bucket: { catches: 99, lasts: 0, size: 0, slow: 3, dense: 0.5 },
  mop: { catches: 0.9, lasts: 30, size: 0.8, slow: 3, dense: 0.6 },
  rope: { catches: 0.7, lasts: 9, size: 0.5, slow: 1.5, dense: 0.8 },
  beam: { catches: 1.1, lasts: 150, size: 1.9, slow: 8, dense: 0.45 },
  slab: { catches: 99, lasts: 0, size: 0, slow: 9, dense: 2.4 },
  cart: { catches: 1, lasts: 25, size: 1.5, slow: 5, dense: 0.55 },
  van: { catches: 1.1, lasts: 12, size: 1.6, slow: 2.5, dense: 0.8 },
  bike: { catches: 1, lasts: 8, size: 0.8, slow: 1.5, dense: 1.3 },
  hauler: { catches: 1.3, lasts: 20, size: 2.2, slow: 4, dense: 0.75 },
  tree: { catches: 0.8, lasts: 24, size: 2.4, slow: 4, dense: 0.55 },
  trunk: { catches: 0.8, lasts: 60, size: 1.8, slow: 4, dense: 0.55 },
  person: { catches: 1.5, lasts: 6, size: 0.8, slow: 1.1 },
  goblin: { catches: 0.8, lasts: 7, size: 0.7, slow: 1 },
  brute: { catches: 1.5, lasts: 9, size: 1.5, slow: 2 },
  mimic: { catches: 1, lasts: 8, size: 1.1, slow: 2 },
  guard: { catches: 99, lasts: 0, size: 0, slow: 3, dense: 2, machine: true },
};

export function stuff(look: Look | 'tree'): Stuff | undefined {
  const matter = MATTER[look];
  return matter && { ...matter, heat: 0, burning: false, left: matter.lasts, done: 0, wet: 0, by: null };
}
/** Seconds on the heat until food is good, and until it is ruined. */
export const COOKED = 6,
  BURNT = 22;

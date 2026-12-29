// What each kind of thing does when it gets hot. A new object only needs a line here.
// Without dense, it is the living, who float or sink by their weight.
import type { Look, Matter, Stuff } from './parts';

export const MATTER: Partial<Record<Look, Matter>> & { tree: Matter } = {
  wood: { sound: 'wood', catches: 0.9, lasts: 75, size: 1, slow: 3, dense: 0.5, kindling: true },
  crate: { sound: 'wood', catches: 0.9, lasts: 14, size: 1.3, slow: 4, dense: 0.3, holds: true },
  fuel: { sound: 'metal', catches: 0.8, lasts: 1.4, size: 1.2, slow: 4, dense: 0.9, fuels: true }, // and then it goes off
  tank: { sound: 'metal', catches: 0.9, lasts: 5, size: 2, slow: 7, dense: 0.8, fuels: true },
  maker: { sound: 'metal', catches: 99, lasts: 0, size: 0, slow: 9, dense: 3 },
  food: { sound: 'cloth', catches: 99, lasts: 0, size: 0, slow: 1.5, dense: 0.9, edible: true }, // cooks instead
  bucket: { sound: 'metal', catches: 99, lasts: 0, size: 0, slow: 3, dense: 0.5 },
  mop: { sound: 'wood', catches: 0.9, lasts: 30, size: 0.8, slow: 3, dense: 0.6 },
  rope: { sound: 'cloth', catches: 0.7, lasts: 9, size: 0.5, slow: 1.5, dense: 0.8 },
  beam: { sound: 'wood', catches: 1.1, lasts: 150, size: 1.9, slow: 8, dense: 0.45 },
  slab: { sound: 'stone', catches: 99, lasts: 0, size: 0, slow: 9, dense: 2.4 },
  drum: { sound: 'metal', catches: 99, lasts: 3, size: 1.6, slow: 5, dense: 0.13 },
  tarp: { sound: 'cloth', catches: 0.9, lasts: 12, size: 0.9, slow: 3, dense: 0.85 },
  lifter: { sound: 'metal', catches: 99, lasts: 0, size: 0, slow: 5, dense: 1.6 },
  lamp: { sound: 'metal', catches: 99, lasts: 0, size: 0, slow: 3, dense: 1.2 },
  siren: { sound: 'metal', catches: 99, lasts: 0, size: 0, slow: 3, dense: 1.6 },
  winch: { sound: 'metal', catches: 99, lasts: 0, size: 0, slow: 4, dense: 2 },
  wheel: { sound: 'cloth', catches: 1.2, lasts: 45, size: 1.3, slow: 6, dense: 0.8 },
  carcass: { sound: 'cloth', catches: 1.5, lasts: 60, size: 1.5, slow: 6, dense: 0.75 },
  hull: { sound: 'metal', catches: 99, lasts: 0, size: 0, slow: 5, dense: 1.6 },
  cart: { sound: 'wood', catches: 1, lasts: 25, size: 1.5, slow: 5, dense: 0.55 },
  van: { sound: 'metal', catches: 1.1, lasts: 12, size: 1.6, slow: 2.5, dense: 0.8 },
  bike: { sound: 'metal', catches: 1, lasts: 8, size: 0.8, slow: 1.5, dense: 1.3 },
  hauler: { sound: 'metal', catches: 1.3, lasts: 20, size: 2.2, slow: 4, dense: 0.75 },
  tree: { sound: 'wood', catches: 0.8, lasts: 24, size: 2.4, slow: 4, dense: 0.55 },
  trunk: { sound: 'wood', catches: 0.8, lasts: 60, size: 1.8, slow: 4, dense: 0.55 },
  person: { sound: 'cloth', catches: 1.5, lasts: 6, size: 0.8, slow: 1.1 },
  goblin: { sound: 'cloth', catches: 0.8, lasts: 7, size: 0.7, slow: 1 },
  brute: { sound: 'cloth', catches: 1.5, lasts: 9, size: 1.5, slow: 2 },
  mimic: { sound: 'wood', catches: 1, lasts: 8, size: 1.1, slow: 2 },
  guard: { sound: 'metal', catches: 99, lasts: 0, size: 0, slow: 3, dense: 2, machine: true },
};

export function stuff(look: Look | 'tree'): Stuff | undefined {
  const matter = MATTER[look];
  return matter && { ...matter, heat: 0, burning: false, left: matter.lasts, done: 0, wet: 0, by: null };
}
/** Seconds on the heat until food is good, and until it is ruined. */
export const COOKED = 6,
  BURNT = 22;

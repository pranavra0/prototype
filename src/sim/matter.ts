// What each kind of thing does when it gets hot, wet or hit. A new object only needs a line here.
// Without dense, it is the living, who float or sink by their weight.
import type { Fluid, Look, Matter, Stuff } from './parts';

const never = { catches: 99, lasts: 0, size: 0 };

export const MATTER: Record<Look, Matter> = {
  timber: {
    sound: 'wood',
    catches: 0.9,
    lasts: 45,
    size: 1.3,
    slow: 3,
    dense: 0.5,
    heft: 110,
    tough: 14,
    splits: true,
  },
  stone: { sound: 'stone', ...never, slow: 9, dense: 2.4, heft: 95, tough: 45, splits: true },
  iron: { sound: 'metal', ...never, slow: 4, dense: 3, heft: 330, tough: 300 },
  crate: { sound: 'wood', catches: 0.9, lasts: 14, size: 1.3, slow: 4, dense: 0.3, holds: true },
  food: { sound: 'cloth', ...never, slow: 1.5, dense: 0.9, edible: true },
  wheel: { sound: 'cloth', catches: 1.2, lasts: 45, size: 1.3, slow: 6, dense: 0.8 },
  tarp: { sound: 'cloth', catches: 0.9, lasts: 12, size: 0.9, slow: 3, dense: 0.85 },
  bucket: { sound: 'metal', ...never, slow: 3, dense: 0.5 },
  drum: { sound: 'metal', ...never, slow: 5, dense: 0.13 },
  bottle: { sound: 'metal', ...never, slow: 4, dense: 0.7 },
  rope: { sound: 'cloth', catches: 0.7, lasts: 9, size: 0.5, slow: 1.5, dense: 0.8 },
  cord: { sound: 'cloth', catches: 0.8, lasts: 7, size: 0.6, slow: 1.5, dense: 0.8 },
  wire: { sound: 'metal', catches: 1.1, lasts: 5, size: 0.3, slow: 2, dense: 2 },
  winch: { sound: 'metal', ...never, slow: 4, dense: 2 },
  lifter: { sound: 'metal', ...never, slow: 5, dense: 1.6 },
  fan: { sound: 'metal', ...never, slow: 5, dense: 1.4 },
  pad: { sound: 'metal', ...never, slow: 5, dense: 2 },
  horn: { sound: 'metal', ...never, slow: 4, dense: 1.4 },
  burner: { sound: 'metal', ...never, slow: 9, dense: 2 },
  hoist: { sound: 'metal', ...never, slow: 9, dense: 3 },
  battery: { sound: 'metal', ...never, slow: 6, dense: 2 },
  switch: { sound: 'metal', ...never, slow: 2, dense: 1.5 },
  person: { sound: 'cloth', catches: 1.5, lasts: 6, size: 0.8, slow: 1.1 },
  guard: { sound: 'metal', ...never, slow: 3, dense: 2, machine: true },
  van: { sound: 'metal', catches: 1.1, lasts: 12, size: 1.6, slow: 2.5, dense: 0.8 },
  hauler: { sound: 'metal', catches: 1.3, lasts: 20, size: 2.2, slow: 4, dense: 0.75 },
  cart: { sound: 'wood', catches: 1, lasts: 25, size: 1.5, slow: 5, dense: 0.55 },
  tree: { sound: 'wood', catches: 0.8, lasts: 24, size: 2.4, slow: 4, dense: 0.55, tough: 7.5 },
  blaze: { sound: 'wood', catches: 0.9, lasts: 26, size: 1.8, slow: 3 },
  trunk: { sound: 'wood', catches: 0.8, lasts: 60, size: 1.8, slow: 4, dense: 0.55 },
  wet: { sound: 'water', ...never, slow: 1 },
};

/** What each does on the floor, and to whatever it gets on. */
interface Flow {
  color: string;
  slick: number; // share of the grip it takes away. Below 0 it holds on instead
  puts: boolean; // it puts fires out
  burns: boolean;
  carries: boolean; // power goes through it
  thick: number; // how slowly it runs
}
export const FLUIDS: Record<Fluid, Flow> = {
  water: { color: '#5fa9d8', slick: 0.62, puts: true, burns: false, carries: true, thick: 1 },
  fuel: { color: '#c9792c', slick: 0.85, puts: false, burns: true, carries: false, thick: 1.4 },
  glue: { color: '#e9e2a0', slick: -1, puts: false, burns: false, carries: false, thick: 5 },
};
/** Spilled fuel, one patch of it. */
export const SPILT: Matter = { sound: 'water', catches: 0.45, lasts: 5, size: 0.75, slow: 0.3 };

export const made = (matter: Matter): Stuff => ({
  ...matter,
  heat: 0,
  burning: false,
  left: matter.lasts,
  wet: 0,
  by: null,
});
export const stuff = (look: Look) => made(MATTER[look]);

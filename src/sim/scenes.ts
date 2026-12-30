// The scenes. They differ only in what is in them; the rules are the same.
import type RAPIER from '@dimforge/rapier3d-compat';
import { seedRng } from '../math';
import type { P2 } from './parts';
import { ASKS, RULES, VALLEY } from './rules';
import { World } from './world';
import { remember } from './grudges';
import { copying } from './jobs';
import { shocks } from './showing';
import {
  wood,
  fuel,
  food,
  crate,
  beam,
  slab,
  bucket,
  cart,
  person,
  van,
  bike,
  hauler,
  rope,
  stranger,
  guard,
  maker,
  thing,
} from './make';
import { stow } from './hands';
import { Water } from './water';
import { Land } from './land';
import { regions } from './regions';
import { type Kept, restore } from './save';
import { ask } from './missions';

export function begin(phys: RAPIER.World, R: typeof RAPIER, seed: number, plain: boolean) {
  seedRng(seed);
  const w = new World(phys, R);
  w.land = new Land(seed, phys, R, plain, w.base);
  w.water = new Water(w);
  remember(w);
  copying(w);
  shocks(w);
  return w;
}

export function you(w: World, p: P2) {
  const e = person(w, 'You', p);
  e.walker!.carry = RULES.maxLoad;
  return e;
}

/** Nothing but flat ground, and a van. */
export function flatland(phys: RAPIER.World, R: typeof RAPIER, seed = 1) {
  const w = begin(phys, R, seed, true);
  w.land.keep({ x: 0, z: 0 }, true);
  w.me = you(w, { x: 0, z: 0 });
  w.van = van(w, { x: 4, z: 3 }, 0.5);
  return w;
}

/** The valley. You are alone on the edge of it, with a van that has seen better days, and what is in the back. */
export function outside(phys: RAPIER.World, R: typeof RAPIER, seed = 1) {
  const w = begin(phys, R, seed, false),
    out = Math.atan2(VALLEY.middle.x, VALLEY.middle.z);
  w.land.keep({ x: 0, z: 0 }, true);
  w.me = you(w, { x: 0, z: 0 });
  w.van = van(w, { x: 4.5, z: 0.5 }, out);
  w.van.van!.fuel = 0.25;
  [wood, wood, wood, food, food, fuel].forEach((make, i) => stow(w.van!, make(w, { x: -3, z: i })));
  rope(w, { x: -1.6, z: 2 });
  thing(w, 'tarp', { x: -2, z: 4 });
  regions(w, 99);
  stranded(w);
  return w;
}

/** Whoever you meet first is out here alone, where you will see them, and wants to be taken to the nearest camp. */
function stranded(w: World) {
  const [camp] = [...w.land.valley!.camps].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)),
    way = Math.atan2(camp.x, camp.z),
    [least, most] = ASKS.start;
  for (let k = 0; k < 24; k++) {
    const a = way + (k % 2 ? 1 : -1) * k * 0.13,
      d = least + ((k * 3) % (most - least)),
      p = { x: Math.sin(a) * d, z: Math.cos(a) * d };
    if (!w.land.firm(p) || !w.land.bare(p)) continue;
    const e = stranger(w, p);
    e.walker!.temper.shy = 0;
    e.agent!.fears = null;
    return ask(w, e, { kind: 'take', look: 'tower', id: null, at: { x: camp.x, z: camp.z }, prize: null });
  }
}

/** The valley as you left it. */
export function again(phys: RAPIER.World, R: typeof RAPIER, kept: Kept) {
  const w = begin(phys, R, kept.head.seed, false);
  restore(w, kept);
  return w;
}
/** Flat ground with a bit of everything on it, to try things out. The guard is far enough off to leave you alone. */
export function yard(phys: RAPIER.World, R: typeof RAPIER, seed = 1) {
  const w = flatland(phys, R, seed);
  bike(w, { x: 9, z: 1 }, 0.5);
  hauler(w, { x: 14, z: 5 }, 0.5);
  cart(w, { x: 9, z: -4 }, 0.5);
  maker(w, { x: -14, z: 6 }, 2);
  for (let i = 0; i < 4; i++) {
    wood(w, { x: -4 - i, z: 4 });
    crate(w, { x: -4 - i, z: 6 });
    stranger(w, { x: -6 + i * 4, z: -9 });
    thing(w, 'wheel', { x: 6 + i * 1.6, z: -8 });
  }
  for (let i = 0; i < 2; i++) {
    food(w, { x: -4 - i, z: 2 });
    fuel(w, { x: -9 - i, z: 8 });
    beam(w, { x: -9, z: -4 - i * 1.5 }, 0);
    slab(w, { x: -9, z: -i * 2.5 }, 0);
    rope(w, { x: -2 - i, z: -4 });
    bucket(w, { x: 2 + i, z: -4 });
    thing(w, 'lifter', { x: 1 + i * 2, z: 7 });
  }
  thing(w, 'winch', { x: -2, z: 7 });
  thing(w, 'lamp', { x: -2, z: 9 });
  thing(w, 'drum', { x: 1, z: 9 });
  thing(w, 'tarp', { x: 4, z: 9 });
  guard(w, { x: 0, z: -48 });
  return w;
}

// Everything that can be put somewhere by name: by a scene, by chance, or by you in the sandbox.
import { rnd } from '../math';
import { join, warmTo } from './bonds';
import { build, PLAN_NAMES } from './build';
import { light } from './fire';
import {
  beam,
  bucket,
  cart,
  drum,
  girder,
  guard,
  hostile,
  type Kind,
  pick,
  slab,
  stranger,
  thing,
  timber,
  toggle,
  vehicle,
} from './make';
import type { Entity, Fluid, P2, Sense } from './parts';
import type { World } from './world';

type Make = (w: World, p: P2) => Entity | void;

const plain = (...kinds: Kind[]) =>
  Object.fromEntries(kinds.map(k => [k, (w: World, p: P2) => thing(w, k, p)])) as Record<string, Make>;
const poured =
  (what: Fluid): Make =>
  (w, p) => {
    for (let i = 0; i < 10; i++) w.pools.add({ x: p.x + rnd(-0.7, 0.7), z: p.z + rnd(-0.7, 0.7) }, what, 0.4);
  };
const minds =
  (sense: Sense): Make =>
  (w, p) =>
    toggle(w, p, sense);

/** Someone who goes along with you from the start. */
export function friend(w: World, p: P2, like: Parameters<typeof stranger>[3] = {}) {
  const e = stranger(w, p, 'ours', like);
  warmTo(w, e, w.me, 0.75);
  join(w, e, w.me);
  return e;
}

export const THINGS: Record<string, Make> = {
  timber: (w, p) => timber(w, p),
  beam: (w, p) => beam(w, p),
  slab: (w, p) => slab(w, p),
  girder: (w, p) => girder(w, p),
  ...plain('crate', 'wheel', 'tarp', 'rope', 'cord', 'wire', 'winch', 'food'),
  'barrel of water': (w, p) => drum(w, p, 'water'),
  'barrel of fuel': (w, p) => drum(w, p, 'fuel'),
  'barrel of glue': (w, p) => drum(w, p, 'glue'),
  'empty barrel': (w, p) => drum(w, p, 'water', 0),
  bucket: (w, p) => bucket(w, p),
  ...plain('bottle'),
};
export const MACHINES: Record<string, Make> = {
  ...plain('fan', 'pad', 'lifter', 'burner', 'horn', 'battery'),
  'hand switch': minds('hand'),
  'weight switch': minds('weight'),
  'noise switch': minds('noise'),
  'heat switch': minds('heat'),
  'wet switch': minds('wet'),
  'near switch': minds('near'),
  cart: (w, p) => cart(w, p),
  van: (w, p) => vehicle(w, 'van', p),
  hauler: (w, p) => vehicle(w, 'hauler', p),
};
export const PEOPLE: Record<string, Make> = {
  friend: (w, p) => friend(w, p),
  stranger: (w, p) => stranger(w, p),
  'tidy one': (w, p) => stranger(w, p, '', { tidy: 1, nosy: 0.2, haste: 0.3 }),
  'curious one': (w, p) => stranger(w, p, '', { nosy: 1, tidy: 0.1 }),
  'greedy one': (w, p) => stranger(w, p, '', { greed: 1 }),
  'timid one': (w, p) => stranger(w, p, '', { brave: 0, haste: 0.8 }),
  'rash one': (w, p) => stranger(w, p, '', { haste: 1, brave: 1, care: 0 }),
  'kind one': (w, p) => stranger(w, p, '', { kind: 1, brave: 0.7 }),
  raider: (w, p) => hostile(w, stranger(w, p, 'theirs')),
  guard: (w, p) => guard(w, p),
};
export const GROUND: Record<string, Make> = {
  ...Object.fromEntries(
    PLAN_NAMES.map(k => [
      k,
      (w: World, p: P2) => w.land.raise(build(k, p, w.land.y(p.x, p.z), rnd(0, 6.28), pick(['timber', 'stone'])).boxes),
    ]),
  ),
  water: poured('water'),
  fuel: poured('fuel'),
  glue: poured('glue'),
  fire: (w, p) => {
    const e = timber(w, p);
    light(w, e);
    return e;
  },
};
export const ALL = { ...THINGS, ...MACHINES, ...PEOPLE, ...GROUND };

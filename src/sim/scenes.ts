// The scenes. They differ only in what is in them; the rules are the same.
import type RAPIER from '@dimforge/rapier3d-compat';
import { seedRng } from '../math';
import type { P2 } from './parts';
import { RULES, VALLEY } from './rules';
import { World } from './world';
import { remember } from './grudges';
import { noticing } from './news';
import { copying } from './jobs';
import { shocks } from './showing';
import { wood, fuel, food, crate, bucket, mop, cart, zone, person, PEOPLE, villager, van, rope, thing } from './make';
import { stow } from './hands';
import { Water } from './water';
import { type Box, Land } from './land';
import { type Wall, Nav } from './nav';
import { regions } from './regions';
import { type Kept, restore } from './save';
import { settle } from './sides';

export function begin(phys: RAPIER.World, R: typeof RAPIER, seed: number, plain: boolean, walls: Box[] = []) {
  seedRng(seed);
  const w = new World(phys, R);
  w.land = new Land(seed, phys, R, plain, walls, w.base);
  w.water = new Water(w);
  remember(w);
  noticing(w);
  copying(w);
  shocks(w);
  return w;
}

export function you(w: World, p: P2) {
  const e = person(w, 'You', p);
  e.walker!.carry = RULES.maxLoad;
  return e;
}

/** The test scenes come with a van. */
function arrive(w: World, me: P2, parked: P2, yaw: number) {
  w.me = you(w, me);
  w.van = van(w, parked, yaw);
}

/** Nothing but a floor, for tests. */
export function flatland(phys: RAPIER.World, R: typeof RAPIER, seed = 1) {
  const w = begin(phys, R, seed, true);
  w.land.keep({ x: 0, z: 0 }, true);
  arrive(w, { x: 0, z: 0 }, { x: 4, z: 3 }, 0.5);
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
  settle(w);
  regions(w, 99);
  return w;
}

/** The valley as you left it. */
export function again(phys: RAPIER.World, R: typeof RAPIER, kept: Kept) {
  const w = begin(phys, R, kept.head.seed, false);
  restore(w, kept);
  return w;
}

const ROOM = { x: 12, z: 7 };

/** Two rooms and two ways between them: one wide, one narrow. */
const WALLS: Wall[] = [
  { x: 0, z: -6.4, w: 0.5, d: 1.2, h: 1.2 },
  { x: 0, z: -1.9, w: 0.5, d: 2.8, h: 1.2 },
  { x: 0, z: 5.5, w: 0.5, d: 3, h: 1.2 },
];

export function room(phys: RAPIER.World, R: typeof RAPIER, seed = 1) {
  const { x: X, z: Z } = ROOM;
  const box = (x: number, z: number, w: number, d: number, h: number): Box => ({
    x,
    y: h / 2 - 0.01,
    z,
    w,
    h,
    d,
    yaw: 0,
    color: '#aeb4ba',
  });
  const outer = [
    box(0, Z + 0.25, X * 2 + 1, 0.5, 3),
    box(0, -Z - 0.25, X * 2 + 1, 0.5, 3),
    box(X + 0.25, 0, 0.5, Z * 2, 3),
    box(-X - 0.25, 0, 0.5, Z * 2, 3),
  ];
  const w = begin(phys, R, seed, true, [...WALLS.map(b => box(b.x, b.z, b.w, b.d, b.h)), ...outer]);
  w.land.keep({ x: 0, z: 0 }, true);
  w.nav = new Nav(X, Z, WALLS);
  w.still = true;
  w.clock = 0.25;

  zone(w, 'Zone A', { x: -8.6, z: 0 }, false);
  zone(w, 'Zone B', { x: 8.6, z: 0 }, true);
  for (const [x, z] of [
    [-9.8, -1.2],
    [-9.7, 0.1],
    [-9.8, 1.3],
    [-8.4, -1.1],
    [-8.5, 0.2],
    [-8.3, 1.4],
  ])
    crate(w, { x, z }).goods = true;
  cart(w, { x: -4.6, z: 0.6 }, Math.PI / 2);
  bucket(w, { x: 0.9, z: 0.1 });
  mop(w, { x: 1.2, z: -2.6 });

  const spots = [
    { x: -5, z: 3 },
    { x: -4, z: -3 },
    { x: -9, z: 4.5 },
    { x: 3, z: -1.5 },
    { x: 6, z: 4 },
  ];
  PEOPLE.forEach((who, i) => villager(w, who, spots[i], { x: 0, z: 2 }));

  wood(w, { x: -11, z: -6 });
  wood(w, { x: -10.2, z: -6.2 });
  wood(w, { x: -11, z: -5.2 });
  fuel(w, { x: 11, z: 6 });
  food(w, { x: 10, z: 6.3 });
  food(w, { x: 9.4, z: 6.2 });
  arrive(w, { x: -2.5, z: 4.5 }, { x: 7.5, z: -4.9 }, Math.PI / 2);
  w.me.walker!.yaw = Math.PI;
  return w;
}

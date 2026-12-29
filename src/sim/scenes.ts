// The scenes. They differ only in what is in them; the rules are the same.
import type RAPIER from '@dimforge/rapier3d-compat';
import { seedRng } from '../math';
import type { P2 } from './parts';
import { RULES } from './rules';
import { World } from './world';
import { remember } from './grudges';
import { copying } from './jobs';
import { shocks } from './showing';
import {
  wood,
  fuel,
  food,
  crate,
  bucket,
  mop,
  cart,
  zone,
  person,
  PEOPLE,
  villager,
  van,
  beam,
  rope,
  slab,
  vehicle,
  stranger,
  guard,
  goblin,
} from './make';
import { join } from './bonds';
import { stretch } from './rivers';
import { Water } from './water';
import { type Box, Land, type Lay } from './land';
import { type Wall, Nav } from './nav';
import { regions } from './regions';
import { type Kept, restore } from './save';

export function begin(
  phys: RAPIER.World,
  R: typeof RAPIER,
  seed: number,
  plain: boolean,
  walls: Box[] = [],
  lay: Lay | null = null,
) {
  seedRng(seed);
  const w = new World(phys, R);
  w.land = new Land(seed, phys, R, plain, walls, w.base, lay);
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

/** The country. You are alone on a hill, with a few logs. */
export function outside(phys: RAPIER.World, R: typeof RAPIER, seed = 1) {
  const w = begin(phys, R, seed, false);
  w.land.keep({ x: 0, z: 0 }, true);
  w.me = you(w, { x: 0, z: 0 });
  wood(w, { x: -2, z: 3 });
  wood(w, { x: -2.6, z: 3.8 });
  wood(w, { x: -1.5, z: 4.2 });
  wood(w, { x: 1.2, z: 3.4 });
  food(w, { x: 0.6, z: 4.4 });
  regions(w, 99);
  return w;
}

/** The country again, but you start by a river, in company, with one of everything to try in it. Not kept. */
export function riverside(phys: RAPIER.World, R: typeof RAPIER, seed = 1) {
  const w = begin(phys, R, seed, false),
    { land } = w,
    { x: ux, z: uz } = land.down;
  // The first deep stretch with an easy bank. on: metres from the edge of the water, along: down the river
  const deep = (u: number) => stretch(land, 0, u);
  let u = 0;
  const spot = (on: number, along: number): P2 => {
    const r = deep(u + along),
      v = r.v - r.half - on;
    return { x: ux * (u + along) + uz * v, z: uz * (u + along) - ux * v };
  };
  const easy = () =>
    [-15, 0, 15].every(a => {
      const p = spot(16, a);
      return deep(u + a).deep > 1.4 && Math.abs(land.shape(p.x, p.z) - land.level(p.x, p.z)) < 5;
    });
  while (!easy() && u < 20_000) u += 10;
  const start = spot(7, 0);
  w.rebase(start);
  land.keep(start, true);
  w.me = you(w, start);
  bucket(w, spot(4, 1.5), 0);
  bucket(w, spot(4, 3), 0);
  mop(w, spot(4, 4.5));
  for (let i = 0; i < 4; i++) beam(w, spot(4 + i * 0.9, -7));
  for (let i = 0; i < 5; i++) rope(w, spot(8 + i * 0.6, -3));
  for (let i = 0; i < 2; i++) slab(w, spot(5 + i * 2.2, -13));
  for (let i = 0; i < 4; i++) crate(w, spot(5 + i, 7));
  for (let i = 0; i < 6; i++) wood(w, spot(9 + (i % 3) * 0.6, 3 + Math.floor(i / 3) * 1.2));
  for (let i = 0; i < 3; i++) food(w, spot(9 + i * 0.6, 6));
  for (let i = 0; i < 2; i++) fuel(w, spot(12 + i, 9));
  cart(w, spot(12, -9));
  (['bike', 'van', 'hauler'] as const).forEach((kind, i) => {
    let on = 15;
    const clear = () =>
      [0, 5, 10].every(a => !land.boxesNear(spot(on, i * 8 - 8 + a), 3.5).length && land.firm(spot(on, i * 8 - 8 + a)));
    while (!clear() && on < 34) on++;
    vehicle(w, kind, spot(on, i * 8 - 8), Math.atan2(ux, uz)).van!.fuel = 1; // with a way out
  });
  const friends = [0.6, 1, 1.3].map((size, i) => stranger(w, spot(9, -1 - i * 1.5), undefined, size));
  for (const e of [...friends, guard(w, spot(11, 1)), goblin(w, spot(11, -2))]) {
    e.agent!.bond.set(w.me.id, 0.8);
    join(w, e, w.me);
  }
  regions(w, 99);
  return w;
}

/** The country as you left it. */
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

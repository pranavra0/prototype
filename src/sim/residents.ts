// What lives at each place, or is left lying there. The same every time, whoever comes and from wherever.
import type { P2 } from './parts';
import type { World } from './world';
import { CHUNK, regionOf } from './land';
import {
  wood,
  fuel,
  food,
  crate,
  bucket,
  cart,
  vehicle,
  rope,
  beam,
  slab,
  stranger,
  guard,
  brute,
  goblin,
  mimic,
} from './make';
import { type Place, placesNear } from './places';

const ROAM = 70; // metres between people out on their own, more or less

/** Everything the seed puts in one region. The random numbers used here are the region's own. */
export function residents(w: World, cx: number, cz: number, poured: boolean) {
  const inside = (p: P2) => regionOf(p.x) === cx && regionOf(p.z) === cz,
    middle = { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK };
  wanderers(w, middle, inside);
  for (const p of placesNear(w.land, middle.x, middle.z, CHUNK)) if (inside(p)) fill(w, p, poured);
}

/** Those who live nowhere in particular. */
function wanderers(w: World, middle: P2, inside: (p: P2) => boolean) {
  for (let i = -1; i <= 1; i++)
    for (let k = -1; k <= 1; k++) {
      const I = Math.floor(middle.x / ROAM) + i,
        K = Math.floor(middle.z / ROAM) + k,
        h = (salt: number) => w.land.hash(I, K, 300 + salt),
        q = { x: (I + 0.2 + h(1) * 0.6) * ROAM, z: (K + 0.2 + h(2) * 0.6) * ROAM };
      if (!inside(q)) continue;
      const start = I === 0 && K === 0; // never quite alone at the beginning
      if ((h(3) > 0.6 && !start) || w.land.surface(q.x, q.z).kind === 2 || w.land.boxesNear(q, 3).length) continue;
      if (h(4) < 0.25 && !start)
        for (let j = 0; j < 2 + Math.floor(h(5) * 3); j++) goblin(w, { x: q.x + j, z: q.z }, q);
      else stranger(w, q);
    }
}

/** What lives there. */
function fill(w: World, p: Place, poured: boolean) {
  const h = (salt: number) => w.land.hash(Math.round(p.x), Math.round(p.z), salt),
    far = Math.min(1, Math.hypot(p.x, p.z) / 900);
  const spot = (d: number, n: number): P2 => {
    const a = h(n) * 6.283;
    return { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d };
  };
  const floats = (q: P2) => vehicle(w, h(39) < 0.45 ? 'van' : h(39) < 0.75 ? 'bike' : 'hauler', q, h(38) * 6);
  const loot = (n: number, d: number, traps: number) => {
    for (let i = 0; i < n; i++) {
      const q = spot(d + h(i + 40), i * 7 + 1);
      if (h(i + 60) < traps) mimic(w, q);
      else crate(w, q);
    }
  };
  if (p.big && p.kind !== 'gate') {
    for (let i = 0; i < 2 + Math.round(far * 3); i++) guard(w, spot(9 + h(i) * 3, i + 80), { x: p.x, z: p.z });
    const a = spot(6.5, 90);
    fuel(w, a);
    loot(3, 7.5, 0.3);
    if (h(36) < 0.5) floats(spot(12, 37));
    for (let i = 0; i < 1 + h(41) * 2; i++) (h(42 + i) < 0.6 ? beam : slab)(w, spot(10, i * 9 + 44)); // fallen off the ruins
    if (h(43) < 0.6) rope(w, spot(6, 45));
    if (far > 0.4) brute(w, spot(20, 95));
  }
  if (p.kind === 'stash') loot(2 + Math.floor(h(3) * 3), 2, 0.3);
  if (p.kind === 'lair') {
    brute(w, { x: p.x, z: p.z });
    fuel(w, spot(2, 5));
    loot(2, 2.8, 0);
  }
  if (p.kind === 'nest') {
    for (let i = 0; i < 2 + Math.round(far * 2); i++) goblin(w, spot(1.5, i + 5), { x: p.x, z: p.z });
    food(w, spot(1, 20));
    wood(w, spot(1.4, 21));
  }
  if (p.kind === 'shelf') {
    const y = p.y + 5.6;
    fuel(w, { x: p.x, z: p.z }, y);
    food(w, { x: p.x + 0.8, z: p.z }, y);
    crate(w, { x: p.x - 1, z: p.z + 0.5 }, y);
  }
  if (p.kind === 'shelter') {
    for (let i = 0; i < 3; i++) wood(w, spot(1.3, i + 9));
    food(w, spot(0.8, 30));
    if (h(36) < 0.6) floats(spot(7, 37));
    rope(w, spot(1.8, 45));
    if (h(41) < 0.5) beam(w, spot(4.5, 46));
    if (h(31) < 0.6) for (let i = 0; i < 2; i++) stranger(w, spot(3.8, 33 + i), { x: p.x, z: p.z + 5 });
  }
  if (p.kind === 'pool') {
    if (!poured) w.water.add(p, 16, null, regionOf(p.x) + ',' + regionOf(p.z));
    bucket(w, { x: p.x + 3, z: p.z }, 0);
    if (h(8) < 0.4) cart(w, spot(5.5, 9));
  }
}

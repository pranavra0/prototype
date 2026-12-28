// What lives at each place, or is left lying there. Happens once, the first time someone comes near.
import type { P2 } from './parts';
import { type World, at, flat } from './world';
import { wood, fuel, food, crate, bucket, cart, van, stranger, guard, brute, goblin, mimic } from './make';
import type { Place } from './places';

const ROAM = 70; // metres between people out on their own, more or less

/** Those who live nowhere in particular. They were there already: you only find out when you come near. */
export function wanderers(w: World) {
  if (w.land.plain) return;
  const p = at(w.me),
    n = Math.ceil(95 / ROAM);
  for (let i = -n; i <= n; i++)
    for (let k = -n; k <= n; k++) {
      const I = Math.floor(p.x / ROAM) + i,
        K = Math.floor(p.z / ROAM) + k,
        id = `w${I},${K}`,
        h = (salt: number) => w.land.hash(I, K, 300 + salt),
        q = { x: (I + 0.2 + h(1) * 0.6) * ROAM, z: (K + 0.2 + h(2) * 0.6) * ROAM };
      if (w.spawned.has(id) || flat(p, q) > 95 || !w.land.chunkAt(q)) continue;
      w.spawned.add(id);
      const start = I === 0 && K === 0; // never quite alone at the beginning
      if ((h(3) > 0.6 && !start) || w.land.surface(q.x, q.z).kind === 2 || w.land.boxesNear(q, 3).length) continue;
      if (h(4) < 0.25 && !start)
        for (let j = 0; j < 2 + Math.floor(h(5) * 3); j++) goblin(w, { x: q.x + j, z: q.z }, q);
      else stranger(w, q);
    }
}

/** What lives there. Happens once, the first time someone comes near. */
export function fill(w: World, p: Place) {
  const h = (salt: number) => w.land.hash(Math.round(p.x), Math.round(p.z), salt),
    far = Math.min(1, Math.hypot(p.x, p.z) / 900);
  const spot = (d: number, n: number): P2 => {
    const a = h(n) * 6.283;
    return { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d };
  };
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
    if (h(36) < 0.5) van(w, spot(12, 37), h(38) * 6);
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
    if (h(36) < 0.6) van(w, spot(7, 37), h(38) * 6);
    if (h(31) < 0.6) for (let i = 0; i < 2; i++) stranger(w, spot(3.8, 33 + i), { x: p.x, z: p.z + 5 });
  }
  if (p.kind === 'pool') {
    w.water.add(p, 16);
    bucket(w, { x: p.x + 3, z: p.z }, 0);
    if (h(8) < 0.4) cart(w, spot(5.5, 9));
  }
}

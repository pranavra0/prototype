// What lives at each place, or is left lying there. Happens once, the first time someone comes near.
import type { P2 } from './parts';
import type { World } from './world';
import { wood, fuel, food, crate, bucket, cart, PEOPLE, villager, guard, brute, goblin, mimic } from './make';
import type { Place } from './places';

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
  if (p.big) {
    for (let i = 0; i < 2 + Math.round(far * 3); i++) guard(w, spot(9 + h(i) * 3, i + 80), { x: p.x, z: p.z });
    const a = spot(6.5, 90);
    fuel(w, a);
    loot(3, 7.5, 0.3);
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
    if (h(31) < 0.6)
      for (let i = 0; i < 2; i++) {
        const who = PEOPLE[(Math.floor(h(32) * 5) + i * 2) % 5];
        if (![...w.entities.values()].some(e => e.name === who.name))
          villager(w, who, spot(3.8, 33 + i), { x: p.x, z: p.z + 5 });
      }
  }
  if (p.kind === 'pool') {
    w.water.add(p, 16);
    bucket(w, { x: p.x + 3, z: p.z }, 0);
    if (h(8) < 0.4) cart(w, spot(5.5, 9));
  }
}

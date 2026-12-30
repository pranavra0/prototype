// Everything a person could want right now, each with a score. The best one wins.
import { beside, goThere, type Mull } from './wishes';
import { inHands } from './hands';
import { ordered } from './obeying';
import type { Wish } from './parts';
import type { Me } from './planning';
import { wade } from './steering';
import { at, flat, speed, type World } from './world';

export function options(w: World, me: Me): Wish[] {
  const m: Mull = {
    w,
    me,
    here: me.body.pos,
    temper: me.walker.temper,
    held: inHands(me) ?? null,
    wishes: [],
  };
  ordered(m);
  ashore(m);
  lookOut(m);
  return m.wishes.sort((a, b) => b.score - a.score);
}

/** Out of deep water by the shortest way, or towards whoever they follow. */
function ashore(m: Mull) {
  const { w, me, here } = m,
    { boss, task } = me.agent,
    { deep } = wade(me);
  if (me.body.sub < 0.5 || w.land.depth(here.x, here.z) <= deep || me.walker.towing) return;
  if (w.land.depth(at(boss).x, at(boss).z) < deep && flat(at(boss), here) < 40) return;
  const run = w.land.current(here.x, here.z);
  if (task?.key === 'ashore' && task.point) return goThere(m, 'ashore', 2.4, task.point);
  for (let r = 4; r <= 44; r += 4)
    for (let k = 0; k < 12; k++) {
      const a = me.id + k * 0.524,
        q = { x: here.x + run.x * r * 0.7 + Math.sin(a) * r, z: here.z + run.z * r * 0.7 + Math.cos(a) * r }; // it takes them along meanwhile
      if (w.land.firm(q)) return goThere(m, 'ashore', 2.4, q);
    }
}

/** Something big and fast is coming this way. Whoever looks where they are going steps aside. */
function lookOut(m: Mull) {
  const { w, me, here, temper } = m;
  if (temper.care < 0.25 || me.ties?.length) return;
  for (const o of w.near(here, 11)) {
    if (o.fire?.on && o.item!.in !== me && flat(at(o), here) < 1.4)
      return goThere(m, 'flee', 3.4, beside(at(o), here, 2.5));
    const b = o.body,
      v = speed(o);
    if (v < 3 || b.mass < 25 || o.walker || o.item?.in) continue;
    const dx = here.x - b.pos.x,
      dz = here.z - b.pos.z,
      on = (dx * b.vel.x + dz * b.vel.z) / v,
      off = (dx * b.vel.z - dz * b.vel.x) / v,
      wide = Math.max(b.half.x, b.half.z) + me.body.half.x + 0.8;
    if (on < 0 || on > v * 1.6 || Math.abs(off) > wide) continue;
    const s = Math.sign(off) || 1;
    return goThere(m, 'flee', 3.4, { x: here.x + (b.vel.z / v) * s * 3, z: here.z - (b.vel.x / v) * s * 3 }, true);
  }
}

// Everything a person could want right now, each with a score. The best one wins.
import { hanging } from './climbing';
import { beside, goThere, type Mull, wish } from './wishes';
import { inHands } from './hands';
import { toss } from './harm';
import { ordered } from './obeying';
import type { Entity, Wish } from './parts';
import { first, known, type Me } from './planning';
import { RULES } from './rules';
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
  onLine(m);
  throwLine(m);
  lookOut(m);
  return m.wishes.sort((a, b) => b.score - a.score);
}

/** Out of deep water by the shortest way, or towards whoever they follow. */
function ashore(m: Mull) {
  const { w, me, here } = m,
    { boss, task } = me.agent,
    { deep } = wade(me);
  if (me.body.sub < 0.5 || w.land.depth(here.x, here.z) <= deep) return;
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

/** A rope that is tied somewhere, with an end to take hold of. */
const loose = (e: Entity) => !!e.rope?.a && !e.rope.b && !e.item!.in;

/** In the water they take the end of a rope if there is one, and hold on to it until they are out. */
function onLine(m: Mull) {
  const { w, me, here, held } = m,
    end = me.body.sub > 0.5 && !held && w.near(here, 5).find(e => loose(e) && !hanging(e));
  if (end) return wish(m, 'line', 6, first(w, me, 'pickup', end));
  if (!held?.rope?.a || me.agent.order || (me.body.sub < 0.1 && needy(m))) return;
  const top = held.rope.line?.[0];
  if (!top) return;
  if (w.land.y(here.x, here.z) > top.y - 0.5) return wish(m, 'line', 3, first(w, me, 'putdown', held));
  goThere(m, 'line', 3, top);
}

/** Whoever swims below them, or called from down there. */
const needy = ({ w, me, here }: Mull) =>
  w
    .near(here, 14)
    .find(
      o =>
        o !== me &&
        o.walker &&
        !o.item?.in &&
        at(o).y < here.y - 0.8 &&
        (o.body.sub > 0.5 || w.t - o.walker.called < RULES.begs),
    );

/** Someone down there cannot get up: they tie a rope where they stand, and throw the end of it. */
function throwLine(m: Mull) {
  const { w, me, here, held } = m;
  if (me.agent.order || me.body.sub > 0.1 || !me.walker.grounded) return;
  const o = needy(m);
  if (!o || w.with('rope').some(r => r !== held && (r.item!.in === o || (loose(r) && flat(at(r), at(o)) < 2.2))))
    return;
  const rope = held?.rope
    ? held
    : known(me)
        .filter(e => e.rope && !e.rope.a && !e.item!.in && flat(at(e), here) < 15)
        .sort((a, b) => flat(at(a), here) - flat(at(b), here))[0];
  if (!rope) return;
  const far = toss(me, rope).far * 0.85,
    d = flat(here, at(o)),
    near = beside(at(o), here, far * 0.9);
  if (rope !== held) wish(m, 'line', 6, first(w, me, 'pickup', rope), true);
  else if (rope.rope!.a) wish(m, 'line', 6, first(w, me, 'throw', rope, beside(here, at(o), Math.min(d, far))));
  else if (d > far && (d > far * 1.6 || w.land.y(near.x, near.z) > w.land.y(here.x, here.z) - 0.3))
    goThere(m, 'line', 3, near, true);
  else wish(m, 'line', 6, first(w, me, 'peg', rope, { x: here.x, z: here.z }));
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

// What cannot wait, and what each makes of it: deep water, something coming at them, fire, whoever is after them, and those who
// are in trouble. How much it matters depends on their temper, and on nothing else.
import { RULES } from './rules';
import type { Mind, Entity } from './parts';
import { at, flat, seat, speed } from './world';
import { fireNear } from './fire';
import { type Me, first, openFloor } from './planning';
import { wade } from './steering';
import { against, likes } from './bonds';
import { canLift } from './hands';
import { reach } from './heat';
import { beside, goThere, hitOut, type Mull, wish, awayFrom } from './wishes';

/** In over their waist, with nobody to follow through it: out, where it is nearest. */
export function ashore(m: Mull) {
  const { w, me, here } = m,
    { boss, task } = me.agent,
    { deep } = wade(me);
  if (me.body.sub < 0.5 || (boss && w.land.depth(here.x, here.z) <= deep)) return;
  if (boss && w.land.depth(at(boss).x, at(boss).z) < deep && flat(at(boss), here) < 40) return; // towards them, then
  const run = w.land.current(here.x, here.z);
  if (task?.key === 'ashore' && task.point) return goThere(m, 'ashore', 2.4, task.point, 'get out of the water');
  for (let r = 4; r <= 44; r += 4)
    for (let k = 0; k < 12; k++) {
      const a = me.id + k * 0.524,
        q = { x: here.x + run.x * r * 0.7 + Math.sin(a) * r, z: here.z + run.z * r * 0.7 + Math.cos(a) * r }; // it takes them along meanwhile
      if (w.land.firm(q)) return goThere(m, 'ashore', 2.4, q, 'get out of the water');
    }
}

/** What a guard is after. Someone who follows you hears you over it. */
export function habits(m: Mull, mind: Mind) {
  const { w, me, here } = m,
    { foe, goal, last } = mind,
    keen = me.agent.boss ? 1.9 : 3;
  if (mind.state === 'hunt' && foe) {
    const down = foe.walker?.state === 'down';
    if (w.t - mind.seenAt > 0.5 || down)
      goThere(m, 'hunt', keen, down ? beside(last, here, 1.6) : last, `after ${foe.name}`, foe, true, foe);
    else hitOut(m, 'hunt', keen, foe, `get ${foe.name}`);
  }
  if (mind.state === 'look' && goal) goThere(m, 'look', me.agent.boss ? 0.6 : 1.2, goal, 'see what that was');
}

/** Something big and fast is coming this way. Whoever looks where they are going steps aside. */
export function lookOut(m: Mull) {
  const { w, me, here, temper } = m;
  if (temper.care < 0.25) return;
  for (const o of w.near(here, 11)) {
    const b = o.body!,
      v = speed(o);
    if (v < 3 || b.mass < 25 || o.walker || o.item?.in) continue;
    const dx = here.x - b.pos.x,
      dz = here.z - b.pos.z,
      on = (dx * b.vel.x + dz * b.vel.z) / v,
      off = (dx * b.vel.z - dz * b.vel.x) / v,
      wide = Math.max(b.half.x, b.half.z) + me.body.half.x + 0.8;
    if (on < 0 || on > v * 1.6 || Math.abs(off) > wide) continue;
    const s = Math.sign(off) || 1;
    goThere(
      m,
      'flee',
      3.4,
      { x: here.x + (b.vel.z / v) * s * 3, z: here.z - (b.vel.x / v) * s * 3 },
      'look out',
      o,
      true,
    );
    return;
  }
}

/** The timid run early, the brave hit back. */
export function danger(m: Mull) {
  const { w, me, here, temper } = m;
  for (const o of w.with('mind')) {
    if (o === me || o.mind.state !== 'hunt' || !against(o, me) || o.walker!.state !== 'up') continue;
    const d = flat(at(o), here),
      calm = temper.brave > 0.5;
    if (!calm && d < 5 + (1 - temper.brave) * 9)
      goThere(m, 'flee', 3.2 - temper.brave * 2, awayFrom(at(o), here, 8), `get away from ${o.name}`, o, true);
    if (calm && d < 12)
      hitOut(m, 'fight' + o.id, 1 + temper.brave * 1.6 - (temper.care > 0.6 ? 0.6 : 0), o, `hit ${o.name}`);
  }
}

export function grudges(m: Mull) {
  const { w, me, here, temper } = m,
    mood = me.walker.mood,
    busy = !!me.agent.order;
  for (const [id, cross] of mood) {
    const o = w.entities.get(id);
    if (!o?.walker) {
      mood.delete(id);
      continue;
    }
    if (
      cross <= (busy ? RULES.serious : 0.4) ||
      seat(o) ||
      (o.walker.state !== 'up' && o !== m.held) ||
      flat(at(o), here) >= 14
    )
      continue;
    if (o === m.held) {
      hitOut(m, 'toss' + id, 9, o, `throw ${o.name}`);
      continue;
    }
    if (o.item?.in) continue;
    if (canLift(me, o) && temper.haste > 0.5 && !m.held)
      // small enough to be thrown
      wish(m, 'toss' + id, cross * (0.5 + temper.haste * 1.3), first(w, me, 'pickup', o), `throw ${o.name}`, o, true);
    const heat = cross * (0.1 + temper.haste + temper.brave * 0.6);
    if (heat > 0.45) hitOut(m, 'get' + id, heat, o, o === w.me ? 'get you back' : `get ${o.name} back`);
  }
}

/** Whether they would lift a finger for that one. */
const minds = (me: Me, o: Entity) =>
  !against(me, o) && (me.walker.mood.get(o.id) ?? 0) < 0.4 && (likes(me, o) > 0.3 || me.walker.temper.kind > 0.4);

/** Someone is on a rope, or lies there. */
export function rescue(m: Mull) {
  const { w, me, here, temper } = m,
    { boss } = me.agent;
  if (me.stuff!.machine) return;
  for (const o of w.near(here, me.agent.sight))
    if (o !== me && o.walker && o.walker.out > 0 && !o.item?.in && minds(me, o))
      wish(m, 'help' + o.id, 0.5 + temper.kind * 1.9, first(w, me, 'help', o), `help ${o.name} up`, o, true);
  for (const e of w.with('rope')) {
    const by = e.item?.last;
    if (flat(at(e), here) > me.agent.sight || (by && (by === me || by === boss))) continue;
    for (const end of [e.rope.a, e.rope.b]) {
      const o = end?.id ? w.entities.get(end.id) : null;
      if (o?.walker && o !== me && minds(me, o))
        wish(m, 'free' + o.id, 0.4 + temper.kind * 1.4, first(w, me, 'untie', e), `untie ${o.name}`, o, true);
    }
  }
}

/** How bad it is that this burns. */
function loss(m: Mull, f: Entity) {
  if (f.walker) return minds(m.me, f) ? 1 + m.temper.kind * 1.6 : 0;
  if (f.piece) return f.piece[0].look === 'tree' ? 0.7 : 1.3;
  return f.van || f.cart ? 1.4 : 0.8;
}

/** The timid run from it, the brave fight it, and nobody stands in it. */
export function fires(m: Mull) {
  const { w, me, here, held, temper } = m,
    A = me.agent,
    told = !!A.order?.target?.stuff?.burning || !!A.order?.piece,
    close = m.fires.filter(f => f !== held && f !== me && flat(at(f), here) < reach(f.stuff!.size) + 0.8);
  if (held?.stuff?.burning && temper.brave < 0.7 && !told)
    wish(m, 'drop it', 3, first(w, me, 'putdown', held, openFloor(w, me)), 'let go of it', held);
  if (close.length) {
    const n = close.length, // away from all of them, not from one into the next
      middle = { x: close.reduce((s, f) => s + at(f).x, 0) / n, z: close.reduce((s, f) => s + at(f).z, 0) / n },
      hot = me.stuff!.heat > Math.min(1.5, me.stuff!.catches) * 0.45;
    if (hot || flat(middle, here) < 1.4)
      goThere(m, 'back off', 2.8 + temper.care, awayFrom(middle, here, 4), 'too hot', 'fire', true);
  }
  for (const f of m.fires) {
    if (f === held || f === me) continue;
    const d = flat(at(f), here),
      bad = loss(m, f),
      scared = (1 - temper.brave) ** 2 * (0.7 + f.stuff!.size * 0.5);
    if (scared > 0.35 && d < 3 + scared * 7 && !told)
      goThere(m, 'flee', 1.2 + scared * 1.7, awayFrom(at(f), here, 7), 'get away from the fire', 'fire', true);
    else if (bad)
      wish(
        m,
        'put out ' + f.id,
        bad * (0.2 + temper.brave * 0.9 + temper.tidy * 0.4),
        first(w, me, 'douse', f),
        f.walker ? `put ${f.name} out` : 'put it out',
        'fire',
        true,
      );
  }
  const l = held?.liquid;
  if (l?.what === 'fuel' && temper.care > 0.3 && fireNear(w, here, 5, held!))
    wish(m, 'not here', 2.4, first(w, me, 'putdown', held!, openFloor(w, me)), 'put it down');
}
/** On the way there, whatever happens, unless something worse does. */
export function errand(m: Mull) {
  const { errand: e } = m.me.agent;
  if (e && m.w.t > e.after && flat(e.to, m.here) > 1.2) goThere(m, 'errand', 1.25, e.to, 'get where they are going');
}

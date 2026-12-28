// How a person decides. A few times a second they look around, list what they could want, and go for the best one.
// They never touch the world except through start() and shove(), the same as the player.
import { shove } from './harm';
import { rnd } from '../math';
import type { Acting, ActionId, Entity, P2, Wish } from './parts';
import { type World, at, flat, speed, local, loadOf } from './world';
import { inHands, nearestHitch } from './hands';
import { go } from './steering';
import { SIGHT, type Me, place, taken } from './planning';
import { options } from './wants';
import { ACTIONS, reachOf, start, interrupt } from './actions';

export function look(w: World, me: Me) {
  const { seen } = me.agent,
    p = me.body.pos;
  for (const [id, s] of seen) if (s.e.dead || (flat(p, s) < SIGHT * 0.8 && flat(at(s.e), s) > 0.5)) seen.delete(id); // looked, and it is not there
  for (const e of w.entities.values())
    if (e !== me && !e.asleep && (e.item || e.cart || e.van || e.wet || e.stuff?.burning)) {
      const q = at(e);
      if (flat(p, q) < SIGHT) seen.set(e.id, { e, x: q.x, z: q.z });
    }
}

function think(w: World, me: Me) {
  const A = me.agent,
    s = me.walker;
  look(w, me);
  for (const [k, t] of A.avoid) if (t < w.t) A.avoid.delete(k);
  const list = options(w, me),
    was = A.task;
  for (const o of list) if (was && o.key === was.key) o.score *= 1.25; // finish what you started, within reason
  list.sort((p, q) => q.score - p.score);
  A.options = list.slice(0, 4);
  const best = list[0] ?? null;
  if (s.acting) {
    if (best && was && best.key !== was.key && best.score > was.score * 1.6 && s.acting.t > 1) interrupt(w, me);
    else return;
  }
  if (!best || !was || was.id !== best.id || was.target !== best.target) {
    s.legs.pathAt = 0;
    s.legs.still = 0;
  }
  A.task = best;
  const t = best?.target;
  if (t && !taken(w, t, me) && !t.zone && !t.bed && !t.wet && !t.walker) t.reserved = { by: me, until: w.t + 1.5 };
}

/** What this person believes is in the way. The careless, and people with their arms full, overlook small things. */
function costs(w: World, me: Me, target: Entity | null) {
  const nav = w.nav!,
    extra = new Float32Array(nav.nx * nav.nz),
    care = me.walker.temper.care * (loadOf(me) > 8 ? 0.35 : 1);
  for (const { e, x: ex, z: ez } of me.agent.seen.values()) {
    if (e === target || e.item?.in || e === inHands(me)) continue;
    if (e.wet) {
      extra[nav.cell(at(e))] += 7 * care * Math.min(1, e.wet.amount * 8);
      continue;
    }
    const hot = e.stuff?.burning,
      r = e.van ? 2.4 : e.cart ? 1.3 : hot ? 1.4 : 0.75,
      c = hot ? 30 : e.bed ? 40 : e.goods ? 9 : 14 * care;
    for (let x = -r; x <= r; x += 0.5)
      for (let z = -r; z <= r; z += 0.5)
        if (x * x + z * z <= r * r + 0.1) {
          const i = nav.cell({ x: ex + x, z: ez + z });
          extra[i] = Math.max(extra[i], c);
        }
  }
  return extra;
}

export function people(w: World, dt: number) {
  for (const e of w.with('agent')) {
    const me = e as Me,
      A = me.agent,
      s = me.walker,
      i = s.want;
    i.x = i.z = i.hurry = 0;
    i.face = null;
    i.jump = i.careful = false;
    cool(me, dt);
    if (s.state !== 'up') {
      A.task = null;
      A.next = w.t + 0.25;
      continue;
    }
    if (me.stuff!.burning) {
      panic(w, me);
      continue;
    }
    if (w.t >= A.next) {
      A.next = w.t + rnd(0.25, 0.4);
      think(w, me);
    }
    if (s.acting) {
      keepAtIt(me, s.acting);
      continue;
    }
    if (A.freeze > w.t && s.gaze) {
      i.face = s.gaze;
      continue;
    }
    if (A.task?.target?.dead) A.next = 0;
    else if (A.task) pursue(w, me, A.task);
  }
}
/** Nobody stays cross for ever. */
function cool(me: Me, dt: number) {
  const { mood } = me.walker;
  for (const [id, cross] of mood)
    if (cross - dt * 0.012 <= 0) mood.delete(id);
    else mood.set(id, cross - dt * 0.012);
}
/** On fire. The careful stop and pat it out. The rest run about, and take it with them. */
function panic(w: World, me: Me) {
  const A = me.agent,
    { want: i, temper } = me.walker;
  A.task = null;
  if (temper.care > 0.5) {
    i.careful = true;
    return;
  }
  if (w.t > A.next) {
    A.next = w.t + rnd(0.3, 0.7);
    const a = Math.atan2(A.dir.x, A.dir.z) + rnd(-1.5, 1.5);
    A.dir = { x: Math.sin(a), z: Math.cos(a) };
  }
  i.x = A.dir.x;
  i.z = A.dir.z;
  i.hurry = 1;
}
/** In the middle of something: look at it, and follow the mop. */
function keepAtIt(me: Me, act: Acting) {
  const i = me.walker.want,
    p = me.body.pos,
    spot = act.point;
  i.face = spot ?? at(act.target);
  if (act.id !== 'absorb' || !spot || flat(p, spot) <= 0.9) return;
  const d = flat(p, spot);
  i.x = (spot.x - p.x) / d;
  i.z = (spot.z - p.z) / d;
}
function pursue(w: World, me: Me, task: Wish) {
  const { id, target, point } = task;
  if (id === 'shove' && target) hitBack(w, me, target);
  else if (id && id !== 'shove' && target) work(w, me, task, id, target);
  else if (point && go(w, me, point, task.run ? 1 : 0, 0.7, () => costs(w, me, null)) && target)
    me.walker.want.face = at(target);
}
function hitBack(w: World, me: Me, target: Entity) {
  const A = me.agent,
    s = me.walker,
    p = me.body.pos,
    q = at(target),
    d = flat(p, q);
  const throwing = s.load.length > 0 && d < 5 && !s.load.at(-1)!.pail;
  if (d >= me.body.half.x + (target.body?.half.x ?? 0) + 0.65 && !throwing) {
    go(w, me, q, 0.8, 0.5, () => costs(w, me, target));
    return;
  }
  s.want.face = q;
  shove(w, me, { x: (q.x - p.x) / (d || 1), z: (q.z - p.z) / (d || 1) });
  const cross = s.mood.get(target.id);
  if (cross !== undefined && w.t - s.hitAt < 0.02) {
    s.mood.set(target.id, cross - 0.6);
    A.even = w.t + 2;
  } // that is that settled, more or less
  A.next = Math.min(A.next, w.t + 0.3);
}
/** Get to where something can be done, and do it. */
function work(w: World, me: Me, task: Wish, id: ActionId, target: Entity) {
  const A = me.agent,
    s = me.walker,
    i = s.want,
    p = me.body.pos,
    { point } = task;
  const giveUp = (secs: number) => A.avoid.set(id + target.id, w.t + secs);
  const there =
    point && target === inHands(me)
      ? flat(p, point) < (id === 'release' ? 0.7 : 1.35)
      : reachOf(me, id, target) < ACTIONS[id].range * 0.92;
  if (there) {
    i.face = point ?? at(target);
    if (speed(me) > 1.4 && !s.towing) return; // slow down first
    const why = start(w, me, id, target, point);
    if (why) giveUp(3);
    if (why || !s.acting) {
      A.task = null;
      A.next = w.t + 0.12;
    } // a beat between one thing and the next
    return;
  }
  // Slow down for wet floor that has been noticed. How much depends on the person.
  const goal = standFor(me, id, target, point),
    mind = s.temper.care * (loadOf(me) > 8 ? 0.6 : 1);
  const wet = w.water.at({ x: p.x + i.x, z: p.z + i.z }) > 0.1 || w.water.at(p) > 0.1;
  const hurry = task.run ? 1 : wet ? s.temper.haste * (1 - mind) : flat(p, goal) > 2.5 ? s.temper.haste : 0;
  if (go(w, me, goal, hurry, 0.35, () => costs(w, me, target))) {
    giveUp(2);
    A.next = Math.min(A.next, w.t + 0.1);
  } // here, and still out of reach
  if (wet) {
    i.x *= 1 - mind * 0.5;
    i.z *= 1 - mind * 0.5;
  }
  if (s.legs.still > 1.6) {
    giveUp(4);
    A.next = 0;
    if (s.towing) start(w, me, 'release', s.towing);
  }
}
/** Where to stand for it: by the handle of a cart, behind a van, otherwise simply there. */
function standFor(me: Me, id: ActionId, target: Entity, point: P2 | null): P2 {
  if (id === 'tow') {
    const h = nearestHitch(me, target);
    return local(target, h.x * 1.35, h.y, h.z * 1.35);
  }
  if (id === 'load' && target.van) return local(target, 0, 0, -2.9);
  return point ?? place(me, target);
}

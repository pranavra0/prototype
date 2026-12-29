// How a person decides. A few times a second they look around, list what they could want, and go for the best one.
// They never touch the world except through start() and shove(), the same as the player.
import { shove } from './harm';
import { rnd } from '../math';
import type { Acting, ActionId, Entity, P2, Wish, With } from './parts';
import { type World, at, flat, footing, speed, local, loadOf, driver, seat } from './world';
import { byRope } from './climbing';
import { hub, hubNear } from './hubs';
import { drop, leave, footloose, inHands, nearestHitch, wriggle } from './hands';
import { RULES } from './rules';
import { trusts, warmTo } from './bonds';
import { grudge } from './grudges';
import { whither } from './chains';
import { campFor, send } from './orders';
import { go, mindEdge } from './steering';
import { march, setDown } from './carrying';
import { delivered } from './loads';
import { after, footsteps } from './footsteps';
import { knot } from './links';
import { type Me, place, taken } from './planning';
import { options } from './wants';
import { habit } from './monsters';
import { setOff, telling } from './showing';
import { driveTo } from './driving';
import { ACTIONS, doors, reachOf, start, interrupt } from './actions';

export function look(w: World, me: Me) {
  const { seen } = me.agent,
    p = me.body.pos;
  for (const [id, s] of seen)
    if (s.e.dead || (flat(p, s) < me.agent.sight * 0.8 && flat(at(s.e), s) > 0.5)) seen.delete(id); // looked, and it is not there
  for (const e of w.entities.values())
    if (e !== me && ((e.item && !e.walker) || e.cart || e.van || e.wet || e.stuff?.burning)) {
      const q = at(e);
      if (flat(p, q) < me.agent.sight) seen.set(e.id, { e, x: q.x, z: q.z });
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
  if (!best || !was || was.key !== best.key || was.id !== best.id || was.target !== best.target) {
    s.legs.pathAt = s.legs.round = s.legs.next = 0; // or they get away from a fire by the way they were going, through it
    s.legs.still = 0;
  }
  A.task = best;
  setOff(w, me, best);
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
  footsteps(w);
  for (const e of w.with('agent')) {
    const me = e as Me,
      A = me.agent,
      s = me.walker,
      i = s.want;
    i.x = i.z = i.hurry = 0;
    i.face = null;
    i.jump = i.careful = false;
    cool(me, dt);
    if (sneaking(me)) i.careful = true;
    if (e.item?.in) {
      upThere(w, me, e.item.in, dt);
      continue;
    }
    if (s.state !== 'up') {
      A.task = null;
      A.next = w.t + 0.25;
      continue;
    }
    if (e.item?.thrown && s.grounded && s.t > 0.3) landed(w, me, e.item.thrown.by);
    if (e.mind && habit(w, me as Me & With<'mind'>, dt)) {
      A.task = null;
      continue;
    }
    if (me.stuff!.burning) {
      if (w.t < A.freeze) continue; // it takes a moment to sink in
      panic(w, me);
      continue;
    }
    if (w.t >= A.next) {
      A.next = w.t + rnd(0.25, 0.4);
      think(w, me);
    }
    if (me.body.sub > 0.95 && s.load.length) drop(w, s.load.at(-1)!); // it is dragging them down
    if (s.acting) {
      keepAtIt(me, s.acting);
      continue;
    }
    if (A.freeze > w.t && s.gaze) {
      telling(w, me);
      if (A.turn && w.t > A.turn.t) {
        const { x, z } = A.turn.to;
        s.gaze = me.body.pos.clone().set(x, w.land.y(x, z) + 6, z); // that is where they wanted to be
        s.gazeUntil = A.freeze;
        A.turn = undefined;
      }
      i.face = s.gaze;
      continue;
    }
    if (A.task?.target?.dead) A.next = 0;
    else if (A.task) pursue(w, me, A.task);
    mindEdge(w, me);
  }
}
/** As careful as whoever they go along with, unless they were sent off or are getting away from something. */
function sneaking(me: Me) {
  const { boss, order, task } = me.agent;
  return (
    !!boss?.walker?.want.careful &&
    flat(at(boss), me.body.pos) < RULES.astray &&
    !(order && (order.job?.why ?? 'sent') === 'sent') &&
    (!task?.run || task.key === 'follow')
  );
}
/** On somebody's head, or riding in the back. Friends put up with it. Others wriggle until they are loose. */
function upThere(w: World, me: Me, by: Entity, dt: number) {
  const A = me.agent,
    s = me.walker;
  A.task = null;
  if (s.out > 0) {
    s.out -= dt;
    s.strength = Math.max(s.strength, 0.35 * s.whole);
    if (s.out <= 0) footloose(me);
    return;
  }
  if (seat(me)) {
    aboard(w, me, by);
    return;
  }
  if (w.t < A.next) return;
  A.next = w.t + rnd(0.5, 1.1);
  if (by.walker && !trusts(me, by)) {
    grudge(w, me, by, 0.25, 'carrying them off');
    wriggle(w, me);
  } else if (by.bed && speed(by) < 1 && !(seat(A.boss) === by)) drop(w, me, local(by, by.body!.half.x + 0.6, 0.6, 0));
}
/** In a seat. Whoever drives goes where they are sent, or after whoever they follow. The rest get out when that one does. */
function aboard(w: World, me: Me, v: Entity) {
  const A = me.agent,
    { boss, order: o } = A,
    drives = driver(v) === me,
    there = o?.target ? at(o.target) : o?.point;
  if (!boss && A.want?.thing === v.id && driver(v) && !drives && !v.stuff!.burning) {
    // They go along with it, and look where it has to go. want: see hauling() in wants.ts
    const { x, z } = A.home,
      by = driver(v)!;
    A.want.by = [...new Set([...(A.want.by ?? []), by.id])];
    me.walker.gaze = me.body.pos.clone().set(x, w.land.y(x, z) + 1, z);
    me.walker.gazeUntil = w.t + 0.5;
    if (speed(v) < 0.4 && delivered(w, A.home, v.look)) leave(w, me);
    return;
  }
  if (v.stuff!.burning || !boss || (o?.tree && flat(o.point, at(v)) < 9)) {
    leave(w, me);
    return;
  }
  if (o && there && o.target !== v) {
    // somewhere to go. If there is something to do there, they get out and do it
    const near = o.target ? 4 + Math.max(o.target.body?.half.x ?? 0, o.target.body?.half.z ?? 0) : 2.5;
    if (!drives || (driveTo(w, me, there, near) && o.target && speed(v) < 1.5)) leave(w, me);
    return;
  }
  if (o || seat(boss) === v) {
    if (drives) Object.assign(v.van!.input, { go: 0, turn: 0, up: false });
    return;
  }
  if (drives) driveTo(w, me, at(boss), 8);
  else if (speed(v) < 1 && !(driver(v)?.agent?.boss === boss)) leave(w, me);
}
/** Down again. They get on with whatever is there, if they are on speaking terms with whoever threw them. */
function landed(w: World, me: Me, by: Entity) {
  const { care, haste } = me.walker.temper,
    p = me.body.pos;
  me.item!.thrown = null;
  if (!trusts(me, by)) {
    grudge(w, me, by, 0.3 + care * 0.5, 'throwing them');
    return;
  }
  if (haste > care) w.emit('pleased', { who: me }); // again!
  warmTo(w, me, by, haste * 0.04 - care * 0.06);
  if (me.agent.boss !== by) return;
  let target: Entity | null = null,
    best = 2.6;
  for (const e of w.with('body')) {
    const d = flat(e.body.pos, p);
    if (e === me || e === by || e.item?.in || e.agent?.boss === by || d >= best) continue;
    best = d;
    target = e;
  }
  const tree = target ? null : (w.land.boxesNear(p, 1.8).find(b => b.tree) ?? null);
  send(w, by, me, { target, tree: tree?.tree ?? null, point: tree ?? { x: p.x, z: p.z } });
}
/** Nobody stays cross for ever. */
function cool(me: Me, dt: number) {
  const { mood } = me.walker;
  for (const [id, cross] of mood)
    if (cross - dt * RULES.forgive <= 0) mood.delete(id);
    else mood.set(id, cross - dt * RULES.forgive);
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
/** Whoever goes after somebody goes to the floor they are on. */
const floorOfGoal = (w: World, me: Me, task: Wish, p: P2): P2 => {
  const { boss } = me.agent;
  return task.key === 'follow' && boss ? { ...p, on: footing(w, boss).on } : p;
};

function pursue(w: World, me: Me, task: Wish) {
  const { id, target, point } = task;
  if (task.carry) return bring(w, me, task.carry, point!);
  if (id === 'shove' && target) hitBack(w, me, target);
  else if (id === 'shove' && point) chop(w, me, point);
  else if (id && id !== 'shove' && target) work(w, me, task, id, target);
  else if (point && byRope(w, me, floorOfGoal(w, me, task, point), to => void go(w, me, to, 0, 0.3))) return;
  else if (point && task.key === 'look' && go(w, me, point, 0.25)) {
    const a = me.walker.yaw + Math.sin(w.t * 1.7) * 1.2; // this way and that
    me.walker.want.face = { x: me.body.pos.x + Math.sin(a), z: me.body.pos.z + Math.cos(a) };
  } else if (
    point &&
    task.key === 'follow' &&
    me.agent.boss &&
    after(w, me, me.agent.boss, point, task.run ? 0.5 : 0)
  ) {
    // in their footsteps
  } else if (point && task.key === 'watch' && go(w, me, point, 0, 0.5)) {
    const c = campFor(w, me),
      p = me.body.pos,
      a = Math.atan2(p.x - c.x, p.z - c.z) + Math.sin(w.t * 0.6) * 0.8;
    me.walker.want.face = { x: p.x + Math.sin(a), z: p.z + Math.cos(a) };
  } else if (
    point &&
    task.key !== 'look' &&
    task.key !== 'watch' &&
    go(w, me, point, task.run ? 1 : 0, task.key === 'stay' ? 0.3 : 0.7, () => costs(w, me, null)) &&
    target
  )
    me.walker.want.face = at(target);
}
/** With the others who have hold of it. Whoever sees that it is there has everyone let go. */
function bring(w: World, me: Me, t: Entity, to: P2) {
  const job = me.agent.order?.job,
    said = whither(me.agent.order),
    theirs = !said && t.grips!.some(e => e.agent?.want?.thing === t.id && flat(e.agent.home, to) < 0.1),
    fire = theirs || (!said && w.camps.some(c => flat(c.p, to) < 0.1)),
    size = t.body!.half.x;
  if (me.walker.towing !== t) return void (me.agent.next = 0);
  if (
    !march(
      w,
      me,
      t,
      to,
      said?.into
        ? said.into.maker || (said.into.van && t.kilos)
          ? 0.9
          : 1 + size + (said.into.body?.half.x ?? 0)
        : theirs
          ? 2.5
          : 3.5 + size,
      said?.lay ?? null,
    )
  )
    return;
  if (!said && !fire) return; // they stay by you with it
  if (job) job.over = t;
  setDown(w, t);
}
function chop(w: World, me: Me, point: P2) {
  const p = me.body.pos,
    d = flat(p, point);
  if (d > me.body.half.x + 0.75) {
    go(w, me, point, me.walker.temper.haste, 0.3, () => costs(w, me, null));
    return;
  }
  me.walker.want.face = point;
  shove(w, me, { x: (point.x - p.x) / (d || 1), z: (point.z - p.z) / (d || 1) });
}
function hitBack(w: World, me: Me, target: Entity) {
  const A = me.agent,
    s = me.walker,
    p = me.body.pos,
    q = at(target),
    d = flat(p, q);
  if (target === inHands(me)) {
    shove(w, me); // over there with you
    return;
  }
  if (target.walker && target.walker.state !== 'up') {
    A.next = 0; // that is enough, what now
    return;
  }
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
      : point && id === 'grab'
        ? flat(p, point) < (target.item ? 1.3 : 0.6) && reachOf(w, me, id, target) < ACTIONS[id].range
        : reachOf(w, me, id, target) < ACTIONS[id].range * 0.92;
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
  const goal = standFor(w, me, id, target, point),
    far = { x: goal.x, z: goal.z, on: goal.on ?? floorOver(w, target) };
  if (id !== 'climb' && id !== 'untie' && byRope(w, me, far, to => void go(w, me, to, 0, 0.3))) return;
  const mind = s.temper.care * (loadOf(me) > 8 ? 0.6 : 1);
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
  if (s.legs.still > 1.6 && !(s.towing && !s.towing.cart)) {
    giveUp(4);
    A.next = 0;
    if (s.towing) start(w, me, 'release', s.towing);
  }
}
const floorOver = (w: World, t: Entity) => {
  const y = at(t).y - (t.body?.half.y ?? 0);
  return y > w.land.y(at(t).x, at(t).z) + 1.6 ? y : undefined;
};

/** Where to stand for it: by the handle of a cart, behind a van, otherwise simply there. */
function standFor(w: World, me: Me, id: ActionId, target: Entity, point: P2 | null): P2 {
  if (id === 'untie') return knot(w, target, me.body.pos)?.at ?? at(target);
  if (id === 'grab' && target.cart) {
    const h = nearestHitch(me, target);
    return local(target, h.x * 1.35, h.y, h.z * 1.35);
  }
  const back = id === 'load' ? target : id === 'pickup' ? target.item?.in : null;
  if (back?.van) return local(back, 0, 0, -back.body!.half.z - 0.8);
  if (id === 'refuel' && target.van) return local(target, 0, 0, -target.body!.half.z - 0.9);
  if (id === 'mount') return hub(target, hubNear(target, me.body.pos, true)?.i ?? 0, 0.9);
  if (id === 'enter') return doors(target).sort((a, b) => flat(a, me.body.pos) - flat(b, me.body.pos))[0];
  if (id === 'grab' && point && flat(me.body.pos, point) < 0.5) return place(me, target); // that is the place: now up to it
  return point ?? place(me, target);
}

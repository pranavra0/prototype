// How a person decides. A few times a second they look around, list what they could want, and go for the best one.
// They never touch the world except through start(), the same as the player.
import { rnd } from '../math';
import { ACTIONS, interrupt, reachOf, start } from './actions';
import { byRope } from './climbing';
import { after, footsteps } from './footsteps';
import { burden, drop, inHands } from './hands';
import { knot } from './links';
import { toss } from './harm';
import { send } from './orders';
import type { ActionId, Entity, P2, Wish } from './parts';
import { type Me, place, taken } from './planning';
import { RULES } from './rules';
import { go, mindEdge } from './steering';
import { options } from './wants';
import { beside } from './wishes';
import { at, flat, footing, speed, weak, type World } from './world';

function look(w: World, me: Me) {
  const { seen, sight } = me.agent,
    p = me.body.pos;
  for (const [id, s] of seen) if (s.e.dead || (flat(p, s) < sight * 0.8 && flat(at(s.e), s) > 0.5)) seen.delete(id); // looked, and it is not there
  for (const e of w.near(p, sight)) if (!e.walker) seen.set(e.id, { e, x: at(e).x, z: at(e).z });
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
  const best = list[0] ?? null;
  if (s.acting) return;
  if (!best || !was || was.key !== best.key || was.id !== best.id || was.target !== best.target) {
    s.legs.round = s.legs.next = 0;
    s.legs.still = 0;
  }
  A.task = best;
  const t = best?.target;
  if (t && !taken(w, t, me) && !t.walker) t.reserved = { by: me, until: w.t + 1.5 };
}

export function people(w: World) {
  footsteps(w);
  for (const me of w.with('agent') as readonly Me[]) {
    const A = me.agent,
      s = me.walker,
      i = s.want;
    i.x = i.z = i.hurry = 0;
    i.face = null;
    i.jump = false;
    i.haul = 0;
    i.careful = sneaking(me);
    if (me.item?.in) {
      A.task = null;
      continue;
    }
    if (s.state !== 'up') {
      A.task = null;
      A.next = w.t + 0.25;
      continue;
    }
    if (me.item?.thrown && s.grounded && s.t > 0.3) landed(w, me, me.item.thrown.by);
    if (w.t >= A.next) {
      A.next = w.t + rnd(0.25, 0.4);
      think(w, me);
    }
    if (me.body.sub > 0.95 && weak(me) && inHands(me) && burden(inHands(me)!) > 5) drop(w, inHands(me)!); // or they never come up
    if (s.acting) {
      s.want.face = s.acting.point ?? at(s.acting.target);
      continue;
    }
    if (A.freeze > w.t && s.gaze) {
      i.face = s.gaze;
      continue;
    }
    if (A.task?.target?.dead) A.next = 0;
    else if (A.task) pursue(w, me, A.task);
    if (s.rides) {
      const { want, rides } = me.agent.boss.walker!;
      if (rides === s.rides)
        Object.assign(i, { x: want.x, z: want.z }); // all together
      else i.jump = !!(i.x || i.z);
    } else mindEdge(w, me);
    if (inHands(me)?.rope?.a && (A.task?.key === 'line' || !s.grounded)) i.haul = 1; // up they go
  }
}

/** As careful as whoever they go along with, unless they were sent off. */
const sneaking = ({ agent: { boss, order }, body }: Me) =>
  boss.walker!.want.careful && flat(at(boss), body.pos) < RULES.astray && !order?.job;

/** Down again. They get on with whatever is there. */
function landed(w: World, me: Me, by: Entity) {
  const p = me.body.pos;
  me.item!.thrown = null;
  w.emit('pleased', { who: me }); // again!
  if (me.agent.boss !== by && me.agent.boss !== by.agent?.boss) return;
  const [target = null] = w
    .near(p, 2.6)
    .filter(e => !e.walker && !e.item?.in)
    .sort((a, b) => flat(at(a), p) - flat(at(b), p));
  if (!inHands(me)) send(w, me.agent.boss, me, { target, point: { x: p.x, z: p.z } });
}

/** Whoever goes after somebody goes to the floor they are on. */
const floorOfGoal = (w: World, me: Me, task: Wish, p: P2): P2 =>
  task.key === 'follow' ? { ...p, on: footing(w, me.agent.boss).on } : p;

function pursue(w: World, me: Me, task: Wish) {
  const { id, target, point } = task;
  if (id && target) return work(w, me, task, id, target);
  if (!point || byRope(w, me, floorOfGoal(w, me, task, point), to => void go(w, me, to, 0, 0.3))) return;
  if (task.key === 'follow' && after(w, me, me.agent.boss, point, task.run ? 0.5 : 0)) return; // in their footsteps
  if (go(w, me, point, task.run ? 1 : 0, task.key === 'stay' ? 0.3 : 0.7) && target) me.walker.want.face = at(target);
}

/** Get to where something can be done, and do it. */
function work(w: World, me: Me, task: Wish, id: ActionId, target: Entity) {
  const A = me.agent,
    s = me.walker,
    p = me.body.pos,
    { point } = task,
    giveUp = (secs: number) => A.avoid.set(id + target.id, w.t + secs),
    held = inHands(me),
    far = id === 'throw' ? toss(me, target).far * 0.9 : point?.lay ? target.body.half.x + 1.5 : 1.35,
    there = point && target === held ? flat(p, point) < far : reachOf(w, me, id, target) < ACTIONS[id].range * 0.92;
  if (there) {
    s.want.face = point ?? at(target);
    if (speed(me) > 1.4) return; // slow down first
    const why = start(w, me, id, target, point);
    if (why) giveUp(3);
    if (why || ACTIONS[id].dur < 0.5) {
      A.task = null;
      A.next = w.t + 0.12;
    } // a beat between one thing and the next
    return;
  }
  const goal =
      (id === 'untie' && target.rope && knot(w, target, p)?.at) ||
      (id === 'throw' && beside(point!, p, far * 0.9)) ||
      point ||
      place(me, target),
    y = at(target).y - target.body.half.y,
    on = y > w.land.y(at(target).x, at(target).z) + 1.6 ? y : undefined;
  if (id !== 'climb' && id !== 'untie' && byRope(w, me, { ...goal, on }, to => void go(w, me, to, 0, 0.3))) return;
  if (go(w, me, { x: goal.x, z: goal.z, on }, task.run ? 1 : flat(p, goal) > 2.5 ? s.temper.haste : 0, 0.35)) {
    giveUp(2);
    A.next = Math.min(A.next, w.t + 0.1);
  } // here, and still out of reach
  if (s.legs.still > 1.6) {
    giveUp(4);
    A.next = 0;
    interrupt(w, me);
  }
}

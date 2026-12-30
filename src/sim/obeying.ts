// Doing what you were told: which task it is, and what comes after it.
import type { Entity, Order } from './parts';
import { at, flat, seat, driver, riders, speed } from './world';
import { first, openFloor } from './planning';
import { crew, likes } from './bonds';
import { canLift } from './hands';
import { boards, foe as enemy, helped, kept, onward, shared } from './chains';
import { dipped, space, useOn } from './actions';
import { bold, campOf, claim, close, on, stands } from './jobs';
import { beside, goThere, hitOut, type Mull, wish, awayFrom } from './wishes';
import { baffled, fetch, feed, cook, gather, haul, knockDown, watch, stay } from './tasks';

/** What there is to do for whoever they go along with, or else keeping up with them. */
export function ordered(m: Mull) {
  const { w, me, here, temper, held } = m,
    A = me.agent,
    { boss } = A;
  if (!boss) return;
  const had = A.order?.job;
  if (had && had.why !== 'sent' && !stands(w, boss, had)) A.order = null;
  if ((!A.order || A.order.job?.why === 'habit') && !me.walker.acting && !seat(me)) {
    const job = claim(w, me);
    if (job) {
      const { target, tree, point } = job;
      A.order = { target, tree, point, since: w.t, stuck: 0, had: false, job };
      if (job.why !== 'habit') A.freeze = Math.max(A.freeze, w.t + 0.1 + (1 - temper.obey) * 0.6);
    }
  }
  const o = A.order;
  if (o) {
    const keen = temper.obey * 1.2 + likes(me, boss) * 0.4,
      why = o.job?.why ?? 'sent',
      value =
        why === 'sent'
          ? 1.1 + keen
          : why === 'copy'
            ? 0.9 + keen * 0.7
            : /feed|cook/.test(o.job?.what ?? '')
              ? 1.2
              : 0.8,
      before = m.wishes.length,
      now = () =>
        o.put
          ? putTo(m, o, value)
          : o.job?.what === 'gather'
            ? gather(m, o.job, value)
            : o.job?.what === 'watch'
              ? watch(m, o, value)
              : o.job?.what === 'cook'
                ? cook(m, o, value)
                : o.target
                  ? doTo(m, o, o.target, value)
                  : o.tree
                    ? knockDown(m, o, o.tree, value)
                    : stay(m, o, value);
    const behind = !!o.job && shared(o.job) && o.at !== o.job.at; // the others are on to something else
    if (behind) o.at = undefined;
    let next = o.job?.steps && o.at === undefined ? onward(w, me, o) : 'go',
      done = next === 'over' || (next === 'go' && now());
    if (m.wishes.length > before) o.stuck = 0;
    else if (!done && next === 'go' && (o.stuck += 0.33) > 5) baffled(w, me);
    // This step is done, or cannot be: on to the next
    for (let i = 0; (done || o.stuck > 5) && next === 'go' && o.job?.steps && i < 4; i++) {
      if (!done) {
        if (on(w, boss, o.job).length > 1) break; // not for me, but the others may know how
        w.emit('failed', { by: boss, step: o.job.steps[o.at!], why: 'no way' });
      }
      next = onward(w, me, o);
      if (next === 'go') done = now();
    }
    const by = next === 'wait' && helped(w, me, o);
    if (by) return goThere(m, 'order', value, beside(at(by), here, 1.7), `go along with ${by.name}`, by);
    if (next === 'wait')
      return goThere(m, 'order', value, beside(o.job!.steps![0].point, here, 2), 'wait for more', held);
    if (done || o.stuck > 5) {
      A.order = null;
      if (o.job && done && why !== 'copy') {
        if (!on(w, boss, o.job).length) close(boss, o.job);
      } else o.job?.no.add(me.id); // somebody else may know how
      m.wishes.length = before;
    } else return;
  }
  if (held && held === me.walker.towing && !held.cart)
    wish(m, 'let go', 1.8, first(w, me, 'release', held), `let go of the ${held.name}`); // the others have
  const p = at(boss),
    d = flat(p, here),
    foe = boss.jobs?.find(j => j.what === 'fight')?.target,
    settled = !!campOf(w, boss),
    room = settled ? 11 : 3.5; // round a fire they do as they please
  const ride = seat(boss);
  // Whoever was told to get in goes first
  const sent = ride ? crew(w, boss).filter(e => e.agent.order?.target === ride && !seat(e)).length : 0;
  if (ride && riders(ride).filter(r => !r).length > sent && speed(ride) < 2 && d < 14)
    wish(m, 'ride', 1.3 + temper.obey * 0.5, first(w, me, 'enter', ride), 'go along', ride, true);
  if (
    foe &&
    foe !== me &&
    !bold(me) &&
    stands(
      w,
      boss,
      boss.jobs!.find(j => j.what === 'fight')!,
    )
  ) {
    if (flat(at(foe), here) < 5) goThere(m, 'hang back', 1.7, awayFrom(at(foe), here, 3), 'hang back');
    if (d < 12) return;
  }
  if (d < room) return;
  const a = me.id * 2.4,
    r = 1.1 + me.body.half.x * 1.8 + (me.id % 3) * 0.6; // the big ones further out
  goThere(
    m,
    'follow',
    1 + temper.obey * 0.5, // not beside them, if there is nothing there to stand on
    boss.walker!.grounded && w.land.y(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r) < p.y - 2
      ? { x: p.x, z: p.z }
      : { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r },
    'keep up',
    null,
    d > 6.5 || (boss.walker!.want.hurry > 0 && !!(boss.walker!.want.x || boss.walker!.want.z)),
  );
}

/** What they have goes there. What comes of it is up to the two things. True once that is done. */
function putTo(m: Mull, o: Order, value: number): boolean {
  const { w, me, here, held } = m,
    { target: t, point } = o;
  if (!held || t?.dead) return true;
  if (held === me.walker.towing) {
    wish(m, 'order', value, first(w, me, 'release', held), 'here will do');
    return false;
  }
  if (t && enemy(me, t)) {
    if (t.walker!.state !== 'up') return true;
    hitOut(m, 'order', value, t, `throw it at ${t.name}`);
    return false;
  }
  const id = t && useOn(w, me, held, t);
  if (id) {
    o.had = true;
    const n = m.wishes.length;
    wish(m, 'order', value, first(w, me, id, t), `${id === 'give' ? 'give it to' : 'put it to'} the ${t.name}`, t);
    if (m.wishes.length === n) goThere(m, 'order', value, beside(at(t), here, 2.4), 'wait my turn', t, false, t);
    return false;
  }
  if (o.had && kept(held)) return true; // used, and still in hand
  if (!t && held.pail && w.land.depth(point.x, point.z) > 0.3) {
    // dip it in
    if (space(held) < held.liquid!.capacity * 0.4) return true;
    if (dipped(w, me, held)) wish(m, 'order', value, first(w, me, 'scoop', held), 'fill it');
    else goThere(m, 'order', value, point, 'fill it');
    return false;
  }
  const near = t ? beside(at(t), here, 0.7 + (t.body?.half.x ?? 0)) : point;
  wish(
    m,
    'order',
    value,
    first(w, me, 'putdown', held, !t && flat(here, near) < 4.5 ? openFloor(w, me, near, 0.5) : near),
    'put it there',
    held,
  );
  return false;
}

/** The target decides the job. True once there is nothing left to do. */
function doTo(m: Mull, o: Order, t: Entity, value: number): boolean {
  const { w, me, here, held, temper } = m,
    boss = me.agent.boss!,
    run = temper.haste > 0.6;
  if (t.dead) return true;
  if (t.stuff?.burning && !(t.stuff.kindling && t.item)) {
    o.had = true;
    wish(m, 'order', value, first(w, me, 'douse', t), 'put it out', t, true);
    return false;
  }
  if (t.stuff?.burning && !t.item?.in) return feed(m, o, t, value);
  if (t.walker) {
    if (held?.item && !held.walker && t.agent) {
      o.had = true;
      wish(m, 'order', value, first(w, me, 'give', t), `give it to ${t.name}`, t);
      return false;
    }
    if (o.had || t.walker.out > 0 || t.item?.in) return true;
    if (t.walker.state === 'up') hitOut(m, 'order', value, t, `hit ${t.name}`);
    else stay(m, { ...o, point: beside(at(t), here, 2) }, value);
    return false;
  }
  if (held?.rope && !(t.item && canLift(me, t))) {
    // a rope in hand and something to tie it to
    if (held.rope.a?.id === t.id) return true;
    o.had = true;
    wish(m, 'order', value, first(w, me, 'tie', t), `tie it to the ${t.name}`, t);
    return false;
  }
  if (t.cart || (t.item && !canLift(me, t))) return haul(m, o, t, value);
  if (t.bed && held?.item) {
    o.had = true;
    wish(m, 'order', value, first(w, me, 'load', t), 'load it up', t);
    return false;
  }
  if (t.van) {
    // Get in. Once someone is at the wheel, or you have hold of it, it wants pulling
    const by = driver(t);
    if (t.grips?.includes(boss) || (by && !boards(t) && seat(boss) !== t) || me.body.half.x > 0.6)
      return haul(m, o, t, value);
    if (riders(t).includes(null)) {
      wish(m, 'order', value, first(w, me, 'enter', t), `get in the ${t.name}`, t);
      return false;
    }
  }
  if (t.bed || !t.item) return o.had || stay(m, { ...o, point: beside(at(t), here, 3) }, value);
  return fetch(m, o, t, value, run);
}

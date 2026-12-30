// Doing what you were told: which task it is, and what comes after it.
import type { Entity, Order } from './parts';
import { at, flat } from './world';
import { first, openFloor } from './planning';
import { canLift } from './hands';
import { helped, onward, shared, takes } from './chains';
import { useOn } from './actions';
import { claim, close, on, stands } from './jobs';
import { beside, goThere, type Mull, wish } from './wishes';
import { baffled, fetch, haul, stay } from './tasks';

/** What there is to do for whoever they go along with, or else keeping up with them. */
export function ordered(m: Mull) {
  const { w, me, here, temper, held } = m,
    A = me.agent,
    { boss } = A;
  // With the end of a rope round them they go along with whoever has the other
  const lead = w.with('rope').find(r => r.rope.a?.id === me.id && r.item!.in && r.item!.in !== me)?.item!.in;
  if (lead) return goThere(m, 'led', 3, beside(at(lead), here, 1.3), false, lead);
  const had = A.order?.job;
  if (had && had.why !== 'sent' && !stands(w, boss, had)) A.order = null;
  if (!A.order && !me.walker.acting) {
    const job = claim(w, me);
    if (job) {
      const { target, point } = job;
      A.order = { target, point, since: w.t, stuck: 0, had: false, job };
      A.freeze = Math.max(A.freeze, w.t + 0.1 + (1 - temper.obey) * 0.6);
    }
  }
  const o = A.order;
  if (o) {
    const keen = temper.obey * 1.2 + 0.4,
      why = o.job?.why ?? 'sent',
      value = why === 'sent' ? 1.1 + keen : 0.9 + keen * 0.7,
      before = m.wishes.length,
      now = () => (o.put ? putTo(m, o, value) : o.target ? doTo(m, o, o.target, value) : stay(m, o, value));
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
    if (by) return goThere(m, 'order', value, beside(at(by), here, 1.7), false, by);
    if (next === 'wait') return goThere(m, 'order', value, beside(o.job!.steps![0].point, here, 2));
    if (done || o.stuck > 5) {
      A.order = null;
      if (o.job && done && why !== 'copy') {
        if (!on(w, boss, o.job).length) close(boss, o.job);
      } else o.job?.no.add(me.id); // somebody else may know how
      m.wishes.length = before;
    } else return;
  }
  if (held && held === me.walker.towing) wish(m, 'let go', 1.8, first(w, me, 'release', held)); // the others have
  const p = at(boss),
    d = flat(p, here),
    room = 4.5 + (1 - temper.obey) * 3;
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
    d > 6.5 || (boss.walker!.want.hurry > 0 && !!(boss.walker!.want.x || boss.walker!.want.z)),
  );
}

/** What they have goes there. What comes of it is up to the two things. True once that is done. */
function putTo(m: Mull, o: Order, value: number): boolean {
  const { w, me, here, held } = m,
    { target: t, point } = o;
  if (!held || t?.dead) return true;
  if (held === me.walker.towing) {
    wish(m, 'order', value, first(w, me, 'release', held));
    return false;
  }
  if (o.id && o.id !== 'bind') {
    // not to anything, but with it
    o.had = true;
    wish(m, 'order', value, first(w, me, o.id, held, t ? at(t) : point));
    return false;
  }
  const id = t && (o.id ?? useOn(w, me, held, t));
  if (id) {
    o.had = true;
    const n = m.wishes.length;
    wish(
      m,
      'order',
      value,
      first(w, me, id, t, id === 'set' && t === o.target && o.point.on !== undefined ? o.point : null),
    );
    if (m.wishes.length === n) goThere(m, 'order', value, beside(at(t), here, 2.4), false, t);
    return false;
  }
  if (o.had && held.rope) return true; // used, and still in hand
  const near = t ? beside(at(t), here, 0.7 + (t.body?.half.x ?? 0)) : point;
  wish(
    m,
    'order',
    value,
    first(w, me, 'putdown', held, !t && flat(here, near) < 4.5 ? openFloor(w, me, near, 0.5) : near),
  );
  return false;
}

/** The target decides the job. True once there is nothing left to do. */
function doTo(m: Mull, o: Order, t: Entity, value: number): boolean {
  const { w, me, here, held, temper } = m;
  if (o.id) {
    const step = first(w, me, o.id, t);
    wish(m, 'order', value, step);
    return !step;
  }
  if (held?.rope && useOn(w, me, held, t) && !canLift(me, t)) {
    // a rope in hand and something to tie it to
    o.had = true;
    wish(m, 'order', value, first(w, me, 'tie', t));
    return false;
  }
  if (!takes(t) || (t.walker && !canLift(me, t))) return stay(m, { ...o, point: beside(at(t), here, 1.5) }, value);
  return t.ties?.length || !canLift(me, t) ? haul(m, o, t, value) : fetch(m, o, t, value, temper.haste > 0.6);
}

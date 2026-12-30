// This, then that. An order can go on: go there, take that, put it here, get in, drive off. Every step is what they would do if
// that were all they were told, with whatever they have in their hands by then. Those sent do it together: one has it, the rest go
// along or lend a hand. Closed to a ring each goes round by themselves until they are called, with another of the same. A step
// that cannot be done is skipped. What comes of putting one thing to another is up to the two of them, as it is for you: see
// useOn() in actions.ts.
import { against } from './bonds';
import { mouth } from './maker';
import { intake } from './fuelling';
import { canLift, inHands } from './hands';
import { on } from './jobs';
import { known, type Me, taken } from './planning';
import { useOn } from './actions';
import type { Aim, Entity, Job, Order, P2, Rest, Step } from './parts';
import { RULES } from './rules';
import { at, cargo, driver, flat, riders, type World } from './world';

/** Whether it is something to take, rather than somewhere to put it. */
export const takes = (t: Entity | null) => !!t?.item && !t.walker && !t.bed && !t.stuff?.burning;

/** What stays in their hands when they have used it. */
export const kept = (t: Entity | null) => !!(t?.pail || t?.rope);

/** A fire to sit by. */
const alight = (t: Entity | null) => !!t?.stuff?.burning && !!t.stuff.kindling && !t.walker && !t.item?.in;

export const same = (a: Aim, b: Aim) =>
  a.tree || b.tree ? a.tree === b.tree : a.target || b.target ? a.target === b.target : flat(a.point, b.point) < 1.5;

/** Whether it is to get into. Not while somebody has hold of it, or drives it somewhere: then it wants a hand. */
export const boards = (v: Entity) =>
  !!v.van && !v.grips?.length && riders(v).includes(null) && (!driver(v) || driver(v)!.agent?.order?.target === v);

/** What they have and what they sit in once they have done all that. held: what they begin with. */
export function after(w: World, steps: Step[], held: Entity | null = null) {
  let ride: Entity | null = null;
  for (const s of steps) {
    const t = s.target;
    if (s.kind) held = t;
    else if (s.tree) held = null;
    else if (s.put && !(kept(held) && (t || w.land.depth(s.point.x, s.point.z) > 0.3))) held = null;
    if (t || s.tree) ride = !s.put && t && boards(t) ? t : null;
  }
  return { held, ride };
}

/** What pointing at that means for someone with that in hand. */
export function stepOf(w: World, aim: Aim, held: Entity | null = null, lay?: Rest | null): Step {
  const t = aim.target;
  if (aim.tree) return { ...aim };
  if (takes(t) && !(kept(held) && useOn(w, w.me, held!, t!)))
    return { ...aim, kind: t!.item!.kind, out: t!.item!.in?.bed ? t!.item!.in : undefined };
  return held && !(t && foe(w.me, t) && !canLift(w.me, held)) ? { ...aim, put: true, lay } : { ...aim };
}

export type Link = 'more' | 'ring' | 'stay';
/** What saying that next would make of it: one more step, or round again. That fire, and that fire again: live there. */
export function link(steps: Step[], aim: Aim): Link | null {
  const last = steps.at(-1);
  if (last && same(last, aim)) return steps.length === 1 && alight(aim.target) ? 'stay' : null;
  return steps.length > 1 && same(steps[0], aim) ? 'ring' : 'more';
}

/** The step after the one they are at. */
const following = ({ steps, ring }: Job, i: number): Step | null =>
  steps?.[i + 1] ?? (ring && i + 1 === steps?.length ? steps[0] : null);

/** Whether there is something to do after this. */
export const more = (o: Order) => !!o.job && o.at !== undefined && !!following(o.job, o.at);

/** Where what they have hold of goes, if they were told. */
export function whither(o: Order | null): { point: P2; into: Entity | null; lay: Rest | null } | null {
  const s = o?.job?.why === 'sent' && !o.put ? following(o.job, o.at ?? 0) : null;
  if (!s?.put) return null;
  const { target: t } = s,
    held = o!.target;
  return {
    point: t?.maker ? mouth(t) : t?.van && held?.kilos && !t.dead ? intake(t) : t && !t.dead ? at(t) : s.point,
    into: t,
    lay: s.lay ?? null,
  };
}

/** How near something heavy has to come to that. */
export const reach = (into: Entity, t: Entity) =>
  into.maker || (into.van && t.kilos) ? 0.9 : 1 + t.body!.half.x + (into.body?.half.x ?? 0);

/** Another of the same, unless it is where they are putting them. The nearest to them, or for something heavy the one they all think of. */
function another(w: World, me: Me, job: Job, s: Step): Entity | null {
  const there = job.steps!.filter(q => q.put && !q.target),
    ok = (e: Entity | null) =>
      !!e &&
      !e.dead &&
      takes(e) &&
      e.item!.kind === s.kind &&
      (!e.item!.in || e.item!.in === me || e.item!.in === s.out) &&
      !(canLift(me, e) && taken(w, e, me)) &&
      job.over !== e &&
      (e.item!.in || !there.some(q => flat(q.point, at(e)) < RULES.pile));
  if (ok(s.target)) return s.target;
  const from = (e: Entity) => flat(at(e), canLift(me, e) ? me.body.pos : s.point);
  return (
    (s.out ? cargo(s.out) : known(me))
      .filter((e): e is Entity => ok(e) && (!!s.out || flat(at(e!), s.point) < RULES.astray))
      .sort((a, b) => from(a) - from(b))[0] ?? null
  );
}

/** Turns them to a step, if it can be done. */
function begin(w: World, me: Me, o: Order, i: number): boolean {
  const job = o.job!,
    s = job.steps![i],
    held = inHands(me);
  let t = s.target;
  if (s.kind) {
    t = held?.item?.kind === s.kind ? held : shared(job) ? s.target : another(w, me, job, s);
    if (!t) return false;
  } else if (t?.dead || t === me) return false;
  else if (s.put) {
    if (!held || (t?.maker && !t.maker.holds)) return false;
    if (t?.walker && (t.walker.state !== 'up' || t.item?.in)) return false;
  } else if (s.tree && !w.land.boxesNear(s.point, 1).some(b => b.tree === s.tree)) return false;
  Object.assign(o, { at: i, put: !!s.put, target: t, tree: s.tree, point: s.point, had: false, stuck: 0 });
  o.since = w.t;
  o.far = undefined;
  return true;
}

/** Whether they take it one step at a time, all together. */
export const shared = (job: Job) =>
  job.why === 'sent' && !job.ring && !!job.steps && (job.steps.length > 1 || !!job.steps[0].kind);

/** It could not be done, and whoever asked can see it. What there was to put there is no news: that failed before. */
function skip(w: World, job: Job, s: Step) {
  if (s.put && !s.target?.dead) return;
  const by = w.entities.get(job.by!);
  if (by)
    w.emit('failed', { by, step: s, why: s.target?.dead ? 'gone' : s.target?.item?.in?.walker ? 'taken' : 'no way' });
}

/** Who does that step, if it is not for all of them. Nobody: it cannot be done. */
function lead(w: World, job: Job, s: Step, i: number): Entity | 'all' | null {
  const who = on(w, w.entities.get(job.by!)!, job).filter(e => e.walker!.state === 'up' && !job.no.has(e.id));
  if (s.put) {
    const had = job.steps!.slice(0, i).findLast(q => q.kind)?.target;
    return who.find(e => (had ? inHands(e) === had : inHands(e)?.item)) ?? null;
  }
  if (!s.kind) return who.length ? 'all' : null;
  const t = s.target,
    by = t?.item?.in;
  if (!t || t.dead) return null;
  if (by && !by.bed) return who.find(e => e === by) ?? null;
  const can = who.filter(e => canLift(e, t));
  if (!can.length) return who.length ? 'all' : null;
  // Whoever is on it stays on it
  const now = can.find(e => e.agent!.order!.at === i && !e.agent!.order!.put),
    far = (e: Entity) => flat(at(e), at(t)) + (inHands(e) ? 6 : 0);
  return now ?? can.sort((a, b) => far(a) - far(b))[0];
}

/** Along with whoever does what there is to do now. */
export function helped(w: World, me: Me, o: Order): Entity | null {
  const { job } = o;
  if (!job || !shared(job) || job.at === undefined || !job.steps![job.at]) return null;
  const by = lead(w, job, job.steps![job.at], job.at);
  return by && by !== 'all' && by !== me ? by : null;
}

function together(w: World, me: Me, o: Order, job: Job): 'go' | 'wait' | 'over' {
  job.at ??= 0;
  if (o.at === job.at) job.at += !o.put && !!job.over && o.target === job.over ? 2 : 1; // heavy: that was two steps in one
  o.at = undefined;
  let back = false;
  for (; job.at < job.steps!.length; job.at++) {
    const by = lead(w, job, job.steps![job.at], job.at);
    if (by && by !== me && by !== 'all') return 'wait';
    if (by && begin(w, me, o, job.at)) return 'go';
    // Dropped on the way, by someone who is down now: another takes over
    const s = job.steps![job.at - 1],
      late = on(w, me.agent.boss!, job).some(e => e.agent!.order!.at === job.at && e.walker!.state === 'up');
    if (
      !by &&
      !back &&
      s?.kind &&
      job.steps![job.at].put &&
      !late &&
      s.target &&
      !s.target.item!.in &&
      lead(w, job, s, job.at - 1)
    ) {
      job.at -= 2;
      back = true;
    } else skip(w, job, job.steps![job.at]);
  }
  return 'over';
}

/** On to whatever can be done next. 'wait': nothing now, but something may turn up, or somebody else sees to it. */
export function onward(w: World, me: Me, o: Order): 'go' | 'wait' | 'over' {
  const job = o.job!,
    n = job.steps?.length ?? 0;
  if (job.why !== 'sent' || (n < 2 && o.at !== undefined && !shared(job))) return 'over';
  if (shared(job)) return together(w, me, o, job);
  const heavy = o.at !== undefined && !o.put && !!job.over && o.target === job.over, // that was two steps in one
    from = o.at === undefined ? 0 : o.at + (heavy ? 2 : 1);
  for (let k = from; k < from + n; k++) {
    if (k >= n && !job.ring) return 'over';
    if (begin(w, me, o, k % n)) return 'go';
    if (!job.ring) skip(w, job, job.steps![k]);
  }
  return job.ring && !job.steps!.some(s => s.out) ? 'wait' : 'over'; // nothing more comes out of the back of something
}

/** Someone to throw it at, and not to give it to. */
export const foe = (who: Entity, t: Entity) => !!t.walker && (!t.agent || !!t.mind) && against(who, t);

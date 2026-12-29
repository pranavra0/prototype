// This, then there. An order can go on: take that, put it there, then that, there. Those sent do it together: one has it, the
// rest go along or lend a hand. Closed to a ring each goes round by themselves until they are called, with another of the
// same. A step that cannot be done is skipped, and if none can, they wait. What comes of putting one thing to another is up to
// the two of them, as it is for you: see useOn() in actions.ts.
import { against } from './bonds';
import { mouth } from './maker';
import { intake } from './fuelling';
import { canLift, inHands } from './hands';
import { on } from './jobs';
import { known, type Me, taken } from './planning';
import { useOn } from './actions';
import type { ActionId, Aim, Entity, Job, Order, P2, Rest, Step } from './parts';
import { RULES } from './rules';
import { at, cargo, flat, type World } from './world';

/** Whether it is something to take, rather than somewhere to put it. */
export const takes = (t: Entity | null) => !!t?.item && !t.walker && !t.bed && !t.stuff?.burning;

/** What stays in their hands when they have used it. */
export const kept = (t: Entity | null) => !!(t?.tool || t?.pail || t?.rope);

/** A fire to sit by. */
const alight = (t: Entity | null) => !!t?.stuff?.burning && !!t.stuff.kindling && !t.walker && !t.item?.in;

const ground = (a: Aim) => !a.target && !a.tree;
export const same = (a: Aim, b: Aim) =>
  a.tree || b.tree ? a.tree === b.tree : a.target || b.target ? a.target === b.target : flat(a.point, b.point) < 1.5;

type Said = { steps?: Step[]; ring?: boolean; stay?: boolean };
/** What they were last told to take. */
export const inHand = ({ steps }: Said) => steps?.findLast(s => s.kind)?.target ?? null;

/** What putting what they have to that would do, if it is more than putting it down there. */
export function fits(w: World, t: Entity, steps: Step[]): ActionId | 'throw' | null {
  const held = inHand({ steps }),
    last = steps.at(-1);
  if (!held || held === t || (!last!.kind && !kept(held))) return null;
  const who = w.me,
    heavy = !canLift(who, held);
  if (t.walker && t.walker.state !== 'up') return null;
  if (foe(who, t)) return heavy ? null : 'throw';
  const id = useOn(w, who, held, t);
  return heavy && id !== 'stoke' && id !== 'refuel' ? null : id;
}

export type Link = 'more' | 'other' | 'ring' | 'stay';
/** Told to take out what is in the back of something, and where to. */
export const unloads = (job?: Job | null) =>
  !!job &&
  job.steps?.length === 2 &&
  !job.ring &&
  !job.steps[0].kind &&
  !!job.steps[0].target?.van &&
  ground(job.steps[1]);
const empties = (s?: Step) => !!s && !s.kind && !!s.target?.van && !s.target.dead && cargo(s.target).some(Boolean);

/** What saying that next would make of it: more, a ring, or something else for the last step. Nothing: no difference. */
export function link({ steps = [], ring, stay }: Said, aim: Aim): Link | null {
  const [one] = steps,
    last = steps.at(-1),
    t = aim.target;
  if (!last) return 'more';
  if (stay) return null;
  if (steps.length === 1 && alight(t) && last.target === t) return 'stay'; // that fire, and that fire again: be there
  if (ring || (same(last, aim) && !ground(aim))) return null;
  if (steps.length === 1 && ground(aim) && empties(one)) return 'more';
  if (!one.kind || aim.tree) return 'other';
  if (last.kind)
    return !takes(t) || (kept(last.target) && !kept(t)) || (last.target?.tool && t?.pail) ? 'more' : 'other';
  if (t && takes(t)) return t === one.target || t.item!.kind === one.kind ? 'ring' : 'more';
  if (ground(aim) && ground(last) && flat(aim.point, last.point) < 1.5) return null;
  if (ground(aim) && flat(aim.point, one.point) < 2) return 'ring';
  return kept(inHand({ steps })) ? 'more' : 'other'; // more: they still have it
}

export const stepOf = (aim: Aim, lay?: Rest | null): Step => ({
  ...aim,
  kind: takes(aim.target) ? aim.target!.item!.kind : undefined,
  lay,
});

export function add(said: { steps: Step[]; ring: boolean; stay?: boolean }, aim: Aim, how: Link, lay: Rest | null) {
  const { steps } = said;
  if (how === 'stay') said.stay = true;
  else if (how === 'ring') said.ring = true;
  else {
    if (how === 'other') steps.pop();
    const step = stepOf(aim, lay);
    if (steps.at(-1)?.kind || (steps.length && kept(inHand(said)))) step.kind = undefined; // somewhere to put it, whatever it is
    steps.push(step);
  }
}

export function undo(said: { steps: Step[]; ring: boolean; stay?: boolean }) {
  if (said.stay) said.stay = false;
  else if (said.ring) said.ring = false;
  else said.steps.pop();
}

/** The step after the one they are at. */
const following = ({ steps, ring }: Job, i: number): Step | null =>
  steps?.[i + 1] ?? (ring && i + 1 === steps?.length ? steps[0] : null);

/** Where what they have hold of goes, if they were told. */
export function whither(o: Order | null): { point: P2; into: Entity | null; lay: Rest | null } | null {
  const s = o?.job?.why === 'sent' && !o.put ? following(o.job, o.at ?? 0) : null;
  if (!s || s.kind) return null;
  const { target: t } = s,
    held = o!.target;
  return {
    point: t?.maker ? mouth(t) : t?.van && held?.kilos && !t.dead ? intake(t) : t && !t.dead ? at(t) : s.point,
    into: t,
    lay: s.lay ?? null,
  };
}

/** Another of the same, unless it is where they are putting them. The nearest to them, or for something heavy the one they all think of. */
function another(w: World, me: Me, job: Job, s: Step): Entity | null {
  const there = job.steps!.filter(q => !q.kind && !q.target),
    ok = (e: Entity | null) =>
      !!e &&
      !e.dead &&
      takes(e) &&
      e.item!.kind === s.kind &&
      (!e.item!.in || e.item!.in === me) &&
      !(canLift(me, e) && taken(w, e, me)) &&
      job.over !== e &&
      !there.some(q => flat(q.point, at(e)) < RULES.pile);
  if (ok(s.target)) return s.target;
  const from = (e: Entity) => flat(at(e), canLift(me, e) ? me.body.pos : s.point);
  return (
    known(me)
      .filter(e => ok(e) && flat(at(e), s.point) < RULES.astray)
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
  } else if (i || job.steps!.length > 1) {
    if (!held || t === me || t?.dead || (t?.maker && !t.maker.holds)) return false;
    if (t?.walker && (t.walker.state !== 'up' || t.item?.in)) return false;
  }
  Object.assign(o, { at: i, put: !s.kind && i > 0, target: t, tree: s.tree, point: s.point, had: false, stuck: 0 });
  o.since = w.t;
  o.far = undefined;
  return true;
}

/** Whether they take it one step at a time, all together. */
export const shared = (job: Job) => job.why === 'sent' && !job.ring && !!job.steps?.[0]?.kind;

/** Who does that step, if it is not for all of them. Nobody: it cannot be done. */
function lead(w: World, job: Job, s: Step, i: number): Entity | 'all' | null {
  const who = on(w, w.entities.get(job.by!)!, job).filter(e => e.walker!.state === 'up' && !job.no.has(e.id));
  if (!s.kind) {
    const had = job.steps!.slice(0, i).findLast(q => q.kind)?.target;
    return who.find(e => inHands(e) === had) ?? null;
  }
  const t = s.target,
    by = t?.item?.in;
  if (!t || t.dead) return null;
  if (by) return who.find(e => e === by) ?? null;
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
      !job.steps![job.at].kind &&
      !late &&
      s.target &&
      !s.target.item!.in &&
      lead(w, job, s, job.at - 1)
    ) {
      job.at -= 2;
      back = true;
    }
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
  }
  return job.ring ? 'wait' : 'over';
}

/** Someone to throw it at, and not to give it to. */
export const foe = (who: Entity, t: Entity) => !!t.walker && (!t.agent || !!t.mind) && against(who, t);

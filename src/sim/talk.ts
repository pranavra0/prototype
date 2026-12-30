// Telling them what to do, one by one or with a plan. A plan is for as many as you say. Pointing at someone picks that one, and
// what they are at goes on from there. Whoever was at it with them carries on, unless you count them in.
// Those who listen stop and look at you, and nobody begins before you are done. Whoever listens goes.
import { otherUse, useOn } from './actions';
import { after, link, type Link, same, stepOf, takes } from './chains';
import { canLift, inHands } from './hands';
import { crew, on, tied } from './jobs';
import { restFor, send } from './orders';
import type { Aim, Entity, Job, P2, Step } from './parts';
import { RULES } from './rules';
import { at, flat, type World } from './world';

export interface Telling {
  group: Job | null; // what they are at. Null: those with you
  few: number; // how many of them listen
  steps: Step[];
  ring: boolean;
  new: boolean; // something was said
}

/** What someone was told to do, if they are still at it. */
export const told = (e: Entity): Job | null => {
  const job = e.agent?.order?.job;
  return job?.why === 'sent' ? job : null;
};

/** Everyone at that, and then everyone who has nothing to do, near enough to hear it. Whoever was picked comes first, then
 *  the nearest. */
export function group(w: World, boss: Entity, job: Job | null): Entity[] {
  const { named } = boss.walker!,
    far = (e: Entity) => flat(at(e), at(boss)) - (e.id === named ? 2e3 : 0) - (job && told(e) === job ? 1e3 : 0),
    free = (e: Entity) => {
      const why = tied(boss, e);
      return !why || (why === 'busy' && told(e) === job);
    };
  return crew(w, boss)
    .filter(free)
    .sort((a, b) => far(a) - far(b));
}

export function listen(boss: Entity) {
  boss.telling = { group: null, few: 1, steps: [], ring: false, new: false };
}
export const hush = (boss: Entity) => void (boss.telling = undefined);

/** Whoever listens now, and would go. Order: the same for as long as you talk. */
export function listeners(w: World, boss: Entity): Entity[] {
  const t = boss.telling;
  if (!t) return [];
  const all = group(w, boss, t.group).filter(e => !t.steps.some(s => s.target === e)); // but for whom it is done to
  return all.slice(0, t.few);
}

/** One more of them, or one fewer. Fewer than one is everybody. */
export function count(w: World, boss: Entity, by: number) {
  const t = boss.telling!,
    all = group(w, boss, t.group).length;
  t.few = Math.min(all, t.few + by) || all;
  if (t.group) t.new = true;
}

/** They stop and look at whoever talks, unless there is something worse about. Every step. */
export function attend(w: World, boss: Entity) {
  for (const e of listeners(w, boss)) {
    const A = e.agent!;
    if (e.walker!.acting || A.task?.key === 'flee') continue;
    A.freeze = Math.max(A.freeze, w.t + 0.1);
    e.walker!.gaze = at(boss).clone();
    e.walker!.gazeUntil = w.t + 0.1;
  }
}

/** What whoever listens has in hand to begin with. */
const begins = (w: World, boss: Entity) => {
  const [e] = boss.telling?.group ? [] : listeners(w, boss);
  return e ? holds(e) : null;
};
const holds = (e: Entity) => {
  const t = inHands(e);
  return takes(t) ? t : null;
};

/** What they will have by the time they get to that step, or to the next one you say. */
export const by = (w: World, boss: Entity, i = Infinity) => after(boss.telling!.steps.slice(0, i), begins(w, boss));

/** The step that would be, for whoever listens. hold: the other thing there is to do there. Null: nothing. */
export function says(w: World, boss: Entity, aim: Aim, hold = false): Step | null {
  const held = by(w, boss),
    { target: t } = aim,
    can = (o: Entity) => listeners(w, boss).some(e => e !== o && canLift(e, o));
  if (hold) {
    const id = otherUse(held, t);
    return !id || (id === 'throw' && !can(held!)) ? null : { ...aim, id, put: !!held };
  }
  if (t?.walker && !(held ? useOn(w, boss, held, t) : can(t))) return null;
  return stepOf(w, aim, held);
}

/** What saying that would do. 'who': talk to that one instead. Once you picked someone, the others are there to be taken. */
export function means(w: World, boss: Entity, aim: Aim, hold = false): Link | 'who' | null {
  const t = boss.telling!,
    e = aim.target,
    { named } = boss.walker!,
    s = says(w, boss, aim, hold);
  if (e?.agent?.boss === boss && !t.new && !(s && listeners(w, boss)[0]?.id === named))
    return hold || e.id === named || flat(at(e), at(boss)) >= RULES.heard ? null : 'who';
  return !s || t.ring || !listeners(w, boss).length ? null : link(t.steps, s);
}

/** Whether pointing at that one of yours would mean anything. A single order can only be for whoever you called. */
export function matters(w: World, boss: Entity, e: Entity) {
  const aim = { target: e, point: at(e) };
  if (boss.telling) return !!(means(w, boss, aim) || means(w, boss, aim, true));
  const one = crew(w, boss).find(o => o.id === boss.walker!.named),
    held = one && inHands(one);
  return !!one && one !== e && (held ? !!useOn(w, one, held, e) : canLift(one, e));
}

/** This, or there. Gives back whether it meant anything. */
export function mention(w: World, boss: Entity, aim: Aim, hold = false): ReturnType<typeof means> {
  const t = boss.telling!,
    how = means(w, boss, aim, hold);
  if (how === 'who') {
    const job = told(aim.target!);
    boss.walker!.named = aim.target!.id;
    Object.assign(t, {
      group: job,
      few: 1,
      steps: [...(job?.steps ?? [])],
      ring: !!job?.ring,
    });
  } else if (how) {
    const held = by(w, boss),
      s = says(w, boss, aim, hold)!;
    if (how === 'ring') t.ring = true;
    else t.steps.push(!hold && held && !canLift(boss, held) ? { ...s, lay: restFor(w, held, aim) } : s);
    t.new = true;
  }
  return how;
}

/** Takes back what was said last. What is done already stays done. */
export function unsay(boss: Entity) {
  const t = boss.telling!;
  if (t.ring) t.ring = false;
  else if (t.steps.length > (t.group?.at ?? 0)) t.steps.pop();
  else return false;
  t.new = true;
  return true;
}

/** That is all: off they go. Gives back who. */
export function done(w: World, boss: Entity): Entity[] {
  const t = boss.telling,
    who = listeners(w, boss);
  hush(boss);
  if (!t?.new) return [];
  return tell(w, boss, who, t.steps, t.ring, t.group);
}

/** Gives a group something to do. Without steps they are with you again. was: what they were at, to go on from there. */
export function tell(w: World, boss: Entity, who: Entity[], steps: Step[], ring = false, was: Job | null = null) {
  if (!who.length) return who;
  if (was && !ring === !was.ring && steps.length === was.steps!.length && steps.every((s, i) => s === was.steps![i])) {
    // The same, with more of them
    for (const e of who) if (told(e) !== was) send(w, boss, e, was, was);
    return who;
  }
  const { target, point }: Partial<Step> = steps[0] ?? {},
    job: Job = {
      ...{ why: 'sent', by: boss.id, since: w.t, no: new Set<number>(), steps, ring },
      ...{ target: target ?? null, point: point ?? (at(boss) as P2) },
    },
    kept = (i: number | undefined) => i !== undefined && !!steps[i] && steps[i] === was?.steps?.[i];
  if (!ring && !was?.ring) job.at = was?.at;
  for (const e of who) {
    const o = e.agent!.order;
    if (was && steps.length && o?.job === was && kept(o.at) && !ring === !was.ring && (ring || job.at === o.at)) {
      o.job = job; // the same as they were doing, and then something else
      o.stuck = 0;
      e.agent!.next = 0;
      w.emit('sent', { who: e, by: boss });
    } else if (steps.length) send(w, boss, e, job, job);
    else {
      e.agent!.order = e.agent!.task = null;
      e.agent!.next = 0;
    }
  }
  boss.jobs = boss.jobs?.filter(j => j !== was || on(w, boss, was).length);
  if (steps.length) (boss.jobs ??= []).push(job);
  return who;
}

/** Whoever would go there next, and what they would join in with. Nobody goes to help fetch what one can carry. */
export function next(w: World, boss: Entity, aim: Aim): { who: Entity | null; with: Job | null } {
  const now = (j: Job) => (j.ring ? null : j.steps![j.at ?? 0]),
    job = plans(w, boss).find(j => now(j) && !now(j)!.put && same(now(j)!, aim)) ?? null,
    t = aim.target;
  if (job && takes(t) && on(w, boss, job).some(e => canLift(e, t!))) return { who: null, with: job };
  return { who: group(w, boss, null).find(e => e !== t) ?? null, with: job };
}

/** Everything someone has told others to do that they are still at. */
export const plans = (w: World, boss: Entity) =>
  boss.jobs?.filter(j => j.why === 'sent' && on(w, boss, j).length) ?? [];

/** One more of those with you goes to that. */
export function point(w: World, boss: Entity, aim: Aim): Entity[] {
  const { who, with: job } = next(w, boss, aim);
  if (!who) return [];
  if (!job) return tell(w, boss, [who], [stepOf(w, aim, holds(who))]);
  send(w, boss, who, aim, job);
  return [who];
}

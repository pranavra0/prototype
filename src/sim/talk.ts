// Telling them what to do. You always talk to a group you can see: everyone with you, or one that is at something already.
// Those who listen stop and look at you, and nobody begins before you are done. Whoever listens goes.
import { crew, settle } from './bonds';
import { add, fits, link, type Link, stepOf, takes, undo } from './chains';
import { on, tied } from './jobs';
import { restFor, send } from './orders';
import type { Aim, Entity, Job, P2, Step } from './parts';
import { at, flat, type World } from './world';

export interface Telling {
  group: Job | null; // what they are at. Null: those with you
  few: number; // how many of them listen
  steps: Step[];
  ring: boolean;
  stay?: boolean; // they are to be left there
  new: boolean; // something was said
}

/** What someone was told to do, if they are still at it. */
export const told = (e: Entity): Job | null => {
  const job = e.agent?.order?.job;
  return job?.why === 'sent' ? job : null;
};

/** Everyone with you who has nothing to do, or everyone at that. Whoever was called by name comes first, then the nearest. */
export function group(w: World, boss: Entity, job: Job | null): Entity[] {
  const { named } = boss.walker!,
    far = (e: Entity) => (e.id === named ? -1 : flat(at(e), at(boss)));
  return crew(w, boss)
    .filter(e => (job ? told(e) === job : !tied(boss, e)))
    .sort((a, b) => far(a) - far(b));
}

export function listen(boss: Entity) {
  boss.telling = { group: null, few: Infinity, steps: [], ring: false, new: false };
}
export const hush = (boss: Entity) => void (boss.telling = undefined);

/** Whoever listens now, and would go. Order: the same for as long as you talk. */
export function listeners(w: World, boss: Entity): Entity[] {
  const t = boss.telling;
  return t ? group(w, boss, t.group).slice(0, t.few) : [];
}

/** One more of them, or one fewer. Never nobody. */
export function count(w: World, boss: Entity, by: number) {
  const t = boss.telling!,
    all = group(w, boss, t.group).length;
  t.few = Math.min(all, t.few) + by;
  if (t.few >= all) t.few = Infinity;
  t.few = Math.max(1, t.few);
}

/** They stop and look at whoever talks, unless there is something worse about. Every step. */
export function attend(w: World, boss: Entity) {
  for (const e of listeners(w, boss)) {
    const A = e.agent!;
    if (e.walker!.acting || /^(flee|fight)/.test(A.task?.key ?? '')) continue;
    A.freeze = Math.max(A.freeze, w.t + 0.1);
    e.walker!.gaze = at(boss).clone();
    e.walker!.gazeUntil = w.t + 0.1;
  }
}

/** What saying that would do. 'who': talk to that one's group instead. */
export function means(w: World, boss: Entity, aim: Aim): Link | 'who' | null {
  const t = boss.telling!,
    e = aim.target;
  if (e?.agent?.boss === boss && !(t.new && fits(w, e, t.steps))) return t.new || told(e) === t.group ? null : 'who';
  return listeners(w, boss).length ? link(t, aim) : null;
}

/** This, or there. Gives back whether it meant anything. */
export function mention(w: World, boss: Entity, aim: Aim): ReturnType<typeof means> {
  const t = boss.telling!,
    how = means(w, boss, aim);
  if (how === 'who') {
    const job = told(aim.target!);
    Object.assign(t, { group: job, few: Infinity, steps: [...(job?.steps ?? [])], ring: !!job?.ring });
  } else if (how) {
    const last = t.steps.findLast(s => s.kind)?.target;
    add(t, aim, how, last ? restFor(w, last, aim) : null);
    t.new = true;
  }
  return how;
}

/** Takes back what was said last. */
export function unsay(boss: Entity) {
  const t = boss.telling!;
  if (!t.ring && !t.steps.length) return false;
  undo(t);
  t.new = true;
  return true;
}

/** That is all: off they go. Gives back who. */
export function done(w: World, boss: Entity): Entity[] {
  const t = boss.telling,
    who = listeners(w, boss);
  hush(boss);
  if (!t?.new) return [];
  if (t.stay) {
    for (const e of who) settle(w, e, t.steps[0].point);
    return who;
  }
  return tell(w, boss, who, t.steps, t.ring, t.group);
}

/** Gives a group something to do. Without steps they are with you again. was: what they were at, to go on from there. */
export function tell(w: World, boss: Entity, who: Entity[], steps: Step[], ring = false, was: Job | null = null) {
  if (!who.length) return who;
  const { target, tree, point }: Partial<Step> = steps[0] ?? {},
    job: Job = {
      ...{ why: 'sent', what: 'sent', by: boss.id, since: w.t, no: new Set<number>(), steps, ring },
      ...{ target: target ?? null, tree: tree ?? null, point: point ?? (at(boss) as P2) },
    },
    kept = (i: number | undefined) => i !== undefined && !!steps[i] && steps[i] === was?.steps?.[i];
  if (!ring && !was?.ring && kept(was?.at)) job.at = was!.at;
  for (const e of who) {
    const o = e.agent!.order;
    if (was && steps.length && o?.job === was && kept(o.at) && (ring ? was.ring : job.at === o.at)) {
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

/** Everyone with you goes to that. */
export function point(w: World, boss: Entity, aim: Aim): Entity[] {
  return tell(
    w,
    boss,
    group(w, boss, null).filter(e => e !== aim.target),
    [stepOf(aim)],
  );
}

/** Things about that would do for what they have: to put it in, tie it to, give it to. */
export function fitting(w: World, boss: Entity, r = 32): Entity[] {
  const { steps, ring } = boss.telling!;
  if (ring || !takes(steps.findLast(s => s.kind)?.target ?? null)) return [];
  return w.near(at(boss), r).filter(e => e !== boss && !e.item?.in && !!fits(w, e, steps));
}

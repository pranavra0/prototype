// What a crew has to do. Each crew has one list, kept by whoever they go along with. People take jobs from it,
// so two never go for the same thing. Everything here only puts jobs on the list. How they are done is in tasks.ts.
import type { Aim, Entity, Job } from './parts';
import { type World, at, flat } from './world';
import { RULES } from './rules';
import { burden, inHands, might } from './hands';
import { same } from './chains';

export const crew = (w: World, boss: Entity) => w.with('agent').filter(e => e.agent.boss === boss);

/** Those who are at it now. */
export const on = (w: World, boss: Entity, job: Job) => crew(w, boss).filter(e => e.agent.order?.job === job);

/** Whether it needs more hands than these. */
export function short(aim: Aim, hands: Entity[]): boolean {
  const { target: t } = aim,
    first = hands[0],
    holds = first && inHands(first);
  if (!t) return !first;
  if (!first && !t.grips?.length) return true;
  if (holds && holds !== t && (t.walker || holds.rope)) return false; // to give, or to tie
  if (t.walker || t.rope) return false;
  const all = new Set([...hands, ...(t.grips ?? [])]);
  return all.size < 12 && [...all].reduce((n, e) => n + might(e), 0) < burden(t);
}

/** Why someone could not be sent anywhere now, or null if they could. */
export function tied(boss: Entity, e: Entity): 'out' | 'held' | 'far' | 'busy' | null {
  if (e.walker!.state !== 'up') return 'out';
  if (e.item?.in) return 'held';
  if (flat(at(e), at(boss)) >= RULES.heard) return 'far';
  const { order } = e.agent!;
  return order && (order.job?.why ?? 'sent') === 'sent' ? 'busy' : null;
}

/** Puts something on the list, or finds it there. */
export function post(boss: Entity, job: Job): Job {
  const list = (boss.jobs ??= []),
    old = list.find(j => j.why === job.why && same(j, job));
  if (old) return old;
  list.push(job);
  return job;
}

export const close = (boss: Entity, job: Job) => {
  boss.jobs = boss.jobs?.filter(j => j !== job);
};

/** Whether there is still any point to it. */
export function stands(w: World, boss: Entity, job: Job): boolean {
  if (!boss.jobs?.includes(job) || (job.target?.dead && !job.ring)) return false;
  return job.why === 'copy' ? !!job.target!.grips?.includes(boss) : w.t - job.since < 60 || on(w, boss, job).length > 0;
}

/** Something for someone who has nothing to do. */
export function claim(w: World, e: Entity): Job | null {
  const { boss } = e.agent!;
  if (!boss.jobs?.length) return null;
  boss.jobs = boss.jobs.filter(j => stands(w, boss, j));
  for (const job of boss.jobs) {
    if (job.why === 'sent' || job.no.has(e.id)) continue;
    if (short(job, on(w, boss, job))) return job;
  }
  return null;
}

/** Take hold of something heavy, and those with you take hold of it too, until you let go. */
export function copying(w: World) {
  w.listeners.push((...[name, d]) => {
    if (name !== 'acted' || d.outcome !== 'done' || !crew(w, d.who).length) return;
    const { who, target, id } = d;
    who.jobs = who.jobs?.filter(j => j.why !== 'copy');
    if (id === 'grab' && !who.jobs?.some(j => j.target === target))
      post(who, { why: 'copy', target, point: { x: at(who).x, z: at(who).z }, since: w.t, no: new Set() });
  });
}

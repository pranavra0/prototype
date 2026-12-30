// What a crew has to do. Each crew has one list, kept by whoever they go along with. People take jobs from it,
// so two never go for the same thing. Everything here only puts jobs on the list. How they are done is in tasks.ts.
import type { Aim, Entity, Job } from './parts';
import { type World, at, driver, flat, seat } from './world';
import { RULES } from './rules';
import { crew, trusts } from './bonds';
import { burden, canLift, inHands, might } from './hands';
import { same } from './chains';

/** Those who are at it now. */
export const on = (w: World, boss: Entity, job: Job) => crew(w, boss).filter(e => e.agent.order?.job === job);

/** Whether it needs more hands than these. */
export function short(aim: Aim, hands: Entity[]): boolean {
  const { target: t } = aim,
    first = hands[0],
    holds = first && inHands(first);
  if (!t) return !first;
  if (!first && !t.grips?.length) return true;
  if (t.stuff?.burning) return hands.length < Math.ceil(t.stuff.size);
  if (holds?.item && holds !== t && (t.walker || t.bed || holds.rope)) return false; // to give, load or tie
  if (t.walker) return hands.reduce((n, e) => n + e.body!.mass, 0) < t.body!.mass * 1.5;
  if (t.cart) return false;
  if (t.van && !t.grips?.length && !driver(t)) return false; // to get in
  if (!t.item && !t.van) return false;
  const all = new Set([...hands, ...(t.grips ?? [])]);
  return all.size < 12 && [...all].reduce((n, e) => n + might(e), 0) < burden(t);
}

/** Whether this one could be any use there. */
const able = (e: Entity, { target: t }: Aim) => !t?.item || !!t.walker || canLift(e, t);

/** Why someone could not be sent anywhere now, or null if they could. */
export function tied(boss: Entity, e: Entity): 'out' | 'held' | 'riding' | 'far' | 'busy' | null {
  if (e.walker!.state !== 'up') return 'out';
  if (e.item?.in && !(seat(e) && driver(seat(e)) === e)) return seat(e) ? 'riding' : 'held';
  if (flat(at(e), at(boss)) >= RULES.heard) return 'far';
  const { order } = e.agent!;
  return order && (order.job?.why ?? 'sent') === 'sent' ? 'busy' : null;
}

/** Puts something on the list, or finds it there. */
export function post(boss: Entity, job: Job): Job {
  const list = (boss.jobs ??= []),
    old = list.find(j => j.why === job.why && j.what === job.what && same(j, job));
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
  const away = flat(at(boss), job.target ? at(job.target) : job.point);
  switch (job.what) {
    case 'lift':
      return !!job.target!.grips?.includes(boss);
    case 'fight':
      return w.t - job.since < RULES.brawl && away < RULES.astray;
    default:
      return w.t - job.since < 60 || on(w, boss, job).length > 0;
  }
}

export const bold = (e: Entity) => e.walker!.temper.brave > 0.5;

/** Whether this one is any use for it. */
const suits = (w: World, e: Entity, boss: Entity, job: Job) =>
  job.what === 'fight' ? bold(e) && !trusts(e, job.target!) : able(e, job) || !crew(w, boss).some(o => able(o, job));

/** Something for someone who has nothing to do. */
export function claim(w: World, e: Entity): Job | null {
  const boss = e.agent!.boss!;
  if (!boss.jobs?.length) return null;
  boss.jobs = boss.jobs.filter(j => stands(w, boss, j));
  for (const job of boss.jobs) {
    if (job.why === 'sent' || job.no.has(e.id) || job.target === e || !suits(w, e, boss, job)) continue;
    if (job.what === 'fight' || short(job, on(w, boss, job))) return job;
  }
  return null;
}

/** Those who go along with someone do as that one does, until it is over or they turn to something else. */
export function copying(w: World) {
  const begin = (boss: Entity, job: Pick<Job, 'what' | 'target' | 'point'>) => {
    stop(boss);
    post(boss, { why: 'copy', piece: null, since: w.t, no: new Set(), ...job });
  };
  const stop = (boss: Entity) => {
    if (boss.jobs) boss.jobs = boss.jobs.filter(j => j.why !== 'copy');
  };
  w.listeners.push((...[name, d]) => {
    if (name === 'acted' && d.outcome === 'done') {
      const { who, target: t, id } = d;
      if (id === 'putdown' || id === 'load' || (!who.jobs && !crew(w, who).length)) return;
      if (id !== 'grab' || t.cart) return stop(who);
      if (!who.jobs?.some(j => j.why === 'sent' && j.target === t))
        begin(who, { what: 'lift', target: t, point: { x: at(who).x, z: at(who).z } });
    }
    if (name === 'hurt' && d.by) {
      const { by, who } = d,
        now = by.jobs?.find(j => j.what === 'fight' && j.target === who);
      if (now) now.since = w.t;
      else if (who !== by && who.agent?.boss !== by && by.agent?.boss !== who && crew(w, by).length)
        begin(by, { what: 'fight', target: who, point: { x: at(who).x, z: at(who).z } });
    }
  });
}

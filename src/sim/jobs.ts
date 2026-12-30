// What a crew has to do. Each crew has one list, kept by whoever they go along with. How it is done is in tasks.ts.
import type { Entity, Job } from './parts';
import { type World, at, flat } from './world';
import { RULES } from './rules';

export const crew = (w: World, boss: Entity) => w.with('agent').filter(e => e.agent.boss === boss);

/** Those who are at it now. */
export const on = (w: World, boss: Entity, job: Job) => crew(w, boss).filter(e => e.agent.order?.job === job);

/** Why someone could not be sent anywhere now, or null if they could. */
export function tied(boss: Entity, e: Entity): 'out' | 'held' | 'far' | 'busy' | null {
  if (e.walker!.state !== 'up') return 'out';
  if (e.item?.in) return 'held';
  if (flat(at(e), at(boss)) >= RULES.heard) return 'far';
  return e.agent!.order ? 'busy' : null;
}

export const close = (boss: Entity, job: Job) => {
  boss.jobs = boss.jobs?.filter(j => j !== job);
};

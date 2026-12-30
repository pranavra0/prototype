// Who likes whom, and who goes along with whom. The other side of grudges.ts.
import type { Entity } from './parts';
import { footing, type World } from './world';
import { RULES } from './rules';

export const likes = (e: Entity, o: Entity) => e.agent?.bond.get(o.id) ?? 0;

const cross = (e: Entity, o: Entity) => e.walker?.mood.get(o.id) ?? 0;

/** They would come along, or do not mind being carried about. */
export const trusts = (e: Entity, o: Entity) => likes(e, o) >= RULES.trust && cross(e, o) < 0.6;

/** Whether this one would go for that one, given the chance: they are from different sides, or it has come to that. */
export const against = (me: Entity, o: Entity) =>
  o !== me && !trusts(me, o) && ((!!me.side && !!o.side && me.side !== o.side) || cross(me, o) > 0.6);

/** Something nice, or not. What someone's follower does counts for whoever they follow. */
export function warmTo(w: World, e: Entity, by: Entity | null, k: number) {
  if (!e.agent || !by || by === e) return;
  const to = by.agent?.boss ?? by;
  if (to === e || to.dead) return;
  const had = trusts(e, to);
  e.agent.bond.set(to.id, Math.max(0, Math.min(1, likes(e, to) + k)));
  if (!had && trusts(e, to)) w.emit('won', { who: e, to });
  if (e.agent.boss === to && likes(e, to) < RULES.trust * 0.4) part(w, e);
}

export function join(w: World, e: Entity, boss: Entity) {
  const A = e.agent!;
  A.order = null;
  A.task = null;
  A.next = 0;
  if (A.boss === boss) return;
  A.boss = boss;
  e.side = boss.side;
  w.emit('joined', { who: e, to: boss });
}

export function part(w: World, e: Entity) {
  const A = e.agent!,
    from = A.boss;
  if (!from) return;
  A.boss = A.order = null;
  A.next = 0;
  A.home = footing(w, e); // here will do
}

export const crew = (w: World, boss: Entity) => w.with('agent').filter(e => e.agent.boss === boss);

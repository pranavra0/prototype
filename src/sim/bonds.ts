// Who likes whom, and who goes along with whom. The other side of grudges.ts.
import { rnd } from '../math';
import type { Entity, P2 } from './parts';
import { footing, type World } from './world';
import { RULES } from './rules';
import { sideOf } from './sides';

export const likes = (e: Entity, o: Entity) => e.agent?.bond.get(o.id) ?? 0;

const cross = (e: Entity, o: Entity) => e.walker?.mood.get(o.id) ?? 0;

/** They would come along, or do not mind being carried about. */
export const trusts = (e: Entity, o: Entity) => likes(e, o) >= RULES.trust && cross(e, o) < 0.6;

/** Whether this one would go for that one, given the chance. Those who follow someone only mind their enemies. */
export function against(me: Entity, o: Entity) {
  if (o === me || o.look === me.look || trusts(me, o)) return false;
  if (me.agent?.side && !me.agent.boss && me.agent.side === o.agent?.side) return cross(me, o) > 0.6; // even their own, if it comes to that
  if (me.agent?.trek?.toll && cross(me, o) <= 0.4) return false; // they are there for something else
  const boss = me.agent?.boss,
    theirs = o.agent?.boss;
  if (theirs && (theirs === me || trusts(me, theirs))) return false;
  if (!boss) return true;
  return o !== boss && theirs !== boss && (!!o.mind || cross(me, o) > 0.4);
}

/** Something nice, or not. What someone's follower does counts for whoever they follow. */
export function warmTo(w: World, e: Entity, by: Entity | null, k: number) {
  if (!e.agent || !by || by === e) return;
  const to = by.agent?.boss ?? by;
  if (to === e || to.dead) return;
  const had = trusts(e, to);
  e.agent.bond.set(to.id, Math.max(0, Math.min(1, likes(e, to) + k)));
  if (!had && trusts(e, to)) w.emit('won', { who: e, to });
  if (e.agent.boss === to && likes(e, to) < RULES.trust * 0.4) part(w, e, 'had enough');
}

export function join(w: World, e: Entity, boss: Entity) {
  const A = e.agent!;
  A.order = null;
  A.task = null;
  A.next = 0;
  if (A.boss === boss) return;
  A.boss = boss;
  if (e.mind) e.mind.visitor = false;
  w.emit('joined', { who: e, to: boss });
}

export function part(w: World, e: Entity, why: string) {
  const A = e.agent!,
    from = A.boss;
  if (!from) return;
  A.boss = A.order = null;
  A.next = 0;
  const own = sideOf(w, A);
  if (!own)
    A.home = footing(w, e); // here will do
  else if (!own.folk.includes(e.id)) own.folk.push(e.id); // they still have somewhere to go
  w.emit('parted', { who: e, from, why });
}

/** They stay behind, by a fire. What they want for themselves can wait a while, but it does not go away. */
export function settle(w: World, e: Entity, by: P2) {
  const A = e.agent!;
  part(w, e, 'they stay');
  if (A.want?.what === 'keep') A.want = null; // they leave that
  const own = sideOf(w, A);
  if (own) own.folk = own.folk.filter(id => id !== e.id);
  A.side = '';
  const { on } = footing(w, e);
  A.home = { x: by.x, z: by.z, on };
  if (A.want) A.want.rest = w.t + rnd(...RULES.sojourn);
}

export const crew = (w: World, boss: Entity) => w.with('agent').filter(e => e.agent.boss === boss);

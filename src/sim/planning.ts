// Working out the first step towards something, backwards from what the action needs.
import { ACTIONS } from './actions';
import { inHands } from './hands';
import type { ActionId, Entity, P2, With } from './parts';
import { at, flat, type World } from './world';

export type Me = With<'agent' | 'body' | 'walker'>;

export interface First {
  id: ActionId;
  target: Entity;
  point: P2 | null;
  cost: number;
}

export const place = (me: Me, e: Entity): P2 => me.agent.seen.get(e.id) ?? at(e),
  shunned = (w: World, me: Me, id: ActionId, t: Entity) => (me.agent.avoid.get(id + t.id) ?? 0) > w.t;

export const known = (me: Me) => [...me.agent.seen.values()].map(s => s.e);

/** Somebody else is at it. */
export const taken = (w: World, e: Entity, me: Entity) =>
  !!e.reserved && e.reserved.by !== me && e.reserved.until > w.t && !e.reserved.by.dead;

/** What to do first in order to do this. */
export function first(w: World, me: Me, id: ActionId, target: Entity, point: P2 | null = null): First | null {
  if (id === 'pickup' && (taken(w, target, me) || shunned(w, me, id, target))) return null; // somebody else is on it
  const a = ACTIONS[id],
    held = inHands(me),
    cost = flat(me.body.pos, point ?? place(me, target)) / 2.3 + a.dur * 0.5;
  if (target.dead || !a.offers(target, w, me)) return null;
  if ((a.need.hands === 'room' || id === 'grab') && held) {
    const pulled = held === me.walker.towing;
    return {
      id: pulled ? 'release' : 'putdown',
      target: held,
      point: pulled ? null : openFloor(w, me),
      cost: cost + 1.6,
    };
  }
  return a.need.hands === 'full' && !held ? null : { id, target, point, cost };
}

export function openFloor(w: World, me: Me, round: P2 = me.body.pos, d = 1.1): P2 {
  let best: P2 = { x: round.x, z: round.z },
    score = -1e9;
  const p = me.body.pos,
    from = flat(p, round) > 0.5 ? Math.atan2(p.x - round.x, p.z - round.z) : me.walker.yaw; // the near side first
  for (let i = 0; i < 12; i++) {
    const a = from + i * 0.55,
      q: P2 = { x: round.x + Math.sin(a) * d, z: round.z + Math.cos(a) * d };
    let s = -i * 0.05 - (w.land.firm(q) ? 0 : 3);
    for (const e of w.near(q, 1.2)) if (e !== me && !e.item?.in) s -= (1.2 - flat(e.body.pos, q)) * 3;
    if (s > score) {
      score = s;
      best = q;
    }
  }
  return best;
}

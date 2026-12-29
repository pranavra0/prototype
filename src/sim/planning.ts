// Working out the first step towards something, backwards from what the action needs.
import type { P2, ActionId, Entity, With } from './parts';
import { type World, at, flat } from './world';
import { fireNear } from './fire';
import { inHands } from './hands';
import { ACTIONS } from './actions';
import { isKept } from './asks';

export type Me = With<'agent' | 'body' | 'walker'>;

export interface Step {
  id: ActionId;
  target: Entity;
  point: P2 | null;
  cost: number;
}

export const place = (me: Me, e: Entity): P2 => me.agent.seen.get(e.id) ?? at(e),
  shunned = (w: World, me: Me, id: ActionId, t: Entity) => (me.agent.avoid.get(id + t.id) ?? 0) > w.t;

export const known = (me: Me) => [...me.agent.seen.values()].map(s => s.e);

/** Somebody else is at it, or it has been promised to somebody. Those who go along with you do not care about that. */
export const taken = (w: World, e: Entity, me: Entity) =>
  (!!e.reserved && e.reserved.by !== me && e.reserved.until > w.t && !e.reserved.by.dead) ||
  (!me.agent?.boss && isKept(w, e.id));

/** What to do first in order to do this. Works backwards through what the action needs, whatever the objects are. */
export function first(w: World, me: Me, id: ActionId, target: Entity, point: P2 | null = null, depth = 0): Step | null {
  if (depth > 4 || (id === 'pickup' && (taken(w, target, me) || shunned(w, me, id, target)))) return null; // somebody else is on it
  const a = ACTIONS[id],
    held = inHands(me),
    pulled = held === me.walker.towing,
    walk = flat(me.body.pos, point ?? place(me, target)) / 2.3,
    then = (s: Step | null) => s && { ...s, cost: s.cost + walk * 0.7 + 1 };
  // Things that are done to what you hold: get hold of it first.
  if (a.fits && target.item && ['light', 'eat', 'open', 'putdown'].includes(id) && target !== held)
    return then(first(w, me, 'pickup', target, null, depth + 1));
  if (target.dead || !a.offers(target, w, me))
    return !target.dead && a.fix && ACTIONS[a.fix].offers(target, w, me)
      ? then(first(w, me, a.fix, target, null, depth + 1))
      : null;
  if ((a.need.hands === 'room' || id === 'grab') && held)
    return then({
      id: pulled ? 'release' : 'putdown',
      target: held,
      point: pulled ? null : openFloor(w, me),
      cost: 0.6,
    });
  if (a.need.hands === 'full') {
    const suits = (h: Entity) => (!a.need.tool || a.need.tool(h)) && (!a.fits || a.fits(target, h));
    const remedy = (tool: Entity) => {
      const fix = a.need.restore!,
        F = ACTIONS[fix];
      return nearest(
        w,
        me,
        fix,
        e =>
          e !== tool &&
          !e.item?.in &&
          (F.offers(e, w, me) || (!!F.fix && ACTIONS[F.fix].offers(e, w, me))) &&
          (!F.fits || F.fits(e, tool)),
      );
    };
    if (!held || (pulled && id !== 'release') || !suits(held)) {
      const spent = (e: Entity) => !!a.need.ready && !a.need.ready(e),
        fit = (e: Entity) => e !== held && !!e.item && !e.walker && !e.item.in && suits(e) && !taken(w, e, me);
      const best = nearest(w, me, 'pickup', e => fit(e) && !spent(e)) ?? nearest(w, me, 'pickup', fit);
      if (!best) return null;
      if (spent(best)) {
        const into = remedy(best),
          F = ACTIONS[a.need.restore!];
        if (!into) return null;
        if (!F.offers(into, w, me)) return then(first(w, me, F.fix!, into, null, depth + 1));
      }
      return then(first(w, me, 'pickup', best, null, depth + 1));
    }
    if (a.need.ready && !a.need.ready(held)) {
      const into = remedy(held);
      return into ? then(first(w, me, a.need.restore!, into, null, depth + 1)) : null;
    }
  }
  return { id, target, point, cost: walk + a.dur * 0.5 };
}

export const nearest = (w: World, me: Me, id: ActionId, ok: (e: Entity) => boolean) =>
  known(me)
    .filter(e => !e.dead && ok(e) && !shunned(w, me, id, e))
    .sort((p, q) => flat(place(me, p), me.body.pos) - flat(place(me, q), me.body.pos))[0] as Entity | undefined;

export function openFloor(w: World, me: Me, round: P2 = me.body.pos, d = 1.1): P2 {
  const on = typeof round.on === 'number' ? round.on : undefined; // the same floor
  let best: P2 = { x: round.x, z: round.z, on },
    score = -1e9;
  const p = me.body.pos,
    from = flat(p, round) > 0.5 ? Math.atan2(p.x - round.x, p.z - round.z) : me.walker.yaw; // the near side first
  for (let i = 0; i < 12; i++) {
    const a = from + i * 0.55,
      q: P2 = { x: round.x + Math.sin(a) * d, z: round.z + Math.cos(a) * d, on };
    let s = Math.min(1, w.nav?.clearance(q) ?? 1) * 3 - i * 0.05 - w.water.at(q) * 2 - (fireNear(w, q, 1.8) ? 6 : 0);
    for (const e of w.near(q, 1.2)) if (e !== me && !e.item?.in) s -= (1.2 - flat(e.body!.pos, q)) * 3;
    if (s > score) {
      score = s;
      best = q;
    }
  }
  return best;
}

export function berth(w: World, me: Me, z: Entity): P2 | null {
  const n = 4,
    c = z.at!,
    away = Math.sign(c.x) || 1,
    claims = w
      .with('agent')
      .filter(o => o !== me && o.agent.task?.point)
      .map(o => o.agent.task!.point!);
  let best: P2 | null = null,
    score = 1e9;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++) {
      const q = { x: c.x + (i - (n - 1) / 2) * 1.15, z: c.z + (k - (n - 1) / 2) * 1.15 };
      if (
        claims.some(o => flat(o, q) < 0.7) ||
        w.with('body').some(e => e !== me && !e.item?.in && !e.walker && flat(e.body.pos, q) < (e.bed ? 1.6 : 0.85))
      )
        continue;
      const s = -q.x * away * 1.2 + flat(q, me.body.pos) * 0.5;
      if (s < score) {
        score = s;
        best = q;
      }
    }
  return best;
}

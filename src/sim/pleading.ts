// Asking for something without a word: they stand by what they would give for it, look at you, hop, and turn to where it is.
import { rnd } from '../math';
import { about } from './answers';
import { askOf } from './asks';
import type { Entity, P2 } from './parts';
import { ASKS } from './rules';
import { witness } from './senses';
import { goThere, type Mull } from './wants';
import { at, flat, seat, type World } from './world';

/** You have done something to them, so there is nothing they want from you. */
export const sulks = (e: Entity, who: Entity) => (e.walker!.mood.get(who.id) ?? 0) > 0.4;

/** Whether they would show somebody what it is, now. */
export const pleads = (w: World, me: Entity) =>
  !!askOf(w, me) && !me.agent!.boss && me.walker!.state === 'up' && !sulks(me, w.me);

/** True if they have nothing else to do while you are about. */
export function pleading(m: Mull): boolean {
  const { w, me, here } = m,
    A = me.agent;
  if (!pleads(w, me) || A.boss) return false;
  const { side, ask } = askOf(w, me)!,
    d = flat(at(w.me), here),
    from = A.home,
    prize = ask.prize && w.entities.get(ask.prize);
  if (d > ASKS.sees * 1.6 || seat(me)) return ask.kind === 'take'; // they stay where they are
  // A little to the side of it, on the side you are on
  let spot: P2 = from,
    by = false; // that will do, if there is a wall where they would rather stand
  if (prize && !prize.agent && !prize.item?.in && flat(at(prize), here) < 30) {
    const p = at(prize),
      far = flat(p, at(w.me)) || 1,
      r = Math.max(prize.body!.half.x, prize.body!.half.z) + 0.8,
      [x, z] = [(at(w.me).x - p.x) / far, (at(w.me).z - p.z) / far];
    by = flat(p, here) < r + 1.2;
    spot = { x: p.x + (x * 0.6 + z * 0.8) * r, z: p.z + (z * 0.6 - x * 0.8) * r };
  }
  const there = by || flat(here, spot) < (spot === from ? 9 : 1.8);
  goThere(m, 'ask', 0.66, there ? { x: here.x, z: here.z } : spot, 'ask for something', false, there ? w.me : null);
  if (!there || d > ASKS.sees || !witness(w, me, w.me)) return true;
  if (d > ASKS.close) A.asked = undefined;
  else if (A.asked === undefined || w.t > A.asked) {
    // It is over there
    const to = about(w, side, ask);
    A.asked = w.t + ASKS.look;
    if (to) {
      A.freeze = w.t + 2.4;
      A.turn = { t: w.t + 0.7, to };
      me.walker.gaze = at(w.me).clone();
      me.walker.gazeUntil = A.freeze;
      return true;
    }
  }
  if (w.t > me.walker.gazeUntil) {
    me.walker.gaze = at(w.me).clone();
    me.walker.gazeUntil = w.t + rnd(...ASKS.hop);
    if (!w.agreed.has(side.id)) w.emit('asks', { who: me });
  }
  return true;
}

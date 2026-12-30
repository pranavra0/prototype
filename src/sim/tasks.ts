// What people do when told to, one kind of work each. True once there is nothing left to do.
import { RULES } from './rules';
import type { Entity, Order } from './parts';
import { type World, at, flat } from './world';
import { type Me, first, openFloor } from './planning';
import { fromBoss } from './orders';
import { more, placed } from './chains';
import { beside, goThere, type Mull, wish } from './wishes';

/** They do not know how, and it shows. */
export function baffled(w: World, me: Me) {
  me.agent.lost = w.t + RULES.puzzled;
  w.emit('baffled', { who: me });
}

/** Bring it to whoever asked. */
export function fetch(m: Mull, o: Order, t: Entity, value: number, run: boolean): boolean {
  const { w, me, here, held } = m,
    to = fromBoss(me);
  if (held === t && placed(o)) return true; // that is this step done
  if (held === t) {
    o.had = true;
    const spot = flat(here, to) < 4.5 ? openFloor(w, me, to, RULES.pile) : beside(to, here, RULES.pile);
    wish(m, 'order', value, first(w, me, 'putdown', t, spot), run);
    return false;
  }
  if ((o.had && flat(at(t), to) < 4.5) || (t.item!.in && t.item!.in !== me)) return true;
  if (t.agent) t.agent.freeze = w.t + 0.5; // they wait for it
  wish(m, 'order', value, first(w, me, 'pickup', t), run);
  return false;
}

/** Stand there, until they are called. */
export function stay(m: Mull, o: Order, value: number): boolean {
  if (more(o) && flat(m.here, o.point) < 1.5) return true;
  goThere(m, 'stay', value, o.point);
  return false;
}

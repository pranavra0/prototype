// Everything a person could want right now, each with a score. The best one wins.
import type { Wish } from './parts';
import { type World, at, flat } from './world';
import { burning } from './fire';
import { inHands } from './hands';
import { type Me, known } from './planning';
import { dwelling } from './dwelling';
import type { Mull } from './wishes';
import { ordered } from './obeying';
import { ashore, habits, danger, strangers, grudges, tiedUp, stopFires, hunger, cold } from './needs';
import { curious, tinkering, gathering, tidying, pleading, idling } from './pastimes';

export function options(w: World, me: Me): Wish[] {
  const here = me.body.pos;
  const m: Mull = {
    w,
    me,
    here,
    temper: me.walker.temper,
    held: inHands(me) ?? null,
    all: known(me).filter(e => !e.dead),
    fires: burning(w).filter(f => flat(at(f), here) < me.agent.sight * 1.3),
    wishes: [],
  };
  ordered(m);
  if (me.agent.order?.job?.why !== 'habit') for (const o of m.wishes) o.told = true;
  ashore(m);
  if (me.mind) habits(m, me.mind);
  else danger(m);
  strangers(m);
  grudges(m);
  tiedUp(m);
  stopFires(m);
  hunger(m);
  cold(m);
  curious(m);
  if (!me.mind) tinkering(m);
  if (!pleading(m)) gathering(m);
  tidying(m);
  dwelling(m);
  idling(m);
  return m.wishes.sort((a, b) => b.score - a.score);
}

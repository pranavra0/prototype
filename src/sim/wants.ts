// Everything a person could want right now, each with a score. The best one wins.
import type { Wish } from './parts';
import { type World, at, flat } from './world';
import { burning } from './fire';
import { inHands } from './hands';
import { type Me, known } from './planning';
import type { Mull } from './wishes';
import { ordered } from './obeying';
import { ashore, habits, danger, errand, grudges, lookOut, rescue, fires } from './needs';
import { curious, greedy, idling, mopping, tidying, trying } from './pastimes';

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
  for (const o of m.wishes) o.told = true;
  ashore(m);
  lookOut(m);
  if (me.mind) habits(m, me.mind);
  else danger(m);
  errand(m);
  grudges(m);
  rescue(m);
  fires(m);
  curious(m);
  mopping(m);
  greedy(m);
  tidying(m);
  trying(m);
  idling(m);
  return m.wishes.sort((a, b) => b.score - a.score);
}

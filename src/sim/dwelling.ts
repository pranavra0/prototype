// What people do about what is theirs, and what is not.
import { RULES } from './rules';
import type { Entity } from './parts';
import { at, flat, seat, cargo } from './world';
import { first, nearest } from './planning';
import { likes, robs } from './bonds';
import { canLift } from './hands';
import { notices } from './senses';
import { beside, goThere, hitOut, type Mull, wish } from './wishes';

/** Whoever has a place of their own looks after it, or after what others have. */
export function dwelling(m: Mull) {
  const { side, boss } = m.me.agent;
  if (!side || boss || m.me.mind) return; // a guard looks out for itself
  if (robs(m.me)) robbing(m);
  else keeping(m);
  home(m);
}

/** It is theirs, and they see to it that it stays so: a fire before it gets dark, and an eye on whoever comes. */
function keeping(m: Mull) {
  const { w, me, here, temper, held } = m,
    { home, fears } = me.agent;
  const dusk = w.clock > RULES.dusk - 0.04 && w.clock < RULES.dawn;
  if (dusk && me.walker.chill && fears !== 'fire' && !w.camps.some(c => flat(c.p, home) < 9)) {
    const log = held?.stuff?.kindling
      ? held
      : nearest(w, me, 'pickup', e => !!e.stuff?.kindling && !e.item?.in && e.stuff.wet < 0.2 && canLift(me, e));
    if (log && held !== log) wish(m, 'hearth', 0.8, first(w, me, 'pickup', log), 'get a fire going', 'fire');
    else if (log && flat(here, home) > 4) goThere(m, 'hearth', 0.9, home, 'get a fire going', 'fire');
    else if (log) wish(m, 'hearth', 0.9, first(w, me, 'light', log), 'get a fire going', 'fire');
  }
  if (temper.shy > 0.3 || me.look !== 'person') return;
  const o = w.near(home, 13).find(o => o.walker && o !== me && !sameRoof(o, me) && likes(me, o) < 0.3 && !o.item?.in);
  if (o && flat(at(o), here) > 3.5) goThere(m, 'who', 0.5, beside(home, at(o), 2.5), 'see who that is', o, false, o);
}

const sameRoof = (o: Entity, me: Entity) => !!o.agent?.side && o.agent.side === me.agent?.side;

/** They live somewhere, and are too far from it. */
function home(m: Mull) {
  const { me, here } = m,
    A = me.agent;
  if (flat(here, A.home) < (A.task?.key === 'home' ? 7 : 24)) return;
  goThere(m, 'home', 0.6, A.home, 'go home');
}

/** What someone has with them that is worth taking. */
const loaded = (o: Entity) =>
  o.walker!.load.some(i => i.item && !i.walker) || (!!seat(o) && cargo(seat(o)!).some(i => i && !i.walker));

/** Those who live off others. They leave alone whoever has nothing, or comes in greater numbers. What falls, they take home. */
function robbing(m: Mull) {
  const { w, me, here, held } = m,
    { home } = me.agent;
  if (held) return;
  const ours = w.near(here, 18).filter(o => o === me || sameRoof(o, me)).length;
  for (const o of w.near(here, RULES.ambush)) {
    if (!o.walker || o.mind || sameRoof(o, me) || o.walker.state !== 'up' || o.item?.in?.walker || !loaded(o)) continue;
    if (flat(at(o), home) > RULES.raid || !notices(w, me, o)) continue;
    const boss = o.agent?.boss ?? o,
      theirs = w.near(at(o), 10).filter(e => e === boss || e.agent?.boss === boss).length;
    if (theirs > ours) goThere(m, 'watch them', 0.7, here, 'let them pass', o, false, o);
    else hitOut(m, 'rob' + o.id, 1.7, o, `rob ${o.name}`);
  }
}

// What people do when nothing presses, each after their own kind: see what that noise was, wipe the floor, try what a thing does,
// help themselves to food, put things straight, or wander about.
import { rnd } from '../math';
import type { P2, Entity } from './parts';
import { VESSEL } from './rules';
import { stand } from './decks';
import { type World, at, flat, footing, tilt, seat } from './world';
import { type Me, place, first, openFloor } from './planning';
import { canLift } from './hands';
import { wired } from './power';
import { beside, goThere, type Mull, wish } from './wishes';

/** They heard something, and have to know. */
export function curious(m: Mull) {
  const { w, me, here, temper } = m,
    h = me.agent.heard;
  if (!h) return;
  if (w.t - h.t > 9 || (flat(h.p, here) < 2.5 && w.t - h.t > 1)) return void (me.agent.heard = null);
  const value = (temper.nosy - 0.3) * 2.2 * Math.min(1.2, 0.5 + h.loud);
  if (value > 0.1) goThere(m, 'look into it', value, beside(h.p, here, 2), 'see what that was', 'noise');
}

/** Something is on the floor that should not be there. */
export function mopping(m: Mull) {
  const { w, me, here, temper } = m;
  if (temper.tidy < 0.35 || me.stuff!.machine || me.agent.freeze > w.t) return;
  let mess: Entity | null = null,
    least = me.agent.sight;
  for (const e of m.all) {
    if (!e.wet || e.wet.amount < VESSEL.dirty * 0.3 || e.stuff?.burning) continue;
    const d = flat(at(e), here);
    if (d >= least) continue;
    least = d;
    mess = e;
  }
  if (mess) wish(m, 'mop', 2.6 * temper.tidy ** 1.5, first(w, me, 'mop', mess), 'wipe that up', 'wet');
}

/** What does this do? Once they know, it is somebody else's turn. */
export function trying(m: Mull) {
  const { w, me, here, temper, held } = m,
    value = (temper.nosy - 0.4) * 1.3;
  if (value <= 0 || me.mind) return;
  for (const e of m.all) {
    if (flat(at(e), here) > 12 || (e.item?.in && e !== held)) continue;
    if (e.source?.sense === 'hand' || (e.gear && !e.gear.rises && !e.rope && !wired(w, e)))
      wish(m, 'try' + e.id, value, first(w, me, 'switch', e), `see what the ${e.name} does`, e);
    else if ((e.liquid && !e.pail && !e.van && !e.liquid.hole) || (e.gas && !e.jet))
      wish(m, 'try' + e.id, value * 0.6, first(w, me, 'drain', e), `see what is in the ${e.name}`, e);
    else if (e.stuff?.holds) wish(m, 'try' + e.id, value * 0.8, first(w, me, 'open', e), `see what is in it`, e);
  }
}

/** Food, and who has it does not matter much. */
export function greedy(m: Mull) {
  const { w, me, temper, held } = m,
    hungry = 1 - me.walker.strength / me.walker.whole,
    value = temper.greed * 1.5 - 0.35 + hungry * 1.2;
  if (value <= 0.1 || me.stuff!.machine) return;
  if (held?.stuff?.edible) return wish(m, 'eat', value + 0.6, first(w, me, 'eat', held), 'eat it', held);
  for (const e of m.all)
    if (e.stuff?.edible && (!e.item!.in || !!e.item!.in.bed))
      wish(m, 'eat' + e.id, value, first(w, me, 'pickup', e), 'get that food', e, temper.greed > 0.7);
}

/** Things that live somewhere and are not there, or are lying on their side, and taps that are open. */
export function tidying(m: Mull) {
  const { w, me, held, temper } = m;
  if (temper.tidy < 0.4) return;
  for (const e of m.all) {
    const free = !!e.item && !e.item.in;
    if (free && e.liquid?.hole === VESSEL.tap && e.liquid.amount > 0)
      wish(m, 'shut' + e.id, 1.9 * temper.tidy, first(w, me, 'drain', e), 'shut the tap', e, true);
    else if (e.pail && free && tilt(e) > 0.6)
      wish(m, 'stand' + e.id, 0.7 * temper.tidy, first(w, me, 'upright', e), 'stand it up', e);
    if (!e.home || !canLift(me, e) || (e.item!.in && e !== held)) continue;
    if (e === held) wish(m, 'put back' + e.id, 0.8, first(w, me, 'putdown', e, e.home), 'put it back', e);
    else if (flat(place(me, e), e.home) > 1.2)
      wish(m, 'put back' + e.id, 0.5 * temper.tidy, first(w, me, 'pickup', e), 'put it back', e);
  }
}

/** Nothing pressing: have a look about, or go and see someone they are not cross with. */
export function idling(m: Mull) {
  const { w, me, here, held } = m;
  if (held) {
    if (held === me.walker.towing) {
      if (!held.cart) wish(m, 'set down', 0.2, first(w, me, 'release', held), 'let go');
    } else if (held.walker || !m.wishes.length)
      wish(m, 'set down', 0.2, first(w, me, 'putdown', held, openFloor(w, me)), 'set it down');
    return;
  }
  const t = me.agent.task,
    going = t?.key === 'wander' && t.point && flat(t.point, here) > 0.9 ? t.point : null;
  goThere(m, 'wander', going ? 0.15 : 0.12, going ?? somewhere(w, me), 'look around');
}

function somewhere(w: World, me: Me): P2 {
  const { boss, home } = me.agent;
  if (boss) {
    const r = 1.8 + me.body.half.x * 2,
      from = Math.atan2(me.body.pos.x - at(boss).x, me.body.pos.z - at(boss).z),
      a = from + rnd(-0.7, 0.7); // shuffle about, not far, and not through whoever it is
    return { x: at(boss).x + Math.sin(a) * r, z: at(boss).z + Math.cos(a) * r };
  }
  const friends = w
    .near(home, 20)
    .filter(o => o !== me && o.agent && !o.mind && !seat(o) && (me.walker.mood.get(o.id) ?? 0) < 0.3);
  if (friends.length && !me.mind && rnd(0, 1) < 0.35) {
    const f = at(friends[Math.floor(rnd(0, friends.length))]);
    return { x: f.x + rnd(-1.4, 1.4), z: f.z + rnd(-1.4, 1.4) };
  }
  if (me.walker.legs.lost > 4) {
    me.walker.legs.lost = 0;
    me.agent.home = footing(w, me); // there is no way back up. Here will do
  }
  const far = me.mind ? 8 : 7;
  for (let i = 0; i < 40; i++) {
    const p = { x: home.x + rnd(-far, far), z: home.z + rnd(-far, far) };
    if (home.on !== undefined) {
      const q = { x: home.x + (p.x - home.x) * 0.6, z: home.z + (p.z - home.z) * 0.6 },
        y = stand(w.land, q, home.on);
      if (y !== null && Math.abs(y - home.on) < 0.6) return { ...q, on: y };
      continue;
    }
    if (w.land.firm(p) && (w.land.bare(p) || stand(w.land, p) !== null)) return p;
  }
  return home;
}

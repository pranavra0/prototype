// What people are out for in the long run: a camp's errands, somewhere to get to, and what is theirs.
import { rnd } from '../math';
import { likes, part } from './bonds';
import { canLift, inHands } from './hands';
import type { Entity, P2, Trek, Want } from './parts';
import { first, known, type Me, nearest, openFloor, place, taken } from './planning';
import { onwards } from './residents';
import { HIM, RULES, TOWNS } from './rules';
import { isKept } from './asks';
import { theirs } from './carriers';
import { movesIn } from './him';
import { sideOf } from './sides';
import { beside, goThere, hitOut, type Mull, wish } from './wants';
import { between, onward as wayTo } from './ways';
import { notices } from './senses';
import { BURNT } from './matter';
import { at, cargo, flat, footing, seat, type World } from './world';

/** Out for whoever they live with: to find something, or to take some of what they have to others and come back with theirs. */
export function trekking(m: Mull, t: Trek) {
  const { w, me, here, held } = m,
    A = me.agent,
    own = sideOf(w, A),
    is = (e: Entity) =>
      e.look === t.kind && !!e.item && !e.item.in && !e.rope?.a && !e.stuff!.burning && canLift(me, e),
    loose = (p: P2, r: number) => nearest(w, me, 'pickup', e => is(e) && !taken(w, e, me) && flat(place(me, e), p) < r),
    // Not one of those that belong to a camp, nor one they cannot get at
    wild = (r: number) => {
      const some = nearest(
        w,
        me,
        'pickup',
        e =>
          is(e) &&
          !taken(w, e, me) &&
          flat(place(me, e), here) < r &&
          flat(at(e), A.home) > 13 &&
          !w.camps.some(c => flat(c.p, at(e)) < 9),
      );
      if (!some || t.after?.id !== some.id) t.after = some && { id: some.id, t: w.t };
      if (t.after && w.t - t.after.t > 25) {
        A.avoid.set('pickup' + t.after.id, w.t + RULES.shut);
        t.after = undefined;
        return;
      }
      return some;
    },
    value = 0.85,
    head = () => {
      t.back = true;
      t.to = { ...(own ?? A).home };
      const from = [...w.sides.values()].find(o => o !== own && flat(o.home, here) < 40);
      t.via = (from && own && between(w, from, own)) ?? []; // the way they came
    };
  if (A.boss) return;
  if (!own || w.t - t.since > RULES.day * 3) {
    A.trek = null;
    return;
  }
  const mine = held?.look === t.kind;
  if (t.moves && !t.back && flat(here, t.to) < 9) return movesIn(w, me) ? undefined : head();
  if (t.toll && !t.back) {
    const o = w.sides.get(t.town!);
    if (mine || !o) return head();
    if (flat(here, o.home) < 14) {
      // Whatever there is of it, but for what somebody else has been promised
      const some = nearest(
        w,
        me,
        'pickup',
        e => is(e) && !isKept(w, e.id) && !taken(w, e, me) && flat(at(e), o.home) < TOWNS.yard,
      );
      if (some)
        return wish(m, 'trek', value, first(w, me, 'pickup', some), `take the ${some.name} off them`, false, some);
      if (flat(here, o.home) < 5) return head(); // they have had a good look
    }
  }
  // First they need some of it in hand
  if (t.town && !t.back && !mine && !t.toll && !t.moves) {
    const some = flat(here, A.home) < 14 ? loose(A.home, TOWNS.yard + 2) : loose(here, 10); // or what they have just dropped
    if (some) wish(m, 'trek', value, first(w, me, 'pickup', some), `take the ${some.name} along`, false, some);
    else if (flat(here, A.home) < 14) A.trek = null;
    else head();
    return;
  }
  if (t.via.length && flat(here, t.via[0]) < 9) t.via.shift();
  const next = t.via[0] ?? t.to,
    d = flat(here, next);
  if (t.via.length || d > (t.town || t.back ? 5 : 8)) {
    if (!t.town && !t.back && !mine && flat(here, A.home) > TOWNS.yard + 6) {
      const some = wild(20); // there is one already
      if (some) return wish(m, 'trek', value, first(w, me, 'pickup', some), `fetch the ${some.name}`, false, some);
      if (mine) head();
    }
    if (!t.town && !t.back && mine) head();
    if (w.night && !t.back) return; // in the morning
    const to = wayTo(w, me, next);
    if (to) goThere(m, 'trek', value, to, t.back ? 'bring it home' : 'be on my way', false, null, held ?? t.kind);
    return;
  }
  if (t.back || t.town) {
    if (held?.item && !held.walker && held !== me.walker.towing)
      return wish(
        m,
        'trek',
        value,
        first(w, me, 'putdown', held, openFloor(w, me, next, 2.2)),
        'put it down here',
        false,
        held,
      );
    if (t.back) A.trek = null;
    else {
      const o = w.sides.get(t.town!),
        swap = o && theirs(w, own, o, t.kind);
      if (swap?.e && !taken(w, swap.e, me) && known(me).includes(swap.e)) {
        t.kind = swap.e.look as Trek['kind']; // and one of those for the way back
        t.town = null;
        t.to = { ...here };
        return;
      }
      head();
    }
    return;
  }
  const some = wild(25);
  if (some) return wish(m, 'trek', value, first(w, me, 'pickup', some), `fetch the ${some.name}`, false, some);
  head();
}

const there = (me: Me, { p }: Want) => {
  const { pos, half } = me.body,
    feet = pos.y - half.y - me.walker.lift;
  return flat(pos, p) < RULES.there && Math.abs((p.on ?? feet) - feet) < 2;
};

/** This is where they were going all along. They go along with nobody any more, and are none the less fond of them for it. */
export function arriving({ w, me }: Mull) {
  const { want, order, task } = me.agent;
  if (!want || want.what !== 'reach' || !me.agent.boss || !there(me, want)) return;
  if (
    order?.job?.why === 'sent' ||
    inHands(me) ||
    me.walker.acting ||
    seat(me) ||
    /^(flee|fight|get)/.test(task?.key ?? '')
  )
    return; // first things first
  part(w, me, 'there');
  me.agent.home = footing(w, me);
}

/** What they want in the long run. Anything pressing comes first, and they go on with it afterwards. */
export function longing(m: Mull) {
  const { w, me, here } = m,
    { want, boss } = me.agent;
  if (!want || boss || w.t < want.rest) return;
  if (want.what === 'keep') return keeping(m);
  if (want.what === 'bring') return me.mind ? prowling(m, want) : robbing(m);
  if (there(me, want)) {
    me.agent.trip = null;
    me.agent.home = footing(w, me);
    w.emit('arrived', { who: me });
    w.emit('pleased', { who: me });
    me.agent.want = want.roams ? onwards(w, here, rnd(0, 1), !!me.mind) : null;
    if (want.roams && me.agent.want) me.agent.want.rest = w.t + rnd(...RULES.sojourn);
    return;
  }
  const to = wayTo(w, me, want.p);
  if (to) goThere(m, 'long', RULES.longing, to, 'get over there', false, null, want.about);
}

const greedyOne = (me: Me) => !!me.walker.mortal && me.walker.temper.grab > HIM.toll;

/** It is theirs, and they see to it that it stays so: a fire before it gets dark, and an eye on whoever comes. */
function keeping(m: Mull) {
  const { w, me, here, temper, held } = m,
    { home, fears } = me.agent;
  if (me.mind) return; // a guard looks out for itself
  const dusk = w.clock > RULES.dusk - 0.04 && w.clock < RULES.dawn;
  if (dusk && me.walker.chill && fears !== 'fire' && !w.camps.some(c => flat(c.p, home) < 9)) {
    const log = held?.stuff?.kindling
      ? held
      : nearest(w, me, 'pickup', e => !!e.stuff?.kindling && !e.item?.in && e.stuff.wet < 0.2 && canLift(me, e));
    if (log && held !== log) wish(m, 'hearth', 0.8, first(w, me, 'pickup', log), 'get a fire going', false, 'fire');
    else if (log && flat(here, home) > 4) goThere(m, 'hearth', 0.9, home, 'get a fire going', false, null, 'fire');
    else if (log) wish(m, 'hearth', 0.9, first(w, me, 'light', log), 'get a fire going', false, 'fire');
  }
  if (temper.shy > 0.3 || me.look !== 'person') return;
  const o = w.near(home, 13).find(o => o.walker && o !== me && !sameRoof(o, me) && likes(me, o) < 0.3 && !o.item?.in);
  if (o && greedyOne(me)) return hitOut(m, 'mine' + o.id, 1.4, o, `throw ${o.name} out`);
  if (o && flat(at(o), here) > 3.5) goThere(m, 'who', 0.5, beside(home, at(o), 2.5), 'see who that is', false, o, o);
}

export const sameRoof = (o: Entity, me: Entity) => !!o.agent?.side && o.agent.side === me.agent?.side;

/** They have a home to go to, and they are not there. And once a day everyone eats, if there is anything. */
export function home(m: Mull) {
  const { w, me, here, held } = m,
    A = me.agent,
    t = sideOf(w, A);
  if (!t || A.boss) return;
  if (t.meals > 0 && !A.trek) {
    const mine = held?.stuff?.edible && flat(here, t.home) < 9,
      food = mine
        ? held
        : nearest(
            w,
            me,
            'pickup',
            e => !!e.stuff?.edible && !e.item?.in && e.stuff.done < BURNT && flat(at(e), t.home) < 9,
          );
    if (food && !taken(w, food, me))
      wish(m, 'eat', mine ? 1 : 0.7, first(w, me, 'eat', food), 'eat something', false, food); // or it goes back on the pile
  }
  if (A.trek || flat(here, A.home) < (A.task?.key === 'home' ? 7 : 24)) return;
  const to = wayTo(w, me, A.home);
  if (to) goThere(m, 'home', 0.6, to, 'go home');
}

/** Where they would go if it were up to them. */
export const goalOf = (w: World, e: Entity): P2 | null => {
  const { want, home } = e.agent!;
  if (want?.what === 'reach') return want.p;
  const own = sideOf(w, e.agent!),
    a = own?.ask;
  if (a?.kind === 'take' && a.who === e.id) return w.sides.get(a.to)?.home ?? home;
  return own ? home : null;
};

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
    if (theirs > ours) goThere(m, 'watch them', 0.7, here, 'let them pass', false, o, o);
    else hitOut(m, 'rob' + o.id, 1.7, o, `rob ${o.name}`);
  }
}

/** Out at dusk, and home again before it is light. What it meets on the way is its own bad luck. */
function prowling(m: Mull, want: Want) {
  const { w, me, here } = m,
    { home } = me.agent;
  if (!w.night) {
    if (flat(here, home) > 8) goThere(m, 'home', 0.5, home, 'go home');
    return;
  }
  const { legs } = me.walker;
  if (flat(here, want.p) < 5 || flat(want.p, home) < 1 || legs.still > 1.5 || w.t - want.since > 40) {
    want.since = w.t; // there, or not getting there: somewhere else
    const a = rnd(0, 6.283),
      d = rnd(35, RULES.prowl),
      q = { x: home.x + Math.sin(a) * d, z: home.z + Math.cos(a) * d };
    if (w.land.chunkAt(q) && w.land.firm(q)) want.p = q;
  }
  goThere(m, 'prowl', 0.5, want.p, 'look for something to eat');
}

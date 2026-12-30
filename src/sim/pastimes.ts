// What people do when nothing presses: ask for something, see to things, sit about, wander.
import { ASKS, GEAR, RULES } from './rules';
import { rnd } from '../math';
import type { P2, Entity } from './parts';
import { stand } from './decks';
import { type World, at, flat, footing, tilt, seat } from './world';
import { fireNear } from './fire';
import { type Me, place, first, openFloor } from './planning';
import { pleads, targetOf } from './missions';
import { witness } from './senses';
import { crew } from './bonds';
import { canLift } from './hands';
import { campOf } from './jobs';
import { beside, goThere, type Mull, wish, floorOf, pile, use } from './wishes';

/** A light in the distance. Somebody must have made it. */
export function curious(m: Mull) {
  const { w, me, here, temper } = m;
  if (me.agent.boss || me.mind) return;
  for (const c of w.camps) {
    const d = flat(c.p, here);
    if (d > c.seen || d < 7 || c.by === me || (me.agent.side && flat(c.p, me.agent.home) < 9)) continue;
    const nosy = (w.night ? 0.5 : 0.3) + (0.5 - temper.shy * 0.3) * 0.5 + Math.min(0.2, c.size * 0.04),
      ring = me.agent.fears === 'fire' ? 6.5 : 3.1 + Math.max(0, temper.shy); // near enough to be warm
    goThere(m, 'look at the fire', nosy, beside(c.p, here, ring), 'see whose fire that is', 'fire');
  }
}

/** What can be switched on or off, and wheels for whatever stands near where they live. */
export function tinkering(m: Mull) {
  const { w, me, here, temper } = m,
    A = me.agent,
    dim = w.night || w.clock > RULES.dusk,
    camp = A.boss ? campOf(w, A.boss)?.p : A.home;
  for (const e of w.with('gear')) {
    const g = e.gear,
      d = flat(at(e), here);
    if (!g.shines || d > GEAR.seen || e.item!.in?.walker) continue;
    if (camp && flat(at(e), camp) < 12) {
      if (g.on !== dim)
        wish(m, 'lamp', 0.45, first(w, me, 'switch', e), g.on ? 'put out the lamp' : 'light the lamp', e);
    } else if (g.on && dim && !A.boss && d > 5 && e.item!.last !== me)
      goThere(
        m,
        'look at the light',
        0.35 + (0.5 - temper.shy * 0.3) * 0.5,
        beside(at(e), here, 3),
        'see what that light is',
        e,
      );
  }
  if (A.boss || !A.side) return;
  for (const v of m.all) {
    if (!v.van?.wheels?.some(o => o.off) || flat(at(v), A.home) > RULES.mends) continue;
    const tyre = m.held?.tyre || m.all.some(e => e.tyre && !e.item!.in && canLift(me, e));
    if (tyre) wish(m, 'mend', 0.5 * temper.work, first(w, me, 'mount', v), 'put a wheel on it', v);
  }
}

/** Out in the open: bring useful things home. Some are not fussy about whose they were. */
export function gathering(m: Mull) {
  const { w, me, here, held } = m,
    { boss, fears } = me.agent,
    { grab } = m.temper;
  const fire = boss && w.camps.find(c => flat(c.p, at(boss)) < 9);
  if (boss && !fire) return;
  const home = fire ? fire.p : me.agent.home,
    reach = grab ? (w.night ? 60 : 34) : 34;
  const useful = (e: Entity) =>
    !!e.item &&
    !e.walker &&
    !e.rope?.a && // someone has a use for it
    !e.stuff!.burning &&
    (grab > 0.5 || !e.pail) &&
    canLift(me, e) &&
    !(fears === 'fire' && fireNear(w, at(e), 5, e));
  if (held) {
    if (!useful(held)) return;
    const spot = flat(here, home) < 5 ? openFloor(w, me, home, pile(held)) : beside(home, here, pile(held));
    wish(
      m,
      'gather',
      0.9 * m.temper.work + grab,
      first(w, me, 'putdown', held, spot),
      'bring it home',
      fire ? use(w, me, held) : held,
      grab > 0.5,
    );
    return;
  }
  for (const e of m.all) {
    const d = flat(at(e), home);
    const on = e.item?.in,
      free = !on || (grab > 0.5 && !!on.bed && Math.hypot(on.body!.vel.x, on.body!.vel.z) < 3);
    if (useful(e) && free && d > (e.stuff!.fuels ? RULES.fuelAway + 1.5 : 5) && d < reach)
      wish(
        m,
        'gather' + e.id,
        0.42 * m.temper.work + grab * 0.8,
        first(w, me, 'pickup', e),
        `fetch the ${e.name}`,
        fire ? use(w, me, e) : e,
      );
  }
}

/** Things that live somewhere and are not there, or are lying on their side. */
export function tidying(m: Mull) {
  const { w, me, held } = m,
    bother = 0.5 * m.temper.tidy;
  for (const e of m.all) {
    if (!e.home || (e.item!.in && e !== held)) continue;
    if (e === held) wish(m, 'put back' + e.id, 0.8, first(w, me, 'putdown', e, e.home), 'put it back', e);
    else if (flat(place(me, e), e.home) > 1.2)
      wish(m, 'put back' + e.id, bother, first(w, me, 'pickup', e), 'put it back', e);
    else if (e.pail && tilt(e) > 0.6) wish(m, 'stand' + e.id, bother, first(w, me, 'upright', e), 'stand it up', e);
  }
}

/** They want something of you: they stand by what they would give for it, look at you, hop, and turn to where it is. True if that
 *  is all they have in mind while you are about. */
export function pleading(m: Mull): boolean {
  const { w, me, here } = m,
    A = me.agent;
  if (!pleads(w, me) || A.boss) return false;
  const { mission } = me,
    d = flat(at(w.me), here),
    from = A.home,
    prize = mission.prize === null ? null : w.entities.get(mission.prize);
  if (d > ASKS.sees * 1.6 || seat(me)) return mission.kind === 'take'; // they stay where they are
  // A little to the side of it, on the side you are on
  let spot: P2 = from,
    by = false; // that will do, if there is a wall where they would rather stand
  if (prize && !prize.item?.in && flat(at(prize), here) < 30) {
    const p = at(prize),
      far = flat(p, at(w.me)) || 1,
      r = Math.max(prize.body!.half.x, prize.body!.half.z) + 0.8,
      [x, z] = [(at(w.me).x - p.x) / far, (at(w.me).z - p.z) / far];
    by = flat(p, here) < r + 1.2;
    spot = { x: p.x + (x * 0.6 + z * 0.8) * r, z: p.z + (z * 0.6 - x * 0.8) * r };
  }
  const there = by || flat(here, spot) < (spot === from ? 9 : 1.8);
  goThere(
    m,
    'ask',
    0.66,
    there ? { x: here.x, z: here.z } : spot,
    'ask for something',
    null,
    false,
    there ? w.me : null,
  );
  if (!there || d > ASKS.sees || !witness(w, me, w.me)) return true;
  if (d > ASKS.close) A.asked = undefined;
  else if (A.asked === undefined || w.t > A.asked) {
    // It is over there
    A.asked = w.t + ASKS.look;
    A.freeze = w.t + 2.4;
    A.turn = { t: w.t + 0.7, to: targetOf(w, mission) };
    me.walker.gaze = at(w.me).clone();
    me.walker.gazeUntil = A.freeze;
    return true;
  }
  if (w.t > me.walker.gazeUntil) {
    me.walker.gaze = at(w.me).clone();
    me.walker.gazeUntil = w.t + rnd(...ASKS.hop);
    w.emit('asks', { who: me });
  }
  return true;
}

/** Where they asked you to take them. */
const goalOf = ({ mission }: Me) => (mission?.kind === 'take' ? mission.at : null);

/** Nothing pressing: have a look about, or go and see someone they are not cross with. */
export function idling(m: Mull) {
  const { w, me, here, held } = m,
    camp = me.agent.boss && !me.mind && campOf(w, me.agent.boss);
  if (camp) return resting(m, camp.p);
  if (held) {
    if (held === me.walker.towing) {
      if (!held.cart) wish(m, 'set down', 0.2, first(w, me, 'release', held), 'let go');
    } else if (held.walker || !m.wishes.length)
      wish(m, 'set down', 0.2, first(w, me, 'putdown', held, openFloor(w, me)), 'set it down');
    return;
  }
  const t = me.agent.task,
    going = t?.key === 'wander' && t.point && flat(t.point, here) > 0.9 ? t.point : null;
  const goal = Math.floor(w.t / 5 + me.id * 0.7) % 3 === 0 ? goalOf(me) : null;
  if (goal && w.t > (me.walker.gazeUntil ?? 0)) {
    me.walker.gaze = me.body.pos.clone().set(goal.x, w.land.shape(goal.x, goal.z) + 8, goal.z); // it is still over there
    me.walker.gazeUntil = w.t + 3;
  }
  goThere(m, 'wander', going ? 0.15 : 0.12, going ?? somewhere(w, me), 'look around');
}

/** Settled by a fire: what they have goes down beside it, and then they sit about, looking into it or at each other. */
function resting(m: Mull, fire: P2) {
  const { w, me, here, held } = m,
    A = me.agent;
  if (held === me.walker.towing)
    return held && !held.cart ? wish(m, 'set down', 0.2, first(w, me, 'release', held), 'let go') : undefined;
  if (held) {
    if (held.item!.owner === me)
      return wish(m, 'set down', 0.2, first(w, me, 'putdown', held, openFloor(w, me)), 'set it down');
    return wish(
      m,
      'set down',
      0.3,
      first(w, me, 'putdown', held, openFloor(w, me, beside(fire, here, held.stuff?.fuels ? RULES.fuelAway : 4), 0.6)),
      'put it with the rest',
    );
  }
  const goal = goalOf(me),
    k = Math.floor(w.t / 6 + me.id * 0.7) % 4,
    a = me.id * 2.4,
    r = A.fears === 'fire' ? 7 : 2.8 + (me.id % 3) * 0.4,
    spot = { x: fire.x + Math.sin(a) * r, z: fire.z + Math.cos(a) * r, on: floorOf(fire) };
  if (flat(spot, here) > 1.6 && flat(fire, here) > r + 1.2)
    return goThere(m, 'rest', 0.18, spot, 'rest by the fire', 'fire');
  if (w.t > (me.walker.gazeUntil ?? 0)) {
    const o = crew(w, A.boss!).filter(e => e !== me && flat(at(e), here) < 8)[Math.floor(w.t / 11 + me.id) % 3],
      p =
        k === 0 && goal
          ? { ...goal, y: w.land.shape(goal.x, goal.z) + 8 }
          : k === 1 && o
            ? at(o)
            : k === 2
              ? at(A.boss!)
              : null;
    me.walker.gaze = p ? me.body.pos.clone().set(p.x, p.y, p.z) : me.body.pos.clone().set(fire.x, here.y - 0.4, fire.z);
    me.walker.gazeUntil = w.t + 3;
  }
  goThere(m, 'rest', 0.16, { x: here.x, z: here.z }, 'rest by the fire');
}

function somewhere(w: World, me: Me): P2 {
  const { boss } = me.agent;
  if (boss && !w.camps.some(c => flat(c.p, at(boss)) < 9)) {
    const r = 1.8 + me.body.half.x * 2,
      from = Math.atan2(me.body.pos.x - at(boss).x, me.body.pos.z - at(boss).z),
      a = from + rnd(-0.7, 0.7); // shuffle about, not far, and not through whoever it is
    return { x: at(boss).x + Math.sin(a) * r, z: at(boss).z + Math.cos(a) * r };
  }
  const friend = w
    .with('walker')
    .filter(
      o =>
        o !== me &&
        ((o.agent && (!o.mind || o.agent.boss)) || o === w.me) &&
        !seat(o) &&
        (me.walker.mood.get(o.id) ?? 0) < 0.3 &&
        flat(at(o), me.agent.home) < 20,
    );
  if (friend.length && (!me.mind || boss) && rnd(0, 1) < 0.35) {
    const f = at(friend[Math.floor(rnd(0, friend.length))]);
    return { x: f.x + rnd(-1.4, 1.4), z: f.z + rnd(-1.4, 1.4) };
  }
  if (me.walker.legs.lost > 4) {
    me.walker.legs.lost = 0;
    me.agent.home = footing(w, me); // there is no way back up. Here will do
  }
  const far = me.mind ? 15 : 9; // a round, or a stroll
  for (let i = 0; i < 40; i++) {
    const p = { x: me.agent.home.x + rnd(-far, far), z: me.agent.home.z + rnd(-far, far) };
    if (me.agent.home.on !== undefined) {
      const { on } = me.agent.home,
        q = { x: me.agent.home.x + (p.x - me.agent.home.x) * 0.6, z: me.agent.home.z + (p.z - me.agent.home.z) * 0.6 },
        y = stand(w.land, q, on);
      if (y !== null && Math.abs(y - on) < 0.6) return { ...q, on: y };
      continue;
    }
    if (w.land.depth(p.x, p.z) < 0.25 && (w.land.bare(p) || stand(w.land, p) !== null)) return p;
  }
  return me.agent.home;
}

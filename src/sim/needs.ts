// What cannot wait: water, fire, hunger, cold, danger, and whoever they are cross with.
import { BURNT } from './matter';
import { RULES } from './rules';
import type { Mind, Entity } from './parts';
import { type World, at, flat, seat } from './world';
import { fireNear } from './fire';
import { type Me, first, nearest, openFloor } from './planning';
import { SOAKED } from './camping';
import { wade } from './steering';
import { against, likes } from './bonds';
import { canLift } from './hands';
import { campOf } from './jobs';
import { beside, goThere, hitOut, type Mull, wish, awayFrom } from './wishes';

/** In over their waist, with nobody to follow through it: out, where it is nearest. */
export function ashore(m: Mull) {
  const { w, me, here } = m,
    { boss, task } = me.agent,
    { deep } = wade(me);
  if (me.body.sub < 0.5 || (boss && w.land.depth(here.x, here.z) <= deep)) return;
  if (boss && w.land.depth(at(boss).x, at(boss).z) < deep && flat(at(boss), here) < 40) return; // towards them, then
  const run = w.land.current(here.x, here.z);
  if (task?.key === 'ashore' && task.point) return goThere(m, 'ashore', 2.4, task.point, 'get out of the water');
  for (let r = 4; r <= 44; r += 4)
    for (let k = 0; k < 12; k++) {
      const a = me.id + k * 0.524,
        q = { x: here.x + run.x * r * 0.7 + Math.sin(a) * r, z: here.z + run.z * r * 0.7 + Math.cos(a) * r }; // it takes them along meanwhile
      if (w.land.firm(q)) return goThere(m, 'ashore', 2.4, q, 'get out of the water');
    }
}

/** What a guard is after. Someone who follows you hears you over it. */
export function habits(m: Mull, mind: Mind) {
  const { w, me, here } = m,
    { foe, goal, last } = mind,
    keen = me.agent.boss ? 1.9 : 3;
  if (mind.state === 'hunt' && foe) {
    const down = foe.walker?.state === 'down';
    if (w.t - mind.seenAt > 0.5 || down)
      goThere(m, 'hunt', keen, down ? beside(last, here, 1.6) : last, `after ${foe.name}`, foe, true, foe);
    else hitOut(m, 'hunt', keen, foe, `get ${foe.name}`);
  }
  if (mind.state === 'look' && goal) goThere(m, 'look', me.agent.boss ? 0.6 : 1.2, goal, 'see what that was');
}

/** The careful run early, the rash hit back. */
export function danger(m: Mull) {
  const { w, here, temper } = m;
  for (const o of w.with('mind')) {
    if (o.mind.state !== 'hunt' || !against(o, m.me) || flat(at(o), here) >= 5 + temper.care * 6) continue;
    goThere(m, 'flee', 2.2 + temper.care, awayFrom(at(o), here, 7), 'get away', o, true);
    if (temper.haste > 0.55) hitOut(m, 'fight' + o.id, 1.6 + temper.haste * 1.8, o, `hit the ${o.name}`);
  }
}

/** The shy ones keep their distance from anyone they do not know, unless they have something to offer. */
export function strangers(m: Mull) {
  const { w, me, here, temper, held } = m;
  if (temper.shy <= 0) return;
  for (const o of w.near(here, 1.6 + temper.shy * 2.4)) {
    if (o === me || !o.walker || o.mind || o.look === me.look || o.item?.in || likes(me, o) > 0.3) continue;
    if (o.agent?.boss && o.agent.boss === me.agent.boss) continue;
    if (o.walker.load.some(i => i.item && !i.walker) || flat(at(o), here) > 1.6 + temper.shy * 2.4) continue;
    goThere(
      m,
      'keep away',
      1.2 + temper.shy * 0.4,
      awayFrom(at(o), here, held ? 9 : 6),
      `keep away from ${o.name}`,
      o,
      true,
    );
  }
}

export function grudges(m: Mull) {
  const { w, me, here, temper } = m,
    mood = me.walker.mood,
    busy = !!me.agent.order && me.agent.order.job?.why !== 'habit';
  for (const [id, cross] of mood) {
    const o = w.entities.get(id);
    if (!o?.walker) {
      mood.delete(id);
      continue;
    }
    if (
      cross <= (busy ? RULES.serious : 0.4) ||
      seat(o) ||
      (o.walker.state !== 'up' && o !== m.held) ||
      flat(at(o), here) >= 14
    )
      continue;
    if (o === m.held) {
      hitOut(m, 'toss' + id, 9, o, `throw ${o.name}`);
      continue;
    }
    if (o.item?.in) continue;
    if (canLift(me, o) && temper.haste > 0.5 && !m.held)
      // small enough to be thrown
      wish(m, 'toss' + id, cross * (0.5 + temper.haste * 1.3), first(w, me, 'pickup', o), `throw ${o.name}`, o, true);
    hitOut(m, 'get' + id, cross * (0.35 + temper.haste * 1.3), o, o === w.me ? 'get you back' : `get ${o.name} back`);
  }
}

/** Someone they care about is on a rope. */
export function tiedUp(m: Mull) {
  const { w, me, here } = m,
    { boss } = me.agent;
  for (const e of w.with('rope')) {
    const by = e.item?.last;
    if (flat(at(e), here) > me.agent.sight || (by && (by === me || by === boss))) continue;
    for (const end of [e.rope.a, e.rope.b]) {
      const o = end?.id ? w.entities.get(end.id) : null;
      if (!o?.walker || o === me) continue;
      const friend =
        likes(me, o) > 0.3 ||
        o === boss ||
        (boss && o.agent?.boss === boss) ||
        (o.look === me.look && o.look !== 'person');
      if (friend) wish(m, 'free' + o.id, 1.3, first(w, me, 'untie', e), `untie ${o.name}`, o, true);
    }
  }
}

/** How bad it is that this burns: people most, a campfire not at all. */
function misplaced(w: World, f: Entity) {
  if (f.walker) return f.agent || f === w.me ? 2.2 : 0;
  if (f.van || f.cart) return 1.6;
  if (f.stuff!.fuels) return 0; // too late for that
  return f.stuff!.kindling ? 0 : 1.2;
}

/** Sent to see to this fire, or one right by it. Then they go near it, whether they like fire or not. */
function sentTo(me: Me, f: Entity) {
  const o = me.agent.order;
  return !!o?.target?.stuff?.burning && (o.job?.why ?? 'sent') === 'sent' && flat(at(o.target), at(f)) < 4;
}

export function stopFires(m: Mull) {
  const { w, me, here, held, temper } = m,
    hot = me.stuff!.heat > Math.min(1.5, me.stuff!.catches) * 0.5,
    close = m.fires.filter(f => f !== held && f !== me && flat(at(f), here) < 4);
  if (held?.stuff?.burning) {
    const to = close.find(f => f.stuff!.kindling);
    wish(
      m,
      'drop it',
      3,
      first(w, me, 'putdown', held, to ? beside(at(to), here, 0.7) : openFloor(w, me)),
      'let go of it',
    );
  }
  if (hot && close.length) {
    const n = close.length, // away from all of them, not from one into the next
      middle = { x: close.reduce((s, f) => s + at(f).x, 0) / n, z: close.reduce((s, f) => s + at(f).z, 0) / n };
    goThere(m, 'back off', 2.6 + temper.care, awayFrom(middle, here, 3), 'too hot');
  }
  for (const f of m.fires) {
    if (f === held || f === me) continue;
    const bad = misplaced(w, f),
      d = flat(at(f), here);
    if (bad)
      wish(
        m,
        'put out ' + f.id,
        bad * (0.4 + temper.tidy * 0.8),
        first(w, me, 'douse', f),
        f.walker ? `put ${f.name} out` : 'put it out',
        f,
        true,
      );
    if (me.agent.fears === 'fire' && d < 5 && !sentTo(me, f))
      goThere(m, 'back off', 2.2, awayFrom(at(f), here, 6), 'keep away from the fire', null, true);
    if (d < 1.5 || (f.stuff!.fuels && d < 8))
      goThere(m, 'back off', 2.6 + temper.care, awayFrom(at(f), here, 6), 'back off', null, true);
  }
  if (held?.stuff?.fuels && fireNear(w, here, 4))
    wish(m, 'not here', 2, first(w, me, 'putdown', held, openFloor(w, me)), 'put it down');
}

export function hunger(m: Mull) {
  const { w, me, held } = m,
    strength = me.walker.strength / me.walker.whole;
  if (strength >= RULES.hungry) return;
  const food = held?.stuff?.edible
    ? held
    : nearest(w, me, 'pickup', e => !!e.stuff?.edible && !e.item?.in && e.stuff!.done < BURNT);
  if (food) wish(m, 'eat', 1.9 * (1 - strength) + 0.25, first(w, me, 'eat', food), 'eat something', food);
}

/** At night, or soaked: find a fire, keep it going, or make one. */
export function cold(m: Mull) {
  const { w, me, here, held } = m;
  if ((!w.night && me.stuff!.wet <= SOAKED) || !me.walker.chill || me.agent.fears === 'fire') return;
  const chill = 0.55 + (1 - me.walker.strength / me.walker.whole),
    log = (ok: (e: Entity) => boolean) =>
      held?.stuff?.kindling ? held : nearest(w, me, 'pickup', e => !!e.stuff?.kindling && !e.item?.in && ok(e));
  const fire = m.fires.filter(f => f.stuff!.kindling).sort((a, b) => flat(at(a), here) - flat(at(b), here))[0];
  const far = w.camps
    .filter(c => flat(c.p, here) < c.seen)
    .sort((a, b) => b.size / flat(b.p, here) - a.size / flat(a.p, here))[0];
  if (!fire && far) goThere(m, 'warm', chill + 0.1, beside(far.p, here, 2.4), 'get to that fire', 'fire');
  if (!fire) {
    const dry = log(e => e.stuff!.wet < 0.2);
    if (dry) wish(m, 'light a fire', chill + 0.3, first(w, me, 'light', dry), 'light a fire', 'fire');
    return;
  }
  const p = at(fire),
    d = flat(p, here),
    ours = me.agent.boss && campOf(w, me.agent.boss), // then it is one person's job, see jobs.ts
    more = !ours && fire.stuff!.left < 25 ? log(e => !e.stuff!.burning && flat(at(e), p) > 1.4) : null;
  if (more)
    wish(
      m,
      'feed it',
      0.9 * m.temper.work + 0.3,
      first(w, me, 'putdown', more, beside(p, here, 0.6)),
      'feed the fire',
      'fire',
    );
  const size = m.fires.reduce((s, f) => s + (flat(at(f), p) < 3 ? f.stuff!.size : 0), 0),
    ring = Math.min(3.4, 1.9 + 0.4 * Math.sqrt(size)); // the bigger it is, the further back
  if (Math.abs(d - ring) > 0.5) goThere(m, 'warm', chill, beside(p, here, ring), 'warm up', 'fire');
  else goThere(m, 'warm', chill, { x: here.x, z: here.z }, 'warm up', 'fire', false, fire);
}

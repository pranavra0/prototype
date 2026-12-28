// Everything a person could want right now, each with a score. The best one wins.
import { BURNT } from './matter';
import { Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { P2, Temper, Wish, Entity } from './parts';
import { type World, at, flat, tilt } from './world';
import { burning, fireNear } from './fire';
import { inHands } from './hands';
import { SIGHT, type Me, type Step, place, known, taken, shunned, first, nearest, openFloor, berth } from './planning';
import { inZone } from './systems';

/** What someone has in mind while they weigh things up. */
interface Mull {
  w: World;
  me: Me;
  here: Vector3;
  temper: Temper;
  held: Entity | null; // what is in their hands, or the cart they pull
  all: Entity[]; // everything they know of
  fires: Entity[];
  wishes: Wish[];
}

/** Wanting something that takes a first step. Worth less the longer it takes, and nothing if someone else is on it. */
function wish(m: Mull, key: string, value: number, step: Step | null, say: string, run = false) {
  if (!step || shunned(m.w, m.me, step.id, step.target)) return;
  const own = step.id === 'release' || step.id === 'putdown' || step.target === m.held;
  if (!own && taken(m.w, step.target, m.me)) return;
  m.wishes.push({
    key,
    id: step.id,
    target: step.target,
    point: step.point,
    say,
    run,
    score: value / (1 + step.cost / 14),
  });
}

function goThere(
  m: Mull,
  key: string,
  score: number,
  point: P2,
  say: string,
  run = false,
  target: Entity | null = null,
) {
  m.wishes.push({ key, id: null, target, point, say, run, score });
}

function hitOut(m: Mull, key: string, score: number, target: Entity, say: string) {
  m.wishes.push({ key, id: 'shove', target, point: null, score, say, run: true });
}

/** The point r metres from p, on the side of someone standing at `from`. */
function beside(p: P2, from: P2, r: number): P2 {
  const d = flat(p, from) || 1;
  return { x: p.x + ((from.x - p.x) / d) * r, z: p.z + ((from.z - p.z) / d) * r };
}

function awayFrom(p: P2, from: P2, far: number): P2 {
  const d = flat(p, from) || 1;
  return { x: from.x + ((from.x - p.x) / d) * far, z: from.z + ((from.z - p.z) / d) * far };
}

export function options(w: World, me: Me): Wish[] {
  const here = me.body.pos;
  const m: Mull = {
    w,
    me,
    here,
    temper: me.walker.temper,
    held: inHands(me) ?? null,
    all: known(me).filter(e => !e.dead),
    fires: burning(w).filter(f => flat(at(f), here) < SIGHT * 1.3),
    wishes: [],
  };
  danger(m);
  grudges(m);
  stopFires(m);
  hunger(m);
  cold(m);
  const wet = drying(m);
  delivering(m);
  gathering(m);
  if (!wet) tidying(m);
  idling(m);
  return m.wishes.sort((a, b) => b.score - a.score);
}

/** The careful run early, the rash hit back. */
function danger(m: Mull) {
  const { w, here, temper } = m;
  for (const o of w.with('mind')) {
    const angry = o.walker && ['hunt', 'charge', 'roar'].includes(o.mind.state);
    if ((!angry && o.look !== 'mimic') || flat(at(o), here) >= 5 + temper.care * 6) continue;
    goThere(m, 'flee', 2.2 + temper.care, awayFrom(at(o), here, 7), 'get away', true);
    if (temper.haste > 0.55 && o.name !== 'brute')
      hitOut(m, 'fight' + o.id, 1.6 + temper.haste * 1.8, o, `hit the ${o.name}`);
  }
}

function grudges(m: Mull) {
  const { w, me, here, temper } = m,
    mood = me.walker.mood;
  for (const [id, cross] of mood) {
    const o = w.entities.get(id);
    if (!o?.walker) {
      mood.delete(id);
      continue;
    }
    if (cross <= 0.4 || o.inside || o.walker.state !== 'up' || flat(at(o), here) >= 14) continue;
    hitOut(m, 'get' + id, cross * (0.35 + temper.haste * 1.3), o, o === w.me ? 'get you back' : `get ${o.name} back`);
  }
}

/** How bad it is that this burns: people most, a campfire not at all. */
function misplaced(w: World, f: Entity) {
  if (f.walker) return f.agent || f === w.me ? 2.2 : 0;
  if (f.van || f.cart || f.goods) return 1.6;
  if (f.item?.kind === 'fuel') return 0; // too late for that
  return f.item?.kind === 'wood' && !w.nav ? 0 : 1.2;
}

function stopFires(m: Mull) {
  const { w, me, here, held, temper } = m;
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
        true,
      );
    if (d < 1.5 || (f.item?.kind === 'fuel' && d < 8))
      goThere(m, 'back off', 2.6 + temper.care, awayFrom(at(f), here, 6), 'back off', true);
  }
  if (held?.item?.kind === 'fuel' && fireNear(w, here, 4))
    wish(m, 'not here', 2, first(w, me, 'putdown', held, openFloor(w, me)), 'put it down');
}

function hunger(m: Mull) {
  const { w, me, held } = m,
    strength = me.walker.strength;
  if (strength >= 0.75) return;
  const food =
    held?.item?.kind === 'food'
      ? held
      : nearest(w, me, 'pickup', e => e.item?.kind === 'food' && !e.item.in && e.stuff!.done < BURNT);
  if (food) wish(m, 'eat', 1.9 * (1 - strength) + 0.25, first(w, me, 'eat', food), 'eat something');
}

/** At night: find a fire, keep it going, or make one. */
function cold(m: Mull) {
  const { w, me, here, held } = m;
  if (!w.night) return;
  const chill = 0.55 + (1 - me.walker.strength),
    log = (ok: (e: Entity) => boolean) =>
      held?.item?.kind === 'wood'
        ? held
        : nearest(w, me, 'pickup', e => e.item?.kind === 'wood' && !e.item.in && ok(e));
  const fire = m.fires.filter(f => f.item?.kind === 'wood').sort((a, b) => flat(at(a), here) - flat(at(b), here))[0];
  if (!fire) {
    const dry = log(e => e.stuff!.wet < 0.2);
    if (dry) wish(m, 'light a fire', chill + 0.3, first(w, me, 'light', dry), 'light a fire');
    return;
  }
  const p = at(fire),
    d = flat(p, here),
    more = fire.stuff!.left < 25 ? log(e => !e.stuff!.burning && flat(at(e), p) > 1.4) : null;
  if (more)
    wish(m, 'feed it', 0.9 * m.temper.work + 0.3, first(w, me, 'putdown', more, beside(p, here, 0.6)), 'feed the fire');
  if (d > 2.7 || d < 1.7) goThere(m, 'warm', chill, beside(p, here, 2.2), 'warm up');
  else goThere(m, 'warm', chill, { x: here.x, z: here.z }, 'warm up', false, fire);
}

/** Only a worry indoors. More of it, or a recent fall, makes it matter more. Says whether there is any. */
function drying(m: Mull) {
  const { w, me, here, held, temper } = m,
    s = me.walker;
  const wet = w.nav ? m.all.filter(e => e.wet).sort((a, b) => flat(at(a), here) - flat(at(b), here)) : [];
  if (wet.length) {
    const matters = temper.tidy * clamp(0.45 + wet.length / 25, 0.45, 1.3) + (s.falls && s.t < 20 ? 0.2 : 0);
    wish(m, 'dry the floor', matters, first(w, me, 'absorb', wet[0]), 'dry the floor');
  } else if (held?.tool && held.liquid!.amount > 0.1) {
    const into = m.all.find(e => e.pail && !e.item!.in);
    if (into) wish(m, 'empty the tool', 0.7, first(w, me, 'transfer', into), 'wring it out');
  }
  return wet.length > 0;
}

/** Goods for the marking: by hand, or on a cart if there is one going. */
function delivering(m: Mull) {
  const { w, me, here, held, all } = m,
    { work } = m.temper,
    dest = w.with('zone').find(z => z.zone.wanted);
  if (!dest) return;
  const c = dest.at!,
    far = (e: Entity) => flat(at(e), c),
    aboard = (cart: Entity) => cart.bed!.items.filter(Boolean).length;
  const carts = all.filter(e => e.cart && !e.cart.by);

  if (held?.cart) {
    const q = { x: c.x - Math.sign(c.x) * (dest.zone.half + 0.2), z: c.z + 1 };
    if (aboard(held))
      wish(m, 'haul', 1.6 * work, { id: 'release', target: held, point: q, cost: flat(q, here) / 2 }, 'pull the load');
    else wish(m, 'haul', 1, first(w, me, 'release', held), 'leave the empty cart');
    return;
  }
  if (held?.goods) {
    const q = berth(w, me, dest);
    if (q) wish(m, 'deliver', 1.15 * work, first(w, me, 'putdown', held, q), 'bring it to the marking');
    for (const b of carts)
      if (far(b) > 7 && flat(at(b), here) < 7 && aboard(b) < 2)
        wish(m, 'deliver', 1.5 * work, first(w, me, 'load', b), 'load it up');
    return;
  }
  const waiting = all.filter(e => e.goods && !e.stuff!.burning && !inZone(dest, place(me, e), 0.15));
  for (const g of waiting) {
    const on = g.item!.in,
      free = !on || (!on.walker && far(g) < 6 && !on.cart?.by);
    if (free) wish(m, 'fetch' + g.id, 0.85 * work, first(w, me, 'pickup', g), 'fetch goods');
  }
  for (const g of all) {
    const cart = g.goods && g.item!.in?.cart;
    if (cart && !cart.by && inZone(dest, at(g), 0.4))
      wish(m, 'fetch' + g.id, 0.95 * work, first(w, me, 'pickup', g), 'unload');
  }
  for (const b of carts) {
    if (far(b) <= 6 || !aboard(b)) continue;
    const ready = aboard(b) > 1 || !waiting.some(g => !g.item!.in && flat(at(g), at(b)) < 6); // full, or nothing left to add
    wish(m, 'haul', (ready ? 1.35 : 0.35) * work, first(w, me, 'tow', b), 'pull the load');
  }
}

/** Out in the open: bring useful things to the camp. */
function gathering(m: Mull) {
  const { w, me, here, held } = m,
    { home } = me.agent;
  if (w.nav) return;
  const useful = (e: Entity) =>
    !!e.item && ['wood', 'food', 'crate', 'fuel'].includes(e.item.kind) && !e.stuff!.burning;
  if (held) {
    if (!useful(held)) return;
    const spot = flat(here, home) < 5 ? openFloor(w, me, home, 2.6) : beside(home, here, 2.6);
    wish(m, 'gather', 0.9 * m.temper.work, first(w, me, 'putdown', held, spot), 'bring it home');
    return;
  }
  for (const e of m.all) {
    const d = flat(at(e), home);
    if (useful(e) && !e.item!.in && d > 5 && d < 34)
      wish(m, 'gather' + e.id, 0.42 * m.temper.work, first(w, me, 'pickup', e), `fetch the ${e.name}`);
  }
}

/** Things that live somewhere and are not there, or are lying on their side. */
function tidying(m: Mull) {
  const { w, me, held } = m,
    bother = 0.5 * m.temper.tidy;
  for (const e of m.all) {
    if (!e.home || (e.item!.in && e !== held)) continue;
    if (e === held) wish(m, 'put back' + e.id, 0.8, first(w, me, 'putdown', e, e.home), 'put it back');
    else if (flat(place(me, e), e.home) > 1.2)
      wish(m, 'put back' + e.id, bother, first(w, me, 'pickup', e), 'put it back');
    else if (e.pail && tilt(e) > 0.6) wish(m, 'stand' + e.id, bother, first(w, me, 'upright', e), 'stand it up');
  }
}

/** Nothing pressing: have a look about, or go and see someone they are not cross with. */
function idling(m: Mull) {
  const { w, me, here, held } = m;
  if (held) {
    if (!held.cart && !m.wishes.length)
      wish(m, 'set down', 0.2, first(w, me, 'putdown', held, openFloor(w, me)), 'set it down');
    return;
  }
  const t = me.agent.task,
    going = t?.key === 'wander' && t.point && flat(t.point, here) > 0.9 ? t.point : null;
  goThere(m, 'wander', going ? 0.15 : 0.12, going ?? somewhere(w, me), 'look around');
}

function somewhere(w: World, me: Me): P2 {
  const friend = w
    .with('walker')
    .filter(
      o =>
        o !== me &&
        (o.agent || o === w.me) &&
        !o.inside &&
        (me.walker.mood.get(o.id) ?? 0) < 0.3 &&
        flat(at(o), me.agent.home) < 20,
    );
  if (friend.length && rnd(0, 1) < 0.35) {
    const f = at(friend[Math.floor(rnd(0, friend.length))]);
    return { x: f.x + rnd(-1.4, 1.4), z: f.z + rnd(-1.4, 1.4) };
  }
  for (let i = 0; i < 40; i++) {
    const p = w.nav
      ? { x: rnd(-w.nav.halfX, w.nav.halfX), z: rnd(-w.nav.halfZ, w.nav.halfZ) }
      : { x: me.agent.home.x + rnd(-9, 9), z: me.agent.home.z + rnd(-9, 9) };
    if ((w.nav?.clearance(p) ?? 1) > 0.8 && !w.land.boxesNear(p, 1.5).length) return p;
  }
  return me.agent.home;
}

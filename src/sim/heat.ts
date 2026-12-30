// Heat. Anything can be near a fire, so anything can get hot, and what is made of the right stuff catches.
// Nothing here knows about campfires: a campfire is some logs that are burning.
import { Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { Entity, Stuff, With } from './parts';
import { BURNT, COOKED, MATTER, stuff } from './matter';
import { type World, at, flat, speed, seat } from './world';
import { blast } from './crossings';
import { light, putOut, burning } from './fire';
import { push, knock, hurt, open, fell } from './harm';
import { nearestOn } from './links';
import { RULES } from './rules';
import type { Box } from './land';
import { SOAKED } from './life';
import { smothered } from './gear';

/** Heat that reaches something d metres away from a fire of this size. */
export const reach = (size: number) => 1.1 + size * 1.3;

const flux = (size: number, d: number) => size * 2.2 * clamp(1 - Math.max(0, d) / reach(size), 0, 1) ** 2;

const thick = (e: Entity) => (e.van ? 1.1 : e.body ? Math.min(e.body.half.x, e.body.half.z) : 0.3);

function gap(a: Entity, b: Entity) {
  const d = radiantGap(a, b);
  return d > 0 && touching(a, b) ? 0 : d;
}

/** Check the current poses, including carried bodies with disabled colliders. */
function touching(a: Entity, b: Entity) {
  const x = a.body,
    y = b.body;
  if (!x || !y || seat(a) || seat(b)) return false;
  const skin = RULES.heatContact,
    reach = x.half.length() + y.half.length() + skin;
  return (
    x.pos.distanceToSquared(y.pos) <= reach * reach &&
    x.col.shape.contactShape({ x: 0, y: 0, z: 0 }, x.q, y.col.shape, y.pos.clone().sub(x.pos), y.q, skin) !== null
  );
}

/** Approximate how far heat has to travel. The van is measured to its box. */
function radiantGap(a: Entity, b: Entity) {
  if ((a.van && !b.van) || (b.rope && !a.rope)) return radiantGap(b, a);
  const p = a.rope?.line ? nearestOn(a.rope.line, at(b)) : at(a); // all along it
  if (b.van) {
    const q = p.clone().sub(b.body!.pos).applyQuaternion(b.body!.q.clone().invert()),
      h = b.body!.half;
    return (
      Math.hypot(Math.max(0, Math.abs(q.x) - h.x), Math.max(0, Math.abs(q.y) - h.y), Math.max(0, Math.abs(q.z) - h.z)) -
      thick(a)
    );
  }
  if (b.tree) return toTree(p, b.tree) - thick(a);
  if (a.tree) return toTree(at(b), a.tree) - thick(b);
  return p.distanceTo(at(b)) - thick(a) - thick(b);
}

const toTree = (p: Vector3, tree: Box[]) =>
  Math.min(
    ...tree.map(b =>
      Math.hypot(
        Math.max(0, Math.abs(p.x - b.x) - b.w / 2),
        Math.max(0, Math.abs(p.y - b.y) - b.h / 2),
        Math.max(0, Math.abs(p.z - b.z) - b.d / 2),
      ),
    ),
  );

/** Ten times a second: fires warm what is near, hot things catch, burning things burn down. */
export function heat(w: World, dt: number) {
  w.warmth += dt;
  if (w.warmth < 0.1) return;
  const h = w.warmth,
    fires = burning(w);
  w.warmth = 0;
  for (const e of w.with('stuff')) if (!soak(w, e, h)) warm(w, e, fires, h);
  for (const f of fires) if (rnd(0, 1) < h) w.water.take(at(f), 0.8, 0.02 * f.stuff.size); // boils off what is lying close
  for (const f of fires) warmTrees(w, f, fires, h);
  for (const e of fires) if (!e.dead) burn(w, e, h);
}
/** Standing in water. True if that, or already burning, means there is nothing more to warm. */
function soak(w: World, e: With<'stuff'>, h: number) {
  const s = e.stuff,
    p = at(e),
    foot = p.y - (e.body?.half.y ?? 0) - (e.walker?.lift ?? 0);
  const deep = !e.tree && !!e.body && w.land.level(p.x, p.z) > p.y - e.body.half.y,
    dry = e.item?.in || e.tree || foot > w.land.y(p.x, p.z) + 0.3,
    floor = deep ? 1 : dry ? 0 : w.water.at(p);
  s.wet = Math.max(e.walker && !s.machine && !deep ? Math.min(floor, SOAKED) : floor, s.wet - h * 0.012); // a puddle only gets to their feet
  if (s.burning) {
    if (floor > 0.4) {
      w.water.take(p, 0.5, 0.05 * s.size);
      if (rnd(0, 1) < h * 4) putOut(w, e);
    }
    return true;
  }
  if (!s.machine || !e.mind || s.wet <= 0.4 || e.mind.state === 'dizzy') return false;
  e.mind.state = 'dizzy';
  e.mind.until = w.t + 4;
  s.wet = 0; // robots and water
  hurt(w, e, 0.12, null);
  w.emit('startled', { who: e, hard: 2 });
  return !!e.dead;
}
/** Heat from every fire near enough, and what it does to this. */
function warm(w: World, e: With<'stuff'>, fires: readonly With<'stuff'>[], h: number) {
  const s = e.stuff;
  let got = 0;
  for (const f of fires) if (flat(at(f), at(e)) < 9) got += flux(f.stuff.size, gap(f, e));
  s.wet = Math.max(0, s.wet - got * h * 0.12); // wet things have to dry first
  s.heat += (got * (1 - s.wet) - s.heat) * Math.min(1, h / s.slow);
  if (s.heat > s.catches) {
    const from = fires.length ? fires.reduce((a, b) => (gap(b, e) < gap(a, e) ? b : a)) : null;
    s.by = from?.item?.last ?? from?.stuff.by ?? null;
    light(w, e);
  }
  if (s.edible && s.heat > 0.45) cook(w, e, h);
  if (e.item && e.mind && !e.walker && s.heat > 0.6) e.mind.alarm = 1; // no crate would mind
  if (s.machine && s.heat > 1.6) hurt(w, e, h * 0.05, null);
}
function cook(w: World, e: With<'stuff'>, h: number) {
  e.stuff.done += h;
  const { done } = e.stuff,
    now = done > BURNT ? 'burnt food' : done > COOKED ? 'cooked food' : 'food';
  if (e.name === now) return;
  e.name = now;
  w.emit('cooked', { item: e });
}
/** Trees are part of the ground until they catch. Then they are things like any other. */
function warmTrees(w: World, f: Entity, fires: readonly With<'stuff'>[], h: number) {
  const slow = Math.min(1, h / MATTER.tree.slow / fires.length ** 0.5); // each fire near it comes through here once
  for (const [key, tree] of treesNear(w, at(f), 7)) {
    if (w.burningTrees.has(key)) continue;
    let got = 0;
    for (const o of fires) {
      if (flat(at(o), tree[0]) >= 9) continue;
      got += flux(o.stuff.size, o.tree ? flat(at(o), tree[0]) - 2 : toTree(at(o), tree) - thick(o));
    }
    const was = w.treeHeat.get(key) ?? 0,
      now = was + (got - was) * slow;
    w.treeHeat.set(key, now);
    if (now <= MATTER.tree.catches) continue;
    const e = w.add('tree', 'blaze', { at: new Vector3(tree[1].x, tree[1].y, tree[1].z), tree, stuff: stuff('tree') });
    w.burningTrees.add(key);
    light(w, e);
  }
}
function treesNear(w: World, p: Vector3, r: number) {
  const out = new Map<string, Box[]>();
  for (const b of w.land.boxesNear(p, r)) if (b.tree) out.set(b.tree, [...(out.get(b.tree) ?? []), b]);
  for (const [k, t] of out) if (t.length < 2) out.delete(k);
  return out;
}

/** Metres a fire is heard from. */
export const crackle = (s: Stuff) => 4 + s.size * 7;

function burn(w: World, e: With<'stuff'>, h: number) {
  const s = e.stuff;
  s.left -= h;
  if (s.size < 1.7 && rnd(0, 1) < h * 1.5 && smothered(w, e)) return putOut(w, e);
  if (rnd(0, 1) < h) w.noise(at(e), crackle(s), null); // it crackles, and that carries
  if (e.walker) {
    hurt(w, e, h * 0.045, null);
    if (e.dead) return;
    if ((e.walker.state !== 'up' && e.walker.t > 0.4) || (e.walker.want.careful && rnd(0, 1) < h * 1.2)) {
      putOut(w, e);
      return;
    } // rolling on the ground, or patting it out
  }
  if (e.van && speed(e) > 9) s.left -= h * 2; // the wind of driving
  if (s.left > 0) return;
  if (s.fuels) return explode(w, e, 1);
  if (e.walker || e.van) {
    putOut(w, e);
    return;
  }
  if (e.tree) {
    w.remove(e);
    fell(w, e.tree[0].tree!, { x: rnd(-1, 1), z: rnd(-1, 1) }, true);
    return;
  }
  if (s.holds) {
    open(w, e, null);
    return;
  }
  w.emit('ash', { who: e });
  if (!e.trunk) w.remove(e); // a trunk breaks up by itself
}

export function explode(w: World, e: Entity, power: number) {
  const p = at(e).clone(),
    r = 7 * power,
    by = e.stuff?.by ?? e.item?.last ?? null; // whoever lit it, or put it there
  blast(w, p, 3.5 * power, by);
  w.remove(e);
  w.noise(p, 65, null, { id: e.id, of: ['metal', 'earth'], mass: 400 });
  w.emit('boom', { at: p });
  for (const o of w.with('body')) {
    if (o === e || seat(o) || o.dead) continue;
    const d = at(o).distanceTo(p) - (o.van ? 1.5 : 0),
      k = 1 - Math.max(0, d) / r;
    if (k <= 0) continue;
    const f = flat(at(o), p) || 1,
      dir = { x: (at(o).x - p.x) / f, z: (at(o).z - p.z) / f };
    if (o.stuff) o.stuff.heat += k * 1.5;
    if (o.item?.in) continue;
    push(o, dir, k * (o.van ? 7 : 13), k * (o.van ? 6 : 9));
    if (o.walker) {
      knock(o, dir, k * 2.2);
      hurt(w, o, k * 0.55, by === o ? null : by);
    } else if (k > 0.45 && o.stuff?.holds) open(w, o, null);
  }
  for (const [key, t] of treesNear(w, p, 4))
    if (!w.burningTrees.has(key)) fell(w, key, { x: t[0].x - p.x, z: t[0].z - p.z }, true);
}

/** Moving air: pushes light things about, and blows small fires out if it is strong enough. */
export function wind(w: World, from: Vector3, r: number, power: number, dt: number, by: Entity) {
  for (const o of w.with('body')) {
    if (o === by || o.item?.in || o.body.pos.y > from.y + 0.5 || from.y - o.body.pos.y > 7) continue;
    const dx = o.body.pos.x - from.x,
      dz = o.body.pos.z - from.z,
      d = Math.hypot(dx, dz) || 0.1,
      k = 1 - d / r;
    if (k <= 0) continue;
    const a = power * k * Math.min(1, 14 / o.body.mass) * dt;
    push(o, { x: dx / d, z: dz / d }, a, a * 0.45);
    if (o.walker) knock(o, { x: dx / d, z: dz / d }, a * 0.08);
    if (o.stuff?.burning && !o.trunk && power > 60 && rnd(0, 1) < k * dt * 1.1) putOut(w, o);
  }
}

// Pushes, knocks, injuries, and things breaking.
import { Quaternion, Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { P2, Entity } from './parts';
import { facing, flat, type World, seat } from './world';
import { chunk, thing, type Kind, pick } from './make';
import { gapTo, pieceAt, snapped, strike } from './structures';
import { drop } from './hands';
import { blame } from './grudges';
import { RULES, VESSEL } from './rules';
import { hit } from './sounds';

export function push(e: Entity, d: P2, v: number, up = 0) {
  const b = e.body!;
  if (e.item?.in || e.rope?.b) return; // whoever has them takes it
  b.rb.applyImpulse({ x: d.x * v * b.mass, y: up * b.mass, z: d.z * v * b.mass }, true);
}

export function knock(e: Entity, d: P2, by: number) {
  const s = e.walker!;
  s.lean.x += d.x * by;
  s.lean.z += d.z * by;
}

export function hurt(w: World, e: Entity, amount: number, by: Entity | null) {
  const s = e.walker;
  if (!s || amount <= 0 || seat(e)) return;
  s.strength -= amount;
  w.emit('hurt', { who: e, by, amount });
  if (s.strength > 0) return;
  s.strength = 0;
  if (!e.stuff?.machine) {
    if (s.out <= 0 && s.state === 'up') knock(e, { x: rnd(-1, 1), z: rnd(-1, 1) }, 3);
    s.out = RULES.out; // people are only knocked out
    return;
  }
  // Machines are broken for good, and what they ran on is left
  for (const i of [...s.load]) drop(w, i);
  const p = e.body!.pos.clone();
  w.emit('died', { who: e });
  w.remove(e);
  thing(w, 'battery', { x: p.x + 0.8, z: p.z }, p.y - 0.3);
  chunk(w, 'iron', p, new Vector3(0.5, 0.15, 0.3), new Quaternion());
}

/** What may be in a crate. */
const INSIDE: Kind[] = ['food', 'food', 'rope', 'cord', 'wire', 'bottle', 'tarp', 'horn', 'pad', 'fan', 'battery'];

/** A crate gives up what is in it. */
export function open(w: World, e: Entity, by: Entity | null) {
  if (e.dead) return;
  const p = e.body!.pos.clone(),
    hot = e.stuff!.burning ? 0.7 : 0;
  w.noise(p, 9, by, hit(w, e));
  w.emit('broke', { item: e });
  w.remove(e);
  for (let i = 0; i < 2; i++) {
    const at = { x: p.x + rnd(-0.3, 0.3), z: p.z + rnd(-0.3, 0.3) };
    thing(w, pick(INSIDE), at, p.y - 0.1 + i * 0.3).stuff!.heat = hot;
  }
}

/** Something goes off there. What is near is thrown, hurt and broken, and set light to if it was hot. */
export function boom(w: World, p: Vector3, power: number, hot: boolean, by: Entity | null, but?: Entity) {
  const r = 7 * power;
  w.noise(p, 65 * power, null, { id: 0, of: ['metal', 'earth'], mass: 400 });
  w.emit('boom', { at: p, hot });
  for (const b of w.land.boxesNear(p, r + 4)) {
    const k = 1 - gapTo(b, p) / (r * 0.6);
    if (k > 0) strike(w, b, 30 * power * k, { x: b.x - p.x, z: b.z - p.z }, by);
  }
  for (const o of w.near(p, r + 2)) {
    if (o === but || seat(o) || o.dead) continue;
    const d = o.body!.pos.distanceTo(p) - (o.van ? 1.5 : 0),
      k = 1 - Math.max(0, d) / r;
    if (k <= 0) continue;
    const f = flat(o.body!.pos, p) || 1,
      dir = { x: (o.body!.pos.x - p.x) / f, z: (o.body!.pos.z - p.z) / f };
    if (hot && o.stuff) o.stuff.heat += k * 1.5;
    if (o.item?.in) continue;
    const m = Math.min(1, 160 / o.body!.mass) ** 0.5; // the heavy hardly notice
    push(o, dir, k * 13 * m * power, k * 9 * m * power);
    if (o.walker) {
      knock(o, dir, k * 2.2);
      hurt(w, o, k * 0.55 * power, by === o ? null : by);
    } else if (k > 0.45 && o.stuff?.holds) open(w, o, by);
    else if (k > 0.6) puncture(w, o);
  }
}

/** There is a hole in it now, if there is anything to get out. */
export function puncture(w: World, e: Entity) {
  if (e.gas) {
    if (!e.jet) w.emit('leaks', { item: e });
    e.jet = true;
  }
  const l = e.liquid;
  if (!l || e.pail || l.amount <= 0) return;
  l.hole = Math.min(6, (l.hole ?? 0) + VESSEL.hole);
  w.emit('leaks', { item: e });
}

/** It lands on or runs into whatever stands there. */
export function ram(w: World, e: Entity, by: Entity | null) {
  const b = e.body!,
    v = b.out.length() || 1,
    way = b.out.clone().divideScalar(v),
    blow = (b.rb.mass() * Math.min(v, b.jolt.length())) / RULES.ram,
    r = Math.min(b.half.length(), Math.max(b.half.x, b.half.z));
  if (blow < 0.4) return;
  const c = pieceAt(w, b.pos.clone().addScaledVector(way, r * 0.7), 0.5 + r * 0.6);
  if (c) strike(w, c, blow, way, by);
}

/** Things that land hard break, and hurt whoever they land on. */
export function impacts(w: World) {
  for (const e of w.with('item')) {
    if (e.item.in || e.rope?.b || !e.body || (e.walker && !e.item.thrown)) continue;
    const b = e.body,
      hard = b.jolt.length(),
      was = b.out.length(),
      t = e.item.thrown;
    if (hard < 2.2) {
      if (t && w.t - t.t > 3 && !e.walker) e.item.thrown = null;
      continue;
    }
    const loud = hard * Math.max(1, b.mass / 16) ** RULES.thud;
    if (loud > 3) w.noise(b.pos, clamp(loud * 1.7, 4, 18), t?.by ?? null, hit(w, e));
    if (hard > 3) {
      w.emit('crash', { who: e, hard });
      ram(w, e, t?.by ?? null);
      if (e.dead) continue;
    }
    if (was > 3)
      for (const o of w.near(b.pos, b.half.x + 2))
        if (
          o !== e &&
          o.walker &&
          !seat(o) &&
          !o.item?.in &&
          !(t && o === t.by && w.t - t.t < 0.4) &&
          o.walker.let !== e.id && // they put it down themselves
          Math.hypot(o.body!.pos.x - b.pos.x, o.body!.pos.z - b.pos.z) < o.body!.half.x + b.half.x + 0.3 &&
          Math.abs(o.body!.pos.y - b.pos.y) < o.body!.half.y + b.half.y + 0.4
        ) {
          const m = b.mass * was,
            d = { x: b.out.x / was, z: b.out.z / was };
          knock(o, d, (m / o.body!.mass) * 1.4);
          hurt(w, o, m / 330, t?.by ?? null);
          if (!t && m > 40) blame(w, o, e);
        }
    if (e.walker) continue; // people pick themselves up, in people.ts
    if (t) e.item.thrown = null;
    if (hard < RULES.bursts) continue;
    if (e.stuff?.holds) open(w, e, t?.by ?? null);
    else if (e.liquid || (e.gas && hard > RULES.bursts * 1.4)) puncture(w, e);
    else if (hard > RULES.splits && e.stuff?.splits) snapped(w, e);
  }
}

/** Left button: throw the top of the stack, or shove if there is nothing to throw. */
export function shove(w: World, who: Entity, dir: P2 = facing(who)) {
  const s = who.walker!,
    b = who.body!;
  if (who.item?.in || s.state !== 'up' || s.acting || w.t - s.hitAt < 0.45) return;
  s.hitAt = w.t;
  s.yaw = Math.atan2(dir.x, dir.z);
  w.emit('swung', { who });
  const top = s.load.at(-1);
  if (top) {
    // How far depends on who throws and what it weighs. The living jump as you let go, so they fly higher.
    const v = 11 / (1 + (top.body!.mass / 26) * (60 / b.mass) * (top.walker ? 0.5 : 1)),
      up = top.walker ? 7.5 : 3.2;
    drop(
      w,
      top,
      new Vector3(
        b.pos.x + dir.x * 0.75,
        b.pos.y + (top.walker ? b.half.y + top.body!.half.y + 0.2 : 0.55),
        b.pos.z + dir.z * 0.75,
      ),
      new Vector3(b.vel.x + dir.x * v, up, b.vel.z + dir.z * v),
    );
    top.item!.thrown = { by: who, t: w.t };
    top.item!.last = who;
    if (top.walker) {
      top.walker.yaw = s.yaw;
      top.walker.t = 0;
      top.walker.jumped = w.t;
    }
    s.lean.x -= dir.x * top.body!.mass * 0.008;
    s.lean.z -= dir.z * top.body!.mass * 0.008;
    return;
  }
  const reach = b.half.x + 0.95,
    m = { x: b.pos.x + dir.x * reach * 0.6, z: b.pos.z + dir.z * reach * 0.6 },
    weight = Math.min(180, b.mass) * s.might; // no blow has more than so much behind it
  for (const e of w.with('body'))
    if (
      e !== who &&
      !e.van &&
      !seat(e) &&
      !e.item?.in &&
      e !== s.towing &&
      flat(e.body.pos, m) < reach * 0.6 + e.body.half.x &&
      Math.abs(e.body.pos.y - b.pos.y) < 1.2
    ) {
      push(e, dir, 4 * Math.min(1.6, (b.mass * s.might) / e.body.mass), 1.2);
      if (e.item) e.item.last = who;
      if (e.walker) {
        knock(e, dir, (0.75 * weight) / e.body.mass);
        hurt(w, e, (0.13 * weight) / 60, who);
      }
    }
  const c = pieceAt(w, { x: m.x, y: b.pos.y, z: m.z }, 0.6);
  if (c) strike(w, c, (weight / 60) * 1.05, dir, who);
}

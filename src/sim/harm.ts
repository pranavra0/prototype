// Pushes, knocks and injuries.
import { Vector3 } from 'three';
import { clamp, rnd } from '../math';
import { burden, drop, take } from './hands';
import type { Entity, P2 } from './parts';
import { RULES } from './rules';
import { hit } from './sounds';
import { facing, flat, type World } from './world';

export function push(e: Entity, d: P2, v: number, up = 0) {
  const b = e.body;
  if (e.item?.in || e.rope?.b) return; // whoever has them takes it
  b.rb.applyImpulse({ x: d.x * v * b.mass, y: up * b.mass, z: d.z * v * b.mass }, true);
}

export function knock(e: Entity, d: P2, by: number) {
  const s = e.walker!;
  s.lean.x += d.x * by;
  s.lean.z += d.z * by;
}

export function hurt(w: World, e: Entity, amount: number) {
  const s = e.walker;
  if (!s || amount <= 0) return;
  s.strength -= amount;
  w.emit('hurt', { who: e, amount });
  if (s.strength > 0) return;
  s.strength = s.whole * RULES.revived; // nobody dies: over they go, and get up again
  if (s.state === 'up') knock(e, { x: rnd(-1, 1), z: rnd(-1, 1) }, 3);
}

/** Things that land hard are heard, and hurt whoever they land on. */
export function impacts(w: World) {
  for (const e of w.with('item')) {
    if (e.item.in || e.rope?.b || (e.walker && !e.item.thrown)) continue;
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
    if (hard > 3) w.emit('crash', { who: e, hard });
    if (was > 3)
      for (const o of w.near(b.pos, b.half.x + 2))
        if (
          o !== e &&
          o.walker &&
          !o.item?.in &&
          !(t && o === t.by && w.t - t.t < 0.4) &&
          o.walker.let !== e.id && // they put it down themselves
          flat(o.body.pos, b.pos) < o.body.half.x + b.half.x + 0.3 &&
          Math.abs(o.body.pos.y - b.pos.y) < o.body.half.y + b.half.y + 0.4 &&
          o.body.pos.clone().sub(b.pos).normalize().dot(b.out) > 3 // it came at them, and not they at it
        ) {
          const m = b.mass * was;
          knock(o, { x: b.out.x / was, z: b.out.z / was }, (m / o.body.mass) * 1.4);
          hurt(w, o, m / 330);
        }
    if (t && !e.walker) e.item.thrown = null; // people pick themselves up, in people.ts
  }
}

/** How fast and how far that goes when they throw it. The living jump as you let go, so they fly higher. */
export function toss(who: Entity, t: Entity) {
  const along = RULES.throws / (1 + (burden(t) / RULES.hurls) * (60 / who.body.mass) ** 0.5 * (t.walker ? 0.5 : 1)),
    up = t.walker ? 7.5 : 5.5,
    from = who.body.half.y + (t.walker ? who.body.half.y + t.body.half.y : 0) + 0.6; // over the ground
  return { along, up, far: (along * (up + Math.sqrt(up ** 2 + 2 * RULES.gravity * from))) / RULES.gravity };
}

/** What is on the other end of the rope they hold, if they can throw that and keep the rope. */
function onLine(w: World, who: Entity) {
  const id = who.walker!.load.at(-1)?.rope?.a?.id,
    t = id && w.entities.get(id);
  return t && !t.item?.in && !t.walker && !t.ties?.length && flat(t.body.pos, who.body.pos) < 2.2 ? t : null;
}

/** Throw what you hold, no further than that, or shove if there is nothing to throw. */
export function shove(w: World, who: Entity, dir: P2 = facing(who), far = Infinity) {
  const s = who.walker!,
    b = who.body;
  if (who.item?.in || s.state !== 'up' || s.acting || w.t - s.hitAt < 0.45) return;
  s.hitAt = w.t;
  s.yaw = Math.atan2(dir.x, dir.z);
  w.emit('swung', { who });
  const tip = onLine(w, who);
  if (tip) take(w, who, tip);
  const top = s.load.at(-1);
  if (top) {
    const t = toss(who, top),
      v = t.along * Math.min(1, far / t.far),
      { pos, q } = top.body,
      low = pos.y < b.pos.y + b.half.y, // from their back it has to get past them first
      from = low ? new Vector3(b.pos.x + dir.x * 0.75, b.pos.y + 0.55, b.pos.z + dir.z * 0.75) : pos,
      kilos = burden(top);
    drop(w, top, { pos: from, q }, new Vector3(b.vel.x + dir.x * v, t.up, b.vel.z + dir.z * v));
    top.item!.thrown = { by: who, t: w.t };
    if (top.walker) {
      top.walker.yaw = s.yaw;
      top.walker.t = 0;
      top.walker.jumped = w.t;
    }
    push(who, dir, (-0.15 * v * kilos) / b.mass);
    return;
  }
  const reach = b.half.x + 0.95,
    m = { x: b.pos.x + dir.x * reach * 0.6, z: b.pos.z + dir.z * reach * 0.6 };
  for (const e of w.near(m, reach + 3)) {
    if (
      e === who ||
      e.item?.in ||
      flat(e.body.pos, m) > reach * 0.6 + e.body.half.x ||
      Math.abs(e.body.pos.y - b.pos.y) > 1.2
    )
      continue;
    push(e, dir, 4 * Math.min(1.6, b.mass / burden(e)), 1.2);
    if (!e.walker) continue;
    knock(e, dir, (0.75 * b.mass) / e.body.mass);
    e.walker.climb = undefined;
  }
}

// Up and down a rope that hangs from something. Slowly, with empty hands, and only for as long as it holds.
import { Vector3 } from 'three';
import { start } from './actions';
import { strained } from './links';
import type { Entity, P2, With } from './parts';
import { CLIMB } from './rules';
import { flat, footing, type World } from './world';

/** The part of a rope that hangs, if any does: where it comes over the edge, and where it ends. */
export function hanging(e: Entity): { top: Vector3; end: Vector3; out: P2 } | null {
  const r = e.rope;
  if (!r?.a || r.b || !r.line || e.item?.in || e.stuff!.burning) return null;
  const top = r.line.at(-2)!,
    end = r.line.at(-1)!;
  if (top.y - end.y < CLIMB.least) return null;
  let x = end.x - top.x,
    z = end.z - top.z;
  if (Math.hypot(x, z) < 0.25 && r.line.length > 2) {
    x = top.x - r.line[0].x;
    z = top.z - r.line[0].z;
  }
  const d = Math.hypot(x, z) || 1;
  return { top, end, out: { x: x / d, z: z / d } };
}

const feetOf = (e: Entity) => e.body!.pos.y - e.body!.half.y - e.walker!.lift;

/** Metres to where someone could take hold of it, from above or from below. */
export function holdOf(e: Entity, who: Entity) {
  const h = hanging(e),
    feet = feetOf(who);
  if (!h) return 99;
  const at = (p: Vector3) => (feet > p.y - 2.2 && feet < p.y + 1.2 ? flat(p, who.body!.pos) : 99);
  return Math.min(at(h.top), at(h.end));
}

/** Everyone on a rope, after their legs have had their say. */
export function climbing(w: World, dt: number) {
  const weight = new Map<Entity, number>();
  for (const e of w.with('walker')) {
    const s = e.walker;
    if (s.climb === undefined) continue;
    const rope = w.entities.get(s.climb),
      h = rope && hanging(rope),
      feet = feetOf(e);
    if (!h || s.state !== 'up' || e.item?.in || s.load.length || s.want.jump) {
      s.climb = undefined; // it burned, somebody untied it, or a knock took them off
      continue;
    }
    const i = s.want,
      { top, end, out } = h,
      m = Math.hypot(i.x, i.z),
      way = m < 0.2 ? 0 : -(i.x * out.x + i.z * out.z) / m,
      up = Math.abs(way) < 0.25 ? 0 : Math.sign(way),
      low = Math.max(end.y - 0.4, w.land.y(end.x, end.z));
    if (up < 0 && (feet < low + 0.15 || s.grounded) && feet < top.y - 1) {
      s.climb = undefined;
      continue;
    }
    weight.set(rope, (weight.get(rope) ?? 0) + e.body!.mass);
    const b = e.body!,
      k = Math.min(1, Math.max(0, (top.y - feet) / (top.y - end.y || 1))),
      over = feet > top.y + 0.1,
      side = over ? -1.2 : b.half.x + 0.12, // over the edge and in, or beside the wall
      x = top.x + (end.x - top.x) * k + out.x * side - b.pos.x,
      z = top.z + (end.z - top.z) * k + out.z * side - b.pos.z;
    if (over && (s.grounded || x * out.x + z * out.z > -0.3)) {
      s.climb = undefined;
      continue;
    }
    b.rb.setLinvel({ x: x * 5, y: over ? 0.4 : up * CLIMB.pace * (up < 0 ? 1.5 : 1), z: z * 5 }, true);
    s.air = 0;
    s.lean.x = s.lean.z = 0;
    s.yaw = Math.atan2(-out.x, -out.z);
    if (up) s.phase += dt * 1.6;
  }
  for (const [rope, kilos] of weight) strained(w, rope, kilos, dt);
}

/** If there is a rope that goes where they want to be, they take it. True while they do. Whoever has their hands full cannot. */
export function byRope(w: World, me: Entity, to: P2, walk: (to: P2) => void): boolean {
  const s = me.walker!,
    ropes = w.with('rope');
  if (!ropes.length || w.nav || s.load.length || s.towing || s.acting) return false;
  const feet = feetOf(me),
    high = to.on ?? w.land.y(to.x, to.z),
    on = s.climb !== undefined && w.entities.get(s.climb);
  if (on) {
    const h = hanging(on);
    if (!h) return false;
    const k = high > (h.top.y + h.end.y) / 2 ? -1 : 1;
    s.want.x = h.out.x * k;
    s.want.z = h.out.z * k;
    return true;
  }
  if (Math.abs(high - feet) < CLIMB.least) return false;
  const p = me.body!.pos,
    far = flat(p, to);
  let best: { e: With<'rope'>; p: Vector3 } | null = null,
    least = far * 1.6 + 14;
  for (const e of ropes) {
    const h = flat(e.body!.pos, p) < CLIMB.sees ? hanging(e) : null;
    if (!h) continue;
    const [from, there] = high > feet ? [h.end, h.top] : [h.top, h.end];
    if (Math.abs(from.y - feet) > 2.2 || Math.abs(there.y - high) > Math.abs(feet - high) * 0.6) continue;
    const d = flat(p, from) + flat(there, to);
    if (d < least) {
      least = d;
      best = { e, p: from };
    }
  }
  if (!best) return false;
  // One at a time, or they knock each other off
  const busy = w.near(best.p, 3).some(o => o !== me && o.walker?.climb === best.e.id);
  if (holdOf(best.e, me) > 0.95) walk({ x: best.p.x, z: best.p.z, on: footing(w, me).on });
  else if (busy) s.want.x = s.want.z = 0;
  else start(w, me, 'climb', best.e);
  return true;
}

// What was left over from the buildings and the machines, and still works: things that can be switched on, and cloth that
// catches the air. What a winch does is in links.ts, as it is a rope. Whoever has them, or nobody.
import { Vector3 } from 'three';
import { clamp } from '../math';
import type { Entity, P2 } from './parts';
import { GEAR, RULES } from './rules';
import { flat, seat, tilt, type World } from './world';

/** Every step. */
export function gears(w: World, dt: number) {
  const second = Math.floor(w.t / GEAR.wail) !== Math.floor((w.t - dt) / GEAR.wail);
  for (const e of w.with('gear')) {
    const g = e.gear;
    if (!g.on) continue;
    if (g.lifts) lifting(w, e, g.lifts, dt);
    if (g.loud && second) w.noise(e.body!.pos, g.loud, e.item!.last, { id: e.id, of: ['metal'], mass: 300 });
  }
  for (const e of w.with('sail')) falling(e, e.sail, dt);
}

/** Pushes itself off the ground below, or off water, with whatever it lies in, is tied to or has on top of it. */
function lifting(w: World, e: Entity, most: number, dt: number) {
  const by = e.item!.in;
  if (by?.walker) return;
  const { pos, half, q } = e.body!,
    b = (by ?? e).body!,
    hit = w.phys.castRay(w.ray(pos, { x: 0, y: -1, z: 0 }), 4, true, w.R.QueryFilterFlags.ONLY_FIXED),
    floor = Math.max(w.land.y(pos.x, pos.z), w.land.level(pos.x, pos.z)),
    gap = Math.min(hit?.timeOfImpact ?? 9, pos.y - floor) - half.y,
    K = (most * RULES.gravity) / GEAR.give,
    v = b.rb.velocityAtPoint(w.inner(pos)).y,
    f = clamp((GEAR.hover - gap) * K - v * K * 0.1, 0, most * RULES.gravity);
  b.rb.applyImpulseAtPoint({ x: 0, y: f * dt, z: 0 }, w.inner(pos), true);
  e.touched = true;
  if (by) return void (by.touched = true);
  const fix = new Vector3(0, 1, 0).applyQuaternion(q).cross(new Vector3(0, 1, 0)), // it knows which way is up
    a = b.rb.angvel(),
    damp = Math.exp(-dt * 3);
  b.rb.setAngvel({ x: a.x * damp + fix.x * 40 * dt, y: a.y * damp, z: a.z * damp + fix.z * 40 * dt }, true);
}

/** Cloth spread out flat holds on to the air, so whoever hangs from it comes down slowly. */
function falling(e: Entity, area: number, dt: number) {
  const by = e.item!.in;
  if (by && (!by.walker || by.item?.in || by.walker.grounded)) return;
  const b = (by ?? e).body!;
  if (b.sub > 0.2) return;
  const n = new Vector3(0, 1, 0);
  if (!by) n.applyQuaternion(b.q);
  const v = b.rb.linvel(),
    into = v.x * n.x + v.y * n.y + v.z * n.z,
    f = Math.min(GEAR.air * area * into * into, (Math.abs(into) * b.mass * 0.4) / dt) * -Math.sign(into) * dt;
  b.rb.applyImpulse({ x: n.x * f, y: n.y * f, z: n.z * f }, true);
}

/** Cloth lies over it, so it gets no air. */
export const smothered = (w: World, f: Entity) =>
  w.anyNear(f.body?.pos ?? f.at!, 1.8, e => {
    if (!e.sail || e.item!.in || e.stuff!.burning || e === f || tilt(e) > 0.7) return false;
    const p = (f.body?.pos ?? f.at!).clone().sub(e.body!.pos),
      { half } = e.body!;
    return p.y < 0.25 && p.y > -1.2 && Math.abs(p.x) < half.x && Math.abs(p.z) < half.z;
  });

/** Whether a lamp shines there. */
export const lampAt = (w: World, p: P2, r: number) =>
  w
    .with('gear')
    .some(e => e.gear.on && !!e.gear.shines && !seat(e) && flat(e.body!.pos, p) < Math.min(r, e.gear.shines));

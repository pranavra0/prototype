// Deep water. It holds things up by how heavy they are for their size, and takes them along. What is heavier than water goes
// to the bottom. Everybody on their feet is held up in walking.ts by the same numbers.
import { Vector3 } from 'three';
import { clamp } from '../math';
import type { Entity } from './parts';
import { hurt } from './harm';
import { RULES } from './rules';
import type { World } from './world';

/** Weight for its size, next to water. Above 1 it sinks. With the living it is a matter of how heavy they are. */
export const dense = (e: Entity) =>
  (e.stuff?.dense ?? RULES.dense * (e.body!.mass / 60) ** 0.35) * (e.walker && e.walker.out > 0 ? 0.75 : 1);

/** Kilos the water holds up of something, all of it under. The water inside weighs nothing there. */
export const buoyancy = (e: Entity) => (e.liquid ? e.liquid.dry / dense(e) + e.liquid.amount : e.body!.mass / dense(e));

/** Everything loose that is in the water. */
export function floating(w: World, dt: number) {
  for (const e of w.with('body')) {
    const b = e.body;
    if (e.walker?.state === 'up' && !e.item?.in) continue;
    const was = b.sub;
    b.sub = 0;
    if (e.item?.in || e.rope?.b) continue;
    const level = w.land.level(b.pos.x, b.pos.z);
    if (level <= b.pos.y - b.half.length()) continue;
    const band = Math.max(0.06, Math.min(b.half.x, b.half.y, b.half.z)),
      up = (RULES.gravity * buoyancy(e) * dt) / 8,
      turn = new Vector3();
    for (const x of [-0.8, 0.8])
      for (const y of [-0.8, 0.8])
        for (const z of [-0.8, 0.8]) {
          const p = new Vector3(x * b.half.x, y * b.half.y, z * b.half.z).applyQuaternion(b.q),
            k = clamp((level - b.pos.y - p.y) / (2 * band) + 0.5, 0, 1);
          b.sub += k / 8;
          turn.x -= p.z * k * up;
          turn.z += p.x * k * up;
        }
    if (!b.sub) continue;
    plunge(w, e, was);
    const { rb } = b,
      v = rb.linvel(),
      run = w.land.current(b.pos.x, b.pos.z),
      m = rb.mass(), // with all that is in it
      along = m * (1 - Math.exp(-b.sub * RULES.drag * dt)),
      a = rb.angvel(),
      still = Math.exp(-b.sub * RULES.steady * dt);
    rb.applyImpulse(
      { x: (run.x - v.x) * along, y: b.sub * 8 * up - v.y * along * 1.5, z: (run.z - v.z) * along },
      true,
    );
    rb.setAngvel({ x: a.x * still, y: a.y * still, z: a.z * still }, true);
    rb.applyTorqueImpulse(turn, true);
    if (!e.walker && Math.hypot(v.x, v.z) > 0.2) e.touched = true; // it will not be where it was
  }
}

/** In it goes. */
export function plunge(w: World, e: Entity, was: number) {
  const hard = -e.body!.vel.y;
  if (was > 0 || hard < 2) return;
  w.noise(e.body!.pos, 4 + hard, e, { id: e.id, of: ['water'], mass: e.body!.mass });
  w.emit('splashed', { who: e, hard });
}

/** What the water does to the living: cold, tired, and out of breath with their head under. */
export function soaking(w: World, dt: number) {
  for (const e of w.with('walker')) {
    const s = e.walker,
      { sub } = e.body!;
    if (sub < 0.3 || e.item?.in || s.out > 0) continue;
    s.strength -=
      dt *
      (RULES.icy * s.chill * sub +
        (sub > 0.5 && !s.grounded ? RULES.tiring : 0) +
        (sub > 0.98 && !e.stuff?.machine ? RULES.breath : 0));
    if (s.strength <= 0 && e !== w.me) hurt(w, e, 1e-6, null);
  }
}

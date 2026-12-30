// Deep water. It holds things up by how heavy they are for their size, and takes them along. What is heavier than water goes
// to the bottom. Everybody on their feet is held up in walking.ts by the same numbers.
import { Vector3 } from 'three';
import { clamp } from '../math';
import { MATTER } from './matter';
import type { Entity } from './parts';
import { hurt } from './harm';
import { RULES } from './rules';
import type { World } from './world';

/** Weight for its size, next to water. Above 1 it sinks. With the living it is a matter of how heavy they are. */
export const dense = (e: Entity) =>
  (MATTER[e.look].dense ?? RULES.dense * (e.body.mass / 60) ** 0.35) * (e.walker?.state === 'down' ? 0.75 : 1);

/** Kilos the water holds up of something, all of it under. */
export const buoyancy = (e: Entity) => e.body.mass / dense(e);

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
    const sees = new Vector3(0, 1, 0).applyQuaternion(b.q.clone().invert()),
      high = (Math.abs(sees.x) * b.half.x + Math.abs(sees.y) * b.half.y + Math.abs(sees.z) * b.half.z) / 2, // of an eighth of it, from its middle
      up = (RULES.gravity * buoyancy(e) * dt) / 8,
      turn = new Vector3();
    for (const x of [-0.5, 0.5])
      for (const y of [-0.5, 0.5])
        for (const z of [-0.5, 0.5]) {
          const p = new Vector3(x * b.half.x, y * b.half.y, z * b.half.z).applyQuaternion(b.q),
            k = clamp((level - b.pos.y - p.y) / (2 * high) + 0.5, 0, 1);
          b.sub += k / 8;
          turn.x -= p.z * k * up;
          turn.z += p.x * k * up;
        }
    if (!b.sub) continue;
    plunge(w, e, was);
    const { rb } = b,
      v = rb.linvel(),
      run = w.land.current(b.pos.x, b.pos.z),
      m = b.sub * buoyancy(e), // what it has to push aside
      along = m * RULES.drag * dt,
      a = rb.angvel(),
      still = Math.exp(-b.sub * RULES.steady * dt);
    rb.applyImpulse(
      { x: (run.x - v.x) * along, y: b.sub * 8 * up - v.y * m * RULES.heave * dt, z: (run.z - v.z) * along },
      true,
    );
    rb.setAngvel({ x: a.x * still, y: a.y * still, z: a.z * still }, true);
    rb.applyTorqueImpulse(turn, true);
  }
}

/** In it goes. */
export function plunge(w: World, e: Entity, was: number) {
  const hard = -e.body.vel.y;
  if (was > 0 || hard < 2) return;
  w.noise(e.body.pos, 4 + hard, e, { id: e.id, of: ['water'], mass: e.body.mass });
  w.emit('splashed', { who: e, hard });
}

/** What the water does to the living: tired, and out of breath with their head under. */
export function soaking(w: World, dt: number) {
  for (const e of w.with('walker')) {
    const s = e.walker,
      { sub } = e.body;
    if (sub < 0.3 || e.item?.in) continue;
    s.strength -= dt * ((sub > 0.5 && !s.grounded ? RULES.tiring : 0) + (sub > 0.98 ? RULES.breath : 0));
    if (s.strength <= 0) hurt(w, e, 1e-6);
  }
}

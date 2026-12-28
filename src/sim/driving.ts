// The van: a box on four weak lifters. It floats low, slides about, and can heave itself up for about a second.
import type { With } from './parts';
import { Vector3 } from 'three';
import { clamp, approach } from '../math';
import { RULES } from './rules';
import { type World, local } from './world';
import { wind } from './heat';

type Van = With<'van'>;
const LIFTERS = [
  [-0.95, 1.9],
  [0.95, 1.9],
  [-0.95, -1.9],
  [0.95, -1.9],
];
export function driving(w: World, dt: number) {
  for (const e of w.with('van')) {
    const v = e.van,
      on = !!v.driver;
    if (!on) {
      v.input.go = v.input.turn = 0;
      v.input.up = false;
    }
    const cargo = e.bed!.items.reduce((n, c) => n + (c?.body!.mass ?? 0), 0);
    e.body!.rb.setAdditionalMass(cargo, true);
    const level = lift(w, e, on, dt);
    if (on) wind(w, e.body!.pos, v.bursting ? 4.5 : 3, v.bursting ? 110 : 45, dt, e); // the lifters blow on whatever is underneath
    if (!on) {
      v.throttle = 0;
      v.bursting = false;
      v.charge = Math.min(1, v.charge + dt / RECHARGE);
      continue;
    }
    thrust(w, e, dt);
    burst(w, e, dt);
    steer(e, level, dt);
    if (w.t % 0.5 < dt) w.noise(e.body!.pos, 14 + Math.abs(v.throttle) * 16, v.driver);
  }
}
const RECHARGE = 2.4; // seconds near the ground until it can burst again
const forwards = (e: Van) => {
  const f = new Vector3(0, 0, 1).applyQuaternion(e.body!.q);
  return f.setY(0).normalize();
};
const sideways = (e: Van) => new Vector3(1, 0, 0).applyQuaternion(e.body!.q);

/** A lifter at each corner. They do not know about the load, so it sags. Gives back which way the ground below faces. */
function lift(w: World, e: Van, on: boolean, dt: number) {
  const b = e.body!,
    v = e.van,
    J = b.mass * dt,
    ground = new Vector3();
  let near = 0;
  LIFTERS.forEach(([x, z], k) => {
    const p = local(e, x, -0.1, z);
    const hit = w.phys.castRayAndGetNormal(
      w.ray(p, { x: 0, y: -1, z: 0 }),
      3,
      true,
      undefined,
      undefined,
      undefined,
      b.rb,
    );
    if (!hit) return;
    if (hit.timeOfImpact < 1.8) near++;
    ground.add(new Vector3(hit.normal.x, hit.normal.y, hit.normal.z));
    if (!on) return;
    const high = RULES.hover + Math.sin(w.t * (2.1 + k * 0.7) + k * 2) * 0.07 - (v.fuel <= 0 ? 0.25 : 0),
      vy = b.rb.velocityAtPoint(w.inner(p)).y;
    const a = (clamp((high - hit.timeOfImpact) * 46 - vy * 5.5, 0, 75) * J) / 4;
    b.rb.applyImpulseAtPoint({ x: hit.normal.x * a * 0.5, y: a, z: hit.normal.z * a * 0.5 }, w.inner(p), true);
  });
  v.near = near >= 2;
  return ground;
}
/** Without fuel it still crawls, so you are never stranded. */
function thrust(w: World, e: Van, dt: number) {
  const b = e.body!,
    v = e.van,
    J = b.mass * dt,
    f = forwards(e),
    side = sideways(e);
  const cough = Math.sin(w.t * 23) + Math.sin(w.t * 7.3) > (e.stuff!.burning ? 0.2 : 1.55) ? 0.35 : 1; // it misses now and then
  v.throttle = approach(v.throttle, v.input.go, dt * 1.7);
  const power =
    RULES.thrust * v.throttle * (v.fuel <= 0 ? 0.3 : 1) * cough * (v.throttle < 0 ? 0.6 : 1) * (v.near ? 1 : 0.55);
  b.rb.applyImpulse({ x: f.x * power * J, y: 0, z: f.z * power * J }, true);
  const slip = b.vel.dot(side),
    along = b.vel.dot(f); // drifts sideways before it bites
  b.rb.applyImpulse(
    { x: (-side.x * slip * 1.5 - f.x * along * 0.62) * J, y: 0, z: (-side.z * slip * 1.5 - f.z * along * 0.62) * J },
    true,
  );
}
/** A short heave upwards, then it has to sit near the ground to get its breath back. */
function burst(w: World, e: Van, dt: number) {
  const b = e.body!,
    v = e.van,
    dry = v.fuel <= 0;
  if (v.input.up && !v.bursting && v.charge > 0.25 && !dry) {
    v.bursting = true;
    w.noise(b.pos, 42, v.driver);
  }
  if (!v.input.up || v.charge <= 0 || dry) v.bursting = false;
  if (v.bursting) {
    v.charge = Math.max(0, v.charge - dt / RULES.burstTime);
    b.rb.applyImpulse({ x: 0, y: (RULES.gravity + RULES.burst) * b.mass * dt, z: 0 }, true);
    v.fuel = Math.max(0, v.fuel - (dt * 3) / RULES.tank);
  } else if (v.near) v.charge = Math.min(1, v.charge + dt / RECHARGE);
  v.fuel = Math.max(0, v.fuel - (dt * (Math.abs(v.throttle) * 0.9 + 0.1)) / RULES.tank);
}
/** Steering, and a tired wish to stay level with the ground. It leans into turns and noses down as it pulls. */
function steer(e: Van, ground: Vector3, dt: number) {
  const b = e.body!,
    v = e.van,
    a = b.rb.angvel(),
    f = forwards(e),
    along = b.vel.dot(f),
    up = new Vector3(0, 1, 0);
  const level = ground.lengthSq() ? ground.normalize().lerp(up, 0.5) : up.clone();
  level
    .addScaledVector(f, v.throttle * 0.1)
    .addScaledVector(sideways(e), -v.input.turn * 0.1)
    .normalize();
  const fix = up.applyQuaternion(b.q).cross(level),
    damp = Math.exp(-dt * 2.6);
  const turn = v.input.turn * (1.1 + Math.min(0.7, Math.abs(along) * 0.08)) * (along < -1 ? -1 : 1);
  b.rb.setAngvel(
    { x: a.x * damp + fix.x * 11 * dt, y: a.y + clamp(turn - a.y, -1, 1) * dt * 4.5, z: a.z * damp + fix.z * 11 * dt },
    true,
  );
}

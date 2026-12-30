// Vehicles. Most are a box on four weak lifters: they float low, slide about, and can heave themselves up for about a second.
// Those on wheels are in wheels.ts. Whoever drives works the same pedals in both.
import type { Entity, P2, With } from './parts';
import { Vector3 } from 'three';
import { angleDiff, clamp, approach } from '../math';
import { RULES, madeAs } from './rules';
import { type World, driver, flat, local, seat } from './world';
import { blow } from './air';
import { wheels } from './wheels';
import { towed } from './links';

type Van = With<'van'>;
const CORNERS = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

export function driving(w: World, dt: number) {
  for (const e of w.with('van')) {
    const v = e.van,
      by = driver(e),
      on = !!by;
    if (!on) {
      v.input.go = v.input.turn = 0;
      v.input.up = false;
    }
    const load = e.bed!.items.reduce((n, c) => n + (c?.body!.mass ?? 0), 0);
    e.body!.rb.setAdditionalMass(load, true);
    if (on) e.liquid!.amount = Math.max(0, e.liquid!.amount - dt * (Math.abs(v.throttle) * 0.9 + 0.1) * BURNS);
    if (on && w.t % 0.5 < dt) w.noise(e.body!.pos, 12 + Math.abs(v.throttle) * 18, by);
    if (v.wheels) {
      wheels(w, e, on, load, dt);
      continue;
    }
    const drag = RULES.belly[e.grips?.length || towed(w, e) ? 1 : 0],
      { col } = e.body!;
    if (Math.abs(col.friction() - drag) > 0.01) col.setFriction(drag);
    if (col.frictionCombineRule() !== w.R.CoefficientCombineRule.Min)
      col.setFrictionCombineRule(w.R.CoefficientCombineRule.Min);
    const level = lift(w, e, on, dt);
    if (on) blow(w, { from: e.body!.pos.clone(), way: null, far: 5, fast: v.bursting ? 15 : 7, by: e }); // on whatever is near
    if (!on) {
      v.throttle = 0;
      v.bursting = false;
      v.charge = Math.min(1, v.charge + dt / RECHARGE);
      continue;
    }
    thrust(w, e, dt);
    burst(w, e, dt);
    steer(e, level, dt);
  }
}
const BURNS = 0.06; // litres a second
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
  const V = madeAs(e.look).lifters!;
  let near = 0;
  CORNERS.forEach(([x, z], k) => {
    const p = local(e, x * (b.half.x - 0.1), -0.1, z * (b.half.z - 0.2));
    const hit = w.phys.castRayAndGetNormal(
      w.ray(p, { x: 0, y: -1, z: 0 }),
      3,
      true,
      undefined,
      undefined,
      undefined,
      b.rb,
    );
    const deep = p.y - w.land.level(p.x, p.z), // down to the water
      wet = deep < (hit?.timeOfImpact ?? 3),
      n = wet || !hit ? { x: 0, y: 1, z: 0 } : hit.normal,
      gap = wet || !hit ? deep : hit.timeOfImpact;
    if (!hit && !wet) return;
    if (gap < 1.8) near++;
    ground.add(new Vector3(n.x, n.y, n.z));
    if (!on) return;
    const high = V.hover + Math.sin(w.t * (2.1 + k * 0.7) + k * 2) * 0.07 - (e.liquid!.amount <= 0 ? 0.25 : 0),
      vy = b.rb.velocityAtPoint(p).y;
    const a = Math.min(
      (clamp((high - gap) * V.lift - vy * 0.81 * V.lift ** 0.5, 0, V.lift * 1.63) * J) / 4,
      wet ? (RULES.skim * RULES.gravity * dt) / 4 : Infinity, // water gives way
    );
    b.rb.applyImpulseAtPoint({ x: n.x * a * 0.5, y: a, z: n.z * a * 0.5 }, p, true);
  });
  v.near = near >= 2;
  return ground;
}
/** Without fuel it still crawls, so you are never stranded. */
function thrust(w: World, e: Van, dt: number) {
  const V = madeAs(e.look).lifters!,
    b = e.body!,
    v = e.van,
    J = b.mass * dt,
    f = forwards(e),
    side = sideways(e);
  const cough = Math.sin(w.t * 23) + Math.sin(w.t * 7.3) > (e.stuff!.burning ? 0.2 : 1.55) ? 0.35 : 1; // it misses now and then
  v.throttle = approach(v.throttle, v.input.go, dt * 1.7);
  const power =
    V.thrust *
    v.throttle *
    (e.liquid!.amount <= 0 ? 0.3 : 1) *
    cough *
    (v.throttle < 0 ? 0.6 : 1) *
    (v.near ? 1 : 0.55) *
    (1 - b.sub * 0.7);
  b.rb.applyImpulse({ x: f.x * power * J, y: 0, z: f.z * power * J }, true);
  const slip = b.vel.dot(side),
    along = b.vel.dot(f); // drifts sideways before it bites
  b.rb.applyImpulse(
    {
      x: (-side.x * slip * 1.5 - f.x * along * V.drag) * J,
      y: 0,
      z: (-side.z * slip * 1.5 - f.z * along * V.drag) * J,
    },
    true,
  );
}
/** A short heave upwards, then it has to sit near the ground to get its breath back. */
function burst(w: World, e: Van, dt: number) {
  const V = madeAs(e.look).lifters!,
    b = e.body!,
    v = e.van,
    dry = e.liquid!.amount <= 0;
  if (v.input.up && !v.bursting && v.charge > 0.25 && !dry) {
    v.bursting = true;
    w.noise(b.pos, 42, driver(e));
  }
  if (!v.input.up || v.charge <= 0 || dry) v.bursting = false;
  if (v.bursting) {
    v.charge = Math.max(0, v.charge - dt / V.burstTime);
    b.rb.applyImpulse({ x: 0, y: (RULES.gravity + V.burst) * b.mass * dt, z: 0 }, true);
    e.liquid!.amount = Math.max(0, e.liquid!.amount - dt * 3 * BURNS);
  } else if (v.near) v.charge = Math.min(1, v.charge + dt / RECHARGE);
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
  const turn =
    v.input.turn * (madeAs(e.look).lifters!.turn + Math.min(0.7, Math.abs(along) * 0.08)) * (along < -1 ? -1 : 1);
  b.rb.setAngvel(
    { x: a.x * damp + fix.x * 11 * dt, y: a.y + clamp(turn - a.y, -1, 1) * dt * 4.5, z: a.z * damp + fix.z * 11 * dt },
    true,
  );
}

/** Someone at the wheel who wants to get somewhere. They work the same pedals as you do. True once there. */
export function driveTo(w: World, who: Entity, to: P2, near = 5) {
  const e = seat(who) as Van,
    { input } = e.van,
    b = e.body!,
    d = flat(b.pos, to),
    f = forwards(e),
    along = b.vel.dot(f),
    legs = who.walker!.legs;
  input.up = false;
  if (d < near) {
    input.turn = 0;
    input.go = clamp(-along * 0.4, -1, 1); // brakes
    return true;
  }
  if (w.t >= legs.next) {
    legs.next = w.t + 0.25;
    // The clearest way that is about the right one.
    const straight = Math.atan2(to.x - b.pos.x, to.z - b.pos.z),
      far = Math.min(d, 7 + Math.abs(along) * 1.2);
    let least = 1e9;
    for (const o of [0, 0.35, -0.35, 0.8, -0.8, 1.4, -1.4]) {
      const x = Math.sin(straight + o),
        z = Math.cos(straight + o),
        hit = [-1, 1].some(s =>
          w.phys.castRay(
            w.ray(
              { x: b.pos.x + z * s * b.half.x, y: b.pos.y + 0.5, z: b.pos.z - x * s * b.half.x },
              { x, y: 0.12, z },
            ),
            far,
            true,
            undefined,
            undefined,
            undefined,
            b.rb,
          ),
        ),
        deep = w.land.depth(b.pos.x + x * far, b.pos.z + z * far) > 0.6 && b.rb.mass() > RULES.skim,
        cost = Math.abs(o) + (hit ? 3 : 0) + (deep ? 2 : 0);
      if (cost < least) {
        least = cost;
        legs.x = x;
        legs.z = z;
      }
    }
    legs.still = Math.abs(along) < 0.4 && input.go ? legs.still + 0.25 : legs.still < 0 ? legs.still + 0.25 : 0;
    if (legs.still > 3) legs.still = -2; // back out, and try again
  }
  const off = angleDiff(Math.atan2(f.x, f.z), Math.atan2(legs.x, legs.z)),
    back = legs.still < 0;
  input.turn = clamp(off * 2, -1, 1) * (back && e.van.wheels ? -1 : 1);
  const pace = clamp(d * 0.45, 2, 11) * (Math.abs(off) > 1 ? (e.van.wheels ? 0.5 : 0.25) : 1); // wheels only turn it when they roll
  input.go = back ? -1 : clamp((pace - along) * 0.6, -0.6, 1);
  return false;
}

// Wheels on the ground. The engine turns the wheel, the wheel pushes against the ground, and the ground only holds as much as
// its grip and the weight on the wheel allow. Climbing, towing, spinning, sliding and getting stuck all come out of that.
import { Vector3 } from 'three';
import { approach, clamp } from '../math';
import type { P3, With } from './parts';
import { type Tyre, madeAs, RULES, TYRES } from './rules';
import { type World, local } from './world';

const INERTIA = 14; // of one wheel
const HIGH = 0.55; // how far up from the ground sideways forces act, so that it leans in a bend but does not roll over

/** How well a tyre holds there, and how hard it is to roll. */
export function traction(w: World, p: P3, tyre: Tyre) {
  const s = w.land.surface(p.x, p.z);
  return {
    grip: (s.grip * tyre.grip + s.rough * tyre.bite) * (1 - tyre.slick * w.water.at(p)),
    roll: tyre.roll + tyre.sink * s.rough,
  };
}

/** Springs, engine, brakes and tyres of one vehicle. load: kilos on it. */
export function wheels(w: World, e: With<'van'>, on: boolean, load: number, dt: number) {
  const V = madeAs(e.look).wheels!,
    b = e.body!,
    v = e.van,
    set = v.wheels!,
    share = (b.mass + load) / set.length,
    stiff = (b.mass * RULES.gravity) / set.length / V.sag, // made for its own weight, so it sags under more
    soft = 2 * 0.5 * Math.sqrt((stiff * b.mass) / set.length),
    up = new Vector3(0, 1, 0).applyQuaternion(b.q),
    ahead = new Vector3(0, 0, 1).applyQuaternion(b.q),
    along = b.vel.dot(ahead),
    tyre = TYRES[V.tyre];
  const { go } = v.input;
  v.throttle = on ? approach(v.throttle, go, dt * 2.5) : 0;
  // Pulling the other way brakes first. Nobody at the wheel means the brake is on, until someone takes hold to push.
  const against = go * along < 0 && Math.abs(along) > 0.6,
    braking = on ? against || (!go && Math.abs(along) < 0.6) : !e.grips?.length,
    engine = on && !against ? (v.throttle * V.torque * (v.fuel > 0 ? 1 : 0.3) * (1 - b.sub * 0.7)) / set.length : 0;
  let down = 0;
  const pushes: [Vector3, P3][] = []; // worked out for all of them before any is given, or they fight each other
  set.forEach((wheel, i) => {
    if (wheel.off) {
      wheel.weight = wheel.slip = wheel.spin = 0;
      return;
    }
    const [x, y, z] = V.at[i],
      p = local(e, x, y, z),
      long = V.travel + V.radius;
    const hit = w.phys.castRayAndGetNormal(
      w.ray(p, { x: -up.x, y: -up.y, z: -up.z }),
      long,
      true,
      undefined,
      undefined,
      undefined,
      b.rb,
    );
    const sunk = w.land.y(p.x, p.z) > p.y,
      reach = sunk ? V.radius * 0.5 : (hit?.timeOfImpact ?? long);
    const steer = z > 0 ? v.input.turn * V.steer * clamp(1.25 - Math.abs(along) * 0.08, 0.4, 1) : 0;
    wheel.steer = approach(wheel.steer, on ? steer : wheel.steer, dt * 2.5);
    wheel.drop = Math.max(0, reach - V.radius);
    // The engine gives less the faster it turns.
    const pull = engine * clamp(1 - (wheel.spin * Math.sign(engine) * V.radius) / V.top, 0, 1);
    if (!hit && !sunk) {
      wheel.weight = wheel.slip = 0;
      wheel.spin = braking ? 0 : (wheel.spin + (pull * dt) / INERTIA) * Math.exp(-dt * 0.8);
      wheel.angle += wheel.spin * dt;
      return;
    }
    down++;
    const n = hit && !sunk ? new Vector3(hit.normal.x, hit.normal.y, hit.normal.z) : w.land.surface(p.x, p.z).n.clone(),
      foot = p.clone().addScaledVector(up, -reach),
      way = (at: Vector3) => {
        const { x, y, z } = b.rb.velocityAtPoint(w.inner(at));
        return new Vector3(x, y, z);
      },
      moves = way(foot);
    const weight = clamp((long - reach) * stiff - moves.dot(n) * soft, 0, share * RULES.gravity * 5),
      front = ahead.clone().applyAxisAngle(up, wheel.steer).projectOnPlane(n).normalize(),
      side = new Vector3().crossVectors(n, front),
      vf = moves.dot(front),
      vs = moves.dot(side),
      { grip, roll } = traction(w, foot, tyre),
      most = weight * (n.y < 0.3 ? 0 : grip);
    // What it would take to stay put against the slope, and to stop what moves.
    const hold = (d: Vector3, speed: number) => (weight * d.y) / Math.max(0.3, n.y) - (speed * share * 0.4) / dt;
    let force = braking
      ? clamp(hold(front, vf), -V.brake / set.length / V.radius, V.brake / set.length / V.radius)
      : (pull - (INERTIA * (vf / V.radius - wheel.spin)) / dt) / V.radius; // so that the wheel turns with the ground
    let across = hold(side, vs);
    const asked = Math.hypot(force, across),
      k = asked > most ? most / asked : 1;
    force *= k;
    across *= k;
    wheel.spin = braking ? (k < 1 ? 0 : vf / V.radius) : wheel.spin + ((pull - force * V.radius) * dt) / INERTIA;
    wheel.slip = wheel.spin * V.radius - vf;
    wheel.angle += wheel.spin * dt;
    wheel.weight = weight;
    const drag = braking
      ? 0
      : clamp((-vf * share) / dt, -roll * weight, roll * weight) - (on && !go ? vf * share * 0.5 : 0);
    const push = (f: Vector3, at: Vector3) => pushes.push([f, w.inner(at)]);
    push(
      n
        .clone()
        .multiplyScalar(weight)
        .addScaledVector(front, force + drag),
      foot,
    );
    push(side.multiplyScalar(across), foot.clone().addScaledVector(up, (reach - V.at[i][1]) * HIGH));
  });
  b.rb.resetForces(true);
  b.rb.resetTorques(true);
  for (const [f, at] of pushes) b.rb.addForceAtPoint(f, at, true); // spread over the step just as gravity is, or it creeps uphill
  v.near = down >= 2;
}

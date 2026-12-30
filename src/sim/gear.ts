// What machines do while they run. Whether they run is in power.ts. What a winch does is in links.ts, as it is a rope, and what a
// burner does in heat.ts. Nothing here knows who has them.
import { Vector3 } from 'three';
import { clamp } from '../math';
import type { Entity } from './parts';
import { blow, front } from './air';
import { knock } from './harm';
import { resting } from './power';
import { GEAR, RULES, VESSEL } from './rules';
import { at, type World } from './world';

/** Every step. */
export function gears(w: World, dt: number) {
  for (const e of w.with('gear')) {
    const g = e.gear;
    if (g.rises) hoisting(e, g.rises);
    if (!g.runs) continue;
    if (g.lifts) lifting(w, e, g.lifts, dt);
    if (g.blows) blowing(w, e, g.blows, GEAR.reach, dt);
    if (g.kicks) kicking(w, e, g.kicks);
    if (g.loud && Math.floor(w.t * 2) !== Math.floor((w.t - dt) * 2))
      w.noise(at(e), g.loud, e.item!.last, { id: e.id, of: ['metal'], mass: 200 });
  }
  for (const e of w.with('gas')) if (e.jet) jetting(w, e, dt);
}

/** Air out in front, and it is pushed back itself. */
function blowing(w: World, e: Entity, fast: number, far: number, dt: number) {
  const way = front(e),
    b = (e.item?.in ?? e).body!;
  blow(w, { from: at(e).clone().addScaledVector(way, -0.4), way, far, fast, by: e });
  b.rb.applyImpulse(way.clone().multiplyScalar(-fast * 9 * dt), true);
}

/** Out of the bottle, and off it goes the other way, with whoever has hold of it. */
function jetting(w: World, e: Entity, dt: number) {
  e.gas = Math.max(0, e.gas! - dt);
  if (!e.gas) {
    e.jet = false;
    return;
  }
  const by = e.item?.in,
    way = by?.walker ? front(e).negate() : new Vector3(-1, 0, 0).applyQuaternion(e.body!.q),
    b = (by ?? e).body!;
  blow(w, { from: at(e).clone(), way, far: VESSEL.jet, fast: 14, by: e });
  b.rb.applyImpulseAtPoint(way.clone().multiplyScalar(-VESSEL.thrust * (by ? 2.4 : 1) * dt), at(e), true);
  if (Math.floor(w.t * 3) !== Math.floor((w.t - dt) * 3))
    w.noise(at(e), 14, e.item?.last ?? null, { id: e.id, of: ['water'], mass: 60 });
}

/** Pushes itself off the ground below, or off water, with whatever it lies in, is stuck to or has on top of it. */
function lifting(w: World, e: Entity, most: number, dt: number) {
  const by = e.item!.in;
  if (by?.walker) return;
  const { pos, half, q } = e.body!,
    b = (by ?? e).body!,
    hit = w.phys.castRay(w.ray(pos, { x: 0, y: -1, z: 0 }), 4, true, w.R.QueryFilterFlags.ONLY_FIXED),
    floor = Math.max(w.land.y(pos.x, pos.z), w.land.level(pos.x, pos.z)),
    gap = Math.min(hit?.timeOfImpact ?? 9, pos.y - floor) - half.y,
    K = (most * RULES.gravity) / GEAR.give,
    v = b.rb.velocityAtPoint(pos).y,
    f = clamp((GEAR.hover - gap) * K - v * K * 0.1, 0, most * RULES.gravity);
  b.rb.applyImpulseAtPoint({ x: 0, y: f * dt, z: 0 }, pos, true);
  if (by) return;
  const fix = new Vector3(0, 1, 0).applyQuaternion(q).cross(new Vector3(0, 1, 0)), // it knows which way is up
    a = b.rb.angvel(),
    damp = Math.exp(-dt * 3);
  b.rb.setAngvel({ x: a.x * damp + fix.x * 40 * dt, y: a.y * damp, z: a.z * damp + fix.z * 40 * dt }, true);
}

/** Up as long as it runs, and down again after. */
function hoisting(e: Entity, far: number) {
  const g = e.gear!,
    b = e.body!,
    to = g.low! + (g.runs ? far : 0),
    off = to - b.pos.y;
  b.rb.setLinvel({ x: 0, y: clamp(off * 6, -GEAR.sinks, GEAR.climbs), z: 0 }, true);
}

/** Whatever is on it flies, the way it faces. */
function kicking(w: World, e: Entity, fast: number) {
  const g = e.gear!;
  if (w.t < g.ready! || e.item!.in) return;
  const on = resting(w, e).filter(o => o.body!.mass < 900);
  if (!on.length) return;
  g.ready = w.t + GEAR.again;
  if (g.on) g.cell -= 2;
  const up = new Vector3(0, 1, 0).applyQuaternion(e.body!.q);
  w.noise(at(e), 16, e.item!.last, { id: e.id, of: ['metal'], mass: 160 });
  w.emit('switched', { who: null, item: e });
  for (const o of on) {
    const v = fast * Math.min(1, 160 / o.body!.mass) ** 0.5;
    o.body!.rb.applyImpulse(up.clone().multiplyScalar(v * o.body!.mass), true);
    if (!o.walker) continue;
    o.walker.jumped = w.t;
    o.walker.grounded = false;
    knock(o, { x: up.x, z: up.z }, 0.3);
  }
}

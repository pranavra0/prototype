// On top of anything that has wheels nobody walks: they lean. Forwards kicks it along, no faster than they would walk, for the rest
// is up to the hill. Backwards drags a foot. To the side turns it, if it moves. Whoever wants to get off jumps.
import { Vector3 } from 'three';
import { clamp } from '../math';
import { burden } from './hands';
import { whole } from './lashing';
import type { Entity, P2, With } from './parts';
import { RIDE } from './rules';
import type { World } from './world';

/** Which way it rolls, if it has wheels and stands on them. */
export function rolls(o: Entity): Vector3 | null {
  const wheel = o.ties && whole(o).find(e => e.axle);
  if (!wheel || wheel === o) return null;
  const axle = new Vector3(1, 0, 0).applyQuaternion(wheel.body.q);
  return Math.abs(axle.y) > 0.6 ? null : new Vector3(axle.z, 0, -axle.x).normalize();
}

/** Wheels are stiff: it takes a slope or a push to get them going, and they come to rest by themselves. */
export function axles(w: World, dt: number) {
  for (const e of w.with('axle')) {
    const o = e.ties?.[0]?.b;
    if (!o || e.item?.in || e.body.sub || o.body.rb.isSleeping()) continue;
    const way = rolls(o);
    if (!way) continue;
    const kilos = burden(o) / whole(o).filter(o => o.axle).length,
      f = clamp(-way.dot(o.body.rb.linvel() as Vector3), -RIDE.stiff * dt, RIDE.stiff * dt) * kilos;
    o.body.rb.applyImpulse(way.multiplyScalar(f), false);
  }
}

/** What their weight does to it, and how fast their feet go meanwhile: with it, and in from the edge. */
export function ride(e: With<'walker'>, o: Entity, way: Vector3, on: P2, dt: number): P2 {
  const { want: i, walk } = e.walker,
    v = new Vector3().copy(o.body.rb.linvel() as Vector3),
    fast = v.dot(way),
    ahead = i.x * way.x + i.z * way.z,
    kilos = burden(o),
    share = Math.min(1, (e.body.mass * RIDE.weighs) / kilos),
    push = ahead * fast < 0 ? ahead * RIDE.brakes : Math.abs(fast) < walk ? ahead * RIDE.kicks : 0, // the hill does the rest
    aside = (i.x * way.z - i.z * way.x) * Math.sign(fast),
    spin = o.body.rb.angvel().y,
    goal = aside * RIDE.turns * Math.min(1, Math.abs(fast) / 2),
    turn = aside ? clamp(goal - spin, -RIDE.quick * dt, RIDE.quick * dt) * share : 0;
  for (const { body: b } of whole(o)) {
    const r = b.pos.clone().sub(o.body.pos),
      u = b.rb.linvel(),
      s = b.rb.angvel(),
      p = push * share * dt;
    b.rb.setLinvel({ x: u.x + way.x * p + turn * r.z, y: u.y, z: u.z + way.z * p - turn * r.x }, true);
    b.rb.setAngvel({ x: s.x, y: s.y + turn, z: s.z }, true);
  }
  const p = e.body.pos.clone().sub(o.body.pos).applyQuaternion(o.body.q.clone().invert()),
    room = o.body.half.clone().subScalar(RIDE.edge).max(new Vector3()),
    back = p.clone().clamp(room.clone().negate(), room).sub(p).setY(0).applyQuaternion(o.body.q);
  return { x: on.x + back.x * RIDE.shuffles, z: on.z + back.z * RIDE.shuffles };
}

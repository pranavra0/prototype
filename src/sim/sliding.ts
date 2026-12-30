// Some things slide one way and not the other. Physics knows how slippery they are along their length; what holds them sideways
// is added here, wherever they lie on something, by the weight of all that is tied to them.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { burden } from './hands';
import { whole } from './lashing';
import { MATTER } from './matter';
import { RULES } from './rules';
import { speed, type World } from './world';

export function sliding(w: World, dt: number) {
  for (const e of w.with('item')) {
    const { along, grip } = MATTER[e.look],
      { rb, col, q, pos } = e.body;
    if (along === undefined || e.item.in || rb.isSleeping()) continue;
    const way = new Vector3(1, 0, 0).applyQuaternion(q),
      spots: { p: Vector3; side: Vector3; o: RAPIER.RigidBody }[] = [];
    w.phys.contactPairsWith(col, other => {
      const o = other.parent();
      if (o)
        w.phys.contactPair(col, other, (m, flipped) => {
          const side = way.clone().cross(m.normal() as Vector3);
          if (side.length() < 0.3) return; // it stands on its end
          side.normalize();
          for (let i = 0; i < m.numContacts(); i++) {
            const p = flipped ? m.localContactPoint2(i) : m.localContactPoint1(i);
            if (p && m.contactDist(i) < 0.02)
              spots.push({ p: new Vector3(p.x, p.y, p.z).applyQuaternion(q).add(pos), side, o });
          }
        });
    });
    if (!spots.length) continue;
    const slow = speed(e) < 0.2;
    if (slow) {
      // it hardly moves: once, in the middle, will do
      const [first, ...rest] = spots.splice(0);
      for (const { p } of rest) first.p.add(p);
      first.p.divideScalar(rest.length + 1);
      spots.push(first);
    }
    const kilos = burden(e) / whole(e).filter(o => MATTER[o.look].along !== undefined).length / spots.length; // on each spot
    const push = (p: Vector3, side: Vector3, o: RAPIER.RigidBody, hold: number) => {
      const a = rb.velocityAtPoint(p),
        b = o.velocityAtPoint(p),
        fast = (a.x - b.x) * side.x + (a.y - b.y) * side.y + (a.z - b.z) * side.z - side.y * RULES.gravity * dt, // and what the slope adds
        most = hold * RULES.gravity * dt,
        f = -Math.sign(fast) * Math.min(most, Math.abs(fast)) * kilos;
      rb.applyImpulseAtPoint(side.clone().multiplyScalar(f), p, false);
      if (o.isDynamic()) o.applyImpulseAtPoint(side.clone().multiplyScalar(-f), p, false);
    };
    for (const { p, side, o } of spots) {
      push(p, side, o, grip - along);
      if (slow) push(p, way, o, RULES.stuck - along); // until something gets it going
    }
  }
}

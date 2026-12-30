// Sharp things fly point first, and stay in what they hit: wood, or firm ground, but not scree. From then on they are one with it,
// so a rope on them holds, and so does whoever stands on them. Taking it pulls it out.
import { Quaternion, Vector3 } from 'three';
import { MATTER } from './matter';
import type { Entity } from './parts';
import { STICK } from './rules';
import type { World } from './world';

const POINT = new Vector3(1, 0, 0);

export function sharp(w: World) {
  for (const e of w.with('item')) {
    if (!MATTER[e.look].sharp || !e.item.thrown || e.item.in || e.stuck) continue;
    const { out, jolt, rb, q } = e.body;
    if (out.length() < STICK.fast) continue;
    if (jolt.length() > STICK.fast / 2 && stick(w, e, out)) continue;
    rb.setRotation(q.setFromUnitVectors(POINT, out.clone().normalize()), true);
  }
}

/** Into whatever it touches, the way it flew. */
function stick(w: World, e: Entity, way: Vector3) {
  const { col, rb, pos, half } = e.body,
    dir = way.clone().normalize(),
    ray = w.ray(pos.clone().addScaledVector(dir, -half.x), dir),
    hit = w.phys.castRay(ray, half.x * 3, true, undefined, undefined, undefined, rb),
    into = hit?.collider.parent();
  if (!hit || !into) return false;
  const tip = pos.clone().addScaledVector(dir, hit.timeOfImpact - half.x),
    o = w.near(tip, 4).find(o => o.body.rb.handle === into.handle);
  if (o ? MATTER[o.look].sound !== 'wood' : !w.land.postsNear(tip, 0.3).length && w.land.loose(tip.x, tip.z) > 0.5)
    return false;
  const at = tip.addScaledVector(dir, STICK.deep - half.x),
    q = new Quaternion().setFromUnitVectors(POINT, dir),
    t = into.translation(),
    back = new Quaternion().copy(into.rotation() as Quaternion).invert();
  pos.copy(at);
  e.body.q.copy(q);
  w.put(e);
  rb.setRotation(q, true);
  rb.setLinvel(into.linvel(), true);
  rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
  const there = at.sub(t as Vector3).applyQuaternion(back);
  const joint = w.phys.createImpulseJoint(
    w.R.JointData.fixed({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, there, back.multiply(q)),
    rb,
    into,
    true,
  );
  joint.setContactsEnabled(false);
  e.stuck = { joint, into: o ?? null };
  col.setFriction(MATTER[e.look].grip);
  e.item!.thrown = null;
  w.emit('stuck', { who: e });
  return true;
}

// Having hold of things: picking up and putting down. Nobody is too weak for anything. What weight does shows in how they walk,
// jump, swim and throw.
import { Vector3 } from 'three';
import { rnd } from '../math';
import { clear, move, whole } from './lashing';
import type { Entity, Pose } from './parts';
import { lookAgain } from './steering';
import type { World } from './world';

/** Kilos to pick up, with all that is tied to it. */
export const burden = (t: Entity) => whole(t).reduce((n, o) => n + o.body.mass, 0);

export const inHands = (who: Entity) => who.walker!.load.at(-1) ?? null;

/** All that is tied to it comes along. */
export function take(w: World, who: Entity, item: Entity) {
  if (item.item!.in) drop(w, item);
  for (const o of whole(item)
    .filter(o => o !== item)
    .concat(item)) {
    o.item!.in = who;
    o.item!.thrown = null;
    if (o.stuck?.joint.isValid()) w.phys.removeImpulseJoint(o.stuck.joint, true);
    o.stuck = undefined;
    if (o.walker) limp(o);
    who.walker!.load.push(o);
    o.body.rb.setEnabled(false);
  }
  w.emit('taken', { item, by: who });
}

/** Out of someone's hands and back into the world, with all that is tied to it. */
export function drop(w: World, item: Entity, pose: Pose = item.body, v?: Vector3) {
  const holder = item.item!.in;
  if (!holder) return;
  const vel = v ?? holder.body.vel;
  holder.walker!.let = item.id;
  move(w, item, pose);
  for (const o of whole(item)) {
    const b = o.body;
    w.detach(o);
    b.rb.setEnabled(true);
    b.rb.setLinvel(vel, true);
    b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.vel.copy(vel);
    b.out.copy(vel);
    b.jolt.set(0, 0, 0);
  }
  clear(w, item);
  lookAgain(w, item);
}

/** Swept off their feet: whatever they were doing is over. */
function limp(e: Entity) {
  const s = e.walker!;
  s.acting = null;
  s.grounded = false;
  s.lean.x = s.lean.z = 0;
  footloose(e);
}

/** Kicking about on someone's head throws them off balance, and sooner or later one of the two goes down. */
export function wriggle(w: World, e: Entity) {
  const by = e.item!.in!,
    s = by.walker!,
    k = Math.min(0.9, (e.body.mass / by.body.mass) * 1.6),
    a = rnd(0, 6.28);
  s.lean.x += Math.sin(a) * k;
  s.lean.z += Math.cos(a) * k;
  w.emit('kicked', { who: e });
  if (rnd(0, 1) < 0.18) drop(w, e, e.body, new Vector3(Math.sin(a) * 2.5, 3, Math.cos(a) * 2.5));
}

/** Back in charge of their own legs, wherever they are. */
export function footloose(e: Entity) {
  e.walker!.state = 'up';
  e.walker!.t = 0;
  e.body.rb.setEnabledRotations(false, false, false, true);
  e.body.col.setFriction(0);
}

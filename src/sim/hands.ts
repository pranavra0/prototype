// Having hold of things: picking up, putting down, towing.
import { Vector3 } from 'three';
import { rnd } from '../math';
import type { Entity } from './parts';
import { aloft } from './carrying';
import { whole } from './lashing';
import { surface } from './links';
import { RULES } from './rules';
import { lookAgain } from './steering';
import { flat, weak, type World } from './world';

/** How many kilos someone can hold up. */
export const might = (who: Entity) => who.body.mass * RULES.lift;
/** How many it takes to get something off the ground, with all that is tied to it. */
export const burden = (t: Entity) => whole(t).reduce((n, o) => n + o.body.mass, 0);

/** Anyone can pick up what is light enough for them. Whether it is alive does not come into it. */
export const canLift = (who: Entity, t: Entity) => burden(t) <= might(who) * (weak(who) ? RULES.limp : 1);

export const inHands = (who: Entity) => who.walker!.load.at(-1) ?? who.walker!.towing;

export function take(w: World, who: Entity, item: Entity) {
  if (item.item!.in) drop(w, item);
  item.item!.in = who;
  item.item!.thrown = null;
  if (item.walker) limp(item);
  who.walker!.load.push(item);
  item.body.rb.setEnabled(false);
  w.emit('taken', { item, by: who });
}

/** Out of someone's hands and back into the world. */
export function drop(w: World, item: Entity, p?: Vector3, v?: Vector3) {
  const holder = item.item!.in,
    b = item.body;
  if (!holder) return;
  w.detach(item);
  if (p) b.pos.copy(p);
  b.pos.y = Math.max(b.pos.y, w.land.y(b.pos.x, b.pos.z) + b.half.y + 0.05);
  const vel = v ?? holder.body.vel;
  b.rb.setEnabled(true);
  w.put(item);
  b.rb.setRotation(b.q, true);
  b.rb.setLinvel(vel, true);
  b.rb.setAngvel({ x: rnd(-2, 2), y: rnd(-2, 2), z: rnd(-2, 2) }, true);
  b.vel.copy(vel);
  b.out.copy(vel);
  b.jolt.set(0, 0, 0);
  lookAgain(w, item);
}

/** Swept off their feet: whatever they were doing is over. */
function limp(e: Entity) {
  const s = e.walker!;
  letGo(e);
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
  if (rnd(0, 1) < 0.18) drop(w, e, undefined, new Vector3(Math.sin(a) * 2.5, 3, Math.cos(a) * 2.5));
}

/** Back in charge of their own legs, wherever they are. */
export function footloose(e: Entity) {
  e.walker!.state = 'up';
  e.walker!.t = 0;
  e.body.rb.setEnabledRotations(false, false, false, true);
  e.body.col.setFriction(0);
}

/** Takes hold of something too heavy to pick up, where they stand. As many as there is room for can. */
export function grab(who: Entity, t: Entity) {
  (t.grips ??= []).push(who);
  who.walker!.towing = t;
  who.walker!.grip = surface(t, who.body.pos.clone().setY(who.body.pos.y - who.body.half.y)); // low, so they can lift
}

/** Whatever they were holding up comes down on whoever else has hold of it. */
export function letGo(who: Entity) {
  const s = who.walker,
    t = s?.towing;
  if (!s || !t) return;
  const lost = s.bears;
  s.towing = null;
  s.bears = 0;
  s.let = t.id;
  t.grips = t.grips!.filter(e => e !== who);
  if (lost < 5 || aloft(t)) return; // the rest can manage
  for (const e of t.grips) {
    const d = flat(t.body.pos, e.body.pos) || 1,
      k = Math.min(0.9, (lost / t.grips.length / might(e)) * 0.9); // each a share of it
    e.walker!.lean.x += ((t.body.pos.x - e.body.pos.x) / d) * k;
    e.walker!.lean.z += ((t.body.pos.z - e.body.pos.z) / d) * k;
  }
}

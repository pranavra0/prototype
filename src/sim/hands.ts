// Having hold of things: picking up, putting down, stowing, towing, getting out.
import { Vector3 } from 'three';
import { rnd } from '../math';
import type { Entity } from './parts';
import { aloft } from './carrying';
import { surface } from './links';
import { RULES } from './rules';
import { lookAgain } from './steering';
import { cargo, flat, local, riders, seat, weak, type World } from './world';

/** How many kilos someone can hold up. */
export const might = (who: Entity) => who.body!.mass * RULES.lift;
/** How many it takes to get something off the ground, or a vehicle to move. */
export const burden = (t: Entity) => t.body!.mass * (t.van ? RULES.dragged : 1);

/** Anyone can pick up what is light enough for them. Whether it is alive does not come into it. */
export const canLift = (who: Entity, t: Entity) => t.body!.mass <= might(who) * (weak(who) ? RULES.limp : 1);

export const inHands = (who: Entity) => who.walker!.load.at(-1) ?? who.walker!.towing;

export function take(w: World, who: Entity, item: Entity) {
  if (item.item!.in) drop(w, item);
  item.item!.in = who;
  item.item!.last = who;
  item.item!.thrown = null;
  item.touched = true;
  if (item.walker) limp(item);
  who.walker!.load.push(item);
  item.body!.rb.setEnabled(false);
  w.emit('taken', { item, by: who });
}

/** Out of a stack or the van and back into the world. */
export function drop(w: World, item: Entity, p?: Vector3, v?: Vector3) {
  const holder = item.item!.in,
    b = item.body!;
  if (!holder) return;
  w.detach(item);
  if (p) b.pos.copy(p);
  b.pos.y = Math.max(b.pos.y, w.land.y(b.pos.x, b.pos.z) + b.half.y + 0.05);
  const vel = v ?? holder.body!.vel;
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

/** Into the back of something, if there is room. */
export const stow = (v: Entity, item: Entity) => put(v, item, cargo(v).indexOf(null));

/** Into the first seat that is free, or a certain one. */
export function sit(v: Entity, who: Entity, n = riders(v).indexOf(null)) {
  if (!put(v, who, n < 0 ? n : n + cargo(v).length)) return false;
  who.body!.pos.copy(v.body!.pos);
  return true;
}

function put(v: Entity, item: Entity, n: number) {
  if (n < 0) return false;
  v.touched = true;
  v.bed!.items[n] = item;
  item.item!.in = v;
  item.item!.slot = n;
  item.item!.thrown = null;
  if (item.walker) limp(item);
  item.body!.rb.setEnabled(false);
  return true;
}

export function nearestHitch(who: Entity, t: Entity) {
  return [...t.cart!.hitches].sort(
    (a, b) => flat(local(t, a.x, a.y, a.z), who.body!.pos) - flat(local(t, b.x, b.y, b.z), who.body!.pos),
  )[0];
}

/** Swept off their feet: whatever they were doing is over. */
function limp(e: Entity) {
  const s = e.walker!;
  letGo(e);
  s.acting = null;
  s.grounded = false;
  s.lean.x = s.lean.z = 0;
  if (s.out <= 0) footloose(e);
}

/** Kicking about on someone's head throws them off balance, and sooner or later one of the two goes down. */
export function wriggle(w: World, e: Entity) {
  const by = e.item!.in!,
    s = by.walker!,
    k = Math.min(0.9, (e.body!.mass / by.body!.mass) * 1.6),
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
  e.body!.rb.setEnabledRotations(false, false, false, true);
  e.body!.col.setFriction(0);
}

/** Takes hold of something too heavy to pick up, where they stand. As many as there is room for can. */
export function grab(who: Entity, t: Entity) {
  const h = t.cart ? nearestHitch(who, t) : surface(t, who.body!.pos);
  t.touched = true;
  (t.grips ??= []).push(who);
  who.walker!.towing = t;
  who.walker!.grip = { x: h.x, y: t.van ? Math.max(-t.body!.half.y, h.y - RULES.stoop) : h.y, z: h.z }; // low, so they can lift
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
    const d = flat(t.body!.pos, e.body!.pos) || 1,
      k = Math.min(0.9, (lost / t.grips.length / might(e)) * 0.9); // each a share of it
    e.walker!.lean.x += ((t.body!.pos.x - e.body!.pos.x) / d) * k;
    e.walker!.lean.z += ((t.body!.pos.z - e.body!.pos.z) / d) * k;
  }
}

export function leave(w: World, who: Entity) {
  const v = seat(who);
  if (!v) return;
  const b = who.body!,
    h = v.body!.half,
    door = v.bed!.slots[who.item!.slot][2],
    x = h.x + b.half.x + 0.35,
    spots = [local(v, -x, 0, door), local(v, x, 0, door), local(v, 0, 0, -h.z - 1), local(v, 0, 2.2, 0)];
  if (v.bed!.slots[who.item!.slot][0] > 0) spots.unshift(spots.splice(1, 1)[0]); // their own side first
  const free =
    spots.find(
      p =>
        !w
          .near(p, 3)
          .some(o => o !== who && o.walker && !o.item?.in && flat(o.body!.pos, p) < o.body!.half.x + b.half.x) && // got out just now
        !w.phys.intersectionWithShape(
          w.inner({ x: p.x, y: Math.max(p.y, w.land.y(p.x, p.z) + 0.8), z: p.z }),
          b.q,
          new w.R.Cuboid(b.half.x, b.half.y, b.half.z),
          undefined,
          undefined,
          undefined,
          v.body!.rb,
        ),
    ) ?? spots[3];
  b.q.identity();
  drop(w, who, free.setY(Math.max(free.y, w.land.y(free.x, free.z) + b.half.y + 0.3)));
  b.pos0.copy(b.pos);
  who.walker!.yaw = Math.atan2(v.body!.pos.x - b.pos.x, v.body!.pos.z - b.pos.z) + Math.PI;
}

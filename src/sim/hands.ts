// Having hold of things: picking up, putting down, stowing, towing, getting out.
import { Vector3 } from 'three';
import { rnd } from '../math';
import type { Entity } from './parts';
import { flat, local, type World } from './world';

export const inHands = (who: Entity) => who.walker!.load.at(-1) ?? who.walker!.towing;

export function take(w: World, who: Entity, item: Entity) {
  if (item.item!.in) drop(w, item);
  item.item!.in = who;
  item.item!.last = who;
  item.item!.thrown = null;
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
  b.rb.setTranslation(b.pos, true);
  b.rb.setRotation(b.q, true);
  b.rb.setLinvel(vel, true);
  b.rb.setAngvel({ x: rnd(-2, 2), y: rnd(-2, 2), z: rnd(-2, 2) }, true);
  b.vel.copy(vel);
  b.out.copy(vel);
  b.jolt.set(0, 0, 0);
}

export function stow(v: Entity, item: Entity) {
  const n = v.bed!.items.indexOf(null);
  if (n < 0) return false;
  v.bed!.items[n] = item;
  item.item!.in = v;
  item.item!.slot = n;
  item.item!.thrown = null;
  item.body!.rb.setEnabled(false);
  return true;
}

export function nearestHitch(who: Entity, t: Entity) {
  return [...t.cart!.hitches].sort(
    (a, b) => flat(local(t, a.x, a.y, a.z), who.body!.pos) - flat(local(t, b.x, b.y, b.z), who.body!.pos),
  )[0];
}

export function letGo(cart: Entity) {
  const who = cart.cart!.by;
  cart.cart!.by = null;
  if (who?.walker) who.walker.towing = null;
}

export function leave(w: World, who: Entity) {
  const v = who.inside;
  if (!v) return;
  const b = who.body!,
    spots = [local(v, -1.7, 0, 1.2), local(v, 1.7, 0, 1.2), local(v, 0, 0, -3.1), local(v, 0, 2.2, 0)];
  const free =
    spots.find(
      p =>
        !w.phys.intersectionWithShape(
          new Vector3(p.x, Math.max(p.y, w.land.y(p.x, p.z) + 0.8), p.z),
          b.q,
          new w.R.Cuboid(b.half.x, b.half.y, b.half.z),
          undefined,
          undefined,
          undefined,
          v.body!.rb,
        ),
    ) ?? spots[3];
  b.pos.set(free.x, Math.max(free.y, w.land.y(free.x, free.z) + b.half.y + 0.3), free.z);
  b.pos0.copy(b.pos);
  who.inside = null;
  v.van!.driver = null;
  b.rb.setEnabled(true);
  b.rb.setTranslation(b.pos, true);
  b.rb.setLinvel(v.body!.vel, true);
  b.vel.copy(v.body!.vel);
  b.out.copy(b.vel);
  b.jolt.set(0, 0, 0);
  who.walker!.yaw = Math.atan2(v.body!.pos.x - b.pos.x, v.body!.pos.z - b.pos.z) + Math.PI;
}

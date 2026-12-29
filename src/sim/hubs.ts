// Wheels come off and go on. A loose one that gets to an empty hub goes on, whoever brought it, if the hub is far enough off
// the ground for it. So somebody or something has to hold that corner up.
import type { Vector3 } from 'three';
import type { Entity } from './parts';
import { madeAs, RULES } from './rules';
import { flat, local, type World } from './world';

/** Where a wheel sits. out: metres to the side of that. */
export const hub = (v: Entity, i: number, out = 0): Vector3 => {
  const [x, y, z] = madeAs(v.look).wheels!.at[i];
  return local(v, x + Math.sign(x) * out, y - 0.15, z);
};

/** The nearest one to a point that has a wheel on it, or has none. */
export function hubNear(v: Entity, p: { x: number; z: number }, bare: boolean): { i: number; d: number } | null {
  let best: { i: number; d: number } | null = null;
  v.van?.wheels?.forEach((wheel, i) => {
    if (!!wheel.off !== bare) return;
    const d = flat(hub(v, i, 0.4), p);
    if (!best || d < best.d) best = { i, d };
  });
  return best;
}

/** Whether a wheel fits between it and the ground. */
export const clear = (w: World, v: Entity, i: number) => {
  const p = hub(v, i);
  return p.y - w.land.y(p.x, p.z) > madeAs(v.look).wheels!.radius * 0.5; // it digs in a little
};

/** Ten times a second. */
export function hubs(w: World) {
  if (Math.floor(w.t * 10) === Math.floor((w.t - 1 / 120) * 10)) return;
  for (const v of w.with('van')) {
    if (!v.van.wheels?.some(o => o.off)) continue;
    for (const e of w.near(v.body!.pos, v.body!.half.z + 2)) {
      if (!e.tyre || e.stuff!.burning || (e.item!.in && !e.item!.in.walker)) continue;
      const n = v.van.wheels.findIndex(
        (o, i) => o.off && clear(w, v, i) && e.body!.pos.distanceTo(hub(v, i)) < RULES.hub,
      );
      if (n < 0) continue;
      const by = e.item!.in ?? e.item!.last;
      v.van.wheels[n].off = undefined;
      v.touched = true;
      w.remove(e);
      w.noise(v.body!.pos, 14, by, { id: v.id, of: ['metal'], mass: 60 });
      w.emit('fitted', { who: v, by, at: hub(v, n) });
      break;
    }
  }
}

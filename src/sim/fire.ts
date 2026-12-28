// Setting light to things and putting them out.
import type { Entity } from './parts';
import { type World, at, flat } from './world';

export function light(w: World, e: Entity) {
  const s = e.stuff;
  if (!s || s.burning || s.catches > 9 || s.wet > 0.35) return;
  s.burning = true;
  s.heat = Math.max(s.heat, s.catches);
  w.emit('lit', { who: e });
}

export function putOut(w: World, e: Entity) {
  const s = e.stuff!;
  if (!s.burning) return;
  s.burning = false;
  s.heat = 0;
  if (e.tree) {
    w.burningTrees.delete(e.tree[0].tree!);
    w.treeHeat.set(e.tree[0].tree!, -2);
    w.remove(e);
  }
  if (e.walker || e.van) s.left = s.lasts;
  w.emit('out', { who: e });
}

export const burning = (w: World) => w.with('stuff').filter(e => e.stuff.burning);

/** The nearest thing on fire. Not the one asking, and not what they are holding. */
export function fireNear(w: World, p: { x: number; z: number }, r: number, not?: Entity) {
  let best: Entity | undefined,
    d = r;
  for (const e of burning(w)) {
    const k = flat(at(e), p);
    if (e !== not && !(not && e.item?.in === not) && k < d) {
      d = k;
      best = e;
    }
  }
  return best;
}

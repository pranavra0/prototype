// Setting light to things and putting them out.
import type { Entity } from './parts';
import { SPILT } from './matter';
import { type World, at, flat } from './world';

/** How hot it has to be to catch. With fuel on it anything does. */
export const catchesAt = (e: Entity) =>
  (e.stuff!.oiled ?? 0) > 0.15 ? Math.min(SPILT.catches, e.stuff!.catches) : e.stuff!.catches;

export function light(w: World, e: Entity) {
  const s = e.stuff;
  if (!s || s.burning || catchesAt(e) > 9 || s.wet > 0.35) return;
  s.burning = true;
  if (s.oiled) {
    s.left += SPILT.lasts * s.oiled * 2;
    s.size = Math.max(s.size, SPILT.size);
    s.oiled = 0;
  }
  w.changed();
  s.heat = Math.max(s.heat, Math.min(s.catches, 2));
  w.emit('lit', { who: e });
}

export function putOut(w: World, e: Entity) {
  const s = e.stuff!;
  if (!s.burning) return;
  s.burning = false;
  w.changed();
  s.heat = 0;
  if (e.piece) {
    w.hot.set(e.piece[0].id, -2);
    w.remove(e);
  }
  if (e.walker || e.van || s.catches > 9) s.left = s.lasts;
  w.emit('out', { who: e });
}

export const burning = (w: World) => w.burning();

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

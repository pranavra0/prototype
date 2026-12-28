// Setting light to things and putting them out.
import type { Entity } from './parts';
import { type Camp, type World, at, flat } from './world';
import { RULES } from './rules';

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

/** Whoever laid it, or lit it. */
export const firedBy = (f: Entity) => f.item?.last ?? f.stuff?.by ?? null;

/** Fires that stay put, gathered into camps. The bigger one is, the further away it is noticed. */
export function camps(w: World) {
  const out: Camp[] = [];
  for (const f of burning(w)) {
    if (f.walker || f.van || f.item?.in) continue;
    const p = at(f),
      near = out.find(c => flat(c.p, p) < 4);
    if (near) {
      near.size += f.stuff.size;
      near.by ??= firedBy(f);
    } else out.push({ p: { x: p.x, z: p.z }, size: f.stuff.size, seen: 0, by: firedBy(f) });
  }
  for (const c of out) c.seen = RULES.glow * Math.sqrt(c.size) * (w.night ? 1 : RULES.daylight);
  w.camps = out;
}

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

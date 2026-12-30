// What has glue on it sticks to the next thing it touches, and holds until it is pulled off. The same pull as in a rope, at three
// points, so that it holds its shape.
import { Vector3 } from 'three';
import type { Entity } from './parts';
import { pull, type Side } from './links';
import { GLUE } from './rules';
import { local, type World } from './world';

interface Bond {
  e: Entity;
  to: Entity | null; // null: what stands there
  points: [Vector3, Vector3][]; // as each of the two sees it
}
const bonds = new WeakMap<World, Bond[]>(); // what sticks to what

const from = (e: Entity | null, p: Vector3) =>
  e ? p.clone().sub(e.body!.pos).applyQuaternion(e.body!.q.clone().invert()) : p.clone();
const now = (e: Entity | null, p: Vector3) => (e ? local(e, p.x, p.y, p.z) : p.clone());

export const stuckTo = (w: World, e: Entity) => (bonds.get(w) ?? []).some(b => b.e === e || b.to === e);

export function sticking(w: World, dt: number) {
  const old = bonds.get(w) ?? [],
    held = (e: Entity | null) => !!e && (!!e.dead || !!e.item?.in || (e.glued ?? 1) < GLUE.sticks);
  const all = old.filter(b => {
    if (held(b.e) || (b.to && (b.to.dead || b.to.item?.in))) return false;
    const most = GLUE.holds * b.e.glued!;
    for (const [p, q] of b.points) {
      const a: Side = { e: b.e, at: now(b.e, p) },
        c: Side = { e: b.to, at: now(b.to, q) },
        n = c.at.clone().sub(a.at),
        d = n.length();
      if (d > GLUE.parts) return false;
      if (d < 1e-4) n.set(0, 1, 0);
      else n.divideScalar(d);
      pull(a, c, [n, n.clone().negate()], d, 26, -most / 3, most / 3, dt);
    }
    return true;
  });
  for (const e of w.with('glued')) {
    if (held(e) || e.walker || !e.body || e.gear?.rises) continue;
    w.phys.contactPairsWith(e.body.col, col => {
      const rb = col.parent();
      if (!rb) return;
      const o = rb.isFixed() ? null : (w.near(e.body!.pos, 5).find(o => o.body!.rb.handle === rb.handle) ?? undefined);
      if (o === undefined || o?.item?.in || all.some(b => (b.e === e && b.to === o) || (b.to === e && b.e === o)))
        return;
      let near: Vector3 | null = null;
      w.phys.contactPair(e.body!.col, col, m => {
        const p = m.numSolverContacts() ? m.solverContactPoint(0) : null;
        if (p) near = new Vector3(p.x, p.y, p.z);
      });
      if (!near) return;
      const { half } = e.body!,
        r = Math.min(half.x, half.z) * 0.8,
        at = near as Vector3;
      all.push({
        e,
        to: o,
        points: [0, 2.1, 4.2].map(a => {
          const p = at.clone().add(new Vector3(Math.sin(a) * r, 0, Math.cos(a) * r));
          return [from(e, p), from(o, p)];
        }),
      });
    });
  }
  bonds.set(w, all);
}

// What someone can see and hear, and what catches their attention.
import { Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { Entity } from './parts';
import { type World, at, flat, facing } from './world';
import { fireNear } from './fire';

const VIEW: Record<string, { r: number; cone: number }> = {
  guard: { r: 22, cone: 0.55 },
  brute: { r: 9, cone: 0.3 },
  goblin: { r: 14, cone: -0.2 },
  mimic: { r: 14, cone: -1 },
};

/** 0 not seen, up to 1 in plain sight. Low, careful people and darkness are harder to see. Firelight and a running van are not. */
export function sees(w: World, me: Entity, o: Entity) {
  if (o.dead || o.asleep) return 0;
  const a = me.body!.pos,
    b = at(o),
    V = VIEW[me.mind!.kind],
    d = a.distanceTo(b),
    lit = !!o.inside || !!fireNear(w, b, 5) || !!o.stuff?.burning;
  const r =
      V.r * (o.walker?.want.careful && !o.inside ? 0.45 : 1) * (w.night && !lit ? 0.65 : 1) * (o.inside ? 1.4 : 1),
    f = facing(me);
  if (d > r || (((b.x - a.x) * f.x + (b.z - a.z) * f.z) / (d || 1) < V.cone && d > 1.6)) return 0;
  const from = new Vector3(a.x, a.y + me.body!.half.y * 0.7, a.z),
    dir = new Vector3(b.x, b.y + (o.walker?.want.careful ? -0.1 : 0.25), b.z).sub(from),
    len = dir.length();
  dir.divideScalar(len || 1);
  if (w.phys.castRay(new w.R.Ray(from, dir), Math.max(0, len - 0.5), true, w.R.QueryFilterFlags.ONLY_FIXED)) return 0;
  return clamp(1.25 - d / r, 0.2, 1);
}

/** The loudest recent thing this one could hear, that it did not make itself. */
export function hears(w: World, me: Entity) {
  let best: World['noises'][0] | null = null,
    loud = 0;
  for (const n of w.noises) {
    if (n.by === me || n.by?.mind?.kind === me.mind!.kind || n.t <= me.mind!.heard) continue;
    const k = 1 - flat(n.p, me.body!.pos) / n.r;
    if (k > loud) {
      loud = k;
      best = n;
    }
  }
  if (best) me.mind!.heard = w.t;
  return best;
}

/** Everyone notices things. Heads turn to whatever was last loud, and a bang close by makes them jump. */
export function feelings(w: World) {
  for (const e of w.with('walker')) {
    const s = e.walker,
      p = at(e);
    for (const n of w.noises) {
      if (n.t !== w.t || n.by === e || n.r < 7) continue;
      const near = 1 - flat(n.p, p) / n.r;
      if (near < 0.25) continue;
      s.gaze = new Vector3(n.p.x, w.land.y(n.p.x, n.p.z) + 0.4, n.p.z);
      s.gazeUntil = w.t + 1.3;
      if (near > 0.55 && n.r > 12.5 && !e.inside && n.by !== e.inside) {
        w.emit('startled', { who: e, hard: Math.min(2, n.r / 20) });
        if (e.agent && !s.acting) e.agent.freeze = w.t + rnd(0.2, 0.6) * (0.4 + s.temper.care);
      } // the careful ones stop for a moment
    }
    if (w.t < s.gazeUntil) continue;
    const m = e.mind,
      o = m ? (m.foe ?? m.prey) : (s.acting?.target ?? e.agent?.task?.target);
    s.gaze = o && !o.dead ? at(o).clone() : m || e.agent ? null : s.gaze;
  }
}

// Everyone notices things.
import { Vector3 } from 'three';
import { rnd } from '../math';
import { at, flat, type World } from './world';

/** Heads turn to whatever was last loud, and a bang close by makes them jump. */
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
      if (near < 0.55 || n.r < 12.5) continue;
      w.emit('startled', { who: e, hard: Math.min(2, n.r / 20) });
      if (e.agent && !s.acting) e.agent.freeze = Math.max(e.agent.freeze, w.t + rnd(0.2, 0.6) * (0.4 + s.temper.care)); // the careful ones stop for a moment
    }
    if (w.t < s.gazeUntil) continue;
    const o = s.acting?.target ?? e.agent?.task?.target;
    s.gaze = o && !o.dead ? at(o).clone() : e.agent ? null : s.gaze;
  }
}

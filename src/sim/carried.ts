// What is held goes where its holder goes: across their back, or up over their head if it is heavy, or alive.
import { Quaternion, Vector3 } from 'three';
import { clamp } from '../math';
import { burden, drop } from './hands';
import { edges, posed } from './lashing';
import type { Entity } from './parts';
import { RULES } from './rules';
import { type World, leanQ, local, yawQ } from './world';

export function carried(w: World) {
  for (const e of w.with('walker')) {
    const s = e.walker,
      top = s.load.at(-1);
    if (!top) continue;
    const loose = new Set(s.load);
    for (const { e: i, pos, q } of posed(top, place(e, top))) {
      loose.delete(i);
      const b = i.body;
      b.pos0.copy(b.pos);
      b.q0.copy(b.q);
      b.pos.copy(pos);
      b.q.copy(q);
      b.vel.copy(e.body.vel);
      if (!i.walker) continue;
      i.walker.yaw = s.yaw;
      i.walker.q.copy(leanQ(Math.sin(w.t * 13 + i.id) * 0.15, Math.cos(w.t * 11 + i.id) * 0.15).multiply(b.q));
    }
    for (const i of loose) drop(w, i); // the knot gave
  }
}

/** Where they have it. Swimmers push it along in front of them. */
function place(e: Entity, t: Entity) {
  const s = e.walker!,
    h = e.body.half,
    { half } = t.body;
  let pos: Vector3, q: Quaternion;
  if (!t.walker && burden(t) < RULES.shoulder) {
    pos = local(e, 0, half.y - h.y * 0.35, -(h.z + half.z + 0.03));
    q = s.state === 'up' ? s.q : e.body.q;
  } else {
    const all = posed(t, { pos: new Vector3(), q: new Quaternion() }).flatMap(o => [...edges(o)]),
      swims = s.grounded ? 0 : clamp(e.body.sub * 2 - 0.6, 0, 1),
      over = h.y + 0.06 + (t.walker?.lift ?? 0) - Math.min(...all.map(p => p.y)),
      ahead = h.z + 0.1 - Math.min(...all.map(p => p.z));
    pos = local(e, 0, over * (1 - swims) + h.y * swims, ahead * swims);
    q = t.walker ? yawQ(s.yaw) : s.q;
  }
  pos.y += s.bob;
  return { pos: t.body.pos.clone().lerp(pos, t.body.pos.distanceTo(pos) > 0.4 ? 0.2 : 1), q };
}

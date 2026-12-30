// What is held goes where its holder goes: across their back, or up over their head if it is alive.
import { type World, leanQ, local, yawQ } from './world';

export function carried(w: World) {
  for (const e of w.with('walker')) {
    const s = e.walker,
      h = e.body.half;
    for (const i of s.load) {
      const b = i.body;
      b.pos0.copy(b.pos);
      b.q0.copy(b.q);
      if (i.walker) {
        const p = local(e, 0, h.y + 0.06 + i.walker.lift + b.half.y, 0);
        p.y += s.bob;
        b.pos.lerp(p, b.pos.distanceTo(p) > 0.4 ? 0.2 : 1);
        i.walker.yaw = s.yaw;
        b.q.copy(yawQ(s.yaw));
        i.walker.q.copy(leanQ(Math.sin(w.t * 13 + i.id) * 0.15, Math.cos(w.t * 11 + i.id) * 0.15).multiply(b.q));
        b.vel.copy(e.body.vel);
        continue;
      }
      b.pos.copy(local(e, 0, b.half.y - h.y * 0.35, -(h.z + b.half.z + 0.03)));
      b.pos.y += s.bob;
      b.q.copy(s.state === 'up' ? s.q : e.body.q);
    }
  }
}

// What is held goes where its holder goes: on a back, at the side, or in the bed of something with wheels or lifters.
import { Vector3, Quaternion } from 'three';
import { rnd } from '../math';
import { type World, yawQ, leanQ, local, seat, cargo, driver } from './world';
import { drop } from './hands';
import { fell } from './harm';
import { hit } from './sounds';
import { ACTIONS, dipped } from './actions';

/** Whatever is on someone's back follows their back, and bends further the higher it goes. */
export function carried(w: World) {
  for (const e of w.with('walker')) {
    const s = e.walker,
      h = e.body!.half;
    let y = -h.y * 0.35,
      over = h.y + 0.06;
    if (seat(e)) continue;
    s.load.forEach((i, n) => {
      const b = i.body!;
      b.pos0.copy(b.pos);
      b.q0.copy(b.q);
      if (i.walker) {
        // up over the head, and the next one on top of that
        const p = local(e, 0, over + i.walker.lift + b.half.y, 0);
        p.y += s.bob;
        b.pos.lerp(p, b.pos.distanceTo(p) > 0.4 ? 0.2 : 1);
        i.walker.yaw = s.yaw;
        b.q.copy(yawQ(s.yaw));
        i.walker.q.copy(leanQ(Math.sin(w.t * 13 + i.id) * 0.15, Math.cos(w.t * 11 + i.id) * 0.15).multiply(b.q));
        b.vel.copy(e.body!.vel);
        over += b.half.y * 2 + i.walker.lift;
        return;
      }
      const act = s.acting && i === s.load.at(-1) ? ACTIONS[s.acting.id].pose?.(w, e, s.acting, i) : null;
      if (act) {
        b.pos.lerp(act.at, 0.16);
        b.q.slerp(act.q, 0.16);
        return;
      }
      const dip = i === s.load.at(-1) && s.want.careful && s.state === 'up' ? dipped(w, e, i) : null;
      if (dip) {
        b.pos.lerp(dip.at, 0.12);
        b.q.slerp(dip.q, 0.12);
        return;
      }
      if (i.sail && !s.grounded && s.air > 0.2) {
        const p = local(e, 0, h.y + 0.7, 0); // spread out over their head
        b.pos.lerp(p, 0.3);
        b.q.slerp(yawQ(s.yaw), 0.3);
        return;
      }
      if ((i.stuff!.burning || i.pail || i.tool || i.gear?.shines) && i === s.load.at(-1) && s.state === 'up') {
        // held at the side: a tool, or a burning log at arm's length
        const torch = i.stuff!.burning && !i.pail,
          goal = local(
            e,
            -(h.x + (torch ? 0.52 : b.half.x + 0.05)),
            torch ? h.y * 0.5 : b.half.y - h.y + (i.tool ? 0.15 : 0.05),
            torch ? 0.34 : 0.1,
          );
        goal.y += s.bob * 1.3;
        const far = goal.distanceTo(b.pos) > 0.25 ? 0.3 : 1;
        b.pos.lerp(goal, far);
        const q = s.q.clone();
        if (i.item!.kind === 'wood')
          q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2 - 0.25));
        b.q.slerp(q, far);
        return;
      }
      b.pos.copy(local(e, 0, y + b.half.y, -(h.z + b.half.z + 0.03)));
      b.pos.y += s.bob * (1 + n * 0.35); // the pile jumps about more towards the top
      b.pos.x += s.lean.x * 0.13 * n * (n + 1) * 0.5;
      b.pos.z += s.lean.z * 0.13 * n * (n + 1) * 0.5;
      b.q.copy(s.state === 'up' ? leanQ(s.lean.x * 0.12 * n, s.lean.z * 0.12 * n).multiply(s.q) : e.body!.q);
      y += b.half.y * 2 + 0.02;
    });
  }
}

/** Cargo rides in the bed, until something stops the van harder than the straps can take. */
export function riding(w: World) {
  for (const e of w.with('bed')) {
    const b = e.body!,
      hard = b.jolt.length();
    if (hard > 3) {
      w.emit('crash', { who: e, hard });
      w.noise(b.pos, 12 + hard * 2, driver(e), hit(w, e));
      const v = Math.hypot(b.out.x, b.out.z) || 1,
        d = { x: b.out.x / v, z: b.out.z / v };
      if (v > 4)
        for (const t of w.land.boxesNear({ x: b.pos.x + d.x * 2, z: b.pos.z + d.z * 2 }, 1.8))
          if (t.tree) fell(w, t.tree, d, false);
    }
    const over = new Vector3(0, 1, 0).applyQuaternion(b.q).y < 0.35;
    for (const c of [...cargo(e)])
      if (c && (over || (hard > e.bed.hold && rnd(0, 1) < (hard - 1.5) / 6))) {
        drop(w, c, c.body!.pos.clone().add(new Vector3(0, 0.4, 0)), new Vector3(b.out.x * 0.8, 3.5, b.out.z * 0.8));
        w.emit('lost', { item: c });
      }
    e.bed!.items.forEach((c, n) => {
      if (!c) return;
      const o = c.body!,
        [x, y, z] = e.bed.slots[n];
      o.pos0.copy(o.pos);
      o.q0.copy(o.q);
      if (seat(c)) {
        o.pos.copy(local(e, x, y, z));
        o.q.copy(b.q);
        o.vel.copy(b.vel);
        c.walker!.yaw = Math.atan2(2 * (b.q.x * b.q.z + b.q.w * b.q.y), 1 - 2 * (b.q.x ** 2 + b.q.y ** 2));
        return;
      }
      o.pos.copy(local(e, x, y + b.half.y + 0.03 + o.half.y, z));
      o.q.copy(b.q);
      if (c.walker) {
        o.pos.y += c.walker.lift;
        o.vel.copy(b.vel);
        c.walker.q.copy(b.q);
      }
    });
  }
}

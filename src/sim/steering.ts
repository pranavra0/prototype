// Getting from one place to another, round walls, drops and other people.
import { rnd, angleDiff } from '../math';
import type { P2, Entity } from './parts';
import { type World, flat, speed } from './world';

/** Heads for a point, round walls and away from drops. */
export function go(w: World, me: Entity, to: P2, hurry: number, near = 0.5, mind?: () => Float32Array | null) {
  const m = me.walker!.legs,
    b = me.body!,
    i = me.walker!.want,
    d = flat(b.pos, to);
  if (d < near) {
    i.x = i.z = 0;
    return true;
  }
  if (w.nav) {
    // indoors: plan the way round the walls
    if (w.t >= m.pathAt) {
      m.pathAt = w.t + 0.8;
      m.path = w.nav.path(b.pos, to, me.walker!.towing ? 1.1 : b.half.x > 0.6 ? 1 : 0.5, mind?.() ?? null);
    }
    while (m.path.length > 1 && flat(b.pos, m.path[0]) < (me.walker!.towing ? 0.8 : 0.5)) m.path.shift();
    const q = m.path[0] ?? to,
      k = flat(b.pos, q) || 1;
    let x = (q.x - b.pos.x) / k,
      z = (q.z - b.pos.z) / k;
    if (speed(me) < 0.3) m.still += 1 / 120;
    else m.still = Math.max(0, m.still - 1 / 60);
    if (m.still > 1.2) {
      const a = Math.sin(me.id * 7 + Math.floor(w.t)) * 3;
      x = Math.sin(a);
      z = Math.cos(a);
      if (m.still > 1.8) {
        m.still = 0;
        m.pathAt = 0;
      }
    }
    i.x = x;
    i.z = z;
    i.hurry = hurry;
    keepRight(w, me);
    return false;
  }
  if (w.t >= m.next) {
    m.next = w.t + rnd(0.18, 0.28);
    const straight = Math.atan2(to.x - b.pos.x, to.z - b.pos.z),
      was = Math.atan2(m.x, m.z);
    let best = straight,
      score = 1e9;
    if (speed(me) < 0.4) m.still += 0.23;
    else m.still = 0;
    for (const o of [0, 0.4, -0.4, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2]) {
      const a = straight + o + (m.still > 1.5 ? rnd(-1, 1) : 0),
        x = Math.sin(a),
        z = Math.cos(a),
        far = Math.min(3, d);
      let c = Math.abs(o) + Math.abs(angleDiff(was, a)) * 0.25;
      for (const k of [0.5, 1]) {
        const s = w.land.surface(b.pos.x + x * far * k, b.pos.z + z * far * k);
        if (s.n.y < 0.74) c += 2.5;
      }
      if (w.phys.castRay(new w.R.Ray(b.pos, { x, y: 0.05, z }), far + b.half.x, true, w.R.QueryFilterFlags.ONLY_FIXED))
        c += 2;
      if (c < score) {
        score = c;
        best = a;
      }
    }
    m.x = Math.sin(best);
    m.z = Math.cos(best);
  }
  i.x = m.x;
  i.z = m.z;
  i.hurry = hurry;
  keepRight(w, me);
  return false;
}

/** Go round people rather than through them. */
function keepRight(w: World, me: Entity) {
  const i = me.walker!.want,
    p = me.body!.pos;
  for (const o of w.with('walker')) {
    if (o === me || o.inside) continue;
    const dx = o.body!.pos.x - p.x,
      dz = o.body!.pos.z - p.z,
      d = Math.hypot(dx, dz),
      r = 0.8 + me.body!.half.x + me.walker!.temper.care * 0.7;
    if (d > r || d < 0.01 || (dx * i.x + dz * i.z) / d < 0.2) continue;
    const k = (1 - d / r) * 1.4,
      x = i.x,
      z = i.z;
    i.x += -z * k * 0.8 - (dx / d) * k * 0.5;
    i.z += x * k * 0.8 - (dz / d) * k * 0.5;
  }
  const m = Math.hypot(i.x, i.z);
  if (m > 1) {
    i.x /= m;
    i.z /= m;
  }
}

export const around = (p: P2, r: number): P2 => {
  const a = rnd(0, 6.28),
    d = rnd(r * 0.4, r);
  return { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d };
};

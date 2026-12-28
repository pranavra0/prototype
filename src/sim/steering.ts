// Getting from one place to another, round walls, drops and other people.
import { rnd, angleDiff } from '../math';
import type { P2, Entity } from './parts';
import { type World, flat, speed } from './world';
import { route } from './route';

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
    const via = wayRound(w, me, to, d),
      straight = Math.atan2(via.x - b.pos.x, via.z - b.pos.z),
      was = Math.atan2(m.x, m.z);
    const lying = w
      .near(b.pos, 2.5)
      .filter(
        o =>
          o !== me.walker!.towing && o.item && !o.item.in && !o.walker && o.body!.mass > 6 && flat(o.body!.pos, to) > 1,
      );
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
      for (const l of lying) {
        const dx = l.body!.pos.x - b.pos.x,
          dz = l.body!.pos.z - b.pos.z,
          on = dx * x + dz * z;
        if (on > 0 && on < far && Math.abs(dx * z - dz * x) < b.half.x + l.body!.half.x + 0.15) c += 1.5; // round it, not through it
      }
      for (const k of [0.5, 1]) {
        const s = w.land.surface(b.pos.x + x * far * k, b.pos.z + z * far * k);
        if (s.n.y < 0.74 && via === to) c += 2.5; // a route has already seen to that
      }
      const up = (w.land.y(b.pos.x + x * far, b.pos.z + z * far) - w.land.y(b.pos.x, b.pos.z) + 0.25) / far; // along the ground, or a hill looks like a wall
      const clear = [0, 0.5, 1].every(k => w.land.bare({ x: b.pos.x + x * far * k, z: b.pos.z + z * far * k }));
      if (
        !clear &&
        w.phys.castRay(w.ray(b.pos, { x, y: up, z }), far + b.half.x, true, w.R.QueryFilterFlags.ONLY_FIXED)
      )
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
  const steep = w.land.surface(b.pos.x + m.x * 0.8, b.pos.z + m.z * 0.8).n.y < 0.84;
  i.hurry = steep ? 0 : hurry;
  i.careful ||= steep && me.walker!.temper.care > 0.25; // the rest find out
  keepRight(w, me);
  return false;
}

/** No closer for a while: something is in the way. Look for the way round it, and follow that for a time. */
function wayRound(w: World, me: Entity, to: P2, d: number): P2 {
  const m = me.walker!.legs,
    p = me.body!.pos;
  if (w.t < m.round) {
    while (m.path.length && flat(p, m.path[0]) < 1.6) m.path.shift();
    if (m.path.length) return m.path[0];
    m.round = 0;
    m.close = d;
    m.since = w.t;
  }
  if (d < m.close - 1 || d > m.close + 25 || w.t - m.since > 20) {
    m.close = d;
    m.since = w.t; // when they were last getting somewhere
  } else if (w.t - m.since > 2.5 && d > 4) {
    m.path = route(w.land, p, to);
    m.round = m.path.length ? w.t + 25 : 0;
    m.since = w.t + rnd(0, 1.5); // not everybody at once
  }
  return to;
}

/** Go round people rather than through them. */
function keepRight(w: World, me: Entity) {
  const i = me.walker!.want,
    p = me.body!.pos;
  for (const o of w.near(p, 0.8 + me.body!.half.x + me.walker!.temper.care * 0.7)) {
    if (o === me || !o.walker || o.inside) continue;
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

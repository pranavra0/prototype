// Where something would come to lie if it were put down there.
import { Quaternion, Vector3 } from 'three';
import { clamp } from '../math';
import { decksNear, topAt } from './decks';
import { edges, fit, posed, under, whole } from './lashing';
import type { Entity, P2, P3, Pose } from './parts';
import { LAY } from './rules';
import { type World, yawQ } from './world';

const UP = new Vector3(0, 1, 0);

/** Ways to turn it: across, lengthwise, on end. */
export const TURNS = [
  new Quaternion(),
  new Quaternion().setFromAxisAngle(UP, Math.PI / 2),
  new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2),
];

/** Where what someone holds goes if they put it where they look, as far as their arms go: flat against something, or else down on
 *  whatever is there. */
export function layAt(w: World, who: Entity, held: Entity, look: P2, turn = 0, to?: Entity | null, spot?: P3): Pose {
  const me = who.body.pos,
    q = yawQ(Math.atan2(look.x, look.z)).multiply(TURNS[turn]);
  if (to && spot && whole(held).length < 2) {
    const there = fit(held, to, spot, q);
    return held.axle ? there : free(w, who, held, there); // what a wheel goes on is lifted onto it
  }
  const all = posed(held, { pos: new Vector3(), q }).flatMap(o => [...edges(o)]),
    along = (p: P2) => p.x * look.x + p.z * look.z,
    aside = (p: P2) => p.x * look.z - p.z * look.x,
    near = who.body.half.x + 0.1 - Math.min(...all.map(along)), // clear of their own feet
    feet = me.y - who.body.half.y - who.walker!.lift,
    at = (d: number) => new Vector3(me.x + look.x * d, 0, me.z + look.z * d),
    high = (p: P2) => w.land.y(p.x, p.z);
  let d = clamp(spot ? along(spot) - along(me) : Infinity, near, near + LAY.far);
  while (d > near && high(at(d)) > feet + LAY.high) d = Math.max(near, d - 0.25);
  const pos = at(d);
  pos.y = Math.max(high(pos), w.land.level(pos.x, pos.z), feet - LAY.high); // further down than that it falls
  if (w.land.depth(pos.x, pos.z)) return free(w, who, held, { pos, q });
  // Tilted as the ground is under its ends
  const slope = (x: number, z: number, size: number) =>
      new Vector3(
        x * size * 2,
        high({ x: pos.x + x * size, z: pos.z + z * size }) - high({ x: pos.x - x * size, z: pos.z - z * size }),
        z * size * 2,
      ),
    n = slope(look.x, look.z, Math.max(...all.map(along)))
      .cross(slope(look.z, -look.x, Math.max(...all.map(aside))))
      .normalize();
  if (n.y > LAY.steep) q.premultiply(new Quaternion().setFromUnitVectors(UP, n));
  return free(w, who, held, { pos, q });
}

/** The same, but up as far as it takes to be clear of everything. */
function free(w: World, who: Entity, held: Entity, { pos, q }: Pose): Pose {
  const all = posed(held, { pos, q }),
    up = new Vector3(0, Math.max(0, under(w, all) + 0.03), 0),
    hits = () =>
      all.some(({ e, pos, q }) => {
        const { x, y, z } = e.body.half,
          box = new w.R.Cuboid(x - 0.02, y - 0.02, z - 0.02);
        return !!w.phys.intersectionWithShape(
          pos.clone().add(up),
          q,
          box,
          undefined,
          undefined,
          undefined,
          who.body.rb,
        );
      });
  if (hits()) {
    for (let i = 0; i < 30 && hits(); i++) up.y += 0.1;
    for (const less of [0.05, 0.025]) {
      up.y -= less;
      if (hits()) up.y += less;
    }
  }
  return { pos: pos.clone().add(up), q };
}

const CELL = 0.25;

/** Over a gap near there, with an end on either side, if it is long enough. */
export function bridge(w: World, t: Entity, p: P2): P2 | null {
  const { half } = t.body,
    R = LAY.reach,
    n = Math.ceil((R + half.x + half.z) / CELL),
    decks = decksNear(w, p, R + half.x + half.z + 1, t),
    standing = (x: number, z: number) => Math.max(w.land.y(x, z), topAt(decks, x, z) ?? -1e9),
    high = new Float32Array((2 * n + 1) ** 2);
  for (let i = -n; i <= n; i++)
    for (let k = -n; k <= n; k++) high[(i + n) * (2 * n + 1) + k + n] = standing(p.x + i * CELL, p.z + k * CELL);
  const y = (a: number, b: number) =>
    high[(clamp(Math.round(a / CELL), -n, n) + n) * (2 * n + 1) + clamp(Math.round(b / CELL), -n, n) + n];
  if (half.x < half.z * 1.3) return null;
  let best: P2 | null = null,
    score = 0;
  for (let a = 0; a < 16; a++) {
    const yaw = (a * Math.PI) / 16,
      c = Math.cos(yaw),
      s = -Math.sin(yaw);
    for (let u = -R; u <= R; u += CELL)
      for (let v = -R; v <= R; v += CELL * 2) {
        const x = u * c - v * s,
          z = u * s + v * c;
        if (Math.hypot(u, v) > R) continue;
        const low = (k: number, side: number) => y(x + k * c - side * s, z + k * s + side * c),
          ends = [-1, 1].map(e =>
            Math.min(low(e * (half.x - 0.1), -half.z * 0.7), low(e * (half.x - 0.1), half.z * 0.7)),
          ),
          top = Math.max(...ends);
        if (Math.abs(ends[0] - ends[1]) > LAY.even) continue;
        // How much of it lies on something, from each end inwards
        const rest = [-1, 1].map(e => {
          let k = 0;
          while (k < half.x && Math.abs(low(e * (half.x - 0.1 - k), 0) - top) < LAY.even) k += CELL / 2;
          return k;
        });
        const gap = half.x * 2 - rest[0] - rest[1];
        if (gap < LAY.gap || Math.min(...rest) < 0.2) continue;
        let clear = true;
        for (let k = -half.x + rest[0] + 0.1; k < half.x - rest[1] - 0.1; k += CELL) {
          const h = low(k, 0);
          if (h > top - LAY.fall) clear = false; // nothing there worth going over
        }
        if (!clear) continue;
        const good = 2 + Math.min(...rest) - Math.hypot(u, v) * 0.4 - Math.abs(ends[0] - ends[1]);
        if (good <= score) continue;
        score = good;
        best = { x: p.x + x, z: p.z + z };
        best.lay = { pos: new Vector3(best.x, top + half.y + 0.03, best.z), q: yawQ(yaw) };
      }
  }
  return best;
}

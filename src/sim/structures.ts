// What stands there, and what it takes to bring it down. A piece that is hit wears, by how hard and by what it is made of. When it
// gives way it is a loose thing like any other, and whatever only it held up comes down after it.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { rnd } from '../math';
import type { Entity, Look, P2, P3 } from './parts';
import type { Box } from './land';
import { knock } from './harm';
import { chunk, timber } from './make';
import { MATTER } from './matter';
import { RULES, type V3 } from './rules';
import { light } from './fire';
import { thick, topOf, turned } from './solid';
import type { World } from './world';

const TOUCH = 0.12; // metres between two pieces that still count as touching

/** Metres from a point to a piece. */
export function gapTo(b: Box, p: P3) {
  const { x, y, z, w } = turned(b),
    q = new Vector3(p.x - b.x, p.y - b.y, p.z - b.z).applyQuaternion(new Quaternion(-x, -y, -z, w));
  return Math.hypot(
    Math.max(0, Math.abs(q.x) - b.w / 2),
    Math.max(0, Math.abs(q.y) - b.h / 2),
    Math.max(0, Math.abs(q.z) - b.d / 2),
  );
}

/** The piece nearest to a point, if there is one that near. */
export function pieceAt(w: World, p: P3, r: number): Box | null {
  let best: Box | null = null,
    least = r;
  for (const b of w.land.boxes) {
    if (Math.hypot(b.x - p.x, b.z - p.z) > r + Math.hypot(b.w, b.h, b.d) / 2) continue;
    const d = gapTo(b, p);
    if (d >= least) continue;
    least = d;
    best = b;
  }
  return best;
}

/** How many blows it takes. One is a punch from somebody of 60 kg. */
const holds = (b: Box) => (MATTER[b.look].tough ?? 99) * Math.min(b.w, b.h, b.d);

/** Somebody or something hits a piece. A light tap does nothing to anything thick. True if it gives way. */
export function strike(w: World, b: Box, blow: number, way: P2, by: Entity | null): boolean {
  const most = holds(b);
  if (blow < most * RULES.shrug) return false;
  const now = (w.worn.get(b.id) ?? 0) + blow;
  w.worn.set(b.id, now);
  w.emit('shaken', { x: b.x, y: b.y, z: b.z });
  w.noise(b, 6 + Math.min(10, blow * 2), by, { id: w.land.boxes.indexOf(b), of: [MATTER[b.look].sound], mass: 130 });
  if (now < most) return false;
  give(w, b.id, way);
  return true;
}

/** It no longer stands. What it was made of is still there. */
export function give(w: World, id: string, way: P2 = { x: 0, z: 0 }, hot = false) {
  const m = Math.hypot(way.x, way.z) || 1,
    gone = w.land.uproot(id);
  if (!gone.length) return;
  w.worn.delete(id);
  w.hot.delete(id);
  for (const e of w.with('piece')) if (e.piece[0].id === id) w.remove(e);
  w.shaky = true;
  if (gone[0].look === 'tree') return void topple(w, gone, { x: way.x / m, z: way.z / m }, hot);
  for (const b of gone) {
    w.noise(b, 16, null, { id: 0, of: [MATTER[b.look].sound], mass: 200 });
    w.emit('gave', { p: { x: b.x, y: b.y, z: b.z }, look: b.look });
    const e = loosened(w, b);
    e.body.rb.setLinvel({ x: (way.x / m) * 1.5, y: 0, z: (way.z / m) * 1.5 }, true);
    if (hot) light(w, e);
  }
}

/** The same piece, but loose. */
function loosened(w: World, b: Box) {
  const t = turned(b);
  return rubble(w, b.look, b, [b.w, b.h, b.d], new Quaternion(t.x, t.y, t.z, t.w));
}

/** Its longest side first and its thinnest up, as with everything that can be carried. */
function rubble(w: World, look: Look, p: P3, [a, b, c]: V3, q: Quaternion) {
  const sides = [
      { n: new Vector3(1, 0, 0), l: a },
      { n: new Vector3(0, 1, 0), l: b },
      { n: new Vector3(0, 0, 1), l: c },
    ].sort((a, b) => b.l - a.l),
    x = sides[0].n,
    y = sides[2].n,
    turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, x.clone().cross(y))),
    half = new Vector3(sides[0].l / 2, sides[2].l / 2, sides[1].l / 2).subScalar(0.02);
  return chunk(w, look, p, half, q.clone().multiply(turn));
}

/** Something long lands hard, and is two things now. Never without end. */
export function snapped(w: World, e: Entity) {
  const { half, pos, q, vel } = e.body!;
  if (half.x < 0.75 || w.with('item').length > RULES.strewn) return;
  w.noise(pos, 10, null, { id: e.id, of: [e.stuff!.sound], mass: e.body!.mass });
  w.emit('broke', { item: e });
  w.remove(e);
  for (const s of [-0.5, 0.5]) {
    const o = rubble(
      w,
      e.look,
      new Vector3(half.x * s, 0, 0).applyQuaternion(q).add(pos),
      [half.x, half.y * 2, half.z * 2],
      q,
    );
    o.body.rb.setLinvel({ x: vel.x * 0.5, y: 1, z: vel.z * 0.5 }, true);
    if (e.stuff!.burning) light(w, o);
  }
}

/** A tree goes over. It is a heavy loose thing until it lands, whoever is under it. */
function topple(w: World, t: Box[], way: P2, hot: boolean) {
  const h = t[0].h - 1,
    y = t[0].y - t[0].h / 2 + 0.5,
    p = { x: t[0].x, y: y + h / 2 + 0.15, z: t[0].z },
    e = chunk(w, 'trunk', p, new Vector3(0.2, h / 2, 0.2), new Quaternion(), 130),
    a = way.x || way.z ? 0 : rnd(0, 6.28),
    x = way.x + Math.sin(a) * +!!a,
    z = way.z + Math.cos(a) * +!!a;
  e.trunk = { h, t: w.t };
  w.changed();
  e.body.rb.setAngvel({ x: z * 1.3, y: 0, z: -x * 1.3 }, true);
  w.noise(e.body.pos, 14, null, { id: e.id, of: ['wood'], mass: 130 });
  if (hot) light(w, e);
}

/** Every step: what nothing holds up any more comes down, and trunks that have landed come apart into logs. */
export function standing(w: World) {
  if (w.shaky) {
    w.shaky = false;
    for (const b of unheld(w)) give(w, b.id);
  }
  for (const e of w.with('trunk')) {
    const b = e.body!,
      up = new Vector3(0, 1, 0).applyQuaternion(b.q),
      t = w.t - e.trunk.t;
    if (t < 0.4 || !((Math.abs(up.y) < 0.35 && b.jolt.length() > 1.5) || t > 5)) continue;
    w.noise(b.pos, 26, null, { id: e.id, of: ['wood', 'earth'], mass: 130 });
    w.emit('crash', { who: e, hard: 10 });
    for (const o of w.near(b.pos, e.trunk.h / 2))
      if (o.walker && Math.abs(o.body!.pos.y - b.pos.y) < 1.5) knock(o, { x: rnd(-1, 1), z: rnd(-1, 1) }, 0.8);
    w.remove(e);
    for (const k of [-0.33, 0, 0.33]) {
      const p = b.pos.clone().addScaledVector(up, k * e.trunk.h),
        log = timber(w, p, Math.max(p.y - 0.2, w.land.y(p.x, p.z)));
      log.body.rb.setLinvel({ x: rnd(-1, 1), y: 1.5, z: rnd(-1, 1) }, true);
      if (e.stuff!.burning) light(w, log);
    }
  }
}

// ---------- what holds up what: a piece stands on the ground, or on something that does, or hangs on to its side but not far out ----------

/** Points under a piece: its middle, its corners, and halfway between. */
function under(p: Box, f: (x: number, z: number) => void) {
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    long = p.d * Math.cos(p.tip ?? 0);
  for (const a of [-0.48, 0, 0.48])
    for (const b of [-0.48, 0, 0.48]) f(p.x + a * p.w * c + b * long * s, p.z - a * p.w * s + b * long * c);
}

interface Shape {
  c: number[]; // its middle
  axes: number[][];
  half: number[];
}

function shape(p: Box): Shape {
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    S = Math.sin(p.tip ?? 0),
    C = Math.cos(p.tip ?? 0);
  return {
    c: [p.x, p.y, p.z],
    axes: [
      [c, 0, -s],
      [s * S, C, c * S],
      [s * C, -S, c * C],
    ],
    half: [p.w / 2, p.h / 2, p.d / 2],
  };
}

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Whether two of them touch: there is no direction in which one is clear of the other. */
function touch(a: Shape, b: Shape) {
  const d = [b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]];
  const clear = (n: number[]) => {
    let r = TOUCH;
    for (let i = 0; i < 3; i++) r += a.half[i] * Math.abs(dot(a.axes[i], n)) + b.half[i] * Math.abs(dot(b.axes[i], n));
    return Math.abs(dot(d, n)) > r;
  };
  for (const n of a.axes) if (clear(n)) return false;
  for (const n of b.axes) if (clear(n)) return false;
  for (const p of a.axes)
    for (const q of b.axes) {
      const n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
        l = Math.hypot(n[0], n[1], n[2]);
      if (l > 0.05 && clear(n.map(v => v / l))) return false;
    }
  return true;
}

/** Which of them nothing holds up. */
function unheld(w: World): Box[] {
  const all = w.land.boxes.filter(b => b.look !== 'tree'),
    ground = (x: number, z: number) => w.land.y(x, z),
    shapes = all.map(shape),
    out = all.map(() => Infinity), // metres it hangs out from whatever stands
    open: number[] = [];
  all.forEach((p, i) => {
    under(p, (x, z) => {
      const top = topOf(p, x, z);
      if (top !== null && top - thick(p) < ground(x, z) + TOUCH) out[i] = 0;
    });
    if (out[i] === 0) open.push(i);
  });
  for (let j = 0; j < open.length; j++) {
    const i = open[j],
      p = all[i];
    all.forEach((q, o) => {
      if (o === i || Math.hypot(q.x - p.x, q.z - p.z) > (Math.hypot(p.w, p.d) + Math.hypot(q.w, q.d)) / 2 + TOUCH)
        return;
      const on = q.y - q.h / 2 > p.y + p.h / 2 - 0.3, // it rests on it
        far = out[i] + (on ? 0 : Math.max(0.5, Math.hypot(q.x - p.x, q.z - p.z)));
      if (far >= out[o] || far > RULES.hangs || !touch(shapes[i], shapes[o])) return;
      out[o] = far;
      open.push(o);
    });
  }
  return all.filter((_, i) => out[i] === Infinity);
}

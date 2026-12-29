// What holds up what. A piece stands on the ground, or on something that does, or hangs on to the side of something that does,
// but not far out. Whatever is held by nothing cannot stay up there.
import type { Piece } from './forms';
import { thick, topOf } from './solid';
import { WORLD } from './rules';

type Ground = (x: number, z: number) => number;

const TOUCH = 0.35, // metres between two pieces that still count as touching
  CELL = 24;

/** Points under a piece: its middle, its corners, and halfway between. */
function under(p: Piece, f: (x: number, z: number) => void) {
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw),
    long = p.d * Math.cos(p.tip ?? 0);
  for (const a of [-0.48, 0, 0.48])
    for (const b of [-0.48, 0, 0.48]) f(p.x + a * p.w * c + b * long * s, p.z - a * p.w * s + b * long * c);
}

/** What goes into the ground goes down as far as the ground is, however deep the valley. */
export function* rooted(pieces: Piece[], ground: Ground): Generator<void> {
  let n = 0;
  for (const p of pieces) {
    const low = p.y - p.h / 2;
    if (p.tip || low > -2.5) continue;
    if (++n % 8 === 0) yield;
    let deep = low;
    under(p, (x, z) => (deep = Math.min(deep, ground(x, z) - 3)));
    p.h += low - deep;
    p.y -= (low - deep) / 2;
  }
}

interface Shape {
  c: number[]; // its middle
  axes: number[][];
  half: number[];
}

function shape(p: Piece): Shape {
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
export function* unheld(pieces: Piece[], ground: Ground): Generator<void, Set<Piece>> {
  const shapes = pieces.map(shape),
    cells = new Map<string, number[]>(),
    out = pieces.map(() => Infinity), // metres it hangs out from whatever stands
    open: number[] = [];
  let n = 0;
  for (let i = 0; i < pieces.length; i++) {
    if (++n % 10 === 0) yield;
    const p = pieces[i],
      r = Math.hypot(p.w, p.d) / 2;
    for (let a = Math.floor((p.x - r) / CELL); a <= Math.floor((p.x + r) / CELL); a++)
      for (let b = Math.floor((p.z - r) / CELL); b <= Math.floor((p.z + r) / CELL); b++) {
        const key = a + ',' + b,
          l = cells.get(key);
        if (l) l.push(i);
        else cells.set(key, [i]);
      }
    const over = p.y - p.h / 2 - ground(p.x, p.z);
    if (over < 0) out[i] = 0;
    else if (over < 25 + r)
      under(p, (x, z) => {
        const top = topOf(p, x, z);
        if (top !== null && top - thick(p) < ground(x, z) + TOUCH) out[i] = 0;
      });
    if (out[i] === 0) open.push(i);
  }
  for (let j = 0; j < open.length; j++) {
    if (++n % 12 === 0) yield;
    const i = open[j],
      p = pieces[i],
      r = Math.hypot(p.w, p.d) / 2,
      seen = new Set<number>([i]);
    for (let a = Math.floor((p.x - r) / CELL); a <= Math.floor((p.x + r) / CELL); a++)
      for (let b = Math.floor((p.z - r) / CELL); b <= Math.floor((p.z + r) / CELL); b++)
        for (const o of cells.get(a + ',' + b) ?? []) {
          if (seen.has(o)) continue;
          seen.add(o);
          const q = pieces[o],
            on = q.y - q.h / 2 > p.y + p.h / 2 - 1.2, // it rests on it
            far = out[i] + (on ? 0 : Math.max(1, Math.hypot(q.x - p.x, q.z - p.z)));
          if (far >= out[o] || far > WORLD.hangs || !touch(shapes[i], shapes[o])) continue;
          out[o] = far;
          open.push(o);
        }
  }
  return new Set(pieces.filter((_, i) => out[i] === Infinity));
}

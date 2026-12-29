// Reads what is left standing. It finds the places where someone could be and measures each of them, without knowing what it was
// built as. Who likes which is in keepers.ts.
import type { P2, P3 } from './parts';
import type { Box, Land } from './land';
import { topOf, thick } from './solid';
import { clamp } from '../math';

/** What it is like there, each from 0 to 1. y is what they stand on. */
export interface Spot extends P3 {
  covered: number; // something overhead
  high: number; // looks out over what is round it
  narrow: number; // the only way past
  closed: number; // walls about it
  deep: number; // far in from the open
  wet: number; // near water
  up: boolean; // on something built, and not on the ground
  reach: boolean; // can be walked to, as far as that can be told from its shape
  wide: boolean; // and out again, for somebody big
}

export type Trait = 'covered' | 'high' | 'narrow' | 'closed' | 'deep' | 'wet';

/** What is built, by where it is. */
export class Built {
  private cells = new Map<number, Box[]>();
  constructor(public boxes: Box[]) {
    for (const b of boxes) {
      const r = Math.hypot(b.w, b.d) / 2;
      for (let i = Math.floor((b.x - r) / S); i <= Math.floor((b.x + r) / S); i++)
        for (let k = Math.floor((b.z - r) / S); k <= Math.floor((b.z + r) / S); k++) {
          const key = keyOf(i, k),
            l = this.cells.get(key);
          if (l) l.push(b);
          else this.cells.set(key, [b]);
        }
    }
  }
  over(x: number, z: number): readonly Box[] {
    return this.cells.get(keyOf(Math.floor(x / S), Math.floor(z / S))) ?? NONE;
  }
  /** Something in the way between these heights. */
  blocked(x: number, z: number, from: number, to: number, but?: Box) {
    for (const b of this.over(x, z)) {
      if (b === but) continue;
      const top = topOf(b, x, z);
      if (top !== null && top > from && top - thick(b) < to) return true;
    }
    return false;
  }
}

const S = 8,
  NONE: Box[] = [],
  keyOf = (i: number, k: number) => (i + 2 ** 22) * 2 ** 23 + k + 2 ** 22;

const STRIDE = 2.5, // metres between two points that are looked at
  NEXT = 1.9, // and over a crack from one thing to another
  UP = 0.55;

/** Somewhere to put a foot. */
interface Node extends P3 {
  g: number; // the ground under it
  set: number; // all that can be walked between have the same
}

/** All there is to stand on, and what of it hangs together. */
export function footholds(land: Land, built: Built): { nodes: Node[]; root(i: number): number } {
  const nodes: Node[] = [{ x: 0, y: 0, z: 0, g: 0, set: 0 }]; // the first is the ground
  const root = (i: number) => {
    while (nodes[i].set !== i) i = nodes[i].set = nodes[nodes[i].set].set;
    return i;
  };
  const join = (a: number, b: number) => {
    const p = root(a),
      q = root(b);
    nodes[Math.max(p, q)].set = Math.min(p, q); // the ground stays first
  };
  const near = new Map<number, number[]>();
  for (const b of built.boxes) {
    if (Math.min(b.w, b.d) < 1) continue;
    const s = Math.sin(b.yaw),
      c = Math.cos(b.yaw),
      long = b.d * Math.cos(b.tip ?? 0),
      row = (l: number) => {
        const k = Math.max(1, Math.ceil((l - 0.8) / STRIDE));
        return l < 1.8 ? [0] : Array.from({ length: k + 1 }, (_, i) => ((l - 0.8) * i) / k - (l - 0.8) / 2);
      },
      U = row(b.w),
      V = row(long),
      lift = (b.h / 2) * Math.sin(b.tip ?? 0),
      far = b.y + b.h / 2 > land.shape(b.x, b.z) + 24;
    const ids: number[][] = U.map(() => []);
    U.forEach((u, i) =>
      V.forEach((v0, j) => {
        const v = v0 + lift,
          x = b.x + u * c + v * s,
          z = b.z - u * s + v * c,
          y = topOf(b, x, z);
        ids[i][j] = -1;
        if (y === null) return;
        const g = far ? y - 20 : land.shape(x, z);
        if (built.blocked(x, z, y + 0.5, y + 1.5, b)) return;
        const id = nodes.length;
        nodes.push({ x, y, z, g, set: id });
        ids[i][j] = id;
        for (const o of [ids[i][j - 1], ids[i - 1]?.[j]])
          if (o > 0) {
            const under = nodes[o].y < nodes[o].g;
            if (under !== y < g)
              join(0, y < g ? o : id); // it comes up out of the ground there
            else if (!under) join(o, id);
          }
        if (y < g) return;
        if (y - g < UP) join(0, id);
        if (i && j && i < U.length - 1 && j < V.length - 1) return; // only its edge touches anything else
        const I = Math.floor(x / S),
          K = Math.floor(z / S);
        for (let p = I - 1; p <= I + 1; p++)
          for (let q = K - 1; q <= K + 1; q++)
            for (const o of near.get(keyOf(p, q)) ?? []) {
              const e = nodes[o];
              if (Math.abs(e.y - y) < (b.tip ? UP * 1.6 : UP) && Math.hypot(e.x - x, e.z - z) < NEXT) join(o, id);
            }
        const key = keyOf(I, K),
          l = near.get(key);
        if (l) l.push(id);
        else near.set(key, [id]);
      }),
    );
  }
  return { nodes, root };
}

const DIRS = Array.from({ length: 8 }, (_, i) => [Math.sin((i * Math.PI) / 4), Math.cos((i * Math.PI) / 4)]),
  SIGHT = 26;

/** The spots in it, a dozen metres or more apart. round: somewhere flat, to look at those round about it first. */
export function read(land: Land, built: Built, round: P2 | null = null): Spot[] {
  const { nodes, root } = footholds(land, built),
    at = new Map<string, { x: number; y: number; z: number; up: boolean; reach: boolean; off: number }>();
  const offer = (p: P3, up: boolean, reach: boolean) => {
    const i = Math.round(p.x / 12),
      k = Math.round(p.z / 12),
      key = `${i},${k},${up ? Math.round(p.y / 4) : 'g'}`,
      off = Math.hypot(p.x - i * 12, p.z - k * 12),
      had = at.get(key);
    if (!had || off < had.off) at.set(key, { x: p.x, y: p.y, z: p.z, up, reach, off });
  };
  nodes.forEach((n, i) => i && n.y > n.g + 0.6 && offer(n, true, !root(i)));
  for (let i = 0; round && i < 10; i++) {
    const r = i % 2 ? 6.5 : 12.5,
      x = round.x + Math.sin(i * 0.63) * r,
      z = round.z + Math.cos(i * 0.63) * r,
      y = land.shape(x, z);
    if (!built.blocked(x, z, y + 0.2, y + 1.7)) at.set('r' + i, { x, y, z, up: false, reach: true, off: 0 });
  }
  const seen = new Set<string>();
  for (const b of built.boxes) {
    if (b.h < 1.5 && b.y < land.shape(b.x, b.z) + 1.5) continue; // rubble
    for (let i = Math.floor((b.x - b.w / 2 - 6) / 12); i <= Math.ceil((b.x + b.w / 2 + 6) / 12); i++)
      for (let k = Math.floor((b.z - b.d / 2 - 6) / 12); k <= Math.ceil((b.z + b.d / 2 + 6) / 12); k++) {
        const key = i + ',' + k;
        if (seen.has(key)) continue;
        seen.add(key);
        const x = i * 12 + (land.hash(i, k, 940) - 0.5) * 5,
          z = k * 12 + (land.hash(i, k, 941) - 0.5) * 5,
          y = land.shape(x, z);
        if (
          y < land.level(x, z) + 0.3 ||
          Math.abs(land.shape(x + 2, z) - y) > 1.2 ||
          Math.abs(land.shape(x, z + 2) - y) > 1.2
        )
          continue;
        if (
          ![0, 1, -1].some(o => built.blocked(x + o, z, y + 0.2, y + 1.7) || built.blocked(x, z + o, y + 0.2, y + 1.7))
        )
          offer({ x, y, z }, false, true);
      }
  }
  const out: Spot[] = [];
  for (const p of at.values()) out.push(measure(land, built, p));
  return out;
}

function measure(land: Land, built: Built, p: P3 & { up: boolean; reach: boolean }): Spot {
  const { x, y, z } = p,
    eye = y + 1;
  let open = 0,
    ways = 0,
    drop = 0;
  const free: boolean[] = [];
  for (const [a, b] of DIRS) {
    let d = 1,
      edge = SIGHT;
    for (; d < SIGHT && !built.blocked(x + a * d, z + b * d, eye, eye + 0.6); d += d < 8 ? 0.8 : 1.6)
      if (p.up && edge === SIGHT && d < 7 && !built.blocked(x + a * d, z + b * d, y - 0.9, y + 0.1)) edge = d;
    open += Math.min(1, d / SIGHT);
    const on = Math.min(d, edge) > 5;
    free.push(on);
    if (on) ways++;
    drop += clamp((y - land.shape(x + a * 38, z + b * 38)) / 30, 0, 1);
  }
  const roof = built.over(x, z).some(b => {
      const top = topOf(b, x, z);
      return top !== null && top - thick(b) > y + 1.5;
    }),
    closed = 1 - open / 8,
    covered = roof ? 1 : 0;
  // a way out for somebody big
  const wide = DIRS.some(([a, b]) =>
    [1, 3, 5, 7, 9].every(d =>
      [-1.2, 0, 1.2].every(s => !built.blocked(x + a * d + b * s, z + b * d - a * s, y + 0.6, y + 2.2)),
    ),
  );
  // open one way and shut across it
  const narrow = [0, 1, 2, 3].some(i => free[i] && free[i + 4] && !free[(i + 2) % 8] && !free[(i + 6) % 8]);
  return {
    x,
    y,
    z,
    covered,
    high: (drop / 8) * (1 - closed * 0.6),
    narrow: narrow ? clamp((6 - ways) / 3, 0.3, 1) : 0,
    closed,
    deep: covered * clamp((closed - 0.3) * 2, 0, 1) * (p.up ? 0.7 : 1),
    wet: clamp(1 - (land.shape(x, z) - land.level(x, z)) / 4, 0, 1),
    up: p.up,
    reach: p.reach,
    wide,
  };
}

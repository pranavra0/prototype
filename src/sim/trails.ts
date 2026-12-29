// Ways worn into the ground: firm, never too steep, and clear of trees. Like the rest of the land .
import { clamp, lerp, smooth } from '../math';
import type { Land } from './land';
import type { P2 } from './parts';
import { byRiver } from './rivers';
import { TRAILS } from './rules';

const S = 8, // metres per square, where it looks for a way
  STEP = 2, // metres between two points of it
  BIN = 16,
  WIDE = 20; // metres from its middle beyond which the ground is as it was

const bin = (x: number, z: number) => (x + 2 ** 24) * 2 ** 25 + z + 2 ** 24;

export class Trail {
  private bins = new Map<number, number[]>();
  private bits: Float64Array; // of each two metres: where it begins, how it goes on, that squared, and how high both ends are
  /** way: every two metres. high: the ground there. */
  constructor(
    public way: P2[],
    high: number[],
  ) {
    this.bits = new Float64Array(way.length * 7);
    way.forEach((p, i) => {
      const q = way[i + 1] ?? p,
        [dx, dz] = [q.x - p.x, q.z - p.z];
      this.bits.set([p.x, p.z, dx, dz, dx * dx + dz * dz || 1, high[i], high[i + 1] ?? high[i]], i * 7);
      const from = (v: number) => Math.floor((v - WIDE - STEP) / BIN),
        to = (v: number) => Math.floor((v + WIDE + STEP) / BIN);
      for (let x = from(p.x); x <= to(p.x); x++)
        for (let z = from(p.z); z <= to(p.z); z++) {
          const l = this.bins.get(bin(x, z));
          if (l) l.push(i);
          else this.bins.set(bin(x, z), [i]);
        }
    });
  }
  /** How far its middle is, and how high it is there. Null if it is nowhere near. */
  near(x: number, z: number) {
    const l = this.bins.get(bin(Math.floor(x / BIN), Math.floor(z / BIN)));
    if (!l) return null;
    const { bits } = this;
    let d = WIDE * WIDE, // squared, for this is asked very often
      y = 0;
    for (let n = 0; n < l.length; n++) {
      const i = l[n] * 7,
        ox = x - bits[i],
        oz = z - bits[i + 1],
        dx = bits[i + 2],
        dz = bits[i + 3],
        k = clamp((ox * dx + oz * dz) / bits[i + 4], 0, 1),
        ex = ox - dx * k,
        ez = oz - dz * k,
        off = ex * ex + ez * ez;
      if (off >= d) continue;
      d = off;
      y = lerp(bits[i + 5], bits[i + 6], k);
    }
    return d < WIDE * WIDE ? { d: Math.sqrt(d), y } : null;
  }
}

/** The ground with the trails in it. The more it had to be cut or filled, the wider their sides. The nearest has the last word. */
export function pressed(trails: Trail[], x: number, z: number, h: number) {
  const { half } = TRAILS;
  let all: { d: number; y: number }[] | null = null; // mostly there is none, and this is asked for every bit of ground
  for (const t of trails) {
    const n = t.near(x, z);
    if (n) (all ??= []).push(n);
  }
  if (!all) return h;
  if (all.length > 1) all.sort((a, b) => b.d - a.d);
  for (const { d, y } of all) h = lerp(y, h, smooth(half, Math.min(WIDE, half + 4 + Math.abs(h - y) * 2.5), d));
  return h;
}

/** A trail from one point to another. Null if there is no way without getting wet. shut: where it may not go. */
export function trailTo(
  land: Land,
  bare: (x: number, z: number) => number,
  from: P2,
  to: P2,
  shut: (p: P2) => boolean = () => false,
): Trail | null {
  const rough = search(land, bare, from, to, shut);
  if (!rough) return null;
  const way = even(round(even(rough))),
    high = gentle(way.map(q => Math.max(bare(q.x, q.z), land.level(q.x, q.z) + 0.6)));
  return new Trail(way, high);
}

/** The easiest way there. Climbing costs more the steeper it is, so it goes round a hill rather than over it. */
function search(
  land: Land,
  bare: (x: number, z: number) => number,
  from: P2,
  to: P2,
  no: (p: P2) => boolean,
): P2[] | null {
  const room = 100,
    x0 = Math.min(from.x, to.x) - room,
    z0 = Math.min(from.z, to.z) - room,
    nx = Math.ceil((Math.max(from.x, to.x) + room - x0) / S),
    nz = Math.ceil((Math.max(from.z, to.z) + room - z0) / S),
    centre = (i: number): P2 => ({ x: x0 + (Math.floor(i / nz) + 0.5) * S, z: z0 + ((i % nz) + 0.5) * S }),
    cell = (p: P2) => Math.floor((p.x - x0) / S) * nz + Math.floor((p.z - z0) / S);
  const high = new Float32Array(nx * nz).fill(NaN),
    shut = new Uint8Array(nx * nz);
  const y = (i: number) => {
    if (Number.isNaN(high[i])) {
      const p = centre(i);
      high[i] = bare(p.x, p.z);
      shut[i] = +(high[i] < land.level(p.x, p.z) + 0.3 || byRiver(land, p) || no(p));
    }
    return high[i];
  };
  const cost = new Float32Array(nx * nz).fill(Infinity),
    prev = new Int32Array(nx * nz).fill(-1),
    done = new Uint8Array(nx * nz),
    open: number[][] = [], // by whole steps of cost, as in route.ts
    start = cell(from),
    goal = cell(to);
  const put = (i: number) => (open[Math.floor(cost[i] / 2)] ??= []).push(i);
  cost[start] = 0;
  put(start);
  for (let b = 0; b < open.length && !done[goal]; b++)
    for (let j = 0; open[b] && j < open[b].length; j++) {
      const i = open[b][j];
      if (done[i]) continue;
      done[i] = 1;
      for (let a = -1; a <= 1; a++)
        for (let e = -1; e <= 1; e++) {
          const x = Math.floor(i / nz) + a,
            z = (i % nz) + e,
            q = x * nz + z;
          if ((!a && !e) || x < 0 || z < 0 || x >= nx || z >= nz || done[q]) continue;
          const d = Math.hypot(a, e) * S,
            grade = Math.abs(y(q) - y(i)) / d;
          if (shut[q] && q !== goal) continue;
          const c = cost[i] + d * (1 + (grade / TRAILS.grade) ** 2);
          if (c >= cost[q]) continue;
          cost[q] = c;
          prev[q] = i;
          put(q);
        }
    }
  if (!done[goal]) return null;
  const out: P2[] = [{ x: to.x, z: to.z }];
  for (let i = prev[goal]; i !== start; i = prev[i]) out.unshift(centre(i));
  return [{ x: from.x, z: from.z }, ...out];
}

/** Evens out the bends, so that a vehicle can take them. */
function round(way: P2[]): P2[] {
  const { bend } = TRAILS;
  for (let n = 0; n < 3; n++)
    way = way.map((_, i) => {
      const k = Math.min(bend, i, way.length - 1 - i), // the ends stay where they are
        l = way.slice(i - k, i + k + 1);
      return { x: l.reduce((s, p) => s + p.x, 0) / l.length, z: l.reduce((s, p) => s + p.z, 0) / l.length };
    });
  return way;
}

/** The same line, with a point every so many metres. */
export function even(way: P2[]): P2[] {
  const out = [way[0]];
  let left = STEP;
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1],
      b = way[i],
      d = Math.hypot(b.x - a.x, b.z - a.z);
    for (; left <= d; left += STEP) out.push({ x: lerp(a.x, b.x, left / d), z: lerp(a.z, b.z, left / d) });
    left -= d;
  }
  return out;
}

/** Halfway between filling every dip and cutting every rise, so that it is nowhere steeper than it may be. It begins and ends at
 *  the ground there is, or it would bury a bridge, and is only steeper if it has to be for that. */
function gentle(high: number[]): number[] {
  const last = high.length - 1,
    ends = [0, last],
    most = Math.max(TRAILS.grade * STEP, Math.abs(high[last] - high[0]) / Math.max(1, last)),
    cut = [...high],
    fill = [...high];
  const limit = (i: number, o: number) => {
    cut[i] = Math.min(cut[i], cut[o] + most);
    fill[i] = Math.max(fill[i], fill[o] - most);
  };
  for (let i = 1; i < high.length; i++) limit(i, i - 1);
  for (let i = high.length - 2; i >= 0; i--) limit(i, i + 1);
  return high.map((_, i) =>
    ends.reduce(
      (y, e) => clamp(y, high[e] - most * Math.abs(i - e), high[e] + most * Math.abs(i - e)),
      (cut[i] + fill[i]) / 2,
    ),
  );
}

export interface Way {
  a: number; // the spots at both ends
  b: number;
  pts: P2[]; // from a to b
  long: number;
  his?: boolean; // over his bridge, or up to his door
  gap?: P2; // where a piece of it is missing. Nobody goes that way until something lies over it
}
export interface Web {
  spots: P2[];
  ways: Way[];
}

export const JOINED = 6, // metres between two ends that are the same spot
  flat = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Joins lines up where their ends meet. */
export function web(lines: P2[][]): Web {
  const spots: P2[] = [];
  const spot = (p: P2) => {
    const i = spots.findIndex(q => flat(p, q) < JOINED);
    return i < 0 ? spots.push(p) - 1 : i;
  };
  const ways = lines.map(pts => ({
    a: spot(pts[0]),
    b: spot(pts[pts.length - 1]),
    pts,
    long: pts.slice(1).reduce((n, p, i) => n + flat(p, pts[i]), 0),
  }));
  return { spots, ways };
}

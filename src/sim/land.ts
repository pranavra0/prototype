// The ground, made from a seed a piece at a time, wherever somebody is. How high it is is a function of the place and nothing
// else, so it goes on for ever and is the same whenever you come back.
//
// The country lies in shelves, one behind the other, and between each two there is a bad place that runs right across the way:
// a step up or down, a cut with or without water in it, or both. They all come from one formula, and it is never the same twice
// along any of them: somewhere it is a cliff, somewhere else a slope of scree, here a narrow race and there a wide slow river.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { clamp, lerp, smooth } from '../math';
import type { P2 } from './parts';
import { LAND } from './rules';

export const CELL = 2, // metres per square
  N = 24, // squares per chunk
  CHUNK = CELL * N,
  AROUND = 3; // chunks there are each way round you
const STEEP = 0.77; // how upright the ground has to be to stand on

/** Something that stands there for good: a tree, or the mast of a light. A rope can be tied to it. */
export interface Post {
  x: number;
  y: number;
  z: number;
  r: number;
  h: number;
  light?: number; // which one
}

export interface Stone {
  x: number;
  y: number;
  z: number;
  r: number;
  yaw: number;
}

/** One square of country. */
export interface Chunk {
  cx: number;
  cz: number;
  high: Float64Array; // of every corner
  tris: Float32Array;
  kinds: Uint8Array;
  posts: Post[];
  stones: Stone[];
  fixed: RAPIER.RigidBody;
}

/** What it is like to stand somewhere. kind 0 firm, 1 loose, 2 steep. */
export interface Surface {
  y: number;
  n: Vector3;
  grip: number;
  rough: number;
  kind: number;
}

/** What the bad place nearest to a point is like there. */
interface Band {
  off: number; // metres past the middle of it
  from: number; // how high the country is before it, and after
  to: number;
  ramp: number; // metres from the middle to the end of the step
  half: number; // and to the edge of the cut. 0: there is none
  bank: number; // metres over which that goes down
  deep: number; // below the lower side
  level: number; // of the water
  ease: number; // 0 the worst of it, 1 the best
}

export const chunkOf = (v: number) => Math.floor(v / CHUNK);

export class Land {
  chunks = new Map<string, Chunk>();
  constructor(
    public seed: number,
    private phys: RAPIER.World,
    private R: typeof RAPIER,
  ) {}

  /** 0..1, always the same for the same numbers. */
  hash(a: number, b: number, salt = 0) {
    let h =
      Math.imul(a | 0, 374761393) ^
      Math.imul(b | 0, 668265263) ^
      Math.imul(salt + Math.imul(this.seed, 7919), 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h = Math.imul(h ^ (h >>> 16), 2246822519);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  noise(x: number, z: number, salt: number) {
    const i = Math.floor(x),
      k = Math.floor(z),
      u = smooth(0, 1, x - i),
      v = smooth(0, 1, z - k);
    return lerp(
      lerp(this.hash(i, k, salt), this.hash(i + 1, k, salt), u),
      lerp(this.hash(i, k + 1, salt), this.hash(i + 1, k + 1, salt), u),
      v,
    );
  }

  // ---------- the shape of it ----------

  /** How far off its line everything is there. The way goes along z. */
  bend = (x: number) =>
    ((this.noise(x / 70, 0, 1) - 0.5) * 1.5 + (this.noise(x / 22, 0, 2) - 0.5) * 0.5) * LAND.bends * 2;
  /** How high the shelf behind so many bad places is. */
  private shelf = (k: number) => this.hash(k, 0, 3) * LAND.high;
  private band(x: number, z: number): Band {
    const u = (z - this.bend(x)) / LAND.apart,
      k = Math.floor(u),
      from = this.shelf(k),
      to = this.shelf(k + 1),
      step = Math.abs(to - from),
      ease = smooth(0.3, 0.75, this.noise(x / 34, k * 7.3, 4)),
      wet = this.hash(k, 1, 5) < 0.6,
      cut = step < 4 || this.hash(k, 2, 5) < 0.55, // never nothing at all
      wide = wet ? LAND.river : LAND.gap,
      deep = wet ? LAND.drowns : LAND.deep,
      half = cut
        ? lerp(wide[0], wide[1], clamp(this.hash(k, 3, 5) * 0.5 + this.noise(x / 26, k, 6) * 0.7, 0, 1)) / 2
        : 0,
      bank = lerp(0.8, wet ? 3 : 2, ease);
    return {
      off: (u - k - 0.5) * LAND.apart,
      from,
      to,
      ramp: Math.min(0.7 + step * lerp(LAND.steep[0], LAND.steep[1], ease), (LAND.apart / 2 - 2 - half - bank) / 2),
      half,
      bank,
      deep: cut ? lerp(deep[0], deep[1], this.hash(k, 4, 5)) + (wet ? LAND.bank : 0) : 0,
      level: cut && wet ? Math.min(from, to) - LAND.bank : -Infinity,
      ease,
    };
  }
  /** Height before it is cut into squares. */
  shape(x: number, z: number) {
    const b = this.band(x, z),
      far = Math.abs(b.off),
      edge = b.half + b.bank,
      // the step begins where the cut ends, on the side that is higher
      up = b.half ? Math.sign(b.to - b.from) * (edge + b.ramp) : 0,
      country = lerp(b.from, b.to, smooth(up - b.ramp, up + b.ramp, b.off)),
      calm = smooth(edge, edge + 12, far),
      hills =
        ((this.noise(x / 24, z / 24, 7) - 0.5) * 2 * LAND.hills + (this.noise(x / 9, z / 9, 8) - 0.5) * 0.9) * calm +
        (this.noise(x / 5, z / 5, 9) - 0.5) * 0.35;
    if (!b.half) return country + hills;
    return lerp(Math.min(b.from, b.to) - b.deep, country, smooth(b.half, edge, far)) + hills;
  }
  /** 0 firm, 1 loose. Scree on the easy slopes, gravel by the water, and patches of it anywhere. */
  loose(x: number, z: number) {
    const b = this.band(x, z),
      by = b.half + b.bank + b.ramp * 2 + 2;
    return Math.max(
      smooth(0.56, 0.7, this.noise(x / 17, z / 17, 10)),
      (1 - smooth(by - 2, by + 1, Math.abs(b.off))) * (0.35 + b.ease * 0.65),
    );
  }
  /** How high the water stands, or would if the ground were lower. */
  level(x: number, z: number) {
    const b = this.band(x, z);
    return Math.abs(b.off) < b.half + b.bank + 1 ? b.level : -Infinity;
  }
  /** Metres of water over the ground. */
  depth(x: number, z: number) {
    return Math.max(0, this.level(x, z) - this.y(x, z));
  }
  /** Which way it runs, metres a second. As much of it goes through where it is narrow as where it is wide. */
  current(x: number, z: number): P2 {
    const b = this.band(x, z);
    if (b.level === -Infinity) return { x: 0, z: 0 };
    const k = Math.floor((z - this.bend(x)) / LAND.apart),
      fast = LAND.flow / (b.half * 2 + b.bank) / 1.2,
      slope = this.bend(x + 1) - this.bend(x - 1), // of two metres
      long = Math.hypot(2, slope),
      way =
        (this.hash(k, 5, 5) < 0.5 ? -1 : 1) * fast * (1 - smooth(b.half * 0.6, b.half + b.bank, Math.abs(b.off)) * 0.7);
    return { x: (way * 2) / long, z: (way * slope) / long };
  }

  // ---------- the squares of it ----------

  chunkAt = (x: number, z: number) => this.chunks.get(chunkOf(x) + ',' + chunkOf(z));
  private corner(i: number, k: number) {
    const cx = Math.floor(i / N),
      cz = Math.floor(k / N),
      c = this.find(cx, cz);
    return c ? c.high[(i - cx * N) * (N + 1) + k - cz * N] : this.shape(i * CELL, k * CELL);
  }
  private table: (Chunk | undefined)[] = []; // the same chunks, quicker to find
  private find(cx: number, cz: number) {
    const c = this.table[(cx & 15) * 16 + (cz & 15)];
    return c && c.cx === cx && c.cz === cz ? c : undefined;
  }
  /** Makes one square of it, with what always stands there. */
  add(cx: number, cz: number, posts: Post[], stones: Stone[]): Chunk {
    const high = new Float64Array((N + 1) ** 2),
      tris = new Float32Array(N * N * 18),
      kinds = new Uint8Array(N * N * 2),
      { R, phys } = this,
      fixed = phys.createRigidBody(R.RigidBodyDesc.fixed()),
      c: Chunk = { cx, cz, high, tris, kinds, posts, stones, fixed };
    for (let i = 0; i <= N; i++)
      for (let k = 0; k <= N; k++) high[i * (N + 1) + k] = this.shape((cx * N + i) * CELL, (cz * N + k) * CELL);
    this.chunks.set(cx + ',' + cz, c);
    this.table[(cx & 15) * 16 + (cz & 15)] = c;
    let n = 0,
      t = 0;
    for (let i = 0; i < N; i++)
      for (let k = 0; k < N; k++) {
        const x = (cx * N + i) * CELL,
          z = (cz * N + k) * CELL;
        for (const [a, b] of [
          [0, 0],
          [0, 1],
          [1, 1],
          [0, 0],
          [1, 1],
          [1, 0],
        ]) {
          tris[n++] = x + a * CELL;
          tris[n++] = high[(i + a) * (N + 1) + k + b];
          tris[n++] = z + b * CELL;
        }
        kinds[t++] = this.surface(x + 0.6, z + 1.4).kind;
        kinds[t++] = this.surface(x + 1.4, z + 0.6).kind;
      }
    const index = new Uint32Array(tris.length / 3).map((_, i) => i);
    phys.createCollider(R.ColliderDesc.trimesh(tris, index, R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9), fixed);
    for (const p of posts)
      phys.createCollider(
        R.ColliderDesc.cylinder(p.h / 2 + 0.5, p.r)
          .setTranslation(p.x, p.y + p.h / 2 - 0.5, p.z)
          .setFriction(0.8),
        fixed,
      );
    return c;
  }
  drop(c: Chunk) {
    this.chunks.delete(c.cx + ',' + c.cz);
    this.table[(c.cx & 15) * 16 + (c.cz & 15)] = undefined;
    this.phys.removeRigidBody(c.fixed);
  }
  surface(x: number, z: number): Surface {
    const u = x / CELL,
      v = z / CELL,
      i = Math.floor(u),
      k = Math.floor(v),
      a = this.corner(i, k),
      c = this.corner(i + 1, k + 1),
      first = v - k >= u - i,
      b = first ? this.corner(i, k + 1) : this.corner(i + 1, k),
      dx = (first ? c - b : b - a) / CELL,
      dz = (first ? b - a : c - b) / CELL,
      n = new Vector3(-dx, 1, -dz).normalize(),
      loose = this.loose(x, z),
      steep = n.y < STEEP;
    return {
      y: a + (first ? (v - k) * (b - a) + (u - i) * (c - b) : (u - i) * (b - a) + (v - k) * (c - b)),
      n,
      grip: steep ? 0.8 : lerp(0.95, 0.55, loose),
      rough: steep ? 0.5 : loose,
      kind: steep ? 2 : loose > 0.5 ? 1 : 0,
    };
  }
  y(x: number, z: number) {
    const u = x / CELL,
      v = z / CELL,
      i = Math.floor(u),
      k = Math.floor(v),
      a = this.corner(i, k),
      c = this.corner(i + 1, k + 1);
    if (v - k < u - i) {
      const b = this.corner(i + 1, k);
      return a + (u - i) * (b - a) + (v - k) * (c - b);
    }
    const b = this.corner(i, k + 1);
    return a + (v - k) * (b - a) + (u - i) * (c - b);
  }
  /** Somewhere to stand: neither steep nor under water. */
  firm(p: P2) {
    return this.depth(p.x, p.z) < 0.25 && this.surface(p.x, p.z).kind !== 2;
  }
  /** The pieces of ground within r of a point: mostly one. */
  private pieces(p: P2, r: number) {
    const out: Chunk[] = [];
    for (let x = chunkOf(p.x - r); x <= chunkOf(p.x + r); x++)
      for (let z = chunkOf(p.z - r); z <= chunkOf(p.z + r); z++) {
        const c = this.find(x, z);
        if (c) out.push(c);
      }
    return out;
  }
  stonesNear(p: P2, r: number) {
    return this.pieces(p, r + 1).flatMap(c => c.stones.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < r + s.r));
  }
  postsNear(p: P2, r: number) {
    return this.pieces(p, r + 1).flatMap(c => c.posts.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < r + s.r));
  }
}

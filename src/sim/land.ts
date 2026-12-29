// The ground, made from a seed as it is needed. Everything here is a function of the place, so it is the same every time you come back.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { clamp, lerp } from '../math';
import type { P2 } from './parts';
import { BANK, carve, currentAt, downhill, fallen, riverAt } from './rivers';
import { RIVERS, TRAILS } from './rules';
import { forgetSites, heaped, placedNear, raise, type Site, sitesNear, unraised } from './sites';
import { topOf, turned } from './solid';
import type { Trail, Web } from './trails';

export const CELL = 2,
  N = 24,
  CHUNK = CELL * N,
  AROUND = 3; // metres per square, squares per chunk, chunks kept each way

export const SEEN = 900; // metres to what is worked out beforehand
const STEEP = 0.77; // how upright the ground has to be to stand on

export interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  tip?: number; // radians it slopes down along d. See solid.ts
  color: string;
  tree?: string;
}

export interface Stone {
  x: number;
  y: number;
  z: number;
  r: number;
  yaw: number;
}

export interface Chunk {
  key: string;
  cx: number;
  cz: number;
  boxes: Box[];
  stones: Stone[];
  fixed: RAPIER.RigidBody; // one each: physics goes over everything on a body when any of it changes
  cols: RAPIER.Collider[];
  high: Float64Array; // height of every corner
  built: Uint8Array; // squares with something standing on or near them
  tris: Float32Array;
  kind: Uint8Array;
}

/** What it is like to stand somewhere. kind 0 firm, 1 loose, 2 steep. */
export interface Surface {
  y: number;
  n: Vector3;
  grip: number;
  rough: number;
  kind: number;
}

/** Ground laid out by hand in place of what the seed would make, for the lab. The seed still puts trees and stones on it. */
export interface Lay {
  high(x: number, z: number): number;
  level: number; // of the water
  current(x: number, z: number): P2;
}

/** Which row of regions a point is in. A region is one piece of ground and everything on it. */
export const regionOf = (v: number) => Math.floor(v / CHUNK);

const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export class Land {
  chunks = new Map<string, Chunk>();
  gone = new Set<string>();
  version = 0; // trees that are no longer standing
  trails: Trail[] = [];
  web: Web = { spots: [], ways: [] }; // what is joined to what by those
  down: P2 = { x: 0, z: 1 }; // which way the country falls, and the rivers run
  private heights = new Map<number, number>();
  private table: (Chunk | undefined)[] = []; // the same chunks, quicker to find
  private job: Generator<void, Chunk> | null = null;
  private ahead: Generator<void> | null = null; // what is being worked out beyond that
  constructor(
    public seed: number,
    private phys: RAPIER.World,
    private R: typeof RAPIER,
    public plain = false,
    public walls: Box[] = [],
    private base: P2 = { x: 0, z: 0 }, // see World.base
    private lay: Lay | null = null,
  ) {
    this.down = downhill(this);
  }
  /** The seed makes the hills, the rivers, what was built and who lives there. */
  get wild() {
    return !this.plain && !this.lay;
  }
  /** Metres to the middle of the nearest trail. */
  offTrail(x: number, z: number) {
    return this.trails.reduce((d, t) => Math.min(d, t.near(x, z)?.d ?? Infinity), Infinity);
  }

  /** 0..1, always the same for the same numbers. */
  hash(a: number, b: number, salt = 0) {
    let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(salt + this.seed * 7919, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    h = Math.imul(h ^ (h >>> 16), 2246822519);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  noise(x: number, z: number, salt: number) {
    const i = Math.floor(x),
      k = Math.floor(z),
      fx = x - i,
      fz = z - k,
      u = fx * fx * (3 - 2 * fx),
      v = fz * fz * (3 - 2 * fz);
    return lerp(
      lerp(this.hash(i, k, salt), this.hash(i + 1, k, salt), u),
      lerp(this.hash(i, k + 1, salt), this.hash(i + 1, k + 1, salt), u),
      v,
    );
  }
  /** Mostly open country. In large patches there are hills, or flat shelves with short cliffs between them, and here and there
   *  a mountain. */
  raw(x: number, z: number) {
    if (this.lay) return this.lay.high(x, z);
    const rough = smooth(0.42, 0.62, this.noise(x / 340, z / 340, 8)),
      hills =
        15 + (this.noise(x / 130, z / 130, 1) * 0.8 + this.noise(x / 48, z / 48, 2) * 0.2 - 0.5) * lerp(12, 34, rough);
    const range = smooth(0.66, 0.95, this.noise(x / 420, z / 420, 3)) * 75 * smooth(80, 300, Math.hypot(x, z));
    const h = hills + range + 24 * (1 - smooth(18, 120, Math.hypot(x, z))), // you start on top of something
      step = 5,
      f = h / step - Math.floor(h / step);
    const shelf = (Math.floor(h / step) + smooth(0.38, 0.62, f)) * step;
    let rel =
      lerp(h, shelf, smooth(0.5, 0.62, this.noise(x / 260, z / 260, 4)) * smooth(45, 110, Math.hypot(x, z))) +
      this.noise(x / 6, z / 6, 5) * 0.4;
    const { by, step: brink } = fallen(x * this.down.x + z * this.down.z),
      river = riverAt(this, x, z);
    rel = lerp(rel, Math.max(rel, RIVERS.level + 1), brink); // no lake lies on a slope
    return by + (river ? carve(river, rel) : rel);
  }
  /** How high the water stands, or would if the ground were lower. */
  level(x: number, z: number) {
    if (this.lay) return this.lay.level;
    return this.plain ? -Infinity : RIVERS.level + fallen(x * this.down.x + z * this.down.z).by;
  }
  /** Metres of water over the ground. */
  depth(x: number, z: number) {
    return Math.max(0, this.level(x, z) - this.y(x, z));
  }
  /** Somewhere to stand: neither steep nor under water. */
  firm(p: P2) {
    return this.depth(p.x, p.z) < 0.25 && !this.steep(p.x, p.z);
  }
  /** The same as kind 2 of surface(), without working out what it is made of. */
  private steep(x: number, z: number) {
    const i = Math.floor(x / CELL),
      k = Math.floor(z / CELL),
      a = this.corner(i, k),
      c = this.corner(i + 1, k + 1),
      first = z / CELL - k >= x / CELL - i,
      b = first ? this.corner(i, k + 1) : this.corner(i + 1, k);
    return 1 / Math.hypot((c - b) / CELL, 1, (b - a) / CELL) < STEEP;
  }
  /** Which way it runs, metres a second. */
  current(x: number, z: number): P2 {
    return this.lay ? this.lay.current(x, z) : currentAt(this, x, z);
  }
  /** Height before it is cut into squares. */
  shape(x: number, z: number) {
    if (this.plain) return 0;
    const own = this.raw(x, z);
    let h = own;
    const level = (px: number, pz: number, r: number, y: number) => {
      const d = Math.hypot(x - px, z - pz);
      if (d < r * 2) h = lerp(y, h, smooth(r, r * 2, d));
    };
    if (this.wild) level(0, 0, 13, this.raw(0, 0));
    if (this.wild && Math.abs(x) + Math.abs(z) > 60) h += heaped(this, x, z);
    const was = h;
    for (const t of this.trails) h = t.press(x, z, h);
    const r = riverAt(this, x, z);
    if (r && h !== own) h = lerp(own, h, smooth(r.half, r.half + BANK, r.d)); // nothing fills up a river
    return this.lay ? lerp(was, h, smooth(this.lay.level, this.lay.level + 1.5, was)) : h; // trails end at the bank there
  }
  private find(cx: number, cz: number) {
    const c = this.table[(cx & 15) * 16 + (cz & 15)];
    return c && c.cx === cx && c.cz === cz ? c : undefined;
  }
  private corner(i: number, k: number) {
    const cx = Math.floor(i / N),
      cz = Math.floor(k / N),
      c = this.find(cx, cz);
    if (c) return c.high[(i - cx * N) * (N + 1) + k - cz * N];
    const key = (i + 2 ** 24) * 2 ** 25 + k + 2 ** 24;
    let h = this.heights.get(key);
    if (h === undefined) this.heights.set(key, (h = this.shape(i * CELL, k * CELL)));
    return h;
  }
  /** 0 firm, 1 loose. */
  loose(x: number, z: number) {
    if (this.plain) return 0;
    const river = riverAt(this, x, z);
    if (river && river.d < river.half + 2) return 0.8; // gravel
    return (
      smooth(0.52, 0.66, this.noise(x / 21, z / 21, 6)) *
      smooth(10, 24, Math.hypot(x, z)) *
      smooth(TRAILS.worn, TRAILS.half + 1, this.offTrail(x, z))
    );
  }
  surface(x: number, z: number): Surface {
    const i = Math.floor(x / CELL),
      k = Math.floor(z / CELL),
      u = x / CELL - i,
      v = z / CELL - k;
    const a = this.corner(i, k),
      c = this.corner(i + 1, k + 1),
      first = v >= u,
      b = first ? this.corner(i, k + 1) : this.corner(i + 1, k);
    const dx = (first ? c - b : b - a) / CELL,
      dz = (first ? b - a : c - b) / CELL,
      n = new Vector3(-dx, 1, -dz).normalize();
    const loose = this.loose((i + 0.5) * CELL, (k + 0.5) * CELL),
      steep = n.y < STEEP;
    return {
      y: a + (first ? v * (b - a) + u * (c - b) : u * (b - a) + v * (c - b)),
      n,
      grip: steep ? 0.8 : lerp(0.95, 0.55, loose),
      rough: steep ? 0.5 : loose,
      kind: steep ? 2 : loose > 0.5 ? 1 : 0,
    };
  }
  y(x: number, z: number) {
    const i = Math.floor(x / CELL),
      k = Math.floor(z / CELL),
      u = x / CELL - i,
      v = z / CELL - k,
      a = this.corner(i, k),
      c = this.corner(i + 1, k + 1);
    if (v < u) {
      const b = this.corner(i + 1, k);
      return a + (u * (b - a) + v * (c - b));
    }
    const b = this.corner(i, k + 1);
    return a + (v * (b - a) + u * (c - b));
  }
  chunkAt(p: P2) {
    return this.find(regionOf(p.x), regionOf(p.z));
  }
  /** The pieces of ground within r of a point: mostly one. */
  private pieces(p: P2, r: number) {
    const out: Chunk[] = [];
    for (let x = Math.floor((p.x - r) / CHUNK); x <= Math.floor((p.x + r) / CHUNK); x++)
      for (let z = Math.floor((p.z - r) / CHUNK); z <= Math.floor((p.z + r) / CHUNK); z++) {
        const c = this.chunkAt({ x: (x + 0.5) * CHUNK, z: (z + 0.5) * CHUNK });
        if (c) out.push(c);
      }
    return out;
  }
  /** Nothing here but the ground itself. */
  bare(p: P2) {
    const c = this.chunkAt(p);
    return !!c && !c.built[(Math.floor(p.x / CELL) - c.cx * N) * N + Math.floor(p.z / CELL) - c.cz * N];
  }
  stonesNear(p: P2, r: number) {
    return this.pieces(p, r + 0.4).flatMap(c => c.stones.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < r + s.r));
  }
  /** Whatever of them comes within r of a point, however big it is, up to a region across. */
  boxesOver(p: P2, r: number) {
    return this.pieces(p, r + CHUNK / 2).flatMap(c =>
      c.boxes.filter(b => !b.tree && Math.hypot(b.x - p.x, b.z - p.z) < r + Math.hypot(b.w, b.d) / 2),
    );
  }
  boxesNear(p: P2, r: number) {
    return this.pieces(p, r).flatMap(c => c.boxes.filter(b => Math.hypot(b.x - p.x, b.z - p.z) < r));
  }

  /** Made in slices, so that walking never has to wait for it. */
  private *build(cx: number, cz: number): Generator<void, Chunk> {
    const tris = new Float32Array(N * N * 18),
      kind = new Uint8Array(N * N * 2),
      key = cx + ',' + cz,
      x0 = cx * CHUNK,
      z0 = cz * CHUNK;
    let n = 0,
      t = 0;
    for (let i = 0; i < N; i++) {
      yield;
      for (let k = 0; k < N; k++) {
        const I = cx * N + i,
          K = cz * N + k,
          v = (a: number, b: number) => {
            tris[n++] = (i + a) * CELL; // from the corner of this piece
            tris[n++] = this.corner(I + a, K + b);
            tris[n++] = (k + b) * CELL;
          };
        v(0, 0);
        v(0, 1);
        v(1, 1);
        v(0, 0);
        v(1, 1);
        v(1, 0);
        kind[t++] = this.surface((I + 0.3) * CELL, (K + 0.7) * CELL).kind;
        kind[t++] = this.surface((I + 0.7) * CELL, (K + 0.3) * CELL).kind;
      }
    }
    const high = new Float64Array((N + 1) * (N + 1));
    for (let i = 0; i <= N; i++)
      for (let k = 0; k <= N; k++) high[i * (N + 1) + k] = this.corner(cx * N + i, cz * N + k);
    const boxes: Box[] = this.walls.filter(b => Math.floor(b.x / CHUNK) === cx && Math.floor(b.z / CHUNK) === cz),
      stones: Stone[] = [],
      { R, phys } = this,
      cols: RAPIER.Collider[] = [];
    const inside = (p: P2) => p.x >= x0 && p.x < x0 + CHUNK && p.z >= z0 && p.z < z0 + CHUNK,
      about: Box[] = []; // and what reaches in from next door
    for (const s of sitesNear(this, { x: x0 + CHUNK / 2, z: z0 + CHUNK / 2 }, CHUNK * 1.1)) {
      yield* raise(this, s);
      boxes.push(...(s.by.get(key) ?? []));
      for (let i = -1; i <= 1; i++)
        for (let k = -1; k <= 1; k++) about.push(...(s.by.get(cx + i + ',' + (cz + k)) ?? []));
    }
    const stood = [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(k => placedNear(this, cx + i, cz + k)));
    if (!this.plain)
      for (let i = 0; i < 6; i++) {
        yield;
        for (let k = 0; k < 6; k++) {
          // trees and stones, at most one of each per 8 m
          const I = cx * 6 + i,
            K = cz * 6 + k,
            x = (I + 0.15 + this.hash(I, K, 11) * 0.7) * 8,
            z = (K + 0.15 + this.hash(I, K, 12) * 0.7) * 8,
            s = this.surface(x, z);
          const clear =
            Math.hypot(x, z) > 9 &&
            !stood.some(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.6) &&
            !about.some(b => b.y - b.h / 2 < s.y + 9 && topOf(b, x, z, 1.2) !== null);
          const t = treeKey(x, z);
          if (
            clear &&
            this.offTrail(x, z) > TRAILS.half + 2 &&
            !this.walls.some(b => Math.hypot(b.x - x, b.z - z) < Math.hypot(b.w, b.d) / 2 + 1) &&
            s.y > this.level(x, z) + 0.3 &&
            !this.gone.has(t) &&
            s.kind !== 2 &&
            this.hash(I, K, 13) < smooth(0.45, 0.75, this.noise(x / 60, z / 60, 7)) * 0.5 + 0.02
          )
            boxes.push(...tree(x, s.y, z, 3.5 + this.hash(I, K, 14) * 2.5));
          for (let j = 0; j < 4; j++) {
            const sx = (I + this.hash(I, K, 20 + j)) * 8,
              sz = (K + this.hash(I, K, 30 + j)) * 8,
              g = this.surface(sx, sz);
            if (
              inside({ x: sx, z: sz }) &&
              g.kind !== 2 &&
              this.offTrail(sx, sz) > TRAILS.half &&
              this.hash(I, K, 40 + j) < 0.06 + g.rough * 0.45
            )
              stones.push({
                x: sx,
                y: g.y,
                z: sz,
                r: 0.14 + this.hash(I, K, 50 + j) * 0.2,
                yaw: this.hash(I, K, 60 + j) * 3,
              });
          }
        }
      }
    yield;
    const built = new Uint8Array(N * N),
      mark = (b: Box) => {
        const r = Math.hypot(b.w, b.d) / 2 + 1,
          from = (v: number, o: number) => Math.max(0, Math.floor((v - r - o) / CELL)),
          to = (v: number, o: number) => Math.min(N - 1, Math.floor((v + r - o) / CELL));
        for (let i = from(b.x, x0); i <= to(b.x, x0); i++)
          for (let k = from(b.z, z0); k <= to(b.z, z0); k++) built[i * N + k] = 1;
      };
    for (const b of boxes) mark(b);
    for (const b of this.walls) mark(b);
    for (const b of about) mark(b);
    const fixed = phys.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x0 - this.base.x, 0, z0 - this.base.z)),
      index = new Uint32Array(tris.length / 3).map((_, i) => i);
    cols.push(
      phys.createCollider(
        R.ColliderDesc.trimesh(tris, index, R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9),
        fixed,
      ),
    );
    yield;
    for (const b of boxes)
      cols.push(
        phys.createCollider(
          R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)
            .setTranslation(b.x - x0, b.y, b.z - z0)
            .setRotation(turned(b))
            .setFriction(0.8),
          fixed,
        ),
      );
    return { key, cx, cz, boxes, stones, fixed, cols, high, built, tris, kind };
  }
  /** Take a tree out of the ground. Gives back what it was, or null if it is not there. */
  uproot(tree: string): Box[] | null {
    for (const c of this.chunks.values()) {
      const out: Box[] = [];
      for (let i = c.boxes.length - 1; i >= 0; i--)
        if (c.boxes[i].tree === tree) {
          out.unshift(...c.boxes.splice(i, 1));
          const [col] = c.cols.splice(i + 1, 1);
          if (col) this.phys.removeCollider(col, false);
        }
      if (out.length) {
        this.gone.add(tree);
        this.version++;
        return out;
      }
    }
    return null;
  }
  /** This piece and all those round it are there to stand on. */
  solid(cx: number, cz: number) {
    for (let i = -1; i <= 1; i++)
      for (let k = -1; k <= 1; k++) if (!this.chunks.has(cx + i + ',' + (cz + k))) return false;
    return true;
  }
  /** What can be seen from afar has to be known before anybody gets there. A slice at a time. */
  private lookAhead(p: P2) {
    if (!this.ahead) {
      if (this.waiting-- > 0) return;
      const s = unraised(this, p, SEEN, 'big') ?? unraised(this, p, SEEN, 'all');
      if (!s) {
        this.waiting = 60;
        return;
      }
      this.ahead = raise(this, s);
    }
    if (this.ahead.next().done) this.ahead = null;
  }
  private waiting = 0;
  /** Everything big that is known within so far. */
  sites(p: P2, range: number): Site[] {
    return sitesNear(this, p, range, 'big').filter(s => s.done);
  }
  /** Keep the ground around someone solid: a slice of the nearest missing piece, or all of it at once. */
  keep(p: P2, all = false) {
    if (this.heights.size > 400_000) this.heights.clear(); // only a memory of what shape() says, so it can be forgotten
    forgetSites(this, p);
    if (this.wild) this.lookAhead(p);
    const cx = regionOf(p.x),
      cz = regionOf(p.z);
    for (const [key, c] of this.chunks)
      if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > AROUND + 1) {
        this.phys.removeRigidBody(c.fixed);
        this.chunks.delete(key);
        this.table[(c.cx & 15) * 16 + (c.cz & 15)] = undefined;
      }
    const finish = (job: Generator<void, Chunk>, slices: number) => {
      for (let n = 0; n < slices; n++) {
        const r = job.next();
        if (!r.done) continue;
        this.chunks.set(r.value.key, r.value);
        this.table[(r.value.cx & 15) * 16 + (r.value.cz & 15)] = r.value;
        return true;
      }
      return false;
    };
    if (this.job) {
      if (!finish(this.job, all || !this.chunkAt(p) ? 1e9 : 2)) return;
      this.job = null;
      if (!all && this.chunkAt(p)) return;
    }
    for (let r = 0; r <= AROUND; r++)
      for (let i = -r; i <= r; i++)
        for (let k = -r; k <= r; k++) {
          if (Math.max(Math.abs(i), Math.abs(k)) !== r || this.chunks.has(cx + i + ',' + (cz + k))) continue;
          const job = this.build(cx + i, cz + k);
          if (all || r === 0) finish(job, 1e9);
          else {
            this.job = job;
            return;
          }
        }
  }
}

const treeKey = (x: number, z: number) => Math.round(x * 10) + ',' + Math.round(z * 10);

export function tree(x: number, y: number, z: number, h: number): Box[] {
  const tree = treeKey(x, z);
  return [
    { x, y: y + h / 2 - 0.5, z, w: 0.4, h: h + 1, d: 0.4, yaw: 0, color: '#8a6a48', tree },
    { x, y: y + h + 0.6, z, w: 2, h: 2.2, d: 2, yaw: 0, color: '#7f9a72', tree },
  ];
}

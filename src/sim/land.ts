// The ground, made from a seed as it is needed. Everything here is a function of the place, so it is the same every time you come back.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { clamp, lerp } from '../math';
import type { P2 } from './parts';
import { gate, type Place, placesNear } from './places';

export const CELL = 2,
  N = 24,
  CHUNK = CELL * N,
  AROUND = 3; // metres per square, squares per chunk, chunks kept each way

export interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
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
  cols: RAPIER.Collider[];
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

const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

export class Land {
  chunks = new Map<string, Chunk>();
  gone = new Set<string>();
  version = 0; // trees that are no longer standing
  places = new Map<number, Place | null>();
  horizon: Place | null = null;
  private heights = new Map<number, number>();
  private fixed: RAPIER.RigidBody;
  constructor(
    public seed: number,
    private phys: RAPIER.World,
    private R: typeof RAPIER,
    public plain = false,
    public walls: Box[] = [],
  ) {
    this.fixed = phys.createRigidBody(R.RigidBodyDesc.fixed());
    if (!plain) this.horizon = gate(this);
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
  /** Hills, a few mountains, and flat shelves with short cliffs between them. */
  raw(x: number, z: number) {
    const hills = (this.noise(x / 130, z / 130, 1) * 0.7 + this.noise(x / 48, z / 48, 2) * 0.3) * 30;
    const range = (1 - Math.abs(this.noise(x / 380, z / 380, 3) * 2 - 1)) ** 4 * 60 * smooth(60, 220, Math.hypot(x, z));
    const h = hills + range + 24 * (1 - smooth(18, 120, Math.hypot(x, z))), // you start on top of something
      step = 5,
      f = h / step - Math.floor(h / step);
    const shelf = (Math.floor(h / step) + smooth(0.38, 0.62, f)) * step;
    return (
      lerp(h, shelf, smooth(0.35, 0.6, this.noise(x / 75, z / 75, 4)) * smooth(45, 110, Math.hypot(x, z))) +
      this.noise(x / 6, z / 6, 5) * 0.55
    );
  }
  /** Height before it is cut into squares. Level around places, so they have something to stand on. */
  shape(x: number, z: number) {
    if (this.plain) return 0;
    let h = this.raw(x, z);
    const level = (px: number, pz: number, r: number) => {
      const d = Math.hypot(x - px, z - pz);
      if (d < r * 2) h = lerp(this.raw(px, pz), h, smooth(r, r * 2, d));
    };
    level(0, 0, 13);
    for (const p of placesNear(this, x, z, 45)) level(p.x, p.z, p.r);
    return h;
  }
  private corner(i: number, k: number) {
    const key = (i + 500000) * 1000003 + k + 500000;
    let h = this.heights.get(key);
    if (h === undefined) this.heights.set(key, (h = this.shape(i * CELL, k * CELL)));
    return h;
  }
  /** 0 firm, 1 loose. */
  loose(x: number, z: number) {
    return this.plain ? 0 : smooth(0.52, 0.66, this.noise(x / 21, z / 21, 6)) * smooth(10, 24, Math.hypot(x, z));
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
      steep = n.y < 0.77;
    return {
      y: a + (first ? v * (b - a) + u * (c - b) : u * (b - a) + v * (c - b)),
      n,
      grip: steep ? 0.8 : lerp(0.95, 0.55, loose),
      rough: steep ? 0.5 : loose,
      kind: steep ? 2 : loose > 0.5 ? 1 : 0,
    };
  }
  y(x: number, z: number) {
    return this.surface(x, z).y;
  }
  chunkAt(p: P2) {
    return this.chunks.get(Math.floor(p.x / CHUNK) + ',' + Math.floor(p.z / CHUNK));
  }
  /** The pieces of ground within r of a point: one, or up to four at a corner. */
  private pieces(p: P2, r: number) {
    return [
      ...new Set(
        [
          [-r, -r],
          [r, -r],
          [-r, r],
          [r, r],
        ].map(([x, z]) => this.chunkAt({ x: p.x + x, z: p.z + z })),
      ),
    ].filter(c => !!c);
  }
  stonesNear(p: P2, r: number) {
    return this.pieces(p, r + 0.4).flatMap(c => c.stones.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < r + s.r));
  }
  boxesNear(p: P2, r: number) {
    return this.pieces(p, r).flatMap(c => c.boxes.filter(b => Math.hypot(b.x - p.x, b.z - p.z) < r));
  }

  private build(cx: number, cz: number): Chunk {
    const tris = new Float32Array(N * N * 18),
      kind = new Uint8Array(N * N * 2),
      key = cx + ',' + cz,
      x0 = cx * CHUNK,
      z0 = cz * CHUNK;
    let n = 0,
      t = 0;
    for (let i = 0; i < N; i++)
      for (let k = 0; k < N; k++) {
        const I = cx * N + i,
          K = cz * N + k,
          v = (a: number, b: number) => {
            tris[n++] = (I + a) * CELL;
            tris[n++] = this.corner(I + a, K + b);
            tris[n++] = (K + b) * CELL;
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
    const boxes: Box[] = this.walls.filter(b => Math.floor(b.x / CHUNK) === cx && Math.floor(b.z / CHUNK) === cz),
      stones: Stone[] = [],
      { R, phys } = this,
      cols: RAPIER.Collider[] = [];
    const near = this.plain ? [] : placesNear(this, x0 + CHUNK / 2, z0 + CHUNK / 2, CHUNK + 40),
      inside = (p: P2) => p.x >= x0 && p.x < x0 + CHUNK && p.z >= z0 && p.z < z0 + CHUNK;
    for (const p of near) for (const b of p.boxes) if (inside(b)) boxes.push(b);
    if (!this.plain)
      for (let i = 0; i < 6; i++)
        for (let k = 0; k < 6; k++) {
          // trees and stones, at most one of each per 8 m
          const I = cx * 6 + i,
            K = cz * 6 + k,
            x = (I + 0.15 + this.hash(I, K, 11) * 0.7) * 8,
            z = (K + 0.15 + this.hash(I, K, 12) * 0.7) * 8,
            s = this.surface(x, z);
          const clear = Math.hypot(x, z) > 9 && !near.some(p => flatTo(p, x, z) < p.r);
          const t = treeKey(x, z);
          if (
            clear &&
            !this.gone.has(t) &&
            s.kind !== 2 &&
            this.hash(I, K, 13) < smooth(0.45, 0.75, this.noise(x / 60, z / 60, 7)) * 0.5 + 0.02
          )
            boxes.push(...tree(x, s.y, z, 3.5 + this.hash(I, K, 14) * 2.5));
          for (let j = 0; j < 4; j++) {
            const sx = (I + this.hash(I, K, 20 + j)) * 8,
              sz = (K + this.hash(I, K, 30 + j)) * 8,
              g = this.surface(sx, sz);
            if (inside({ x: sx, z: sz }) && g.kind !== 2 && this.hash(I, K, 40 + j) < 0.06 + g.rough * 0.45)
              stones.push({
                x: sx,
                y: g.y,
                z: sz,
                r: 0.14 + this.hash(I, K, 50 + j) * 0.2,
                yaw: this.hash(I, K, 60 + j) * 3,
              });
          }
        }
    const index = new Uint32Array(tris.length / 3).map((_, i) => i);
    cols.push(
      phys.createCollider(
        R.ColliderDesc.trimesh(tris, index, R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9),
        this.fixed,
      ),
    );
    for (const b of boxes)
      cols.push(
        phys.createCollider(
          R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)
            .setTranslation(b.x, b.y, b.z)
            .setRotation({ x: 0, y: Math.sin(b.yaw / 2), z: 0, w: Math.cos(b.yaw / 2) })
            .setFriction(0.8),
          this.fixed,
        ),
      );
    return { key, cx, cz, boxes, stones, cols, tris, kind };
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
  /** Keep the ground around someone solid. Builds the nearest missing piece, up to `most` of them. */
  keep(p: P2, most = 1) {
    if (this.heights.size > 400_000) this.heights.clear(); // only a memory of what shape() says, so it can be forgotten
    const cx = Math.floor(p.x / CHUNK),
      cz = Math.floor(p.z / CHUNK);
    for (const [key, c] of this.chunks)
      if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > AROUND + 1) {
        for (const k of c.cols) this.phys.removeCollider(k, false);
        this.chunks.delete(key);
      }
    for (let r = 0; r <= AROUND; r++)
      for (let i = -r; i <= r; i++)
        for (let k = -r; k <= r; k++) {
          if (Math.max(Math.abs(i), Math.abs(k)) !== r || this.chunks.has(cx + i + ',' + (cz + k))) continue;
          if (most-- <= 0) return;
          const c = this.build(cx + i, cz + k);
          this.chunks.set(c.key, c);
        }
  }
}

const flatTo = (p: Place, x: number, z: number) => Math.hypot(p.x - x, p.z - z);

const treeKey = (x: number, z: number) => Math.round(x * 10) + ',' + Math.round(z * 10);

export function tree(x: number, y: number, z: number, h: number): Box[] {
  const tree = treeKey(x, z);
  return [
    { x, y: y + h / 2 - 0.5, z, w: 0.4, h: h + 1, d: 0.4, yaw: 0, color: '#8a6a48', tree },
    { x, y: y + h + 0.6, z, w: 2, h: 2.2, d: 2, yaw: 0, color: '#7f9a72', tree },
  ];
}

// The ground: one small piece of country with an edge round it, and what stands on it. What it is like comes from a Lay, which is
// all that a scene has to say about it. See places.ts.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { lerp } from '../math';
import type { Look, P2 } from './parts';
import { turned } from './solid';

export const CELL = 2; // metres per square

const STEEP = 0.77, // how upright the ground has to be to stand on
  EDGE = 40; // metres up that nothing gets over the edge

/** One piece of something that stands there. */
export interface Box {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  yaw: number;
  tip?: number; // radians it slopes down along d. See solid.ts
  look: Look; // what it is made of
  id: string; // those with the same one stand and fall together
  color?: string;
}

export interface Stone {
  x: number;
  y: number;
  z: number;
  r: number;
  yaw: number;
}

/** All there is to say about a place. */
export interface Lay {
  half: number; // metres from the middle to the edge
  high(x: number, z: number): number;
  loose(x: number, z: number): number; // 0 firm, 1 loose
  sea: number; // how high the water stands
  run: P2; // which way it runs, metres a second
  boxes: Box[];
  stones: Stone[];
}

/** What it is like to stand somewhere. kind 0 firm, 1 loose, 2 steep. */
export interface Surface {
  y: number;
  n: Vector3;
  grip: number;
  rough: number;
  kind: number;
}

export class Land {
  version = 0; // of what stands there
  readonly half: number;
  readonly boxes: Box[];
  readonly stones: Stone[];
  readonly tris: Float32Array;
  readonly kinds: Uint8Array;
  private edge: number[] = [];
  private n: number; // squares across
  private highs: Float64Array;
  private built!: Uint8Array; // squares with something standing on or near them
  private cols = new Map<Box, RAPIER.Collider>();
  private fixed: RAPIER.RigidBody;
  constructor(
    private phys: RAPIER.World,
    private R: typeof RAPIER,
    private lay: Lay,
  ) {
    const n = (this.n = lay.half),
      side = n + 1;
    this.half = lay.half;
    this.boxes = lay.boxes;
    this.stones = lay.stones;
    this.highs = new Float64Array(side * side);
    for (let i = 0; i < side; i++)
      for (let k = 0; k < side; k++) this.highs[i * side + k] = lay.high(i * CELL - lay.half, k * CELL - lay.half);
    const tris: number[] = [],
      kinds: number[] = [];
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const x = i * CELL - lay.half,
          z = k * CELL - lay.half;
        for (const [a, b] of [
          [0, 0],
          [0, 1],
          [1, 1],
          [0, 0],
          [1, 1],
          [1, 0],
        ])
          tris.push(x + a * CELL, this.corner(i + a, k + b), z + b * CELL);
        kinds.push(this.surface(x + 0.6, z + 1.4).kind, this.surface(x + 1.4, z + 0.6).kind);
      }
    this.tris = new Float32Array(tris);
    this.kinds = new Uint8Array(kinds);
    this.fixed = phys.createRigidBody(R.RigidBodyDesc.fixed());
    phys.createCollider(
      R.ColliderDesc.trimesh(
        this.tris,
        new Uint32Array(tris.length / 3).map((_, i) => i),
        R.TriMeshFlags.FIX_INTERNAL_EDGES,
      ).setFriction(0.9),
      this.fixed,
    );
    for (const [x, z] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      this.edge.push(
        phys.createCollider(
          R.ColliderDesc.cuboid(x ? 1 : lay.half + 2, EDGE, z ? 1 : lay.half + 2)
            .setTranslation(x * (lay.half + 0.5), 0, z * (lay.half + 0.5))
            .setFriction(0.2),
          this.fixed,
        ).handle,
      );
    for (const b of this.boxes) this.solidify(b);
    this.survey();
  }
  private solidify(b: Box) {
    this.cols.set(
      b,
      this.phys.createCollider(
        this.R.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2)
          .setTranslation(b.x, b.y, b.z)
          .setRotation(turned(b))
          .setFriction(0.8),
        this.fixed,
      ),
    );
  }
  /** Notes which squares have something on them. */
  private survey() {
    const { n, half } = this;
    this.built = new Uint8Array(n * n);
    for (const b of this.boxes) {
      const r = Math.hypot(b.w, b.d) / 2 + 1,
        from = (v: number) => Math.max(0, Math.floor((v - r + half) / CELL)),
        to = (v: number) => Math.min(n - 1, Math.floor((v + r + half) / CELL));
      for (let i = from(b.x); i <= to(b.x); i++) for (let k = from(b.z); k <= to(b.z); k++) this.built[i * n + k] = 1;
    }
    this.version++;
  }
  private corner(i: number, k: number) {
    const top = this.n;
    return this.highs[Math.max(0, Math.min(top, i)) * (top + 1) + Math.max(0, Math.min(top, k))];
  }
  /** How high the water stands, or would if the ground were lower. */
  level(_x: number, _z: number) {
    return this.lay.sea;
  }
  /** Metres of water over the ground. */
  depth(x: number, z: number) {
    return Math.max(0, this.lay.sea - this.y(x, z));
  }
  /** Which way it runs, metres a second. */
  current(_x: number, _z: number): P2 {
    return this.lay.run;
  }
  /** Not the edge, which can be seen through. */
  seen = (c: RAPIER.Collider) => !this.edge.includes(c.handle);
  inside(p: P2, room = 0) {
    return Math.max(Math.abs(p.x), Math.abs(p.z)) < this.half - room;
  }
  /** Somewhere to stand: neither steep nor under water. */
  firm(p: P2) {
    return this.inside(p, 0.8) && this.depth(p.x, p.z) < 0.25 && this.surface(p.x, p.z).kind !== 2;
  }
  surface(x: number, z: number): Surface {
    const u = (x + this.half) / CELL,
      v = (z + this.half) / CELL,
      i = Math.floor(u),
      k = Math.floor(v),
      a = this.corner(i, k),
      c = this.corner(i + 1, k + 1),
      first = v - k >= u - i,
      b = first ? this.corner(i, k + 1) : this.corner(i + 1, k),
      dx = (first ? c - b : b - a) / CELL,
      dz = (first ? b - a : c - b) / CELL,
      n = new Vector3(-dx, 1, -dz).normalize(),
      loose = this.lay.loose(x, z),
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
    const u = (x + this.half) / CELL,
      v = (z + this.half) / CELL,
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
  /** Nothing here but the ground itself. */
  bare(p: P2) {
    const i = Math.floor((p.x + this.half) / CELL),
      k = Math.floor((p.z + this.half) / CELL);
    return i >= 0 && k >= 0 && i < this.n && k < this.n && !this.built[i * this.n + k];
  }
  stonesNear(p: P2, r: number) {
    return this.stones.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < r + s.r);
  }
  /** Whatever comes within r of a point, however big it is. Not trees: nobody walks on those. */
  boxesOver(p: P2, r: number) {
    return this.boxes.filter(b => b.look !== 'tree' && Math.hypot(b.x - p.x, b.z - p.z) < r + Math.hypot(b.w, b.d) / 2);
  }
  boxesNear(p: P2, r: number) {
    return this.boxes.filter(b => Math.hypot(b.x - p.x, b.z - p.z) < r);
  }
  /** All with that name. Empty: it no longer stands. */
  pieces(id: string) {
    return this.boxes.filter(b => b.id === id);
  }
  /** Something new stands there. */
  raise(boxes: Box[]) {
    this.boxes.push(...boxes);
    for (const b of boxes) this.solidify(b);
    this.survey();
  }
  /** Takes something out of there. Gives back what it was. */
  uproot(id: string): Box[] {
    const out = this.pieces(id);
    for (const b of out) {
      this.boxes.splice(this.boxes.indexOf(b), 1);
      this.phys.removeCollider(this.cols.get(b)!, true);
      this.cols.delete(b);
    }
    if (out.length) this.survey();
    return out;
  }
}

/** A trunk, and what grows on it. */
export function tree(x: number, y: number, z: number, h: number): Box[] {
  const id = `tree ${x.toFixed(1)} ${z.toFixed(1)}`;
  return [
    { x, y: y + h / 2 - 0.5, z, w: 0.4, h: h + 1, d: 0.4, yaw: 0, look: 'tree', id },
    { x, y: y + h + 0.6, z, w: 2, h: 2.2, d: 2, yaw: 0, look: 'tree', id, color: '#7f9a72' },
  ];
}

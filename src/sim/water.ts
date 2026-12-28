// Water lying about. Each wet patch is an ordinary entity on a loose hex lattice. It runs downhill, puts out fires,
// makes floors slippery and shorts out robots. It is only ever moved: in a bucket, in a mop, on the floor, or boiled off by a fire.
import { Vector3 } from 'three';
import type { P2, Entity, With } from './parts';
import { type World, at } from './world';
import { putOut } from './fire';
import { regionOf } from './land';

const DX = 0.42,
  DZ = 0.364;

export const FULL = 0.16; // litres one patch holds before it runs into its neighbours

type Patch = With<'wet' | 'at'>;

const home = (c: Patch) => c.wet.pool ?? regionOf(c.at.x) + ',' + regionOf(c.at.z);

export class Water {
  private cells = new Map<string, Patch>();
  private stirred = new Set<string>(); // regions whose water is no longer as the seed poured it
  private quiet = 0;
  constructor(private w: World) {}
  private index(p: P2): [number, number] {
    const r = Math.round(p.z / DZ);
    return [Math.round(p.x / DX - (r & 1) * 0.5), r];
  }
  private patch(q: number, r: number): Patch | null {
    const key = q + ',' + r,
      had = this.cells.get(key);
    if (had) return had;
    const x = (q + (r & 1) * 0.5) * DX,
      z = r * DZ;
    if (this.w.nav && this.w.nav.clearance({ x, z }) < 0.05) return null;
    if (this.w.land.depth(x, z) > 0) return null;
    const e = this.w.add('wet floor', 'wet', {
      at: new Vector3(x, this.w.land.y(x, z), z),
      wet: { amount: 0, by: null },
    }) as Patch;
    this.cells.set(key, e);
    return e;
  }
  /** pool: the region it was poured for. Without one, it is somebody's doing. */
  add(p: P2, litres: number, by: Entity | null = null, pool?: string) {
    if (this.w.land.depth(p.x, p.z) > 0.05) return true; // no difference to a river
    let c = this.patch(...this.index(p));
    for (let k = 1; !c && k < 40; k++)
      c = this.patch(...this.index({ x: p.x + Math.cos(k * 2.4) * k * 0.08, z: p.z + Math.sin(k * 2.4) * k * 0.08 })); // against a wall: the nearest floor
    if (c) {
      c.wet.amount += litres;
      if (by) c.wet.by = by;
      if (pool) c.wet.pool ??= pool;
      else this.stirred.add(home(c));
      this.quiet = 0;
    }
    return !!c;
  }
  get(p: P2) {
    return this.cells.get(this.index(p).join());
  }
  /** All the water that belongs to a region, wherever it has run. */
  from(region: string) {
    return [...this.cells.values()].filter(c => home(c) === region);
  }
  /** Takes a region's water out of the world. Gives back what is worth remembering. */
  leave(region: string) {
    const pools = this.pools(region);
    for (const c of this.from(region)) this.lose(c);
    return this.stirred.delete(region) ? pools : null;
  }
  /** Remember what is there, even if it is nothing. */
  stir(region: string) {
    this.stirred.add(region);
  }
  /** Every region near you whose water is not as the seed poured it. */
  changedPools() {
    return [...this.stirred].map((r): [string, [number, number, number][]] => [r, this.pools(r)]);
  }
  /** All of a region's water, in lumps of two metres. */
  private pools(region: string) {
    const lumps = new Map<string, [number, number, number]>();
    for (const c of this.from(region)) {
      const x = Math.round(c.at.x / 2) * 2,
        z = Math.round(c.at.z / 2) * 2,
        l = lumps.get(x + ',' + z);
      if (l) l[2] += c.wet.amount;
      else lumps.set(x + ',' + z, [x, z, c.wet.amount]);
    }
    return [...lumps.values()].map(([x, z, n]): [number, number, number] => [x, z, Math.round(n * 1000) / 1000]);
  }
  /** Everything that ran somewhere nobody is near. */
  dry(near: (p: P2) => boolean) {
    for (const c of [...this.cells.values()]) if (!near(c.at)) this.lose(c);
  }
  private lose(c: Patch) {
    this.cells.delete(this.index(c.at).join());
    this.w.forget(c);
  }
  /** 0 dry, 1 soaked. */
  at(p: P2) {
    if (this.w.land.depth(p.x, p.z) > 0.05) return 1;
    const c = this.get(p);
    return c ? Math.min(1, (c.wet.amount / FULL) * 1.6) : 0;
  }
  near(p: P2, r: number) {
    const out: Patch[] = [];
    for (const c of this.cells.values()) if (Math.hypot(c.at.x - p.x, c.at.z - p.z) < r) out.push(c);
    return out;
  }
  total() {
    let n = 0;
    for (const c of this.cells.values()) n += c.wet.amount;
    return n;
  }
  take(p: P2, r: number, litres: number) {
    let got = 0;
    for (const c of this.near(p, r).sort((a, b) => b.wet.amount - a.wet.amount)) {
      let n = Math.min(c.wet.amount, litres - got);
      if (c.wet.amount - n < 0.004) n = c.wet.amount;
      c.wet.amount -= n;
      got += n;
      this.stirred.add(home(c));
      this.quiet = 0;
      if (c.wet.amount <= 0) {
        this.cells.delete(this.index(c.at).join());
        this.w.remove(c);
      }
      if (got >= litres) break;
    }
    return got;
  }
  flow(dt: number) {
    if ((this.quiet += dt) > 6) return; // nothing has moved for a while
    for (const c of [...this.cells.values()]) {
      const [q, r] = this.index(c.at),
        s = r & 1,
        over = c.wet.amount - FULL;
      if (over < 0.003 && c.wet.amount < 0.05) continue;
      if (over < 0.003 && this.w.land.plain) continue;
      const around = [
        [q - 1, r],
        [q + 1, r],
        [q - 1 + s, r - 1],
        [q + s, r - 1],
        [q - 1 + s, r + 1],
        [q + s, r + 1],
      ];
      if (!this.w.land.plain) {
        // downhill first, leaving the ground wet behind it
        let low: [number, number] | null = null,
          y = c.at.y - 0.04;
        for (const [a, b] of around) {
          const x = (a + (b & 1) * 0.5) * DX,
            h = this.w.land.y(x, b * DZ);
          if (h < y) {
            y = h;
            low = [a, b];
          }
        }
        if (low && this.w.land.level(c.at.x, c.at.z) > y) {
          c.wet.amount *= Math.exp(-dt * 2); // back to the river
          this.quiet = 0;
          continue;
        }
        const n = low && this.patch(...low);
        if (n) {
          const m = (c.wet.amount - 0.045) * Math.min(1, dt * (2 + (c.at.y - n.at.y) * 25));
          c.wet.amount -= m;
          n.wet.amount += m;
          n.wet.by ??= c.wet.by;
          n.wet.pool ??= c.wet.pool;
          if (m > 0.0005) this.quiet = 0;
          continue;
        }
      }
      if (over < 0.003) continue;
      const to = around.map(([a, b]) => this.patch(a, b)).filter((n): n is Patch => !!n && n.wet.amount < c.wet.amount);
      for (const n of to) {
        const m = Math.min(over / to.length, (c.wet.amount - n.wet.amount) / 7) * Math.min(1, dt * 14);
        c.wet.amount -= m;
        n.wet.amount += m;
        n.wet.by ??= c.wet.by;
        n.wet.pool ??= c.wet.pool;
        this.quiet = 0;
      }
    }
  }
}

/** Water lands somewhere: whatever is there gets wet, and what was burning goes out. */
export function splash(w: World, p: Vector3, litres: number, by: Entity | null, r = 0.7) {
  w.water.add(p, litres, by);
  for (const e of w.with('stuff')) {
    const q = at(e),
      d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > r + (e.van ? 1.6 : e.tree ? 0.8 : 0.3) || (e.tree ? 0 : Math.abs(q.y - p.y)) > 2) continue;
    e.stuff.wet = Math.min(1, e.stuff.wet + litres / (e.stuff.size + 0.3));
    if (e.stuff.burning && e.stuff.wet > 0.45) putOut(w, e);
  }
}

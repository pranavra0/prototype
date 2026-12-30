// What lies about on the floor: water, fuel, glue. Each patch is an ordinary entity on a loose hex lattice, one lattice for each
// of them. It runs downhill and spreads. What it does to whatever is in it depends on FLUIDS in matter.ts, and on nothing else.
import { Vector3 } from 'three';
import { clamp } from '../math';
import type { P2, Entity, Fluid, With } from './parts';
import { FLUIDS, made, SPILT } from './matter';
import { RULES } from './rules';
import { type World, at } from './world';
import { putOut } from './fire';

const DX = 0.42,
  DZ = 0.364,
  FULL = 0.16; // litres of water one patch holds before it runs into its neighbours

export type Patch = With<'wet' | 'at'>;
const KINDS = Object.keys(FLUIDS) as Fluid[],
  full = (what: Fluid) => FULL * FLUIDS[what].thick;

export class Pools {
  private cells = new Map<string, Patch>();
  private quiet = 0;
  constructor(private w: World) {}
  private index(p: P2): [number, number] {
    const r = Math.round(p.z / DZ);
    return [Math.round(p.x / DX - (r & 1) * 0.5), r];
  }
  private around([q, r]: [number, number]): [number, number][] {
    const s = r & 1;
    return [
      [q - 1, r],
      [q + 1, r],
      [q - 1 + s, r - 1],
      [q + s, r - 1],
      [q - 1 + s, r + 1],
      [q + s, r + 1],
    ];
  }
  private patch(what: Fluid, [q, r]: [number, number]): Patch | null {
    const key = what + q + ',' + r,
      had = this.cells.get(key);
    if (had) return had;
    const x = (q + (r & 1) * 0.5) * DX,
      z = r * DZ;
    if (this.w.land.depth(x, z) > 0 || !this.w.land.inside({ x, z })) return null;
    const e = this.w.add(what, 'wet', {
      at: new Vector3(x, this.w.land.y(x, z), z),
      wet: { what, amount: 0, by: null },
      stuff: FLUIDS[what].burns ? made(SPILT) : undefined,
    }) as Patch;
    this.cells.set(key, e);
    return e;
  }
  add(p: P2, what: Fluid, litres: number, by: Entity | null = null) {
    if (this.w.land.depth(p.x, p.z) > 0.05) return; // no difference to a lake
    const c = this.patch(what, this.index(p));
    if (!c) return;
    c.wet.amount += litres;
    if (by) c.wet.by = by;
    this.quiet = 0;
  }
  get(p: P2, what: Fluid) {
    return this.cells.get(what + this.index(p).join());
  }
  /** Somebody else's doing that lies there. */
  spilledBy(p: P2) {
    return KINDS.map(k => this.get(p, k)?.wet.by).find(o => !!o) ?? null;
  }
  /** How much of it there is: 0 none, 1 as much as makes a difference. */
  at(p: P2, what: Fluid = 'water') {
    if (this.w.land.depth(p.x, p.z) > 0.05) return +(what === 'water');
    const c = this.get(p, what);
    return c ? Math.min(1, (c.wet.amount / FULL) * 1.6) : 0;
  }
  /** What it does to the grip of whatever is on it, as a share. Below 0 it holds on to it. */
  slick(p: P2) {
    const { ice, rain } = this.w.sky;
    let k = (ice || rain) && this.w.land.bare(p) ? (ice ? RULES.ice : RULES.rain) : 0; // not indoors
    for (const what of KINDS) k += FLUIDS[what].slick * this.at(p, what);
    return clamp(k, -1, 0.92);
  }
  near(p: P2, r: number, what?: Fluid) {
    const out: Patch[] = [];
    for (const c of this.cells.values())
      if ((!what || c.wet.what === what) && Math.hypot(c.at.x - p.x, c.at.z - p.z) < r) out.push(c);
    return out;
  }
  /** Everything of the same that runs together with what is there, up to r metres. */
  joined(p: P2, what: Fluid, r: number): Patch[] {
    const from = this.get(p, what);
    if (!from) return [];
    const out = new Set([from]);
    for (const c of out)
      for (const n of this.around(this.index(c.at))) {
        const o = this.cells.get(what + n.join());
        if (o && o.wet.amount > 0.02 && Math.hypot(o.at.x - p.x, o.at.z - p.z) < r) out.add(o);
      }
    return [...out];
  }
  total(what: Fluid) {
    let n = 0;
    for (const c of this.cells.values()) if (c.wet.what === what) n += c.wet.amount;
    return n;
  }
  /** Gone, all of that patch. */
  lose(c: Patch) {
    this.cells.delete(c.wet.what + this.index(c.at).join());
    this.w.remove(c);
  }
  take(p: P2, r: number, what: Fluid, litres: number) {
    let got = 0;
    for (const c of this.near(p, r, what).sort((a, b) => b.wet.amount - a.wet.amount)) {
      let n = Math.min(c.wet.amount, litres - got);
      if (c.wet.amount - n < 0.004) n = c.wet.amount;
      c.wet.amount -= n;
      got += n;
      this.quiet = 0;
      if (c.wet.amount <= 0) this.lose(c);
      if (got >= litres) break;
    }
    return got;
  }
  flow(dt: number) {
    if ((this.quiet += dt) > 6) return; // nothing has moved for a while
    for (const c of [...this.cells.values()]) {
      const { what } = c.wet,
        most = full(what),
        slow = FLUIDS[what].thick,
        over = c.wet.amount - most;
      if (over < 0.003 && c.wet.amount < 0.05 * slow) continue;
      const around = this.around(this.index(c.at));
      // downhill first, leaving the ground wet behind it
      let low: [number, number] | null = null,
        y = c.at.y - 0.04;
      for (const [a, b] of around) {
        const h = this.w.land.y((a + (b & 1) * 0.5) * DX, b * DZ);
        if (h < y) {
          y = h;
          low = [a, b];
        }
      }
      if (low && this.w.land.level(c.at.x, c.at.z) > y) {
        c.wet.amount *= Math.exp(-dt * 2); // into the lake
        this.quiet = 0;
        continue;
      }
      const move = (n: Patch, litres: number) => {
          c.wet.amount -= litres;
          n.wet.amount += litres;
          n.wet.by ??= c.wet.by;
          if (litres > 0.0005) this.quiet = 0;
        },
        n = low && this.patch(what, low);
      if (n) {
        move(n, Math.max(0, c.wet.amount - 0.045 * slow) * Math.min(1, (dt * (2 + (c.at.y - n.at.y) * 25)) / slow));
        continue;
      }
      if (over < 0.003) continue;
      const to = around.map(k => this.patch(what, k)).filter((n): n is Patch => !!n && n.wet.amount < c.wet.amount);
      for (const n of to)
        move(n, Math.min(over / to.length, (c.wet.amount - n.wet.amount) / 7) * Math.min(1, (dt * 14) / slow));
    }
  }
}

/** It lands somewhere: on the floor, and on whatever is there. */
export function splash(w: World, p: Vector3, what: Fluid, litres: number, by: Entity | null, r = 0.7) {
  w.pools.add(p, what, litres, by);
  for (const e of w.with('stuff')) {
    const q = at(e),
      d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > r + (e.van ? 1.6 : e.piece ? 0.8 : 0.3) || (e.piece ? 0 : Math.abs(q.y - p.y)) > 2) continue;
    soak(w, e, what, litres);
  }
}

/** What it does to something it gets on. */
export function soak(w: World, e: Entity, what: Fluid, litres: number) {
  const s = e.stuff!;
  if (FLUIDS[what].puts) {
    s.wet = Math.min(1, s.wet + litres / (s.size + 0.3));
    if (e.glued) e.glued = Math.max(0, e.glued - litres * 0.5); // it washes off
    if (s.burning && s.wet > 0.45) putOut(w, e);
  }
  if (FLUIDS[what].burns) s.oiled = Math.min(1, (s.oiled ?? 0) + litres);
  if (FLUIDS[what].slick < 0 && e.body) stick(w, e, litres);
}

/** Glue on something. */
export function stick(w: World, e: Entity, litres: number) {
  if (e.glued === undefined) w.changed();
  e.glued = Math.min(1, (e.glued ?? 0) + litres);
}

// Walls and cheapest routes over a half-metre grid. Costs come from whoever is asking.
import type { P2 } from './parts';

export interface Wall {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

const C = 0.5;

export class Nav {
  readonly nx: number;
  readonly nz: number;
  private clear: Float32Array; // metres from each cell's middle to the nearest wall
  constructor(
    public halfX: number,
    public halfZ: number,
    public walls: Wall[],
  ) {
    this.nx = Math.round((halfX * 2) / C);
    this.nz = Math.round((halfZ * 2) / C);
    this.clear = new Float32Array(this.nx * this.nz);
    for (let i = 0; i < this.clear.length; i++) this.clear[i] = this.clearance(this.centre(i));
  }
  clearance(p: P2) {
    let best = Math.min(this.halfX - Math.abs(p.x), this.halfZ - Math.abs(p.z));
    for (const w of this.walls) {
      const dx = Math.abs(p.x - w.x) - w.w / 2,
        dz = Math.abs(p.z - w.z) - w.d / 2;
      best = Math.min(best, dx < 0 && dz < 0 ? Math.max(dx, dz) : Math.hypot(Math.max(0, dx), Math.max(0, dz)));
    }
    return best;
  }
  cell(p: P2) {
    const x = Math.max(0, Math.min(this.nx - 1, Math.floor((p.x + this.halfX) / C))),
      z = Math.max(0, Math.min(this.nz - 1, Math.floor((p.z + this.halfZ) / C)));
    return x + z * this.nx;
  }
  centre(i: number): P2 {
    return { x: ((i % this.nx) + 0.5) * C - this.halfX, z: (Math.floor(i / this.nx) + 0.5) * C - this.halfZ };
  }

  /** extra: added cost per cell. width: half the room the walker would like. Empty if there is no way. */
  path(from: P2, to: P2, width: number, extra: Float32Array | null): P2[] {
    const { nx, nz, clear } = this,
      n = nx * nz,
      start = this.cell(from);
    const solid = (i: number) => clear[i] < 0.3;
    let goal = this.cell(to);
    if (solid(goal)) {
      // aim for the nearest open floor instead
      let best = 1e9,
        pickd = goal;
      for (let i = 0; i < n; i++)
        if (!solid(i)) {
          const c = this.centre(i),
            d = Math.hypot(c.x - to.x, c.z - to.z);
          if (d < best) {
            best = d;
            pickd = i;
          }
        }
      goal = pickd;
    }
    const cost = (i: number) => (clear[i] < width ? 18 : clear[i] < width + 0.6 ? 1.2 : 0) + (extra ? extra[i] : 0);
    const g = new Float32Array(n).fill(Infinity),
      prev = new Int32Array(n).fill(-1),
      heap: [number, number][] = [];
    const push = (f: number, i: number) => {
      let k = heap.push([f, i]) - 1;
      while (k) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0],
        last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let k = 0; ;) {
          const l = k * 2 + 1;
          if (l >= heap.length) break;
          const m = l + 1 < heap.length && heap[l + 1][0] < heap[l][0] ? l + 1 : l;
          if (heap[k][0] <= heap[m][0]) break;
          [heap[k], heap[m]] = [heap[m], heap[k]];
          k = m;
        }
      }
      return top;
    };
    const gx = goal % nx,
      gz = Math.floor(goal / nx),
      h = (i: number) => Math.hypot((i % nx) - gx, Math.floor(i / nx) - gz);
    g[start] = 0;
    push(h(start), start);
    while (heap.length) {
      const [f, i] = pop();
      if (i === goal) break;
      if (f > g[i] + h(i) + 1e-3) continue;
      const x = i % nx,
        z = Math.floor(i / nx);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dz) || x + dx < 0 || z + dz < 0 || x + dx >= nx || z + dz >= nz) continue;
          const j = i + dx + dz * nx;
          if (solid(j) || (dx && dz && (solid(i + dx) || solid(i + dz * nx)))) continue;
          const step = Math.hypot(dx, dz),
            to = g[i] + step * (1 + cost(j));
          if (to < g[j] - 1e-4) {
            g[j] = to;
            prev[j] = i;
            push(to + h(j), j);
          }
        }
    }
    if (g[goal] === Infinity) return [];
    const cells = [goal];
    while (cells[0] !== start) cells.unshift(prev[cells[0]]);
    // Straighten: skip corners while the direct line is no worse than the way round.
    const line = (a: number, b: number) => {
      const A = this.centre(a),
        B = this.centre(b),
        k = Math.ceil(Math.hypot(A.x - B.x, A.z - B.z) / 0.25);
      let sum = 0;
      for (let s = 1; s <= k; s++) {
        const i = this.cell({ x: A.x + ((B.x - A.x) * s) / k, z: A.z + ((B.z - A.z) * s) / k });
        if (solid(i)) return Infinity;
        sum += (1 + cost(i)) * 0.5;
      }
      return (sum * Math.hypot(A.x - B.x, A.z - B.z)) / (k * 0.25);
    };
    const out: P2[] = [];
    for (let a = 0; a < cells.length - 1;) {
      let b = a + 1;
      for (let c = a + 2; c < cells.length && c < a + 24; c++)
        if (line(cells[a], cells[c]) <= g[cells[c]] - g[cells[a]] + 0.6) b = c;
      out.push(this.centre(cells[b]));
      a = b;
    }
    if (out.length && goal === this.cell(to)) out[out.length - 1] = { x: to.x, z: to.z };
    return out.length ? out : [{ x: to.x, z: to.z }];
  }
}

// The way round cliffs and walls out in the open: a coarse search over the ground between here and there.
import type { P2 } from './parts';
import { CELL, type Land } from './land';

const C = CELL, // metres per cell
  MOST = 60; // cells across

/** How deep they can stand, and whether they would go deeper. */
export interface Wade {
  deep: number;
  bold: boolean;
}

/** Points to walk through, or none if there is no way. If it is far, only as far as the search reaches. */
export function route(land: Land, from: P2, to: P2, { deep, bold }: Wade = { deep: 0.5, bold: false }): P2[] {
  const d = Math.hypot(to.x - from.x, to.z - from.z) || 1,
    across = [0.2, 0.35, 0.5, 0.65, 0.8, 1].some(
      k => land.depth(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k) > deep,
    ),
    n = Math.min(MOST, Math.ceil((d + (across ? 90 : 44)) / C)), // it may be a long way to a ford
    half = (n * C) / 2,
    k = Math.min(d / 2, half - 16) / d,
    x0 = Math.round((from.x + (to.x - from.x) * k - half) / C) * C, // the same squares the ground is made of
    z0 = Math.round((from.z + (to.z - from.z) * k - half) / C) * C;
  const inside = (v: number) => Math.max(0, Math.min(n - 1, v)),
    cell = (p: P2) => inside(Math.floor((p.x - x0) / C)) + inside(Math.floor((p.z - z0) / C)) * n,
    centre = (i: number): P2 => ({ x: x0 + ((i % n) + 0.5) * C, z: z0 + (Math.floor(i / n) + 0.5) * C });
  const high = new Float32Array(n * n).fill(NaN),
    wall = new Uint8Array(n * n),
    sheer = new Uint8Array(n * n),
    wet = new Float32Array(n * n);
  for (const b of land.boxesNear({ x: x0 + half, z: z0 + half }, half * 1.5)) {
    if (b.tree) continue; // easily walked round
    const r = Math.hypot(b.w, b.d) / 2 + 0.6,
      s = Math.sin(b.yaw),
      c = Math.cos(b.yaw);
    for (let x = b.x - r; x <= b.x + r; x += 1)
      for (let z = b.z - r; z <= b.z + r; z += 1) {
        const dx = x - b.x,
          dz = z - b.z,
          on = Math.abs(dx * c - dz * s) < b.w / 2 + 0.6 && Math.abs(dx * s + dz * c) < b.d / 2 + 0.6;
        if (!on || x < x0 || z < z0 || x >= x0 + half * 2 || z >= z0 + half * 2) continue;
        const y = land.y(x, z);
        if (b.y + b.h / 2 > y + 0.4 && b.y - b.h / 2 < y + 1.4) wall[cell({ x, z })] = 1;
      }
  }
  const y = (i: number) => {
    if (Number.isNaN(high[i])) {
      const p = centre(i);
      high[i] = land.y(p.x, p.z);
      wet[i] = Math.max(0, land.level(p.x, p.z) - high[i]);
      const a = land.surface(p.x - 0.4, p.z + 0.4).kind,
        b = land.surface(p.x + 0.4, p.z - 0.4).kind;
      sheer[i] = +(a === 2 || b === 2);
    }
    return high[i];
  };
  const start = cell(from),
    goal = cell(to),
    cost = new Float32Array(n * n).fill(Infinity),
    prev = new Int32Array(n * n).fill(-1),
    done = new Uint8Array(n * n),
    left = (i: number) => Math.hypot((i % n) - (goal % n), Math.floor(i / n) - Math.floor(goal / n));
  wall[start] = wall[goal] = 0;
  const open: number[][] = []; // by whole steps of cost, which is near enough and needs no sorting
  const put = (i: number) => (open[Math.floor((cost[i] + left(i)) * 2)] ??= []).push(i);
  cost[start] = 0;
  put(start);
  for (let b = 0; b < open.length && !done[goal]; b++)
    for (let j = 0; open[b] && j < open[b].length; j++) {
      const i = open[b][j];
      if (done[i]) continue;
      done[i] = 1;
      const x = i % n,
        z = Math.floor(i / n);
      for (let a = -1; a <= 1; a++)
        for (let e = -1; e <= 1; e++) {
          if ((!a && !e) || x + a < 0 || z + e < 0 || x + a >= n || z + e >= n) continue;
          const q = i + a + e * n;
          if (wall[q] || done[q]) continue;
          const far = Math.hypot(a, e),
            grade = (y(q) - y(i)) / (far * C);
          if (grade > 0.62 || (sheer[q] && grade > 0)) continue; // no foothold
          if (wet[q] > deep && !bold && wet[q] >= wet[i]) continue; // out of it is always allowed
          const swim = wet[q] > deep ? 6 : wet[q] > 0.25 ? 1 : 0;
          const c = cost[i] + swim + far * (1 + Math.abs(grade) * 2 + (grade < -0.62 || sheer[q] ? 8 : 0));
          if (c >= cost[q]) continue;
          cost[q] = c;
          prev[q] = i;
          put(q);
        }
    }
  if (!done[goal]) return [];
  const out: P2[] = [];
  for (let i = goal; i !== start; i = prev[i]) out.unshift(centre(i));
  return out;
}

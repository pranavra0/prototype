// The way round cliffs and walls, and up and down between floors: a coarse search over what there is to stand on between
// here and there. A square may have several floors over it.
import type { P2 } from './parts';
import { CELL, type Land } from './land';
import { RULES } from './rules';
import { type Deck, footAt, STEP, structure, under } from './decks';

const C = CELL, // metres per cell
  MOST = 60, // cells across
  FLOORS = 7, // over one square, the ground included
  SLICE = 40, // how much is looked at in one go: squares, more or less
  HELD = 0.06, // of that, for holding one point against one slab
  HOP = 0.32, // metres up that take a jump
  HEAD = 1.4; // metres of room anyone needs

const flat = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

/** How deep they can stand, and whether they would go deeper. */
export interface Wade {
  deep: number;
  bold: boolean;
  half?: number; // metres from their middle to their side
}

/** The same at once, for what is near. */
export function route(...a: Parameters<typeof seek>): P2[] {
  for (const g = seek(...a); ;) {
    const { done, value } = g.next();
    if (done) return value;
  }
}

/** A little at a time, for it can take long where there are many floors. Points to walk through, or none if there is no way. If it is far, only as far as the search reaches.
 *  round: how much room to leave trees and what is lying about, for those with their arms full.
 *  shut: where they got stuck before.
 *  decks: loose things that can be walked on. high: where their feet are now. */
export function* seek(
  land: Land,
  from: P2,
  to: P2,
  { deep, bold, half: girth = 0.4 }: Wade = { deep: 0.5, bold: false },
  decks: Deck[] = [],
  high = -Infinity,
  round = 0,
  lying: P2[] = [],
  shut: P2[] = [],
): Generator<void, P2[]> {
  const d = Math.hypot(to.x - from.x, to.z - from.z) || 1,
    across = [0.2, 0.35, 0.5, 0.65, 0.8, 1].some(
      k => land.depth(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k) > deep,
    ),
    aloft = to.on !== undefined || high > land.y(from.x, from.z) + 1,
    n = Math.min(MOST, Math.ceil((d + (across || aloft ? 90 : 44)) / C)), // it may be a long way to a ford, or a ramp
    half = (n * C) / 2,
    k = Math.max(0, Math.min(d / 2, half - 16)) / d,
    x0 = Math.round((from.x + (to.x - from.x) * k - half) / C) * C, // the same squares the ground is made of
    z0 = Math.round((from.z + (to.z - from.z) * k - half) / C) * C;
  const inside = (v: number) => Math.max(0, Math.min(n - 1, v)),
    cell = (p: P2) => inside(Math.floor((p.x - x0) / C)) + inside(Math.floor((p.z - z0) / C)) * n,
    centre = (i: number): P2 => ({ x: x0 + ((i % n) + 0.5) * C, z: z0 + (Math.floor(i / n) + 0.5) * C }),
    M = n * n; // a floor over a square is that square, plus this much for each one below it

  // What is over each square.
  const solid: Deck[] = [];
  for (const b of land.boxesOver({ x: x0 + half, z: z0 + half }, half * 1.42)) solid.push(structure(b));
  if (round)
    for (const b of land.boxesNear({ x: x0 + half, z: z0 + half }, half * 1.5))
      if (b.look === 'tree') lying = [...lying, b];
  let work = 0; // since it last let the rest of the world go on
  const over: Deck[][] = [];
  for (const d of [...solid, ...decks.filter(d => !d.low)]) {
    const r = d.r + 0.8,
      i0 = Math.max(0, Math.floor((d.x - r - x0) / C)),
      i1 = Math.min(n - 1, Math.floor((d.x + r - x0) / C)),
      k0 = Math.max(0, Math.floor((d.z - r - z0) / C)),
      k1 = Math.min(n - 1, Math.floor((d.z + r - z0) / C));
    for (let i = i0; i <= i1; i++)
      for (let k = k0; k <= k1; k++)
        if (!d.low || d.touches!(x0 + (i + 0.5) * C, z0 + (k + 0.5) * C, C)) (over[i + k * n] ??= []).push(d);
    if ((work += ((i1 - i0 + 1) * (k1 - k0 + 1)) / 8) > SLICE) {
      work = 0;
      yield;
    }
  }
  const NONE: Deck[] = [],
    around = (p: P2) => over[cell(p)] ?? NONE;

  const ups = new Float32Array(M * FLOORS).fill(NaN),
    spotX = new Float32Array(M * FLOORS),
    spotZ = new Float32Array(M * FLOORS),
    worst = new Float32Array(M * FLOORS), // how bad a spot that is: off the middle, or close to an edge
    floors = new Uint8Array(M), // how many there are besides the ground
    wall = new Uint8Array(M),
    looked = new Uint8Array(M);
  /** Finds the floors over a square. Only for those the search comes to. */
  const look = function* (i: number): Generator<void, void> {
    if (looked[i]) return;
    looked[i] = 1;
    const all = over[i];
    if (!all) return;
    const mid = centre(i),
      small = all.some(d => d.r < 4);
    const sample = function* (dx: number, dz: number, off: number): Generator<void, void> {
      if (work > SLICE) {
        work = 0;
        yield;
      }
      const x = mid.x + dx,
        z = mid.z + dz,
        ground = land.y(x, z),
        by = all.filter(d => !d.touches || d.touches(x, z, 0.65)); // feet and all
      work += all.length * HELD;
      for (const d of by) {
        const top = d.top(x, z);
        if (top === null || top < ground + 0.2) continue; // no better than the ground
        work += by.length * 6 * HELD; // every floor is held against all the others
        if (by.some(o => o !== d && o.low && blocks(o, x, z, top))) continue;
        if (footAt(land, by, x, z, top - STEP) !== top) continue; // something steps up from it, or it is too narrow
        work += by.length * 20 * HELD;
        let bad = d.off ? d.off(x, z) + off * 0.1 : off; // along the middle of a slab, wherever the squares are
        for (const [a, b] of SIDES) if (footAt(land, by, x + a, z + b, top) === null) bad += 0.7;
        let j = 1;
        while (j <= floors[i] && Math.abs(ups[i + j * M] - top) > 0.8) j++;
        if (j >= FLOORS) continue;
        const q = i + j * M;
        if (j <= floors[i] && worst[q] <= bad) continue;
        floors[i] = Math.max(floors[i], j);
        worst[q] = bad;
        ups[q] = top;
        spotX[q] = x;
        spotZ[q] = z;
      }
    };
    yield* sample(0, 0, 0);
    if (!small) for (const [a, b] of SIDES) yield* sample(a * 2.8, b * 2.8, 0.7);
    else
      for (let a = -0.8; a < 0.9; a += 0.4) for (let b = -0.8; b < 0.9; b += 0.4) yield* sample(a, b, Math.hypot(a, b));
    wall[i] ||= +[[0, 0], ...SIDES].some(([a, b]) => {
      const x = mid.x + a * 4 * (girth + 0.2),
        z = mid.z + b * 4 * (girth + 0.2),
        y = land.y(x, z);
      return all.some(o => o.low && blocks(o, x, z, y));
    });
  };
  for (const o of lying)
    for (let x = o.x - round; x <= o.x + round; x += 1)
      for (let z = o.z - round; z <= o.z + round; z += 1) {
        if (x < x0 || z < z0 || x >= x0 + half * 2 || z >= z0 + half * 2) continue;
        const i = cell({ x, z });
        if (flat(centre(i), o) < round) wall[i] = 1;
      }
  const ground = new Float32Array(M).fill(NaN),
    sheer = new Uint8Array(M),
    wet = new Float32Array(M);
  const y = (i: number) => {
    if (i >= M) return ups[i];
    if (Number.isNaN(ground[i])) {
      const p = centre(i);
      ground[i] = land.y(p.x, p.z);
      wet[i] = Math.max(0, land.level(p.x, p.z) - ground[i]);
      const a = land.surface(p.x - 0.4, p.z + 0.4).kind,
        b = land.surface(p.x + 0.4, p.z - 0.4).kind;
      sheer[i] = +(a === 2 || b === 2);
    }
    return ground[i];
  };
  const at = (i: number): P2 => (i < M ? centre(i) : { x: spotX[i], z: spotZ[i], on: ups[i] });
  /** Something to stand on all the way from one to the other. */
  const sure = (i: number, q: number) => {
    const a = at(i),
      b = at(q),
      d = flat(a, b);
    if (Math.abs(y(q) - y(i)) > STEP + d * RULES.foothold) return false;
    let h = y(i),
      hops = 0;
    for (let k = 0.4; k < d; k += 0.4) {
      const p = { x: a.x + ((b.x - a.x) * k) / d, z: a.z + ((b.z - a.z) * k) / d },
        on = under(land, around(p), p.x, p.z, h);
      work += around(p).length * 7 * HELD;
      if (Math.abs(on.y - h) > STEP || on.deep > deep) return false;
      if (around(p).some(o => o.low && blocks(o, p.x, p.z, on.y))) return false;
      if (girth > 0.6)
        for (const s of [-girth, girth]) {
          const x = p.x + ((b.z - a.z) / d) * s,
            z = p.z - ((b.x - a.x) / d) * s;
          if (around({ x, z }).some(o => o.low && blocks(o, x, z, on.y))) return false;
        }
      if (on.y - h > HOP && ++hops > 1) return false; // one step up, not a flight of them
      h = on.y;
    }
    return Math.abs(y(q) - h) <= STEP;
  };
  /** The floor there that is nearest to that height. */
  const nearest = function* (p: P2, h: number): Generator<void, number> {
    const i = cell(p);
    yield* look(i);
    let best = i;
    for (let j = 1; j <= floors[i]; j++) if (Math.abs(ups[i + j * M] - h) < Math.abs(y(best) - h)) best = i + j * M;
    return best;
  };
  /** That floor, in the square itself or right beside it. */
  const floorBy = function* (p: P2, h: number): Generator<void, number | null> {
    let best: number | null = null;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const i = yield* nearest({ x: p.x + a * C, z: p.z + b * C }, h),
          off = (i: number) => Math.abs(y(i) - h) * 3 + flat(at(i), p);
        if (Math.abs(y(i) - h) < 1 && (best === null || off(i) < off(best))) best = i;
      }
    return best;
  };
  if (to.on !== undefined)
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        yield* look(cell({ x: to.x + a * C, z: to.z + b * C }));
        if (work > SLICE) {
          work = 0;
          yield;
        }
      }
  const goal = cell(to),
    start = high > land.y(from.x, from.z) + 0.3 ? yield* nearest(from, high) : cell(from),
    wanted = to.on === undefined ? -1 : yield* floorBy(to, to.on), // -1: any of them, null: there is no such floor
    cost = new Float32Array(M * FLOORS).fill(Infinity),
    prev = new Int32Array(M * FLOORS).fill(-1),
    done = new Uint8Array(M * FLOORS),
    left = (i: number) => Math.hypot((i % n) - (goal % n), (Math.floor(i / n) % n) - Math.floor(goal / n));
  if (wanted === null) return [];
  for (const p of shut) if (Math.abs(p.x - x0 - half) < half && Math.abs(p.z - z0 - half) < half) wall[cell(p)] = 1;
  yield* look(start % M);
  yield* look(goal);
  wall[start % M] = wall[goal] = 0;
  const open: number[][] = []; // by whole steps of cost, which is near enough and needs no sorting
  let b = 0; // how far it is
  // never behind that: between floors it can be shorter than from square to square
  const put = (i: number) => (open[Math.max(b, Math.floor((cost[i] + left(i)) * 2))] ??= []).push(i);
  cost[start] = 0;
  put(start);
  let end = -1;
  for (; b < open.length && end < 0; b++)
    for (let j = 0; open[b] && j < open[b].length; j++) {
      const i = open[b][j];
      if (done[i]) continue;
      done[i] = 1;
      if (++work > SLICE) {
        work = 0;
        yield;
      }
      if (i === wanted || (wanted < 0 && i % M === goal)) {
        end = i;
        break;
      }
      const x = i % n,
        z = Math.floor(i / n) % n;
      for (let a = -1; a <= 1; a++)
        for (let e = -1; e <= 1; e++) {
          if ((!a && !e) || x + a < 0 || z + e < 0 || x + a >= n || z + e >= n) continue;
          const q = (i % M) + a + e * n;
          yield* look(q);
          if (work > SLICE) {
            work = 0;
            yield;
          }
          for (let j = 1; j <= floors[q]; j++) {
            if (work > SLICE) {
              work = 0;
              yield;
            }
            const u = q + j * M;
            if (done[u] || Math.abs(ups[u] - y(i)) > 2 || !sure(i, u)) continue;
            const c = cost[i] + flat(at(i), at(u)) / C;
            if (c >= cost[u]) continue;
            cost[u] = c;
            prev[u] = i;
            put(u);
          }
          if (wall[q] || done[q]) continue;
          if (i >= M && !sure(i, q)) continue; // down from it only where it is no drop
          const far = Math.hypot(a, e),
            grade = (y(q) - y(i)) / (far * C);
          if (grade > RULES.foothold || (sheer[q] && grade > 0)) continue; // no foothold
          if (wet[q] > deep && !bold && wet[q] >= (i < M ? wet[i] : 0)) continue; // out of it is always allowed
          const swim = wet[q] > deep ? 6 : wet[q] > 0.25 ? 1 : 0;
          const c = cost[i] + swim + far * (1 + Math.abs(grade) * 2 + (grade < -RULES.foothold || sheer[q] ? 8 : 0));
          if (c >= cost[q]) continue;
          cost[q] = c;
          prev[q] = i;
          put(q);
        }
    }
  if (end < 0) return [];
  const out: P2[] = [];
  for (let i = end; i !== start; i = prev[i]) out.unshift(at(i));
  return out;
}

const SIDES = [
  [0.25, 0],
  [-0.25, 0],
  [0, 0.25],
  [0, -0.25],
];

/** Whether it is in the way of someone who stands there at that height. */
function blocks(o: Deck, x: number, z: number, y: number) {
  const top = o.top(x, z);
  return top !== null && top > y + STEP && o.low!(x, z)! < y + HEAD;
}

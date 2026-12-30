// Which pieces of the land there are at the moment, and what lies about on them. It is strewn without a thought for what is in
// the way there: what it is good for is up to whoever finds it.
import { rnd, seeded } from '../math';
import { lightAt } from './journey';
import { AROUND, CHUNK, chunkOf, type Post, type Stone } from './land';
import { thing } from './make';
import type { P2 } from './parts';
import { JOURNEY, LAND, SCATTER } from './rules';
import { at, type World } from './world';

/** How often each is found, and how many lie together at most. */
const HEAPS = [
  { look: 'drum', often: 0.3, most: 3 },
  { look: 'log', often: 0.25, most: 3 },
  { look: 'rope', often: 0.3, most: 2 },
  { look: 'spear', often: 0.05, most: 2 },
  { look: 'wheel', often: 0.05, most: 2 },
  { look: 'brazier', often: 0.05, most: 1 },
] as const;

/** Somewhere in a chunk, if it is anywhere to put something. */
function spot(w: World, cx: number, cz: number, room = 0.5): P2 | null {
  for (let i = 0; i < 6; i++) {
    const p = { x: (cx + rnd(0.02, 0.98)) * CHUNK, z: (cz + rnd(0.02, 0.98)) * CHUNK };
    if ([-1, 0, 1].every(k => w.land.firm({ x: p.x + k * room, z: p.z }) && w.land.firm({ x: p.x, z: p.z + k * room })))
      return p;
  }
  return null;
}

/** Always the same in the same place, whatever happened before. */
const placed = <T>(w: World, cx: number, cz: number, salt: number, f: () => T) =>
  seeded(w.land.hash(cx, cz, salt) * 2 ** 32, f);

function make(w: World, cx: number, cz: number) {
  const settled = w.land.trees?.filter(t => chunkOf(t.x) === cx && chunkOf(t.z) === cz);
  if (settled) return void w.land.add(cx, cz, settled, []);
  const posts: Post[] = [],
    stones: Stone[] = [],
    near = Math.round((cz * CHUNK) / (JOURNEY.leg * LAND.apart)) - 1, // the lights there could be there
    lights = [near - 1, near, near + 1].map(n => ({ ...lightAt(w.land, n), n }));
  for (const { x, z, n } of lights)
    if (n >= 0 && chunkOf(x) === cx && chunkOf(z) === cz)
      posts.push({ x, y: w.land.y(x, z), z, r: 0.35, h: JOURNEY.mast, light: n });
  placed(w, cx, cz, 20, () => {
    const wood = w.land.noise(cx * 0.7, cz * 0.7, 21) ** 2;
    for (let i = rnd(0, SCATTER.trees * wood * 2); i > 0.5; i--) {
      const p = spot(w, cx, cz);
      if (p && lights.every(l => Math.hypot(l.x - p.x, l.z - p.z) > 9))
        posts.push({ ...p, y: w.land.y(p.x, p.z), r: 0.22, h: rnd(3.5, 6) });
    }
    for (let i = rnd(0, SCATTER.stones); i > 0.5; i--) {
      const p = spot(w, cx, cz);
      if (p) stones.push({ ...p, y: w.land.y(p.x, p.z), r: rnd(0.15, 0.3), yaw: rnd(0, 6.28) });
    }
  });
  w.land.add(cx, cz, posts, stones);
  strew(w, cx, cz);
}

/** What lies there, but for what somebody has taken elsewhere. */
function strew(w: World, cx: number, cz: number) {
  placed(w, cx, cz, 22, () => {
    for (let i = rnd(0, SCATTER.heaps * 2), n = 0; i > 0.5; i--) {
      const p = spot(w, cx, cz);
      let k = rnd(0, 1);
      const heap = HEAPS.find(h => (k -= h.often) < 0) ?? HEAPS[0];
      for (let many = rnd(1, heap.most + 1); many >= 1; many--, n++) {
        const q = p && { x: p.x + rnd(-1.6, 1.6), z: p.z + rnd(-1.6, 1.6) },
          seed = `${cx},${cz},${n}`,
          e = seeded(
            rnd(0, 2 ** 32),
            () => q && w.land.firm(q) && !w.taken.has(seed) && thing(w, heap.look, q, { seed }),
          );
        if (e) w.taken.add(seed);
      }
    }
  });
}

/** Whatever was left behind there is gone, and will lie where it always did if anyone comes back. */
function unmake(w: World, key: string) {
  const c = w.land.chunks.get(key)!;
  for (const e of [...w.near({ x: (c.cx + 0.5) * CHUNK, z: (c.cz + 0.5) * CHUNK }, CHUNK)])
    if (e !== w.load && !e.walker && w.land.chunkAt(at(e).x, at(e).z) === c) w.remove(e);
  w.land.drop(c);
}

/** One more piece where one is missing, and away with those nobody is near. The nearest first. all: everything at once. */
export function scatter(w: World, all = false) {
  const wanted = new Map<string, { cx: number; cz: number; d: number }>(),
    want = (p: P2, r: number, first: number) => {
      const x = chunkOf(p.x),
        z = chunkOf(p.z);
      for (let i = -r; i <= r; i++)
        for (let k = -r; k <= r; k++) {
          const key = `${x + i},${z + k}`,
            d = Math.hypot(i, k) + first;
          if (Math.hypot(i, k) > r + 0.5) continue; // the corners are further off than there is any need to see
          if ((wanted.get(key)?.d ?? 99) > d) wanted.set(key, { cx: x + i, cz: z + k, d });
        }
    };
  want(at(w.me), AROUND, 0);
  for (const e of [w.load, ...w.with('agent')]) want(at(e), 1, 0);
  const missing = [...wanted.entries()].filter(([key]) => !w.land.chunks.has(key)).sort((a, b) => a[1].d - b[1].d);
  for (const [, { cx, cz }] of all ? missing : missing.slice(0, 1)) make(w, cx, cz);
  for (const key of w.land.chunks.keys()) if (!wanted.has(key)) unmake(w, key);
}

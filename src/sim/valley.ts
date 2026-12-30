// The valley: mountains all round, one river, one gorge, his place in the middle and the camps about it, and the ways between.
// It is rolled from the seed, once, before anything else. What stands in it is chosen in fill.ts.
import { lerp, smooth } from '../math';
import type { Box, Land } from './land';
import type { Goods, P2, P3 } from './parts';
import { along, banks, downhill, stretch } from './rivers';
import { RIVER, VALLEY } from './rules';
import type { Site } from './sites';
import { chosen, fords, hisPlace } from './places';
import { even, type Trail, trailTo, type Way, web } from './trails';

export type SignShape = 'ring' | 'cross' | 'triangle' | 'square' | 'diamond' | 'bars' | 'hook' | 'star';
export interface Sign {
  shape: SignShape;
  color: string;
}

/** What the ground follows. */
export interface Lie {
  down: P2; // which way the river runs
  fords: number[]; // how far down it
  gorge: { u: number; side: number; long: number };
}

/** Somewhere flat. */
export interface Pad extends P2 {
  y: number;
  r: number;
  last?: boolean; // whatever ways go by there: a bridge ends on it
}

/** Where people live: his place, or a camp. */
export interface Place extends Pad {
  id: string;
  sign: Sign;
  mast: P3; // the top of what the sign hangs on
  makes: Goods; // what they go out for
  none: Goods | null; // and what they seldom find
  big: boolean;
}

export interface Valley {
  his: Place;
  door: P2; // where the ways to it end
  bridge: [P2, P2];
  plank: [P2, P2] | null; // a small one, with a piece missing
  camps: Place[];
  sites: Site[]; // see fill.ts
  tries: number; // it took
}

const flat = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);
const { middle: M, rim: RIM } = VALLEY;

/** How much higher the ground is there for the mountains. */
export function rim(land: Land, x: number, z: number) {
  const d = Math.hypot(x - M.x, z - M.z);
  if (d < RIM[0]) return 0;
  return (
    VALLEY.high * smooth(RIM[0], RIM[1], d) +
    Math.max(0, d - RIM[1]) * 0.5 +
    60 * land.noise(x / 75, z / 75, 9) * smooth(RIM[1] - 20, 820, d)
  );
}

const CUT = 7; // metres from its middle to the foot of its walls
/** Where that is along the gorge, from the river up, and how far off its middle. */
export function gorgeAt(land: Land, p: P2) {
  const { gorge: g } = land.lie,
    { u, v } = along(land, p),
    a = (v - stretch(land, g.u).v) * g.side,
    wind = (n: number) => (land.noise(n / 80, 3, 88) - 0.5) * 70 * smooth(20, 90, n);
  return { a, off: Math.abs(u - g.u - wind(a)) };
}
/** The high ground there, and the cut through it. */
export function split(land: Land, p: P2, rel: number) {
  const { long } = land.lie.gorge,
    { a, off } = gorgeAt(land, p);
  if (off > 180 || a < 0 || a > long + 60) return rel;
  const up = rel + 15 * smooth(30, 100, a) * (1 - smooth(long - 60, long + 50, a)) * (1 - smooth(70, 180, off)),
    floor = lerp(RIVER.level + 2 + a * 0.012, up, smooth(long - 140, long - 10, a));
  return lerp(Math.min(floor, up), up, smooth(CUT, CUT + 5, off));
}
export const inGorge = (land: Land, p: P2, room: number) => {
  const { a, off } = gorgeAt(land, p);
  return a > 0 && a < land.lie.gorge.long && off < CUT + 5 + room;
};

/** Everything, until it all joins up. */
export function roll(land: Land): Valley {
  for (let n = 0; n < 50 * VALLEY.tries; n++) {
    land.roll = Math.floor(n / VALLEY.tries);
    const v = attempt(land, n % VALLEY.tries);
    if (v) return { ...v, tries: n + 1 };
  }
  throw new Error(`no valley comes of seed ${land.seed}`);
}

function attempt(land: Land, n: number): Omit<Valley, 'tries'> | null {
  const h = (a: number, b = 0) => land.hash(a, b, 500),
    side = h(1) < 0.5 ? -1 : 1;
  land.pads = [];
  land.trails = [];
  land.lie = {
    down: { x: 0, z: 1 },
    fords: [],
    gorge: { u: side * lerp(230, 330, h(2)), side: h(3) < 0.5 ? -1 : 1, long: 360 },
  };
  land.lie.down = downhill(land);
  const his = hisPlace(land);
  if (!his) return null;
  const at = along(land, his).u,
    bridge = banks(land, at, 10),
    high = Math.max(...bridge.map(p => land.level(p.x, p.z))) + 3.4;
  land.lie.fords = fords(land, at, n);
  if (!land.lie.fords.length) return null;
  land.pads.push(
    { x: 0, z: 0, y: land.raw(0, 0), r: 13 },
    his,
    ...bridge.map(p => ({ ...p, y: high, r: 7, last: true })),
  );
  const camps = chosen(land, his, n);
  if (camps.length < VALLEY.camps[0]) return null;
  land.pads.push(...camps);
  const near = flat(bridge[0], his) < flat(bridge[1], his) ? bridge[0] : bridge[1],
    k = (VALLEY.yard + 6) / flat(near, his),
    door = { x: his.x + (near.x - his.x) * k, z: his.z + (near.z - his.z) * k };
  const plank = narrow(land, camps, at),
    // one end on the ground and one on the other side: both lie as high as the higher bank
    top = plank && Math.max(...plank.map(p => land.level(p.x, p.z))) + 2.6;
  if (plank) land.pads.push(...plank.map(p => ({ ...p, y: top!, r: 5, last: true })));
  const joined = ways(land, his, door, bridge, camps, plank);
  return joined ? { his, door, bridge, plank: joined.plank ? plank : null, camps, sites: [] } : null;
}

/** Where the river is a good place for a small bridge: between two camps, away from the big one and the fords. */
function narrow(land: Land, camps: Place[], bridge: number): [P2, P2] | null {
  let best: [P2, P2] | null = null,
    least = 520; // metres from camp to camp that way, at most
  for (let u = -460; u <= 460; u += 20) {
    if ([bridge, land.lie.gorge.u, ...land.lie.fords].some(o => Math.abs(o - u) < 80)) continue;
    const ends = banks(land, u, 6),
      side = (p: P2) => Math.sign(along(land, p).v - stretch(land, along(land, p).u).v),
      far = ends.map(e => Math.min(...camps.filter(c => side(c) === side(e)).map(c => flat(c, e)))),
      long = far[0] + far[1];
    if (long < least) ((least = long), (best = ends));
  }
  return best;
}

/** Joins every camp to its two nearest, and whatever is left over to the rest. Null unless all of them can get to all others
 *  without going anywhere near him, or over a bridge that is broken. */
function ways(land: Land, his: Place, door: P2, bridge: [P2, P2], camps: Place[], plank: [P2, P2] | null) {
  const crossed = land.lie.fords.map(u => banks(land, u, 9)),
    ends = crossed.flat(),
    spots: P2[] = [{ x: 0, z: 0 }, ...camps.map(c => ({ x: c.x, z: c.z })), ...ends],
    side = spots.map(p => Math.sign(along(land, p).v - stretch(land, along(land, p).u).v)),
    set = spots.map((_, i) => i),
    root = (i: number): number => (set[i] === i ? i : root(set[i])),
    tried = new Set<string>(),
    lines: { pts: P2[]; his: boolean; gap?: P2 }[] = [],
    near = (p: P2) => flat(p, his) < VALLEY.yard + 4,
    bed = (x: number, z: number) => land.bed(x, z);
  const lay = (a: P2, b: P2, to: boolean) => {
    const t: Trail | null = trailTo(land, bed, a, b, near);
    if (t) (land.trails.push(t), lines.push({ pts: t.way, his: to }));
    return !!t;
  };
  const join = (i: number, j: number) => {
    const key = Math.min(i, j) + ',' + Math.max(i, j);
    if (tried.has(key)) return;
    tried.add(key);
    if (lay(spots[i], spots[j], false)) set[root(i)] = root(j);
  };
  const nearest = (p: P2, s: number, but = -1) =>
    spots
      .map((q, i) => ({ i, d: flat(p, q) }))
      .filter(o => o.i !== but && side[o.i] === s)
      .sort((a, b) => a.d - b.d);
  crossed.forEach((e, i) => {
    const a = 1 + camps.length + i * 2;
    lines.push({ pts: even(e), his: false });
    set[root(a)] = root(a + 1);
  });
  camps.forEach((c, i) =>
    nearest(c, side[i + 1], i + 1)
      .slice(0, 2)
      .forEach(o => join(i + 1, o.i)),
  );
  const pairs = spots
    .flatMap((p, i) => spots.slice(i + 1).map((q, k) => ({ i, j: i + 1 + k, d: flat(p, q) })))
    .filter(o => side[o.i] === side[o.j])
    .sort((a, b) => a.d - b.d);
  for (const { i, j } of pairs) if (root(i) !== root(j)) join(i, j);
  if (spots.some((_, i) => root(i) !== root(0))) return null;
  // The ways go on straight for a bit where the bridge ends, so that nobody has to turn between its posts
  const past = ([p, q]: P2[], by: number): P2 => {
    const k = 1 + by / flat(p, q);
    return { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k };
  };
  const [a, b] = [past([bridge[1], bridge[0]], 6), past(bridge, 6)].sort((p, q) => flat(p, door) - flat(q, door)),
    of = (p: P2) => Math.sign(along(land, p).v - stretch(land, along(land, p).u).v);
  if (!lay(door, a, true)) return null;
  lines.push({ pts: even([a, b]), his: true });
  for (const o of nearest(door, of(door)).slice(0, 2)) lay(door, spots[o.i], true);
  for (const o of nearest(b, of(b)).slice(0, 2)) lay(b, spots[o.i], true);
  const whole =
    !!plank &&
    [plank, [...plank].reverse()].every(([p, q]) => {
      const [o] = nearest(p, of(p)).filter(o => o.i > 0 && o.i <= camps.length);
      return !!o && lay(past([q, p], 4), spots[o.i], false);
    });
  if (plank && whole) {
    const [p, q] = plank;
    lines.push({
      pts: even([past([q, p], 4), past([p, q], 4)]),
      his: false,
      gap: { x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 },
    });
  }
  land.web = web(lines.map(l => l.pts));
  land.web.ways.forEach((w: Way, i) => Object.assign(w, { his: lines[i].his, gap: lines[i].gap }));
  return { plank: whole };
}

const without = (l: Box[]) => {
  const i = l.findIndex(b => b.falls);
  if (i >= 0) l.splice(i, 1);
};

/** His bridge has no middle any more: from now on something has to lie over it. */
export function severed(land: Land) {
  const {
      bridge: [a, b],
    } = land.valley!,
    gap = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  for (const w of land.web.ways) if (w.his && w.pts.some(p => flat(p, gap) < 4)) w.gap = gap;
  for (const s of land.valley!.sites) for (const l of [s.boxes, ...s.by.values()]) without(l);
}

/** Somewhere at random in it, well inside. */
export const anywhere = (land: Land, salt: number, n: number): P2 => {
  const a = land.hash(n, 1, salt) * 6.283,
    d = 590 * Math.sqrt(land.hash(n, 2, salt));
  return { x: M.x + Math.sin(a) * d, z: M.z + Math.cos(a) * d };
};

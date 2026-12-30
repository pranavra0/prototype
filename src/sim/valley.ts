// The valley: mountains all round, one river, one gorge, a big building in the middle and the camps about it.
// It is rolled from the seed, once, before anything else. What stands in it is chosen in fill.ts.
import { lerp, smooth } from '../math';
import type { Box, Land } from './land';
import type { Goods, P2 } from './parts';
import { along, banks, downhill, stretch } from './rivers';
import { RIVER, VALLEY } from './rules';
import type { Site } from './sites';
import { chosen, fords, hallPlace } from './places';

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
  last?: boolean; // whatever is heaped up there: a bridge ends on it
}

/** The big building, or a camp. */
export interface Place extends Pad {
  id: string;
  plenty: Goods; // what lies about there
}

export interface Valley {
  hall: Place;
  door: P2; // on the side the bridge is on
  bridge: [P2, P2];
  plank: [P2, P2] | null; // a small one, with a piece missing
  camps: Place[];
  sites: Site[]; // see fill.ts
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
function gorgeAt(land: Land, p: P2) {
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

/** Everything, until there is room for all of it. */
export function roll(land: Land): Valley {
  for (let n = 0; n < 50 * VALLEY.tries; n++) {
    land.roll = Math.floor(n / VALLEY.tries);
    const v = attempt(land, n % VALLEY.tries);
    if (v) return v;
  }
  throw new Error(`no valley comes of seed ${land.seed}`);
}

function attempt(land: Land, n: number): Valley | null {
  const h = (a: number, b = 0) => land.hash(a, b, 500),
    side = h(1) < 0.5 ? -1 : 1;
  land.pads = [];
  land.lie = {
    down: { x: 0, z: 1 },
    fords: [],
    gorge: { u: side * lerp(230, 330, h(2)), side: h(3) < 0.5 ? -1 : 1, long: 360 },
  };
  land.lie.down = downhill(land);
  const hall = hallPlace(land);
  if (!hall) return null;
  const at = along(land, hall).u,
    bridge = banks(land, at, 10),
    high = Math.max(...bridge.map(p => land.level(p.x, p.z))) + 3.4;
  land.lie.fords = fords(land, at, n);
  if (!land.lie.fords.length) return null;
  land.pads.push(
    { x: 0, z: 0, y: land.raw(0, 0), r: 13 },
    hall,
    ...bridge.map(p => ({ ...p, y: high, r: 7, last: true })),
  );
  const camps = chosen(land, hall, n);
  if (camps.length < VALLEY.camps[0]) return null;
  land.pads.push(...camps);
  const near = flat(bridge[0], hall) < flat(bridge[1], hall) ? bridge[0] : bridge[1],
    k = (VALLEY.yard + 6) / flat(near, hall),
    door = { x: hall.x + (near.x - hall.x) * k, z: hall.z + (near.z - hall.z) * k };
  const plank = narrow(land, camps, at),
    // one end on the ground and one on the other side: both lie as high as the higher bank
    top = plank && Math.max(...plank.map(p => land.level(p.x, p.z))) + 2.6;
  if (plank) land.pads.push(...plank.map(p => ({ ...p, y: top!, r: 5, last: true })));
  return { hall, door, bridge, plank, camps, sites: [] };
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

const without = (l: Box[]) => {
  const i = l.findIndex(b => b.falls);
  if (i >= 0) l.splice(i, 1);
};

/** The big bridge has no middle any more. */
export function severed(land: Land) {
  for (const s of land.valley!.sites) for (const l of [s.boxes, ...s.by.values()]) without(l);
}

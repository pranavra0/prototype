// Rivers and lakes, as a function of the place like the rest of the ground. All the country falls very slowly one way, and
// the water with it, in steps: still for a long while, then quicker. Whatever ground is lower than the water is under it.
import { clamp, lerp } from '../math';
import type { Land } from './land';
import type { P2 } from './parts';
import { RIVERS } from './rules';

/** The river nearest to a point, there. */
export interface River {
  d: number; // metres from its middle
  half: number; // and from there to its edge
  deep: number; // in the middle
  speed: number; // there too, metres a second
  bank: number; // how wide a valley it has made on each side
  v: number; // where that middle is, across the way they all run
  k: number; // which one it is
}

const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

/** Which way it all runs: across the way to the thing on the horizon, more or less, so that there are rivers to cross. */
export function downhill(land: Land): P2 {
  const a = land.hash(1, 2, 400) * 6.283 + Math.PI / 2 + (land.hash(3, 4, 401) - 0.5) * 0.8;
  return { x: Math.sin(a), z: Math.cos(a) };
}

/** How far the country has fallen by then, and how near this is to one of the steps, 0 to 1. */
export function fallen(u: number) {
  const { stretch, drop } = RIVERS,
    n = Math.floor(u / stretch),
    f = u / stretch - n;
  return { by: -(n + smooth(0.42, 0.58, f)) * drop, step: smooth(0.34, 0.42, f) * (1 - smooth(0.58, 0.66, f)) };
}

/** Where the middle of river k is, so far along. */
const middle = (land: Land, k: number, u: number) =>
  (k + 0.5) * RIVERS.apart + (land.noise(u / 420, k, 80) - 0.5) * 300 + (land.noise(u / 90, k, 81) - 0.5) * 56;

/** What river k is like, so far along: wide and shallow, or narrow and deep. */
export function stretch(land: Land, k: number, u: number) {
  const size = land.hash(k, 7, 82),
    shy = (land.hash(k, 8, 83) - 0.35) * 0.35, // some hardly ever get shallow
    narrow = smooth(0.32 - shy, 0.68 - shy, land.noise(u / 170, k, 84)),
    half = lerp(RIVERS.least, RIVERS.most, size) * lerp(1.45, 0.7, narrow) * (0.85 + 0.3 * land.noise(u / 60, k, 85));
  return {
    v: middle(land, k, u),
    half,
    deep: Math.min(half * 0.3, lerp(0.3 + 0.2 * size, 1.3 + 1.7 * size, narrow)), // or the sides would be cliffs
    speed: 0.5 + narrow * (0.7 + size) + fallen(u).step * 0.9,
    bank: lerp(16, 75, land.noise(u / 260, k, 86)),
  };
}

export function riverAt(land: Land, x: number, z: number): River | null {
  if (!land.wild) return null;
  const { x: ux, z: uz } = land.down,
    u = x * ux + z * uz,
    v = x * uz - z * ux,
    k = Math.floor(v / RIVERS.apart),
    off = Math.abs(v - middle(land, k, u));
  if (off > 160) return null;
  const s = stretch(land, k, u),
    lean = (middle(land, k, u + 2) - middle(land, k, u - 2)) / 4; // how much it runs across
  return { ...s, d: off / Math.hypot(1, lean), k };
}

export const BANK = 8; // metres beside a river that nothing is built on or heaped up on
/** Whether that is on its bank, or less than so far from it. */
export function byRiver(land: Land, p: P2, room = 0) {
  const r = riverAt(land, p.x, p.z);
  return !!r && r.d < r.half + BANK + room;
}

/** Which way and how fast the water moves. Nothing in a lake, unless a river runs through it. */
export function currentAt(land: Land, x: number, z: number): P2 {
  const r = riverAt(land, x, z);
  if (!r || r.d >= r.half) return { x: 0, z: 0 };
  const { x: ux, z: uz } = land.down,
    u = x * ux + z * uz,
    lean = (middle(land, r.k, u + 2) - middle(land, r.k, u - 2)) / 4,
    v = (r.speed * (1 - (r.d / r.half) ** 2)) / Math.hypot(1, lean);
  return { x: (ux + uz * lean) * v, z: (uz - ux * lean) * v };
}

/** The ground, cut down to the river and up from its edge. rel: metres above the level all of it falls from. */
export function carve(r: River, rel: number) {
  const { level } = RIVERS;
  if (r.d < r.half) return level - r.deep * (1 - (r.d / r.half) ** 2);
  const beach = level + Math.min(1.1, (r.d - r.half) * 0.45);
  return lerp(beach, rel, smooth(r.half, r.half + r.bank, r.d));
}

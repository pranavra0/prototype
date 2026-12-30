// The river, as a function of the place like the rest of the ground. All the valley falls very slowly one way, and the water
// with it, in steps: still for a long while, then quicker. Whatever ground is lower than the water is under it.
import { lerp, smooth } from '../math';
import type { Land } from './land';
import type { P2 } from './parts';
import { RIVER, VALLEY } from './rules';

/** The river, at the point of it nearest to somewhere. */
export interface River {
  d: number; // metres from its middle
  half: number; // and from there to its edge
  deep: number; // in the middle
  speed: number; // there too, metres a second
  bank: number; // how wide a valley it has made on each side
  v: number; // where that middle is, across the way it runs
}

/** Which way it runs: across the way from where you start to the middle, more or less. */
export function downhill(land: Land): P2 {
  const a = (land.hash(1, 2, 400) < 0.5 ? 1 : -1) * (Math.PI / 2) + (land.hash(3, 4, 401) - 0.5) * 0.8;
  return { x: Math.sin(a), z: Math.cos(a) };
}

/** Metres along the way it runs, and across that, from the middle of the valley. */
export function along({ lie: { down } }: Land, p: P2) {
  const x = p.x - VALLEY.middle.x,
    z = p.z - VALLEY.middle.z;
  return { u: x * down.x + z * down.z, v: x * down.z - z * down.x };
}
export const spotAt = ({ lie: { down } }: Land, u: number, v: number): P2 => ({
  x: VALLEY.middle.x + down.x * u + down.z * v,
  z: VALLEY.middle.z + down.z * u - down.x * v,
});

/** How far the ground has fallen by then, and how near this is to one of the steps, 0 to 1. */
export function fallen(u: number) {
  const { stretch, drop } = RIVER,
    n = Math.floor(u / stretch),
    f = u / stretch - n;
  return { by: -(n + smooth(0.42, 0.58, f)) * drop, step: smooth(0.34, 0.42, f) * (1 - smooth(0.58, 0.66, f)) };
}

const bend = (land: Land, u: number) =>
  (land.noise(u / 420, 0, 80) - 0.5) * 300 + (land.noise(u / 90, 0, 81) - 0.5) * 56;
/** Where its middle is, so far along. It always comes by the middle of the valley. */
const middle = (land: Land, u: number) => bend(land, u) - bend(land, 0) + (land.hash(9, 1, 87) - 0.5) * 120;

/** How much it runs across there. */
export const lean = (land: Land, u: number) => (middle(land, u + 2) - middle(land, u - 2)) / 4;

/** What it is like, so far along: deep, but for the fords. */
export function stretch(land: Land, u: number) {
  const shallow = land.lie.fords.reduce((k, f) => Math.max(k, 1 - smooth(9, 38, Math.abs(u - f))), 0),
    size = land.hash(7, 7, 82),
    half =
      lerp(RIVER.least, RIVER.most, size) * (0.85 + 0.3 * land.noise(u / 60, 0, 85)) * lerp(1, RIVER.wider, shallow),
    narrow = land.noise(u / 170, 0, 84),
    v = middle(land, u);
  return {
    v,
    half,
    deep: lerp(Math.min(half * 0.3, lerp(1.6, 3, narrow)), RIVER.ford, shallow),
    // and still where it comes out of the mountain and goes into it
    speed: lerp(0.6 + narrow * 0.9 + fallen(u).step * 0.7, 0.5, shallow) * (1 - smooth(560, 640, Math.hypot(u, v))),
    bank: lerp(lerp(16, 75, land.noise(u / 260, 0, 86)), 80, shallow),
  };
}

export function riverAt(land: Land, x: number, z: number): River | null {
  if (land.plain) return null;
  const { u, v } = along(land, { x, z }),
    off = Math.abs(v - middle(land, u));
  if (off > 160 || Math.hypot(u, v) > VALLEY.rim[0] + 50) return null;
  return { ...stretch(land, u), d: off / Math.hypot(1, lean(land, u)) };
}

/** Two points opposite each other, so far from the water. */
export function banks(land: Land, u: number, room: number): [P2, P2] {
  const { v, half } = stretch(land, u),
    k = lean(land, u),
    d = (half + room) / Math.hypot(1, k);
  return [spotAt(land, u + k * d, v - d), spotAt(land, u - k * d, v + d)];
}

export const BANK = 8; // metres beside a river that nothing is built on or heaped up on
/** Whether that is on its bank, or less than so far from it. */
export function byRiver(land: Land, p: P2, room = 0) {
  const r = riverAt(land, p.x, p.z);
  return !!r && r.d < r.half + BANK + room;
}

/** Which way and how fast the water moves. Nothing in a lake, unless the river runs through it. */
export function currentAt(land: Land, x: number, z: number): P2 {
  const r = riverAt(land, x, z);
  if (!r || r.d >= r.half) return { x: 0, z: 0 };
  const { down } = land.lie,
    k = lean(land, along(land, { x, z }).u),
    v = (r.speed * (1 - (r.d / r.half) ** 2)) / Math.hypot(1, k);
  return { x: (down.x + down.z * k) * v, z: (down.z - down.x * k) * v };
}

/** The ground, cut down to the river and up from its edge. rel: metres above the level all of it falls from. */
export function carve(r: River, rel: number) {
  const { level } = RIVER;
  if (r.d < r.half) return level - r.deep * (1 - (r.d / r.half) ** 2);
  const beach = level + Math.min(1.1, (r.d - r.half) * 0.45);
  return lerp(beach, rel, smooth(r.half, r.half + r.bank, r.d));
}

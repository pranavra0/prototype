// What there is to stand on besides the ground: the tops of big things lying flat.
// Walking feels for these by itself. This is for whoever has to know beforehand whether there is a way over.
import { Vector3 } from 'three';
import type { Entity, P2 } from './parts';
import type { Land } from './land';
import { at, flat, type World } from './world';

export interface Deck {
  e: Entity;
  x: number;
  z: number;
  r: number; // metres from there to its corners
  top(x: number, z: number): number | null; // how high it is at a point, or null beside it
  off(x: number, z: number): number; // how far that is from the line down its middle
}

export const STEP = 0.5; // metres anyone can step up
const LONG = 0.6, // half the length of the smallest thing that is worth anything as a way over
  BROAD = 0.3, // metres of it there have to be on every side of whoever walks there
  CRACK = 0.06; // between two things side by side, that nobody minds

/** Something loose, if it lies flat enough and is big enough. */
function loose(e: Entity): Deck | null {
  const { pos, half, q, vel } = e.body;
  if (!e.item || e.item.in || e.walker || Math.max(half.x, half.z) < LONG || vel.lengthSq() > 4) return null;
  const up = new Vector3(0, 1, 0).applyQuaternion(q);
  if (up.y < 0) up.negate();
  if (up.y < 0.9) return null;
  const at = pos.clone().addScaledVector(up, half.y),
    back = q.clone().invert(),
    p = new Vector3();
  return {
    e,
    x: pos.x,
    z: pos.z,
    r: Math.hypot(half.x, half.z),
    off: (x, z) => {
      p.set(x - pos.x, 0, z - pos.z).applyQuaternion(back);
      return half.x > half.z ? Math.abs(p.z) : Math.abs(p.x);
    },
    top: (x, z) => {
      const y = at.y - (up.x * (x - at.x) + up.z * (z - at.z)) / up.y;
      p.set(x - pos.x, y - pos.y, z - pos.z).applyQuaternion(back);
      return Math.abs(p.x) <= half.x + CRACK && Math.abs(p.z) <= half.z + CRACK ? y : null;
    },
  };
}

const lying = (l: readonly Entity[]) => l.flatMap(e => loose(e) ?? []);

/** All there is within r of a point. */
export const decksNear = (w: World, p: P2, r: number, but?: Entity): Deck[] =>
  lying(w.near(p, r + 2.5).filter(e => e !== but));

/** All that someone knows of, where they last saw it. */
export const decksKnown = (me: Entity, but?: Entity): Deck[] =>
  lying(
    [...(me.agent?.seen.values() ?? [])].filter(s => s.e !== but && !s.e.dead && flat(at(s.e), s) < 0.5).map(s => s.e),
  );

/** The highest top there that can be stepped onto from that height, or null. */
export function topAt(decks: Deck[], x: number, z: number, from = Infinity): number | null {
  let y: number | null = null;
  for (const d of decks) {
    if (Math.abs(d.x - x) > d.r || Math.abs(d.z - z) > d.r) continue;
    const t = d.top(x, z);
    if (t !== null && t <= from + STEP && (y === null || t > y)) y = t;
  }
  return y;
}

/** The same, but only where there is room for both feet. The ground beside it counts. */
export function footAt(land: Land, decks: Deck[], x: number, z: number, from = Infinity): number | null {
  const y = topAt(decks, x, z, from);
  if (y === null) return null;
  for (const [a, b] of [
    [BROAD, 0],
    [-BROAD, 0],
    [0, BROAD],
    [0, -BROAD],
  ]) {
    const t = topAt(decks, x + a, z + b, y);
    if ((t === null || t < y - STEP) && land.y(x + a, z + b) < y - STEP) return null;
  }
  return y;
}

/** What someone would stand on there, coming from that height: a deck, or else the ground, and how deep the water is on it. */
export function under(land: Land, decks: Deck[], x: number, z: number, from: number) {
  const ground = land.y(x, z),
    top = decks.length ? footAt(land, decks, x, z, from) : null;
  return top !== null && top > ground
    ? { y: top, deep: Math.max(0, land.level(x, z) - top), deck: true }
    : { y: ground, deep: land.depth(x, z), deck: false };
}

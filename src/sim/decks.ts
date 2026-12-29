// What there is to stand on besides the ground: the tops of structures, and of big things lying flat.
// Walking feels for these by itself. This is for whoever has to know beforehand whether there is a way over.
import { Vector3 } from 'three';
import type { Entity, P2 } from './parts';
import type { Box, Land } from './land';
import { RULES } from './rules';
import { topOf, thick } from './solid';
import { flat, type World } from './world';

export interface Deck {
  x: number;
  z: number;
  r: number; // metres from there to its corners
  top(x: number, z: number): number | null; // how high it is at a point, or null beside it
  off?(x: number, z: number): number; // how far that is from the line down its middle, if it is loose
  low?(x: number, z: number): number | null; // and its underside, if it is part of a structure
  touches?(x: number, z: number, room: number): boolean; // that near to its edge, or over it
}

export const STEP = 0.5; // metres anyone can step up
const LONG = 0.6, // half the length of the smallest thing that is worth anything as a way over
  BROAD = 0.3, // metres of it there have to be on every side of whoever walks there
  CRACK = 0.06; // between two things side by side, that nobody minds

export const structure = (b: Box): Deck => ({
  x: b.x,
  z: b.z,
  r: Math.hypot(b.w, b.d) / 2,
  top: (x, z) => topOf(b, x, z, CRACK),
  low: (x, z) => {
    const y = topOf(b, x, z, CRACK);
    return y === null ? null : y - thick(b);
  },
  touches: (x, z, room) => topOf(b, x, z, room) !== null,
});

/** Something loose, if it lies flat enough and is big enough. */
function loose(e: Entity): Deck | null {
  const { pos, half, q, vel } = e.body!;
  if (!e.item || e.item.in || e.walker || Math.max(half.x, half.z) < LONG || vel.lengthSq() > 1) return null;
  const up = new Vector3(0, 1, 0).applyQuaternion(q);
  if (up.y < 0) up.negate();
  if (up.y < 0.9) return null;
  const at = pos.clone().addScaledVector(up, half.y),
    back = q.clone().invert(),
    p = new Vector3();
  return {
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
export const decksNear = (w: World, p: P2, r: number, but?: Entity): Deck[] => [
  ...w.land.boxesOver(p, r).map(structure),
  ...lying(w.near(p, r + 2.5).filter(e => e !== but)),
];

/** Whoever lives near knows every way there is. */
export const atHome = (w: World, e: Entity) =>
  !!e.agent?.want?.den && w.towns.has(e.agent.want.den) && flat(e.agent.home, e.body!.pos) < RULES.local;

/** All that someone knows of: the structures, which anyone can see from afar, and loose things where they last saw them. */
export function decksKnown(w: World, me: Entity, p: P2, r: number, but?: Entity): Deck[] {
  if (atHome(w, me)) return decksNear(w, p, r, but); // they have always known that one
  const seen = me.agent
    ? [...me.agent.seen.values()].filter(s => s.e !== but && !s.e.dead && flat(s.e.body?.pos ?? s, s) < 0.5)
    : [];
  return [...w.land.boxesOver(p, r).map(structure), ...lying(seen.filter(s => s.e.body).map(s => s.e))];
}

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

/** Where someone could stand at about that height, or on the ground if there is nothing there. Null if there is no room.
 *  high: where they are, from the feet to a little over their middle. */
export function stand(land: Land, p: P2, high?: number): number | null {
  const over = land.boxesOver(p, 1.2).map(structure),
    ground = land.y(p.x, p.z),
    room = (y: number) =>
      ![0, 0.4, -0.4].some(a =>
        [0, 0.4, -0.4].some(b =>
          over.some(d => {
            const top = d.top(p.x + a, p.z + b);
            return top !== null && top > y + 0.35 && d.low!(p.x + a, p.z + b)! < y + 1.6;
          }),
        ),
      );
  if (high !== undefined && high > ground + 1.5) {
    let best: number | null = null;
    for (const d of over) {
      const top = d.top(p.x, p.z);
      if (top !== null && top < high + 0.8 && top > high - 2.4 && (best === null || top > best)) best = top;
    }
    if (best !== null) return best > ground && room(best) && footAt(land, over, p.x, p.z, best) === best ? best : null;
    if (high > ground + 3) return null; // it was up there
  }
  return (land.plain || land.firm(p)) && room(ground) && (over.length > 0 || land.bare(p)) ? ground : null;
}

/** How high something would come to lie there, let go from that height: on a floor, or on the ground. */
export function floorAt(w: World, x: number, z: number, from: number) {
  const ground = w.land.y(x, z);
  if (from < ground + 1) return ground;
  return Math.max(ground, topAt(w.land.boxesOver({ x, z }, 0.3).map(structure), x, z, from) ?? ground);
}

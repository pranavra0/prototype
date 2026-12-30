// What somebody has in mind while they weigh things up, and how they come to want something.
import { RULES } from './rules';
import { Vector3 } from 'three';
import type { P2, Temper, What, Wish, Entity } from './parts';
import { type World, flat } from './world';
import { type Me, type Step, taken, shunned } from './planning';
import { campFor } from './orders';

/** What someone has in mind while they weigh things up. */
export interface Mull {
  w: World;
  me: Me;
  here: Vector3;
  temper: Temper;
  held: Entity | null; // what is in their hands, or the cart they pull
  all: Entity[]; // everything they know of
  fires: Entity[];
  wishes: Wish[];
}

/** Wanting something that takes a first step. Worth less the longer it takes, and nothing if someone else is on it. */
export function wish(
  m: Mull,
  key: string,
  value: number,
  step: Step | null,
  say: string,
  about: What | null = null,
  run = false,
) {
  if (!step || shunned(m.w, m.me, step.id, step.target)) return;
  const own =
    step.id === 'release' ||
    step.id === 'grab' ||
    step.id === 'untie' ||
    step.id === 'putdown' ||
    step.target === m.held;
  if (!own && taken(m.w, step.target, m.me)) return;
  m.wishes.push({
    key,
    id: step.id,
    target: step.target,
    point: step.point,
    say,
    run,
    about,
    score: value / (1 + step.cost / 14),
  });
}

export function goThere(
  m: Mull,
  key: string,
  score: number,
  point: P2,
  say: string,
  about: What | null = null,
  run = false,
  target: Entity | null = null,
) {
  m.wishes.push({ key, id: null, target, point, say, run, about, score });
}

export function hitOut(m: Mull, key: string, score: number, target: Entity, say: string) {
  m.wishes.push({ key, id: 'shove', target, point: null, score, say, run: true, about: target });
}

/** A place may be up on a floor. Of a thing, only where it is matters. */
export const floorOf = (p: P2) => (typeof p.on === 'number' ? p.on : undefined);

/** The point r metres from p, on the side of someone standing at `from`. */
export function beside(p: P2, from: P2, r: number): P2 {
  const d = flat(p, from) || 1;
  return { x: p.x + ((from.x - p.x) / d) * r, z: p.z + ((from.z - p.z) / d) * r, on: floorOf(p) };
}

export function awayFrom(p: P2, from: P2, far: number): P2 {
  const d = flat(p, from) || 1;
  return { x: from.x + ((from.x - p.x) / d) * far, z: from.z + ((from.z - p.z) / d) * far };
}

/** How far from a fire things are put down. Nobody wants fuel near it. */
export const pile = (e: Entity) => (e.stuff?.fuels ? RULES.fuelAway : RULES.pile);

/** What this is wanted for: wood that goes to a fire is for the fire, the rest for itself. */
export const use = (w: World, me: Me, t: Entity): What =>
  t.stuff?.kindling && !t.cart && w.camps.some(c => flat(c.p, campFor(w, me)) < 0.1) ? 'fire' : t;

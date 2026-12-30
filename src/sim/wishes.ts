// What somebody has in mind while they weigh things up, and how they come to want something.
import type { Vector3 } from 'three';
import type { Entity, P2, Temper, Wish } from './parts';
import { type First, type Me, shunned, taken } from './planning';
import { flat, type World } from './world';

/** What someone has in mind while they weigh things up. */
export interface Mull {
  w: World;
  me: Me;
  here: Vector3;
  temper: Temper;
  held: Entity | null; // what is in their hands
  wishes: Wish[];
}

/** Wanting something that takes a first step. Worth less the longer it takes, and nothing if someone else is on it. */
export function wish(m: Mull, key: string, value: number, step: First | null, run = false) {
  if (!step || shunned(m.w, m.me, step.id, step.target)) return;
  const own = ['release', 'grab', 'untie', 'putdown'].includes(step.id) || step.target === m.held;
  if (!own && taken(m.w, step.target, m.me)) return;
  m.wishes.push({ key, id: step.id, target: step.target, point: step.point, run, score: value / (1 + step.cost / 14) });
}

export function goThere(m: Mull, key: string, score: number, point: P2, run = false, target: Entity | null = null) {
  m.wishes.push({ key, id: null, target, point, run, score });
}

/** The point r metres from p, on the side of someone standing at `from`. */
export function beside(p: P2, from: P2, r: number): P2 {
  const d = flat(p, from) || 1;
  return { x: p.x + ((from.x - p.x) / d) * r, z: p.z + ((from.z - p.z) / d) * r };
}

// Where a scene is: a small piece of ground with one thing in the way, a side to begin on, and somewhere that is hard to get to.
// What there is to do about it is drawn separately, in scenes.ts, and neither knows of the other.
import { rnd } from '../math';
import { type Built, build, type PlanName } from './build';
import { type Box, type Lay, tree } from './land';
import { pick } from './make';
import type { Look, P2 } from './parts';

export interface Place {
  lay: Lay;
  start: P2;
  goal: P2 & { say: string }; // the hard place, and what to call it
  built: Built[];
}

/** The lie of the land. Heights only count every CELL metres: from one to the next is a slope, and a high one is a cliff. */
interface Stage {
  high?(x: number, z: number): number;
  sea?: number;
  run?: P2;
  goal: P2 & { say: string };
  plans?: [PlanName, P2, Look, boolean?, number?][]; // what, where, of what, a way up, turned how far
}
export type Draw = (half: number) => Stage;

const beyond = (half: number, say: string) => ({ x: rnd(-half * 0.4, half * 0.4), z: half - 4, say });
const FAR = 15; // metres down that nothing comes back from by itself

/** One thing in the way each. */
export const PUZZLES: Record<string, Draw> = {
  ledge: half => {
    const tall = rnd(2.6, 3.8);
    return { high: (_x, z) => (z >= 4 ? tall : 0), goal: beyond(half, 'the ledge') };
  },
  gap: half => {
    const wide = pick([0, 2]);
    return { high: (_x, z) => (z >= 0 && z <= wide ? -FAR : 0), goal: beyond(half, 'the far side') };
  },
  river: half => {
    const run = pick([-1, 1]) * rnd(1.8, 3);
    return {
      high: (_x, z) => (z >= -2 && z <= 4 ? -2.4 : 0),
      sea: -0.5,
      run: { x: run, z: 0 },
      goal: beyond(half, 'the far bank'),
    };
  },
  pit: () => {
    const p = { x: pick([-4, 0, 4]), z: 4 };
    return {
      high: (x, z) => (Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < 3 ? -3.2 : 0),
      goal: { ...p, say: 'the bottom of the pit' },
    };
  },
  mesa: () => {
    const p = { x: pick([-4, 0, 4]), z: 4 },
      tall = rnd(2.8, 4.2);
    return {
      high: (x, z) => (Math.max(Math.abs(x - p.x), Math.abs(z - p.z)) < 3 ? tall : 0),
      goal: { ...p, say: 'the top of the rock' },
    };
  },
  tower: () => {
    const p = { x: rnd(-4, 4), z: 4 };
    return { goal: { ...p, say: 'the top' }, plans: [[pick(['tower', 'tower', 'dolmen']), p, 'timber', false]] };
  },
  wall: half => ({
    goal: beyond(half, 'the other side'),
    plans: [
      ['wall', { x: -7.5, z: 1 }, 'timber'],
      ['wall', { x: 7.5, z: 1 }, 'timber'],
    ],
  }),
  locked: () => {
    const p = { x: rnd(-4, 4), z: 4 };
    return { goal: { ...p, say: 'the inside of the hut' }, plans: [['hut', p, 'stone', false, Math.PI]] };
  },
};

/** Level ground, with what is asked for on it. */
export const field =
  (...plans: NonNullable<Stage['plans']>): Draw =>
  half => ({ goal: { x: 0, z: half - 5, say: 'the far side' }, plans });

export function draw(stage: Draw, half: number): Place {
  const { high = () => 0, sea = -99, run = { x: 0, z: 0 }, goal, plans = [] } = stage(half),
    start = { x: 0, z: 4 - half },
    built = plans.map(([plan, p, look, up = false, yaw = 0]) => build(plan, p, 0, yaw, look, up)),
    top = built.find(b => b.top && !b.gate)?.top;
  // Nothing that stands there goes over the edge
  const boxes: Box[] = built.flatMap(b => (b.boxes = b.boxes.filter(b => Math.abs(b.x) < half)));
  for (const side of [-1, 1])
    if (rnd(0, 1) < 0.5) {
      const p = { x: side * (half - 1.5), z: 3 - half + rnd(0, 2) }; // something to tie a rope to
      boxes.push(...tree(p.x, high(p.x, p.z), p.z, rnd(3.4, 4.5)));
    }
  return {
    lay: { half, high, loose: () => 0, sea, run, boxes, stones: [] },
    start,
    goal: top ? { ...goal, on: top.on } : goal,
    built,
  };
}

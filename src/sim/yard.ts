// A yard to try everything in, all of it a short walk from where you start: ?scene=yard. Nothing in it is there by chance, and
// there is nowhere to get to. You look along z, with x to your left.
import { clamp, seeded, seedRng } from '../math';
import { party } from './journey';
import { Land } from './land';
import { thing } from './make';
import type { P2 } from './parts';
import { scatter } from './scatter';
import { World } from './world';

const TREES = [
  [0, -20], // above the cliff
  [18, 6], // on either side of the gap
  [25, -1],
  [-5, 18], // and of the river
  [-5, 34],
];
const LOGS = [7, 9, 14, 16, 4, 4]; // seeds that make them 1.8 m to 4.5 m long, shortest first
const ROWS = [
  { look: 'drum', many: 6, x: -9, z: 5 },
  { look: 'wheel', many: 6, x: -9, z: 8 },
  { look: 'rope', many: 8, x: -9, z: 11 },
  { look: 'brazier', many: 2, x: -9, z: -6 },
  { look: 'spear', many: 4, x: 3, z: -8 },
] as const;

/** Flat, with a river ahead, a gap to the left, scree to the right, and behind you a cliff between two slopes. */
class Yard extends Land {
  trees = TREES.map(([x, z]) => ({ x, z, y: this.shape(x, z), r: 0.22, h: 5 }));
  shape(x: number, z: number) {
    const long = x > 11 ? 14 : x < -11 ? 6 : 2, // metres the way up takes: gentle, steep, and the cliff
      up = clamp((-16 - z) / long, 0, 1) * 4,
      across = Math.abs((x - z) / 2 - 10), // the gap runs aslant, or on squares this big no log would reach over it
      far = Math.abs((x + z) / 2 - 12),
      wide = far < 4 ? 1 : 2, // so that you can walk out at its ends
      gap = clamp(wide - across, 0, 1) * clamp((8 - far) / 4, 0, 1) * 4,
      river = clamp((6 - Math.abs(z - 26)) / 4, 0, 1) * 3.2;
    return up - gap - river;
  }
  loose(x: number, z: number) {
    return Math.hypot(x + 18, z - 4) < 6 ? 1 : 0;
  }
  level(_: number, z: number) {
    return Math.abs(z - 26) < 7 ? -1 : -Infinity;
  }
  current(x: number, z: number): P2 {
    return { x: this.level(x, z) === -Infinity ? 0 : 1.2, z: 0 };
  }
}

export function yard(phys: World['phys'], R: World['R'], seed: number): World {
  seedRng(seed);
  const w = new World(phys, R),
    lay = (look: Parameters<typeof thing>[1], x: number, z: number) => {
      const { q, rb } = thing(w, look, { x, z }).body;
      rb.setRotation(q.identity(), true);
    };
  w.land = new Yard(seed, phys, R);
  w.light = -Infinity;
  party(w, { x: 0, z: 0 });
  LOGS.forEach((n, i) => seeded(n, () => lay('log', 9, i * 1.5)));
  for (const { look, many, x, z } of ROWS) for (let i = 0; i < many; i++) lay(look, x + i * 1.5, z);
  scatter(w, true);
  w.survey();
  return w;
}

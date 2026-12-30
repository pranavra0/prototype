// There is a light a long way off. The load has to get there, and then there is the next one. That is all there is to do.
import { seedRng } from '../math';
import { Land } from './land';
import { mate, person, thing } from './make';
import type { P2 } from './parts';
import { JOURNEY, LAND } from './rules';
import { scatter } from './scatter';
import { at, flat, World } from './world';

/** Where each of them stands. */
export function lightAt(land: Land, n: number): P2 {
  const x = n < 0 ? 0 : (land.hash(n, 0, 30) * 2 - 1) * JOURNEY.aside;
  return { x, z: (n + 1) * JOURNEY.leg * LAND.apart + land.bend(x) }; // half way between two bad places
}

/** Whether it has got there. */
export function journey(w: World) {
  const to = lightAt(w.land, w.light);
  if (flat(at(w.load), to) > JOURNEY.near || flat(at(w.me), to) > JOURNEY.near * 2) return;
  w.emit('reached', { light: w.light });
  w.noise(to, 60, null);
  w.light++;
}

/** You, those with you, and something heavy. */
export function party(w: World, from: P2) {
  const by = (x: number, z: number) => ({ x: from.x + x, z: from.z + z });
  w.me = person(w, 'you', by(0, -4));
  mate(w, w.me, by(-1.8, -3.4), 0.72, '#e3bd37');
  mate(w, w.me, by(1.6, -4.6), 1, '#2f9c95');
  mate(w, w.me, by(3, -3.2), 1.3, '#dd2a20');
  w.load = thing(w, 'load', by(0, 0.5));
}

export function setOut(phys: World['phys'], R: World['R'], seed: number): World {
  seedRng(seed);
  const w = new World(phys, R);
  w.land = new Land(seed, phys, R);
  party(w, lightAt(w.land, -1));
  scatter(w, true);
  w.survey();
  return w;
}

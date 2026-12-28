// What a noise is made by, so that it can be heard as well as noticed. The sim says what it was, sound.ts plays it.
import { Vector3 } from 'three';
import type { Entity, Ground, Made, Material } from './parts';
import { type World, loadOf } from './world';

/** What the ground sounds like there. */
const ground = (w: World, e: Entity): Ground => {
  const { pos } = e.body!;
  return w.land.plain ? 'floor' : w.land.surface(pos.x, pos.z).rough > 0.3 ? 'gravel' : 'dirt';
};

/** Something hit something: what it is made of, and the ground if that is what it hit. */
export function hit(w: World, e: Entity): Made {
  const b = e.body!,
    up = new Vector3(0, 1, 0).applyQuaternion(b.q.clone().invert()), // as it sees it
    low = Math.abs(up.x) * b.half.x + Math.abs(up.y) * b.half.y + Math.abs(up.z) * b.half.z,
    of: Material[] = [e.stuff?.sound ?? 'cloth'],
    floor = w.land.plain ? 'stone' : 'earth';
  if (floor !== of[0] && !b.sub && b.pos.y - low < w.land.y(b.pos.x, b.pos.z) + 0.25) of.push(floor);
  return { id: e.id, of, mass: b.mass };
}

/** A foot comes down. firm: on something, and not on the ground. A machine has feet of metal. */
export function tread(w: World, e: Entity, wet: boolean, firm: boolean): Made {
  const of: Made['of'] = [wet ? 'water' : firm ? 'floor' : ground(w, e)];
  if (e.stuff?.machine) of.push(e.stuff.sound);
  return { id: e.id, of, mass: e.body!.mass + loadOf(e) };
}

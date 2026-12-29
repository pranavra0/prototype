// The old machine. The fuel that gets into its mouth (see fuelling.ts) comes out again as little ones, and they go along with
// the first person they see.
import { Vector3 } from 'three';
import { rnd } from '../math';
import { join } from './bonds';
import { little } from './make';
import type { Entity } from './parts';
import { MAKER } from './rules';
import { at, flat, local, type World } from './world';

/** Where the hole in it is. */
export const mouth = (e: Entity) => local(e, 0, -e.body!.half.y * 0.5, MAKER.mouth);

export function making(w: World) {
  for (const e of w.with('maker')) {
    const m = e.maker;
    if (!m.due || w.t < m.next) continue;
    m.next = w.t + MAKER.every;
    m.due--;
    m.holds--;
    const a = rnd(-0.5, 0.5),
      out = local(e, Math.sin(a) * 0.4, 0, e.body!.half.z + 0.4),
      way = out.clone().sub(at(e)).setY(0).normalize(),
      it = little(w, out),
      b = it.body!;
    b.pos.y = Math.max(b.pos.y, out.y);
    w.put(it);
    b.rb.setLinvel({ x: way.x * 3.5, y: 4, z: way.z * 3.5 }, true);
    b.vel.copy(new Vector3(way.x * 3.5, 4, way.z * 3.5));
    b.out.copy(b.vel);
    it.walker!.yaw = Math.atan2(way.x, way.z);
    w.noise(out, 9, null, { id: e.id, of: ['metal'], mass: 12 });
    const who = [w.me, ...w.with('agent').filter(o => o.look === 'person' && !o.agent.boss)]
      .filter(o => !o.dead && flat(at(o), out) < MAKER.sees)
      .sort((x, y) => flat(at(x), out) - flat(at(y), out))[0];
    if (!who) continue;
    it.agent!.bond.set(who.id, 0.9);
    join(w, it, who);
  }
}

// Flames for whatever is burning, whatever it is. A fixed set of lights goes to the nearest fires.
import { cube } from './blocks';
import { burst, scene, THREE } from './engine';
import { damp } from './math';
import type { Entity } from './sim/parts';
import { at, type World } from './sim/world';

/** Always there: when the number of lights changes, everything on screen has to be prepared again. */
const lights = [0, 1].map(() => {
    const l = new THREE.PointLight('#ff9a3c', 0, 18, 1.6);
    scene.add(l);
    return l;
  }),
  skins = ['#ff7a2a', '#ffab3d', '#ffe08a'].map(color => new THREE.MeshBasicMaterial({ color }));

export class Flames {
  private sets = new Map<Entity, THREE.Mesh[]>();
  constructor(private stage: THREE.Group) {}
  draw(w: World, dt: number, where: (e: Entity) => THREE.Vector3) {
    const on = w.with('fire').filter(e => e.fire.on),
      me = at(w.me);
    for (const [e, set] of this.sets)
      if (e.dead || !e.fire!.on) {
        this.stage.remove(...set);
        this.sets.delete(e);
      }
    for (const e of on) {
      let set = this.sets.get(e);
      if (!set) {
        this.sets.set(e, (set = skins.map(m => new THREE.Mesh(cube, m))));
        this.stage.add(...set);
      }
      const line = e.rope?.line,
        p = line ? line[0].clone().lerp(line.at(-1)!, 0.5) : where(e),
        { half, vel } = e.body,
        long = new THREE.Vector3(half.x * 1.4, 0, 0).applyQuaternion(e.body.q);
      set.forEach((m, i) => {
        const wide = 0.42 - i * 0.12,
          high = (0.45 + i * 0.22) * (0.85 + Math.sin(w.t * (9 + i * 4) + i + e.id) * 0.2),
          k = half.x > 0.5 ? i - 1 : 0; // all along something long
        m.scale.set(wide, high, wide);
        m.position.set(
          p.x + (long.x * k) / 2 - vel.x * 0.04 * i,
          p.y + (long.y * k) / 2 + Math.min(0.3, half.y) + high / 2 - 0.05,
          p.z + (long.z * k) / 2 - vel.z * 0.04 * i,
        );
        m.rotation.y = w.t * (1 + i) * 0.7 + e.id;
      });
      if (Math.random() < dt * 3)
        burst({ x: p.x, y: p.y + 0.5, z: p.z }, 1, 2.4, Math.random() < 0.6 ? '#ffab3d' : '#4a4643');
    }
    on.sort((a, b) => at(a).distanceTo(me) - at(b).distanceTo(me));
    lights.forEach((l, i) => {
      if (!on[i]) return void (l.intensity = damp(l.intensity, 0, 8, dt));
      l.position.copy(where(on[i])).y += 1;
      l.intensity = 11 * (0.86 + Math.sin(w.t * 13 + i) * 0.08 + Math.sin(w.t * 31) * 0.06);
    });
  }
}

// Flames for whatever is burning, whatever it is. A fixed set of lights goes to the nearest fires.
import { cube } from './blocks';
import { burst, scene, THREE } from './engine';
import { clamp, damp } from './math';
import type { Entity } from './sim/parts';
import { at, type World } from './sim/world';

export class Flames {
  private sets = new Map<number, THREE.Mesh[]>();
  private lights = [0, 1, 2, 3].map(() => {
    const l = new THREE.PointLight('#ff9a3c', 0, 24, 1.6);
    scene.add(l);
    return l;
  });
  private skins = ['#ff7a2a', '#ffab3d', '#ffe08a'].map(color => new THREE.MeshBasicMaterial({ color }));
  draw(w: World, dt: number, where: (e: Entity) => THREE.Vector3) {
    const on = [...w.burning()],
      ids = new Set(on.map(e => e.id)),
      me = at(w.me);
    for (const [id, s] of this.sets)
      if (!ids.has(id)) {
        for (const m of s) scene.remove(m);
        this.sets.delete(id);
      }
    for (const e of on) {
      let set = this.sets.get(e.id);
      if (!set) {
        set = this.skins.map(m => {
          const c = new THREE.Mesh(cube, m);
          scene.add(c);
          return c;
        });
        this.sets.set(e.id, set);
      }
      const p = where(e),
        s = e.stuff,
        big = s.size * clamp(s.left / 12 + 0.35, 0.35, 1),
        top = e.body ? Math.min(0.6, e.body.half.y) * 0.4 : 0;
      set.forEach((m, i) => {
        const wide = (0.46 - i * 0.12) * big,
          high = (0.5 + i * 0.24) * big * (0.85 + Math.sin(w.t * (9 + i * 4) + i + e.id) * 0.2),
          v = e.body?.vel;
        m.scale.set(wide, high, wide);
        m.position.set(p.x - (v?.x ?? 0) * 0.04 * i, p.y + top + high / 2 - 0.05, p.z - (v?.z ?? 0) * 0.04 * i);
        m.rotation.y = w.t * (1 + i) * 0.7 + e.id;
      }); // flames trail behind what is moving
      if (Math.random() < dt * 3 * s.size)
        burst({ x: p.x, y: p.y + 0.5 * big, z: p.z }, 1, 2.6, Math.random() < 0.6 ? '#ffab3d' : '#4a4643');
    }
    const near = [...on, ...w.with('gear').filter(e => e.gear.on && e.gear.shines)].sort(
      (a, b) => at(a).distanceTo(me) - at(b).distanceTo(me),
    );
    this.lights.forEach((l, i) => {
      const e = near[i];
      if (!e) {
        l.intensity = damp(l.intensity, 0, 8, dt);
        return;
      }
      const p = where(e),
        lamp = !e.stuff!.burning;
      l.color.set(lamp ? '#eaf4ff' : '#ff9a3c');
      l.position.set(p.x, p.y + 1, p.z);
      if (lamp) {
        l.intensity = 34 / (1 + i * 0.35);
        return;
      }
      l.intensity =
        ((30 * Math.min(2.2, e.stuff!.size)) / (1 + i * 0.35)) *
        (0.86 + Math.sin(w.t * 13 + i) * 0.08 + Math.sin(w.t * 31) * 0.06);
    });
  }
}

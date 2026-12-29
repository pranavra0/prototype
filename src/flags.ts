// A small flag on your back for every camp you said you would do something for, in its colour. It drops off if nothing can come of it.
import { cube, INK } from './blocks';
import { paint } from './icons';
import { scene, THREE } from './engine';
import type { World } from './sim/world';

const APART = 0.13, // metres
  FALLS = 1.2; // seconds

function flag(color: string) {
  const g = new THREE.Group(),
    bit = (c: string, x: number, y: number, w: number, h: number) => {
      const m = new THREE.Mesh(cube, paint(c));
      m.position.set(0, y, x);
      m.scale.set(0.03, h, w);
      g.add(m);
    };
  bit(INK, 0, 0.3, 0.03, 0.62);
  bit(color, -0.13, 0.5, 0.24, 0.17);
  return g;
}

export class Flags {
  private up = new Map<string, THREE.Group>();
  private loose: { g: THREE.Group; age: number }[] = [];
  constructor(private w: World) {
    w.listeners.push((...[name, d]) => {
      const g = name === 'settled' && this.up.get(d.side);
      if (!g) return;
      this.up.delete(d.side);
      if (d.how !== 'broken') return void g.removeFromParent();
      scene.attach(g); // it is still where it was
      this.loose.push({ g, age: 0 });
    });
  }
  /** back: you, as you are drawn. */
  draw(dt: number, back: THREE.Object3D) {
    const { w } = this,
      { half } = w.me.body!;
    for (const [id, g] of this.up)
      if (!w.agreed.has(id)) {
        g.removeFromParent();
        this.up.delete(id);
      }
    for (const id of w.agreed) {
      const s = w.sides.get(id);
      if (s && !this.up.has(id)) this.up.set(id, flag(s.sign.color));
    }
    [...this.up.values()].forEach((g, i) => {
      if (g.parent !== back) back.add(g);
      g.position.set((i - (this.up.size - 1) / 2) * APART, 0.05, -half.z - 0.03);
      g.rotation.set(-0.18, 0, (i - (this.up.size - 1) / 2) * -0.16);
    });
    this.loose = this.loose.filter(o => {
      o.age += dt;
      o.g.position.y -= o.age * 2.4 * dt;
      o.g.rotateX(dt * 1.5);
      if (o.age > FALLS) scene.remove(o.g);
      return o.age <= FALLS;
    });
  }
}

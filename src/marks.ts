// A single mark over a head for a moment: noticed, stuck or waiting. Made of boxes and turned to the camera. Only for show.
import { INK, cube } from './blocks';
import { camera, scene, THREE } from './engine';
import type { Entity, P3 } from './sim/parts';

/** What each looks like, as squares of a grid, bottom row last. */
const SHAPES = {
  '!': ['#', '#', '#', ' ', '#'],
  '?': ['###', '  #', ' ##', '   ', ' # '],
  '…': ['# # #'],
};
export type Mark = keyof typeof SHAPES;

const SQUARE = 0.15, // metres
  LASTS = 1.1, // seconds
  AGAIN = 5, // before the same person gets another
  APART = 8; // metres between two of the same, so there is never a row of them

const white = new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  ink = new THREE.MeshBasicMaterial({ color: INK });

function build(what: Mark) {
  const g = new THREE.Group(),
    rows = SHAPES[what];
  rows.forEach((row, i) =>
    [...row].forEach((c, k) => {
      if (c !== '#') return;
      const x = (k - (row.length - 1) / 2) * SQUARE,
        y = (rows.length - 0.5 - i) * SQUARE;
      const box = (m: THREE.Material, size: number, z: number) => {
        const b = new THREE.Mesh(cube, m);
        b.position.set(x, y, z);
        b.scale.set(size, size, 0.04);
        g.add(b);
      };
      box(white, SQUARE, 0);
      box(ink, SQUARE + 0.09, -0.05); // an edge, to read it against anything
    }),
  );
  return g;
}

export class Marks {
  private up = new Map<number, { e: Entity; what: Mark; g: THREE.Group; age: number }>();
  show(e: Entity, what: Mark) {
    if (this.up.has(e.id)) return;
    for (const o of this.up.values())
      if (o.what === what && o.age < LASTS && o.e.body!.pos.distanceTo(e.body!.pos) < APART) return;
    const g = build(what);
    g.visible = false; // until it has a place
    scene.add(g);
    this.up.set(e.id, { e, what, g, age: 0 });
  }
  draw(dt: number, at: (e: Entity) => P3) {
    for (const [id, m] of this.up) {
      m.age += dt;
      if (m.age > AGAIN) this.up.delete(id);
      if (m.age > LASTS || m.e.dead) {
        scene.remove(m.g);
        continue;
      }
      const p = at(m.e);
      m.g.visible = true;
      m.g.position.set(p.x, p.y + m.e.body!.half.y + 0.35, p.z);
      m.g.quaternion.copy(camera.quaternion);
      m.g.scale.setScalar(Math.min(1, m.age / 0.07, (LASTS - m.age) / 0.1 + 0.01));
    }
  }
}

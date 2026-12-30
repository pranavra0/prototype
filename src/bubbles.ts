// Marks in a white bubble over somebody's head, for a moment: noticed, stuck, waiting. Only for show.
import { INK, cube } from './blocks';
import { camera, THREE } from './engine';
import type { Entity, P3 } from './sim/parts';
import { at } from './sim/world';

/** Marks as squares of a grid, bottom row last. */
const SHAPES = {
  '!': ['#', '#', '#', ' ', '#'],
  '?': ['###', '  #', ' ##', '   ', ' # '],
  '…': ['# # #'],
};
export type Glyph = keyof typeof SHAPES;

const LASTS = 1.1, // seconds
  AGAIN = 5, // before the same person gets another
  APART = 8, // metres between two of the same, so there is never a row of them
  CLOSE = 9, // metres from the camera beyond which a bubble no longer gets smaller
  SQUARE = 0.055, // of a mark
  ROOM = 0.1; // round it

const paints = new Map<string, THREE.MeshBasicMaterial>();
/** Plain colour, whatever the light. */
function paint(color: string) {
  let m = paints.get(color);
  if (!m) paints.set(color, (m = new THREE.MeshBasicMaterial({ color, fog: false })));
  return m;
}
function flat(to: THREE.Object3D, color: string, x: number, y: number, z: number, w: number, h: number, turn = 0) {
  const b = new THREE.Mesh(cube, paint(color));
  b.position.set(x, y, z);
  b.scale.set(w, h, 0.02);
  b.rotation.z = turn;
  to.add(b);
  return b;
}

/** A white box with a dark edge and a tail, and the mark in it. */
function bubble(what: Glyph) {
  const g = new THREE.Group(),
    rows = SHAPES[what],
    across = Math.max(...rows.map(r => r.length)),
    W = across * SQUARE + ROOM * 2,
    H = Math.max(rows.length * SQUARE, 0.26) + ROOM * 2,
    y = H / 2 + 0.14;
  flat(g, INK, 0, y - H / 2, -0.03, 0.2, 0.2, Math.PI / 4);
  flat(g, INK, 0, y, -0.02, W + 0.07, H + 0.07);
  flat(g, '#ffffff', 0, y - H / 2 + 0.035, 0, 0.18, 0.18, Math.PI / 4);
  flat(g, '#ffffff', 0, y, 0, W, H);
  rows.forEach((row, i) =>
    [...row].forEach((c, k) => {
      const s = SQUARE * 1.02;
      if (c === '#')
        flat(g, INK, (k - (across - 1) / 2) * SQUARE, y + ((rows.length - 1) / 2 - i) * SQUARE, 0.03, s, s);
    }),
  );
  return g;
}

export class Bubbles {
  private all = new Map<number, { g: THREE.Group; e: Entity; what: Glyph; age: number }>();
  constructor(private stage: THREE.Group) {}
  show(e: Entity, what: Glyph) {
    if (this.all.has(e.id)) return;
    for (const o of this.all.values())
      if (o.what === what && o.age < LASTS && at(o.e).distanceTo(at(e)) < APART) return;
    const g = bubble(what);
    this.stage.add(g);
    this.all.set(e.id, { g, e, what, age: 0 });
  }
  draw(dt: number, over: (e: Entity) => P3) {
    for (const [id, m] of this.all) {
      m.age += dt;
      if (m.age > AGAIN) this.all.delete(id);
      if (m.age > LASTS || m.e.dead) {
        this.stage.remove(m.g);
        continue;
      }
      const { x, y, z } = over(m.e);
      m.g.position.set(x, y + m.e.body.half.y + 0.3, z);
      m.g.quaternion.copy(camera.quaternion);
      m.g.scale.setScalar(
        Math.min(1, m.age / 0.07, (LASTS - m.age) / 0.1 + 0.01) *
          Math.max(1, m.g.position.distanceTo(camera.position) / CLOSE),
      );
    }
  }
}

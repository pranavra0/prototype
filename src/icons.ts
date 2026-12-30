// The small models and marks that go into a bubble, each about as big as the next.
import { INK, cube, part } from './blocks';
import { THREE } from './engine';
import { MODELS } from './models';
import type { Entity, Look, What } from './sim/parts';

/** Marks as squares of a grid, bottom row last. */
const SHAPES = {
  '!': ['#', '#', '#', ' ', '#'],
  '?': ['###', '  #', ' ##', '   ', ' # '],
  '…': ['# # #'],
};
export type Glyph = keyof typeof SHAPES;
export const isGlyph = (o: unknown): o is Glyph => typeof o === 'string' && o in SHAPES;

export interface Icon {
  g: THREE.Object3D; // around its own middle
  wide: number;
  high: number;
}
const paints = new Map<string, THREE.MeshBasicMaterial>();
/** Plain colour, whatever the light. */
function paint(color: string) {
  let m = paints.get(color);
  if (!m) paints.set(color, (m = new THREE.MeshBasicMaterial({ color, fog: false })));
  return m;
}
export function flat(
  to: THREE.Object3D,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  turn = 0,
) {
  const b = new THREE.Mesh(cube, paint(color));
  b.position.set(x, y, z);
  b.scale.set(w, h, 0.02);
  b.rotation.z = turn;
  to.add(b);
  return b;
}

/** size: of one square. */
export function glyph(what: Glyph, size: number): Icon {
  const g = new THREE.Group(),
    rows = SHAPES[what],
    across = Math.max(...rows.map(r => r.length));
  rows.forEach((row, i) =>
    [...row].forEach((c, k) => {
      if (c === '#')
        flat(g, INK, (k - (across - 1) / 2) * size, ((rows.length - 1) / 2 - i) * size, 0, size * 1.02, size * 1.02);
    }),
  );
  return { g, wide: across * size, high: rows.length * size };
}

const glows = new Map<string, THREE.MeshStandardMaterial>();
/** The same colour, but to be seen at night as well. */
function glow(m: THREE.MeshStandardMaterial) {
  const key = m.color.getHexString();
  let g = glows.get(key);
  if (!g)
    glows.set(
      key,
      (g = new THREE.MeshStandardMaterial({ color: m.color, emissive: m.color, roughness: 1, fog: false })),
    );
  g.emissiveIntensity = 0.55;
  return g;
}

function flames(g: THREE.Object3D, y: number, k: number) {
  part(g, '#ff7a2a', [0, y + 0.25 * k, 0], [0.5 * k, 0.5 * k, 0.5 * k]);
  part(g, '#ffe08a', [0, y + 0.55 * k, 0], [0.26 * k, 0.5 * k, 0.26 * k]);
}

export type Shape = What | Look;
/** Enough of a body to draw one that is nowhere near. */
const LIKE: Partial<Record<Look, [number, number, number, number]>> = {
  person: [0.28, 0.42, 0.23, 0.26],
  guard: [0.38, 0.62, 0.32, 0.26],
};
function standIn(look: Look): Entity {
  const [x, y, z, lift] = LIKE[look] ?? [0.3, 0.3, 0.3, 0];
  return { look, body: { half: new THREE.Vector3(x, y, z) }, walker: { lift } } as unknown as Entity;
}

/** A copy of it as it is now. */
function shape(what: Shape): THREE.Object3D {
  const g = new THREE.Group();
  if (what === 'fire') {
    part(g, '#8a6a48', [0, 0.1, 0], [1, 0.2, 0.22]);
    part(g, '#8a6a48', [0, 0.12, 0], [0.22, 0.2, 1]);
    flames(g, 0.2, 1);
  } else if (what === 'noise') g.add(MODELS.horn(standIn('horn')).root);
  else if (what === 'piece' || what === 'tree') {
    for (const x of [-0.5, 0.5]) part(g, '#8a6a48', [x, 0, 0], [0.2, 1.2, 0.2]);
    part(g, '#a37d54', [0, 0.7, 0], [1.6, 0.2, 0.6]);
  } else if (what === 'wet') part(g, '#5fa9d8', [0, 0, 0], [1, 0.12, 0.8]);
  else if (typeof what === 'string') g.add(MODELS[what](standIn(what)).root);
  else if (what.look === 'wet' || what.look === 'tree') part(g, '#5fa9d8', [0, 0, 0], [1, 0.12, 0.8]);
  else {
    const m = MODELS[what.look](what);
    if (what.rope) m.root.children.slice(3).forEach(c => (c.visible = false)); // only the coil
    if (what.van?.wheels) m.tick?.(what, 0, null!); // with the wheels it has
    g.add(m.root);
    m.root.position.set(0, 0, 0);
    if (what.stuff?.burning) flames(g, what.body?.half.y ?? 0.3, 0.8);
  }
  return g;
}

const FLAT = 0.3; // how deep they are, or they would stick out of the bubble

/** size: as wide as it is high, for something that is. */
export function model(what: Shape, size: number): Icon {
  const g = new THREE.Group(),
    it = shape(what),
    meshes: THREE.Mesh[] = [];
  it.traverseVisible(o => void (o instanceof THREE.Mesh && meshes.push(o)));
  const living = typeof what === 'string' ? what in LIKE : !!what.walker,
    turned = new THREE.Group();
  turned.add(it);
  turned.rotation.set(0.3, living ? 0.3 : 0.7, 0); // so that it is seen to be solid
  turned.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const m of meshes) {
    m.material = glow(m.material as THREE.MeshStandardMaterial);
    m.castShadow = m.receiveShadow = false;
    box.expandByObject(m);
  }
  const s = box.getSize(new THREE.Vector3()),
    k = Math.min(size / Math.sqrt(s.x * s.y), (size * 1.5) / Math.max(s.x, s.y)),
    middle = box.getCenter(new THREE.Vector3());
  turned.position.copy(middle).negate();
  g.add(turned);
  g.scale.set(k, k, k * FLAT);
  return { g, wide: s.x * k, high: s.y * k };
}

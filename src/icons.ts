// The small models and marks that go into a bubble, each about as big as the next.
import { INK, cube, part } from './blocks';
import { THREE } from './engine';
import { MODELS } from './models';
import { barsOf, THICK } from './signs';
import type { Entity, Look, What } from './sim/parts';
import type { Sign } from './sim/valley';

/** Marks as squares of a grid, bottom row last. */
const SHAPES = {
  '!': ['#', '#', '#', ' ', '#'],
  '?': ['###', '  #', ' ##', '   ', ' # '],
  '…': ['# # #'],
  '=': ['###', '   ', '###'],
  there: ['  #  ', '   # ', '#####', '   # ', '  #  '],
  here: ['  #  ', '  #  ', '# # #', ' ### ', '  #  '],
  moon: [' ## ', '##  ', '#   ', '##  ', ' ## '],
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
export function paint(color: string) {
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
export function glyph(what: Glyph, size: number, color = INK): Icon {
  const g = new THREE.Group(),
    rows = SHAPES[what],
    across = Math.max(...rows.map(r => r.length));
  rows.forEach((row, i) =>
    [...row].forEach((c, k) => {
      if (c === '#')
        flat(g, color, (k - (across - 1) / 2) * size, ((rows.length - 1) / 2 - i) * size, 0, size * 1.02, size * 1.02);
    }),
  );
  return { g, wide: across * size, high: rows.length * size };
}

/** What a camp has on its pole. */
export function sign({ shape, color }: Sign, size: number): Icon {
  const g = new THREE.Group();
  for (const [x, y, long, turn] of barsOf(shape)) {
    flat(g, INK, x * size, y * size, 0, (long + 0.14) * size, (THICK + 0.14) * size, turn);
    flat(g, color, x * size, y * size, 0.02, long * size, THICK * size, turn);
  }
  return { g, wide: size, high: size };
}

/** A spanner: to be mended. */
export function spanner(size: number): Icon {
  const g = new THREE.Group(),
    s = size;
  flat(g, INK, 0, -0.18 * s, 0, 0.2 * s, 0.75 * s);
  flat(g, INK, 0, 0.22 * s, 0, 0.56 * s, 0.2 * s);
  for (const x of [-0.19, 0.19]) flat(g, INK, x * s, 0.4 * s, 0, 0.18 * s, 0.26 * s);
  g.rotation.z = -Math.PI / 5;
  return { g, wide: 0.8 * s, high: s };
}

/** Struck out: gone, for good. */
export function cross(size: number): THREE.Object3D {
  const g = new THREE.Group();
  for (const s of [-1, 1]) flat(g, '#c8342b', 0, 0, 0, size * 1.3, size * 0.16, (s * Math.PI) / 4);
  return g;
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

export type Shape = What | Look | 'way';
/** Enough of a body to draw one that is nowhere near. */
const LIKE: Partial<Record<Look, [number, number, number, number]>> = {
  person: [0.28, 0.42, 0.23, 0.26],
  goblin: [0.2, 0.22, 0.18, 0.16],
  guard: [0.38, 0.62, 0.32, 0.26],
  brute: [0.85, 0.85, 0.7, 0.3],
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
  } else if (what === 'tree') {
    part(g, '#8a6a48', [0, 0.6, 0], [0.4, 1.2, 0.4]);
    part(g, '#7f9a72', [0, 2, 0], [1.7, 1.9, 1.7]);
  } else if (what === 'tower') {
    part(g, '#6f767e', [0, 1, 0], [0.8, 2, 0.8]);
    part(g, '#9aa1a9', [0.05, 2.6, 0], [0.55, 1.3, 0.55]);
  } else if (what === 'way') {
    // a bridge with nothing in the middle
    for (const s of [-1, 1]) {
      part(g, '#8d7a63', [s * 1.1, 0, 0], [1.3, 0.22, 0.9]);
      part(g, '#5c4d3e', [s * 1.4, -0.6, 0], [0.3, 1, 0.5]);
    }
    part(g, '#5fa9d8', [0, -1.05, 0], [3.6, 0.14, 0.9]);
  } else if (what === 'wet') part(g, '#5fa9d8', [0, 0, 0], [1, 0.12, 0.8]);
  else if (typeof what === 'string') g.add(MODELS[what](standIn(what)).root);
  else if (what.look === 'wet') part(g, '#5fa9d8', [0, 0, 0], [1, 0.12, 0.8]);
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

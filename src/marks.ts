// What shows over a head for a moment: noticed, stuck, waiting, or a small model of what they want. Only for show.
import { INK, cube, part } from './blocks';
import { camera, scene, THREE } from './engine';
import { MODELS } from './models';
import type { Entity, P3, What } from './sim/parts';
import { purpose } from './sim/showing';
import type { World } from './sim/world';

/** What each looks like, as squares of a grid, bottom row last. */
const SHAPES = {
  '!': ['#', '#', '#', ' ', '#'],
  '?': ['###', '  #', ' ##', '   ', ' # '],
  '…': ['# # #'],
};
type Sign = keyof typeof SHAPES;
export type Mark = Sign | What;

const SQUARE = 0.15, // metres
  LASTS = 1.1, // seconds
  AGAIN = 5, // before the same person gets another
  APART = 8, // metres between two of the same, so there is never a row of them
  SMALL = 0.45, // metres, for a model of something as wide as it is high
  LONGEST = 0.85,
  CLOSE = 9; // metres from the camera beyond which a mark no longer gets smaller

const white = new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  ink = new THREE.MeshBasicMaterial({ color: INK }),
  edge = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

const isSign = (what: Mark): what is Sign => typeof what === 'string' && what in SHAPES;

/** Two of these are the same mark. */
const nameOf = (what: Mark) => (typeof what === 'string' ? what : what.walker ? String(what.id) : what.look);

function sign(what: Sign) {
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

const glows = new Map<string, THREE.MeshStandardMaterial>();
/** The same colour, but to be seen at night as well. */
function glow(m: THREE.MeshStandardMaterial) {
  const key = m.color.getHexString();
  let g = glows.get(key);
  if (!g) glows.set(key, (g = new THREE.MeshStandardMaterial({ color: m.color, emissive: m.color, roughness: 1 })));
  g.emissiveIntensity = 0.55;
  return g;
}

function flames(g: THREE.Object3D, y: number, k: number) {
  part(g, '#ff7a2a', [0, y + 0.25 * k, 0], [0.5 * k, 0.5 * k, 0.5 * k]);
  part(g, '#ffe08a', [0, y + 0.55 * k, 0], [0.26 * k, 0.5 * k, 0.26 * k]);
}

/** A copy of it as it is now. */
function shape(what: What): THREE.Object3D {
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
  } else if (typeof what === 'string') g.add(MODELS[what]({} as Entity).root);
  else if (what.look === 'wet') part(g, '#5fa9d8', [0, 0, 0], [1, 0.12, 0.8]);
  else {
    const m = MODELS[what.look](what);
    if (what.rope) m.root.children.slice(3).forEach(c => (c.visible = false)); // only the coil
    g.add(m.root);
    if (what.stuff?.burning) flames(g, what.body?.half.y ?? 0.3, 0.8);
  }
  return g;
}

function model(what: What) {
  const g = new THREE.Group(),
    it = shape(what);
  const meshes: THREE.Mesh[] = [];
  it.traverseVisible(o => void (o instanceof THREE.Mesh && meshes.push(o)));
  const box = new THREE.Box3();
  it.updateMatrixWorld(true);
  for (const m of meshes) box.expandByObject(m);
  const size = box.getSize(new THREE.Vector3()),
    k = Math.min(SMALL / Math.cbrt(size.x * size.y * size.z), LONGEST / Math.max(size.x, size.y, size.z)),
    middle = box.getCenter(new THREE.Vector3());
  for (const m of meshes) {
    const flat = m.castShadow === false; // eyes, which need no edge
    m.material = glow(m.material as THREE.MeshStandardMaterial);
    m.castShadow = m.receiveShadow = false;
    if (flat) continue;
    const e = new THREE.Mesh(cube, edge),
      by = 0.05 / k;
    e.scale.set(1 + by / m.scale.x, 1 + by / m.scale.y, 1 + by / m.scale.z);
    m.add(e);
  }
  it.position.copy(middle).negate();
  const turned = new THREE.Group(),
    living = typeof what !== 'string' && what.walker;
  turned.add(it);
  turned.rotation.set(0.3, living ? 0.3 : 0.7, 0); // so that it is seen to be solid
  turned.scale.setScalar(k);
  turned.position.y = (size.y * k) / 2 + 0.08;
  g.add(turned);
  return g;
}

interface Shown {
  e: Entity;
  what: Mark;
  name: string;
  g: THREE.Group;
  age: number;
}
const make = (e: Entity, what: Mark): Shown => {
  const g = isSign(what) ? sign(what) : model(what);
  g.visible = false; // until it has a place
  scene.add(g);
  return { e, what, name: nameOf(what), g, age: 0 };
};

export class Marks {
  private up = new Map<number, Shown>();
  private asked = new Map<number, Shown>(); // for as long as you want to see them
  show(e: Entity, what: Mark) {
    const had = this.up.get(e.id),
      name = nameOf(what);
    if (had && (!isSign(what) || isSign(had.what))) return; // a sign is more pressing than a wish
    for (const o of this.up.values())
      if (o.name === name && o.age < LASTS && o.e.body!.pos.distanceTo(e.body!.pos) < APART) return;
    if (had) scene.remove(had.g);
    this.up.set(e.id, make(e, what));
  }
  /** asked: those whose errand is to be seen now. */
  draw(dt: number, at: (e: Entity) => P3, asked: Entity[], w: World) {
    const now = new Map(
      asked.flatMap(e => {
        const what = purpose(w, e);
        return what ? [[e.id, { e, what }] as const] : [];
      }),
    );
    for (const [id, m] of this.asked)
      if (!now.has(id) || nameOf(now.get(id)!.what) !== m.name) {
        scene.remove(m.g);
        this.asked.delete(id);
      }
    for (const [id, { e, what }] of now) if (!this.asked.has(id)) this.asked.set(id, make(e, what));
    for (const m of this.asked.values()) {
      m.age += dt;
      this.place(m, at, Math.min(1, m.age / 0.07));
    }
    for (const [id, m] of this.up) {
      m.age += dt;
      if (m.age > AGAIN) this.up.delete(id);
      if (m.age > LASTS || m.e.dead) {
        scene.remove(m.g);
        continue;
      }
      this.place(m, at, Math.min(1, m.age / 0.07, (LASTS - m.age) / 0.1 + 0.01));
      if (this.asked.has(id)) m.g.visible = false;
    }
  }
  private place({ e, g }: Shown, at: (e: Entity) => P3, k: number) {
    const p = at(e),
      far = Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
    g.visible = true;
    g.position.set(p.x, p.y + e.body!.half.y + 0.35, p.z);
    g.quaternion.copy(camera.quaternion);
    g.scale.setScalar(k * Math.max(1, far / CLOSE));
  }
}

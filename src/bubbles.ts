// What people have on their minds, in a white bubble over their heads: noticed, stuck, waiting, or a model of what they are after. Only for show.
import { INK } from './blocks';
import { camera, THREE } from './engine';
import { flat, glyph, type Glyph, type Icon, isGlyph, model } from './icons';
import type { Entity, Look, P3, What } from './sim/parts';
import { errand } from './sim/showing';
import { at, type World } from './sim/world';

export type Mark = Glyph | What | Look;

const LASTS = 1.1, // seconds
  AGAIN = 5, // before the same person gets another
  APART = 8, // metres between two of the same, so there is never a row of them
  CLOSE = 9, // metres from the camera beyond which a bubble no longer gets smaller
  BIG = 0.46, // metres: what it is about
  SQUARE = 0.055, // of a mark
  ROOM = 0.1, // round everything
  GAP = 0.09; // and between two things

/** A white box with a dark edge and a tail, and things in it from left to right. */
function bubble(row: Icon[]): THREE.Group {
  const g = new THREE.Group(),
    wide = row.reduce((n, i) => n + i.wide, (row.length - 1) * GAP),
    W = wide + ROOM * 2,
    H = Math.max(...row.map(i => i.high), 0.26) + ROOM * 2,
    y = H / 2 + 0.14;
  flat(g, INK, 0, y - H / 2, -0.03, 0.2, 0.2, Math.PI / 4);
  flat(g, INK, 0, y, -0.02, W + 0.07, H + 0.07);
  flat(g, '#ffffff', 0, y - H / 2 + 0.035, 0, 0.18, 0.18, Math.PI / 4);
  flat(g, '#ffffff', 0, y, 0, W, H);
  let x = -wide / 2;
  for (const i of row) {
    i.g.position.set(x + i.wide / 2, y, 0.16);
    x += i.wide + GAP;
    g.add(i.g);
  }
  return g;
}

const thing = (what: Mark) => bubble([isGlyph(what) ? glyph(what, SQUARE) : model(what, BIG)]);

interface Shown {
  g: THREE.Group;
  name: string; // two with the same name are the same
  p: P3; // where its tail ends
  age: number;
}
const nameOf = (what: Mark) => (typeof what === 'string' ? what : what.walker ? String(what.id) : what.look);
const PLACE = new THREE.Vector3();

export class Bubbles {
  private brief = new Map<number, Shown & { e: Entity; what: Mark }>(); // for a moment
  private long = new Map<string, Shown>(); // for as long as there is reason to

  constructor(
    private w: World,
    private stage: THREE.Group,
  ) {}
  show(e: Entity, what: Mark) {
    const had = this.brief.get(e.id),
      name = nameOf(what);
    if (had && (!isGlyph(what) || isGlyph(had.what))) return; // a mark is more pressing than a wish
    for (const o of this.brief.values())
      if (o.name === name && o.age < LASTS && at(o.e).distanceTo(at(e)) < APART) return;
    if (had) this.stage.remove(had.g);
    this.brief.set(e.id, { ...this.make(thing(what), name, at(e)), e, what });
  }
  private make(g: THREE.Group, name: string, p: P3): Shown {
    g.visible = false; // until it has a place
    this.stage.add(g);
    return { g, name, p, age: 0 };
  }

  /** one: whoever you look at. */
  draw(dt: number, over: (e: Entity) => P3, one: Entity | null) {
    const { w } = this,
      now = new Map<string, { name: string; p: P3; make: () => THREE.Group }>(),
      head = (e: Entity, above = 0.3) => {
        const p = over(e);
        return { x: p.x, y: p.y + e.body!.half.y + above, z: p.z };
      };
    for (const e of one ? [one] : []) {
      const what = e.agent && e !== w.me ? errand(e) : null;
      if (what) now.set('on' + e.id, { name: nameOf(what), p: head(e), make: () => thing(what) });
    }
    for (const [key, s] of this.long)
      if (now.get(key)?.name !== s.name) {
        this.stage.remove(s.g);
        this.long.delete(key);
      }
    for (const [key, { name, p, make }] of now) {
      let s = this.long.get(key);
      if (!s) this.long.set(key, (s = this.make(make(), name, p)));
      s.p = p;
      s.age += dt;
      this.place(s, Math.min(1, s.age / 0.07));
    }
    for (const [id, m] of this.brief) {
      m.age += dt;
      if (m.age > AGAIN) this.brief.delete(id);
      if (m.age > LASTS || m.e.dead) {
        this.stage.remove(m.g);
        continue;
      }
      m.p = head(m.e);
      this.place(m, Math.min(1, m.age / 0.07, (LASTS - m.age) / 0.1 + 0.01));
      if (this.long.has('on' + id)) m.g.visible = false;
    }
  }
  private place({ g, p }: Shown, k: number) {
    const far = PLACE.set(p.x, p.y, p.z).distanceTo(camera.position);
    g.visible = true;
    g.position.copy(PLACE);
    g.quaternion.copy(camera.quaternion);
    g.scale.setScalar(k * Math.max(1, far / CLOSE));
  }
}

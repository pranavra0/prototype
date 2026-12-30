// What people have on their minds, in a white bubble over their heads: noticed, stuck, waiting, a model of what they are after, or
// what they ask of you and what you get for it. Only for show.
import { INK } from './blocks';
import { camera, scene, THREE } from './engine';
import { cross, flat, glyph, type Glyph, type Icon, isGlyph, model, spanner } from './icons';
import { inSight } from './sight';
import { pleads } from './sim/missions';
import type { Entity, Look, Mission, P3, What } from './sim/parts';
import { ASKS } from './sim/rules';
import { purpose } from './sim/showing';
import { at, flat as apart, type World } from './sim/world';

export type Mark = Glyph | What | Look;

const LASTS = 1.1, // seconds
  AGAIN = 5, // before the same person gets another
  APART = 8, // metres between two of the same, so there is never a row of them
  CLOSE = 9, // metres from the camera beyond which a bubble no longer gets smaller
  BIG = 0.46, // metres: what it is about
  SMALL = 0.3, // and what you get
  SQUARE = 0.055, // of a mark
  ROOM = 0.1, // round everything
  GAP = 0.09, // and between two things
  NEARER = 0.4; // share of the way: what somebody asks is drawn that far off, so that no wall cuts it in half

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

/** What they want of you, and what for. */
function asked(w: World, { kind, look, id, prize }: Mission): THREE.Group {
  const it = model((id !== null && w.entities.get(id)) || look, BIG),
    row = [it];
  if (kind === 'rid') {
    const x = cross(BIG);
    x.position.z = 0.16;
    row[0] = { g: new THREE.Group().add(it.g, x), wide: Math.max(it.wide, BIG), high: Math.max(it.high, BIG) };
  } else row.push(kind === 'bring' ? glyph('here', SQUARE) : kind === 'take' ? glyph('there', SQUARE) : spanner(0.34));
  const e = prize !== null && w.entities.get(prize);
  if (e) row.push(glyph('=', SQUARE), model(e, SMALL));
  return bubble(row);
}

interface Shown {
  g: THREE.Group;
  name: string; // two with the same name are the same
  p: P3; // where its tail ends
  age: number;
  whole?: boolean; // nothing gets in front of it
}
const nameOf = (what: Mark) => (typeof what === 'string' ? what : what.walker ? String(what.id) : what.look);
const PLACE = new THREE.Vector3();

export class Bubbles {
  private brief = new Map<number, Shown & { e: Entity; what: Mark }>(); // for a moment
  private long = new Map<string, Shown>(); // for as long as there is reason to
  private clear = new Map<number, { t: number; is: boolean }>(); // what can be seen from here

  constructor(private w: World) {}
  show(e: Entity, what: Mark) {
    const had = this.brief.get(e.id),
      name = nameOf(what);
    if (had && (!isGlyph(what) || isGlyph(had.what))) return; // a mark is more pressing than a wish
    for (const o of this.brief.values())
      if (o.name === name && o.age < LASTS && at(o.e).distanceTo(at(e)) < APART) return;
    if (had) scene.remove(had.g);
    this.brief.set(e.id, { ...this.make(thing(what), name, at(e)), e, what });
  }
  private make(g: THREE.Group, name: string, p: P3): Shown {
    g.visible = false; // until it has a place
    scene.add(g);
    return { g, name, p, age: 0 };
  }

  /** one: whoever you look at. all: you are looking about, so everyone near. */
  draw(dt: number, over: (e: Entity) => P3, one: Entity | null, all: boolean) {
    const { w } = this,
      me = at(w.me),
      now = new Map<string, { name: string; p: P3; make: () => THREE.Group; whole?: boolean }>(),
      head = (e: Entity, above = 0.3) => {
        const p = over(e);
        return { x: p.x, y: p.y + e.body!.half.y + above, z: p.z };
      },
      busy = new Set<number>();
    for (const e of w.with('mission'))
      if (pleads(w, e) && apart(at(e), me) < (all ? 32 : ASKS.close)) {
        busy.add(e.id);
        const { mission } = e;
        if (this.sees(e.id, head(e)))
          now.set('ask' + e.id, {
            name: JSON.stringify(mission),
            p: head(e, 0.62),
            make: () => asked(w, mission),
            whole: true,
          });
      }
    for (const e of all ? w.near(me, 32) : one ? [one] : []) {
      const what = e.agent && e !== w.me && !busy.has(e.id) ? purpose(e) : null;
      if (what) now.set('on' + e.id, { name: nameOf(what), p: head(e), make: () => thing(what) });
    }
    for (const [key, s] of this.long)
      if (now.get(key)?.name !== s.name) {
        scene.remove(s.g);
        this.long.delete(key);
      }
    for (const [key, { name, p, make, whole }] of now) {
      let s = this.long.get(key);
      if (!s) this.long.set(key, (s = this.make(make(), name, p)));
      s.p = p;
      s.whole = whole;
      s.age += dt;
      this.place(s, Math.min(1, s.age / 0.07));
    }
    for (const [id, m] of this.brief) {
      m.age += dt;
      if (m.age > AGAIN) this.brief.delete(id);
      if (m.age > LASTS || m.e.dead) {
        scene.remove(m.g);
        continue;
      }
      m.p = head(m.e);
      this.place(m, Math.min(1, m.age / 0.07, (LASTS - m.age) / 0.1 + 0.01));
      if (busy.has(id) || this.long.has('on' + id)) m.g.visible = false;
    }
  }
  /** Looked at anew now and then: it is a long way to look. */
  private sees(key: number, p: P3) {
    let c = this.clear.get(key);
    if (!c || Math.abs(this.w.t - c.t) > 0.4)
      this.clear.set(key, (c = { t: this.w.t, is: inSight(this.w, at(this.w.me), p) }));
    return c.is;
  }
  private place({ g, p, whole }: Shown, k: number) {
    // The scene is moved and the camera is not, so both have to count from the same place
    const far = PLACE.set(p.x, p.y, p.z).add(scene.position).distanceTo(camera.position),
      by = whole ? NEARER : 1;
    g.visible = true;
    g.position.copy(PLACE.lerp(camera.position, 1 - by).sub(scene.position));
    g.quaternion.copy(camera.quaternion);
    g.scale.setScalar(k * by * Math.max(1, far / CLOSE));
  }
}

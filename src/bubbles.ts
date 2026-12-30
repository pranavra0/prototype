// What people have on their minds, in a white bubble over their heads: noticed, stuck, waiting, a model of what they are after, or
// what they ask of you and what you get for it. Only for show.
import { INK } from './blocks';
import { camera, scene, THREE } from './engine';
import { cross, flat, glyph, type Glyph, type Icon, isGlyph, model, type Shape, sign, spanner } from './icons';
import { inSight } from './sight';
import { about, moons } from './sim/answers';
import type { Ask } from './sim/asks';
import type { Entity, Look, P3, What } from './sim/parts';
import { pleads } from './sim/pleading';
import { exists, lookOf } from './sim/residents';
import { ASKS } from './sim/rules';
import { purpose } from './sim/showing';
import { type Side, someone } from './sim/sides';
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
  NEARER = 0.4, // share of the way: what somebody asks is drawn that far off, so that no wall cuts it in half
  HANGS = 5, // metres over a place
  FALLS = 1; // seconds, when it cracks

interface Bubble {
  g: THREE.Group;
  high: number;
}

/** A white box with a dark edge and a tail, and things in it from left to right. */
function bubble(row: Icon[], under: Icon[] = []): Bubble {
  const g = new THREE.Group(),
    wide = (l: Icon[], gap: number) => l.reduce((n, i) => n + i.wide, (l.length - 1) * gap),
    low = under.length ? under[0].high + 0.07 : 0,
    W = Math.max(wide(row, 0.09), wide(under, 0.06)) + ROOM * 2,
    H = Math.max(...row.map(i => i.high), 0.26) + low + ROOM * 2,
    y = H / 2 + 0.14;
  flat(g, INK, 0, y - H / 2, -0.03, 0.2, 0.2, Math.PI / 4);
  flat(g, INK, 0, y, -0.02, W + 0.07, H + 0.07);
  flat(g, '#ffffff', 0, y - H / 2 + 0.035, 0, 0.18, 0.18, Math.PI / 4);
  flat(g, '#ffffff', 0, y, 0, W, H);
  const lay = (l: Icon[], gap: number, y: number) => {
    let x = -wide(l, gap) / 2;
    for (const i of l) {
      i.g.position.set(x + i.wide / 2, y, 0.16);
      x += i.wide + gap;
      g.add(i.g);
    }
  };
  lay(row, 0.09, y + low / 2);
  lay(under, 0.06, y - H / 2 + ROOM + low / 2 - 0.035);
  return { g, high: y + H / 2 };
}

const thing = (what: Mark) => bubble([isGlyph(what) ? glyph(what, SQUARE) : model(what, BIG)]);

/** The look of something, however far off it is. Itself if it is here, with its colour. */
const seen = (w: World, id: number): Shape | null => w.entities.get(id) ?? lookOf(w, id);

/** What they ask, how many nights that takes, and what for. */
function asked(w: World, s: Side, a: Ask): Bubble {
  const small = (what: Glyph) => glyph(what, SQUARE),
    signOf = (id: string) => {
      const p = w.sides.get(id);
      return p ? [sign(p.sign, 0.34)] : [];
    },
    row: Icon[] = [];
  if (a.kind === 'rid') {
    const look = lookOf(w, a.who) ?? 'brute',
      it = model(seen(w, a.who) ?? look, BIG),
      gone = { g: new THREE.Group(), wide: Math.max(it.wide, BIG), high: Math.max(it.high, BIG) },
      x = cross(BIG);
    x.position.z = 0.16;
    gone.g.add(it.g, x);
    row.push(gone, ...signOf(someone(w, a.who)?.side ?? ''));
  } else if (a.kind === 'bring')
    row.push(model(a.id !== undefined ? (seen(w, a.id) ?? a.thing) : a.thing, BIG), small('here'));
  else if (a.kind === 'take') row.push(model(seen(w, a.who) ?? 'person', BIG), small('there'), ...signOf(a.to));
  else {
    const what = a.what === 'machine' ? (seen(w, a.id!) ?? 'hauler') : a.what;
    row.push(model(what, BIG), spanner(0.34));
  }
  const prize = a.prize && exists(w, a.prize) ? seen(w, a.prize) : null;
  if (prize) row.push(small('='), model(prize, SMALL));
  return bubble(
    row,
    Array.from({ length: moons(w, s, a) }, () => glyph('moon', 0.04, '#4a5a9a')),
  );
}

interface Shown {
  b: Bubble;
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
  private falling: Shown[] = [];
  private clear = new Map<string, { t: number; is: boolean }>(); // what can be seen from here

  constructor(private w: World) {
    w.listeners.push((...[name, d]) => {
      if (name !== 'settled') return;
      for (const key of ['ask', 'job'].map(k => k + d.side)) {
        const s = this.long.get(key);
        if (!s) continue;
        this.long.delete(key);
        if (d.how === 'broken') this.crack(s);
        else scene.remove(s.b.g);
      }
    });
  }
  show(e: Entity, what: Mark) {
    const had = this.brief.get(e.id),
      name = nameOf(what);
    if (had && (!isGlyph(what) || isGlyph(had.what))) return; // a mark is more pressing than a wish
    for (const o of this.brief.values())
      if (o.name === name && o.age < LASTS && at(o.e).distanceTo(at(e)) < APART) return;
    if (had) scene.remove(had.b.g);
    this.brief.set(e.id, { ...this.make(thing(what), name, at(e)), e, what });
  }
  private make(b: Bubble, name: string, p: P3): Shown {
    b.g.visible = false; // until it has a place
    scene.add(b.g);
    return { b, name, p, age: 0 };
  }
  private crack(s: Shown) {
    s.age = 0;
    [0.24, -0.2, 0.22].forEach((turn, i) =>
      flat(s.b.g, INK, (i % 2 ? 1 : -1) * 0.02, s.b.high * (0.32 + i * 0.24), 0.36, 0.04, s.b.high * 0.3, turn),
    );
    this.falling.push(s);
  }

  /** one: whoever you look at. all: you are looking about, so everyone near and every place you said you would see to. */
  draw(dt: number, over: (e: Entity) => P3, one: Entity | null, all: boolean) {
    const { w } = this,
      me = at(w.me),
      now = new Map<string, { name: string; p: P3; make: () => Bubble; whole?: boolean }>(),
      head = (e: Entity, above = 0.3) => {
        const p = over(e);
        return { x: p.x, y: p.y + e.body!.half.y + above, z: p.z };
      },
      busy = new Set<number>();
    for (const s of w.sides.values()) {
      const a = s.ask,
        e = a && w.entities.get(a.from),
        name = a ? `${JSON.stringify(a)} ${moons(w, s, a)}` : '';
      if (!a) continue;
      if (e && pleads(w, e) && apart(at(e), me) < (all ? 32 : ASKS.close)) {
        busy.add(e.id);
        if (this.sees('ask' + s.id, head(e)))
          now.set('ask' + s.id, { name, p: head(e, 0.62), make: () => asked(w, s, a), whole: true });
      }
      const to = all && w.agreed.has(s.id) ? about(w, s, a) : null;
      if (!to || (e && busy.has(e.id) && apart(at(e), to) < 12)) continue;
      const p = { x: to.x, y: w.land.y(to.x, to.z) + HANGS, z: to.z };
      if (this.sees('job' + s.id, p)) now.set('job' + s.id, { name, p, make: () => asked(w, s, a), whole: true });
    }
    for (const e of all ? w.near(me, 32) : one ? [one] : []) {
      const what = e.agent && e !== w.me && !busy.has(e.id) ? purpose(e) : null;
      if (what) now.set('on' + e.id, { name: nameOf(what), p: head(e), make: () => thing(what) });
    }
    for (const [key, s] of this.long)
      if (now.get(key)?.name !== s.name) {
        scene.remove(s.b.g);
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
        scene.remove(m.b.g);
        continue;
      }
      m.p = head(m.e);
      this.place(m, Math.min(1, m.age / 0.07, (LASTS - m.age) / 0.1 + 0.01));
      if (busy.has(id) || this.long.has('on' + id)) m.b.g.visible = false;
    }
    this.falling = this.falling.filter(s => {
      s.age += dt;
      const k = Math.max(0, s.age / FALLS - 0.3);
      this.place(s, 1);
      s.b.g.position.y -= k * k * 3;
      s.b.g.rotateZ(k * 0.9);
      if (s.age > FALLS) scene.remove(s.b.g);
      return s.age <= FALLS;
    });
  }
  /** Looked at anew now and then: it is a long way to look. */
  private sees(key: string, p: P3) {
    let c = this.clear.get(key);
    if (!c || Math.abs(this.w.t - c.t) > 0.4)
      this.clear.set(key, (c = { t: this.w.t, is: inSight(this.w, at(this.w.me), p) }));
    return c.is;
  }
  private place({ b, p, whole }: Shown, k: number) {
    // The scene is moved and the camera is not, so both have to count from the same place
    const far = PLACE.set(p.x, p.y, p.z).add(scene.position).distanceTo(camera.position),
      by = whole ? NEARER : 1;
    b.g.visible = true;
    b.g.position.copy(PLACE.lerp(camera.position, 1 - by).sub(scene.position));
    b.g.quaternion.copy(camera.quaternion);
    b.g.scale.setScalar(k * by * Math.max(1, far / CLOSE));
  }
}

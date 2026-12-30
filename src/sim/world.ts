// The world: everything in it, and the only ways to add, detach and remove things.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3, Quaternion } from 'three';
import type { P2, P3, Look, Entity, With, Events, EventArgs, Made } from './parts';
import { RULES } from './rules';
import { stuff } from './matter';
import type { Water } from './water';
import { CHUNK, type Land, regionOf } from './land';
import type { Nav } from './nav';
import type { Note } from './regions';
import type { Rec } from './records';
import type { Side } from './sides';
import type { Fact } from './news';
import type { Worn } from './worn';

/** Fires close together, seen from far away as one. */
export interface Camp {
  p: P2;
  size: number;
  seen: number; // metres it is noticed from
  by: Entity | null; // whose fire it is
}

const SQUARE = 6, // metres
  square = (x: number, z: number) => ((x & 0x3fff) << 14) | (z & 0x3fff); // far apart may share one: near() checks

/** Numbers from here on belong to what the seed made. The rest are handed out as things appear. */
const SEEDED = 2 ** 50;

export class World {
  t = 0;
  clock = 0.04; // share of the day gone. 0 is dawn
  days = 1;
  entities = new Map<number, Entity>();
  listeners: ((...event: EventArgs) => void)[] = [];
  land!: Land;
  nav: Nav | null = null;
  water!: Water;
  still = false; // nav: only where there are walls to plan round. still: the clock is stopped
  me!: Entity;
  van: Entity | null = null; // the one you last drove
  noises: { p: P2; r: number; by: Entity | null; t: number }[] = [];
  camps: Camp[] = [];
  din = { p: { x: 0, z: 0 }, t: -99 }; // the last really loud thing
  found = new Set<string>();
  shaken = new Map<string, number>();
  treeHeat = new Map<string, number>();
  burningTrees = new Set<string>();
  /** Where physics counts from. It works in small numbers and would lose its footing far out, so this moves along with you. */
  base: P2 = { x: 0, z: 0 };
  live = new Set<string>(); // regions that are real now
  notes = new Map<string, Note>(); // and what is written down about the others
  written = new Map<number, Rec>(); // everyone and everything in those notes, by id
  filed = new Set<number>(); // those of them that are not in something else
  dirty = new Set<number>(); // which of those came, went or changed since the last save
  dirtyWater = new Set<string>(); // and in which regions water did
  due = new Map<number, Rec[]>(); // whose plan ends in which second
  dueAt = 0; // and how far along that we are
  gone = new Set<number>(); // what the seed makes that has been changed or destroyed, by id
  fading: { rec: Rec; until: number }[] = [];
  sides = new Map<string, Side>(); // the camps, and how they get on
  agreed = new Set<string>(); // which of them you have said you would do something for
  fallen: { id: number; t: number }[] = []; // who has died lately, and when. What a side knows of it is up to the side
  facts = new Map<number, Fact>(); // what has happened where somebody could see it. See news.ts
  nextFact = 1;
  meets = new Map<string, { since: number; seen: number }>(); // who has stood together, and since when. See news.ts
  worn = new Map<string, Worn>(); // where people have walked, by region
  crossings: { id: number; x: number; z: number }[] = []; // what lies or hangs over water or a drop, for somebody put it there
  seeks: { who: Entity; way: Generator<void, P2[]>; then: (path: P2[]) => void }[] = []; // who is looking for a way somewhere
  warmth = 0;
  nextVisitor = 0;
  blackout = 0; // seconds until you wake up
  hearth: P2 = { x: 0, z: 0 }; // where that will be: the last fire you sat by
  sat = 0; // seconds you have been sitting by one
  calm = 0; // and in peace
  next = 1;
  private naming: ((look: Look) => number) | null = null;
  private lists = new Map<string, Entity[]>();
  private squares = new Map<number, Entity[]>();
  constructor(
    public phys: RAPIER.World,
    public R: typeof RAPIER,
  ) {}
  add(name: string, look: Look, parts: Partial<Entity>): Entity {
    const id = this.naming?.(look) ?? this.next++,
      e: Entity = { id, name, look, stuff: stuff(look), ...parts };
    if (this.entities.has(id) || this.written.has(id) || (this.naming && this.sowing && this.gone.has(id))) {
      this.spare.push(e);
      return e;
    }
    this.entities.set(e.id, e);
    this.changed();
    if (e.body) this.place(e);
    return e;
  }
  private sowing = false;
  private spare: Entity[] = []; // made by the seed, but it already exists or no longer does
  seeded(id: number) {
    return id >= SEEDED;
  }
  /** Make something that already has a number. */
  known(id: number, f: () => Entity) {
    this.naming = () => id;
    try {
      return f();
    } finally {
      this.naming = null;
    }
  }
  /** Where the numbers of what the seed puts in a region begin. */
  numbers(cx: number, cz: number, round = 0, first = 0) {
    return SEEDED + (round & 31) * 2 ** 47 + ((cx & 0xfffff) * 2 ** 20 + (cz & 0xfffff)) * 128 + first;
  }
  /** The other way round: which region something is from, and which one of what is there. */
  numbered(id: number) {
    const k = id - SEEDED,
      round = Math.floor(k / 2 ** 47),
      n = Math.floor((k - round * 2 ** 47) / 128),
      near = (c: number) => (c >= 2 ** 19 ? c - 2 ** 20 : c);
    return { cx: near(Math.floor(n / 2 ** 20)), cz: near(n % 2 ** 20), round, n: k % 128 };
  }
  /** Make what the seed puts in a region. Everything gets the same number every time. Gives back what is new.
   *  round: for those who come after others who lived there before. first: where their numbers begin, of 128. */
  sow(cx: number, cz: number, f: () => void, round = 0, first = 0) {
    const base = this.numbers(cx, cz, round, first);
    const made: Entity[] = [];
    let n = 0;
    this.sowing = true;
    this.naming = look => (look === 'wet' ? this.next++ : base + n++);
    try {
      f();
    } finally {
      this.naming = null;
      this.sowing = false;
    }
    for (let i = 0; i < n; i++) if (this.entities.has(base + i)) made.push(this.entities.get(base + i)!);
    for (const e of this.spare.splice(0)) {
      e.dead = true;
      if (e.body) this.phys.removeRigidBody(e.body.rb);
      const i = made.findIndex(o => o.id === e.id); // it was here before
      if (i >= 0) made.splice(i, 1);
    }
    return made;
  }
  /** Takes something out of whoever's hands or bed it is in. Where it goes next is up to the caller. */
  detach(item: Entity) {
    const holder = item.item?.in;
    if (!holder) return;
    if (holder.walker) holder.walker.load = holder.walker.load.filter(i => i !== item);
    if (holder.bed) holder.bed.items = holder.bed.items.map(i => (i === item ? null : i));
    item.item!.in = null;
  }
  /** The only way anything leaves the world. Nothing is left holding it, and it is left holding nothing. */
  remove(e: Entity) {
    if (e.dead) return;
    this.detach(e);
    for (const i of [...(e.walker?.load ?? []), ...(e.bed?.items ?? [])])
      if (i) {
        this.detach(i);
        i.body!.rb.setEnabled(true);
        this.put(i);
      }
    this.free(e);
    if (this.seeded(e.id)) this.gone.add(e.id);
    this.discard(e);
  }
  /** Nobody has hold of it, and it has hold of nothing. */
  private free(e: Entity) {
    for (const who of e.grips ?? []) who.walker!.towing = null;
    const t = e.walker?.towing;
    if (t) t.grips = t.grips!.filter(o => o !== e);
    e.grips = undefined;
  }
  /** No longer real, with everything it has. It is written down, or not worth it. */
  forget(e: Entity) {
    this.free(e);
    for (const i of [...(e.walker?.load ?? []), ...(e.bed?.items ?? [])]) if (i) this.forget(i);
    this.discard(e);
  }
  private discard(e: Entity) {
    e.dead = true;
    this.entities.delete(e.id);
    this.changed();
    if (e.body) this.phys.removeRigidBody(e.body.rb);
  }
  /** The same point as physics knows it. Everything told to physics goes through here, and what it says through read(). */
  inner(p: P3) {
    return { x: p.x - this.base.x, y: p.y, z: p.z - this.base.z };
  }
  ray(from: P3, dir: P3) {
    return new this.R.Ray(this.inner(from), dir);
  }
  /** Tells physics where something is. */
  put(e: Entity) {
    e.body!.rb.setTranslation(this.inner(e.body!.pos), true);
  }
  /** Counts from somewhere nearer, once you have gone far enough. Nothing moves, it only gets other numbers. */
  rebase(p: P2, far = 2000) {
    const { base } = this;
    if (Math.abs(p.x - base.x) < far && Math.abs(p.z - base.z) < far) return;
    const x = regionOf(p.x) * CHUNK,
      z = regionOf(p.z) * CHUNK,
      by = { x: base.x - x, z: base.z - z };
    this.phys.bodies.forEach(b => {
      const t = b.translation();
      b.setTranslation({ x: t.x + by.x, y: t.y, z: t.z + by.z }, false);
    });
    this.base.x = x;
    this.base.z = z;
  }
  /** Something came, went, or gained or lost a part: the lists below are out of date. */
  changed() {
    this.lists.clear();
  }
  private list(name: string, ok: (e: Entity) => boolean): readonly Entity[] {
    let l = this.lists.get(name);
    if (!l) this.lists.set(name, (l = [...this.entities.values()].filter(ok)));
    return l;
  }
  /** Everything with this part. */
  with<K extends keyof Entity>(k: K) {
    return this.list(k, e => e[k] !== undefined) as readonly With<K>[];
  }
  /** Everything on fire. */
  burning() {
    return this.list('burning!', e => !!e.stuff?.burning) as readonly With<'stuff'>[];
  }
  private place(e: Entity) {
    const { x, z } = e.body!.pos,
      key = square(Math.floor(x / SQUARE), Math.floor(z / SQUARE)),
      l = this.squares.get(key);
    if (l) l.push(e);
    else this.squares.set(key, [e]);
  }
  /** Note where everything is. Once a step. */
  survey() {
    this.squares.clear();
    for (const e of this.with('body')) this.place(e);
  }
  /** Everything with a body within r metres, oldest first. For small r: it is a lookup, not a search. */
  near(p: P2, r: number) {
    const out: Entity[] = [];
    this.anyNear(p, r, e => (out.push(e), false));
    return out.length > 1 ? out.sort((a, b) => a.id - b.id) : out;
  }
  /** Is there one like that within r metres? */
  anyNear(p: P2, r: number, ok: (e: Entity) => boolean) {
    const wide = r + 1, // things move a little between surveys
      x1 = Math.floor((p.x + wide) / SQUARE),
      z0 = Math.floor((p.z - wide) / SQUARE),
      z1 = Math.floor((p.z + wide) / SQUARE);
    for (let x = Math.floor((p.x - wide) / SQUARE); x <= x1; x++)
      for (let z = z0; z <= z1; z++) {
        const l = this.squares.get(square(x, z));
        if (!l) continue;
        for (const e of l) {
          const q = e.body!.pos,
            dx = q.x - p.x,
            dz = q.z - p.z;
          if (dx * dx + dz * dz < r * r && !e.dead && ok(e)) return true;
        }
      }
    return false;
  }
  emit<K extends keyof Events>(name: K, data: Events[K]) {
    for (const l of this.listeners) l(...([name, data] as EventArgs));
  }
  get night() {
    return this.clock > RULES.night && this.clock < RULES.dawn;
  }
  /** Anyone near enough to hear this may come and look. Sound carries further at night. */
  noise(p: P2, r: number, by: Entity | null, made?: Made) {
    if (r >= 40) this.din = { p: { x: p.x, z: p.z }, t: this.t };
    this.noises.push({ p: { x: p.x, z: p.z }, r: r * (this.night ? 1.35 : 1), by, t: this.t });
    if (made) this.sound(p, r, made);
  }
  /** The same for you alone: nobody looks up at it. */
  sound(p: P2, r: number, made: Made) {
    this.emit('sound', { ...made, p: { x: p.x, z: p.z }, r: r * (this.night ? 1.35 : 1) });
  }
}

const UP = new Vector3(0, 1, 0);

export const at = (e: Entity): Vector3 => (e.body ? e.body.pos : e.at!);

const firstSeat = (v: Entity) => v.bed!.slots.length - v.van!.seats;

/** The vehicle someone sits in. Seats are the last places in it. */
export const seat = (e: Entity | null | undefined): Entity | null => {
  const v = e?.item?.in;
  return v?.van && e!.item!.slot >= firstSeat(v) ? v : null;
};
export const riders = (v: Entity) => (v.van ? v.bed!.items.slice(firstSeat(v)) : []);
export const cargo = (v: Entity) => (v.van ? v.bed!.items.slice(0, firstSeat(v)) : v.bed!.items);
/** Whoever has the first seat drives. */
export const driver = (v: Entity | null | undefined) => (v?.van && riders(v)[0]) || null;

export const flat = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Where someone is, and on which floor. */
export const footing = (w: World, e: Entity): P2 => {
  const { pos, half } = e.body!,
    y = pos.y - half.y - (e.walker?.lift ?? 0);
  return { x: pos.x, z: pos.z, on: y > w.land.y(pos.x, pos.z) + 1 ? y : undefined };
};

/** It shows: they are slower, and lift less. */
export const weak = (e: Entity) => e.walker!.strength < e.walker!.whole * RULES.weak;

export const speed = (e: Entity) => (e.body ? Math.hypot(e.body.vel.x, e.body.vel.z) : 0);

export const yawQ = (yaw: number) => new Quaternion().setFromAxisAngle(UP, yaw);

/** The rotation that moves the top of something towards (x, z) by that many radians. */
export function leanQ(x: number, z: number) {
  const a = Math.hypot(x, z);
  return a < 1e-5 ? new Quaternion() : new Quaternion().setFromAxisAngle(new Vector3(z / a, 0, -x / a), a);
}

export const local = (e: Entity, x: number, y: number, z: number) =>
  new Vector3(x, y, z).applyQuaternion(e.walker?.state === 'up' ? e.walker.q : e.body!.q).add(e.body!.pos);

export const facing = (e: Entity): P2 => ({ x: Math.sin(e.walker!.yaw), z: Math.cos(e.walker!.yaw) });

/** 0 upright, PI/2 on its side. */
export const tilt = (e: Entity) => Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (e.body!.q.x ** 2 + e.body!.q.z ** 2))));

/** Whoever is up on someone's head, or in the back of something. */
export const carriedBy = (e: Entity) => (e.walker ? (e.item?.in ?? null) : null);

/** The same, but a seat is a place of one's own: from there they can drive, and get out. */
export const heldUp = (e: Entity) => (seat(e) ? null : carriedBy(e));

/** Kilos someone has to carry, their share of what they lift with others included. */
export const loadOf = (e: Entity) => e.walker!.load.reduce((n, i) => n + i.body!.mass, e.walker!.bears);

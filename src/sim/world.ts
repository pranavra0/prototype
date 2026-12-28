// The world: everything in it, and the only ways to add, detach and remove things.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3, Quaternion } from 'three';
import type { P2, Look, Entity, With, Events, EventArgs } from './parts';
import { RULES } from './rules';
import { stuff } from './matter';
import type { Water } from './water';
import type { Land } from './land';
import type { Nav } from './nav';

/** Fires close together, seen from far away as one. */
export interface Camp {
  p: P2;
  size: number;
  seen: number; // metres it is noticed from
  by: Entity | null; // whose fire it is
}

const SQUARE = 4, // metres
  square = (x: number, z: number) => (x & 0xffff) * 0x10000 + (z & 0xffff); // far apart may share one: near() checks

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
  spawned = new Set<string>();
  shaken = new Map<string, number>();
  treeHeat = new Map<string, number>();
  burningTrees = new Set<string>();
  warmth = 0;
  nextVisitor = 0;
  blackout = 0;
  private next = 1;
  private lists = new Map<string, Entity[]>();
  private squares = new Map<number, Entity[]>();
  constructor(
    public phys: RAPIER.World,
    public R: typeof RAPIER,
  ) {}
  add(name: string, look: Look, parts: Partial<Entity>): Entity {
    const e: Entity = { id: this.next++, name, look, stuff: stuff(look), ...parts };
    this.entities.set(e.id, e);
    this.changed();
    if (e.body) this.place(e);
    return e;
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
        i.asleep = e.asleep;
        i.body!.rb.setEnabled(!e.asleep);
        i.body!.rb.setTranslation(i.body!.pos, true);
      }
    if (e.walker?.towing?.cart) e.walker.towing.cart.by = null;
    if (e.cart?.by?.walker) e.cart.by.walker.towing = null;
    e.dead = true;
    this.entities.delete(e.id);
    this.changed();
    if (e.body) this.phys.removeRigidBody(e.body.rb);
  }
  /** Something came, went, or gained or lost a part: the lists below are out of date. */
  changed() {
    this.lists.clear();
  }
  private list(name: string, ok: (e: Entity) => boolean): readonly Entity[] {
    let l = this.lists.get(name);
    if (!l) this.lists.set(name, (l = [...this.entities.values()].filter(e => !e.asleep && ok(e))));
    return l;
  }
  /** Every awake entity with this part. */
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
    const out: Entity[] = [],
      wide = r + 2, // things move a little between surveys
      x1 = Math.floor((p.x + wide) / SQUARE),
      z1 = Math.floor((p.z + wide) / SQUARE);
    for (let x = Math.floor((p.x - wide) / SQUARE); x <= x1; x++)
      for (let z = Math.floor((p.z - wide) / SQUARE); z <= z1; z++)
        for (const e of this.squares.get(square(x, z)) ?? []) if (!e.dead && flat(e.body!.pos, p) < r) out.push(e);
    return out.sort((a, b) => a.id - b.id);
  }
  emit<K extends keyof Events>(name: K, data: Events[K]) {
    for (const l of this.listeners) l(...([name, data] as EventArgs));
  }
  get night() {
    return this.clock > RULES.night && this.clock < RULES.dawn;
  }
  /** Anyone near enough to hear this may come and look. Sound carries further at night. */
  noise(p: P2, r: number, by: Entity | null) {
    if (r >= 40) this.din = { p: { x: p.x, z: p.z }, t: this.t };
    this.noises.push({ p: { x: p.x, z: p.z }, r: r * (this.night ? 1.35 : 1), by, t: this.t });
  }
}

const UP = new Vector3(0, 1, 0);

export const at = (e: Entity): Vector3 => (e.inside ? e.inside.body!.pos : e.body ? e.body.pos : e.at!);

export const flat = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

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

export const loadOf = (e: Entity) => e.walker!.load.reduce((n, i) => n + i.body!.mass, 0);

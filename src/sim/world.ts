// The world: everything in it, and the only ways to add, detach and remove things.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3, Quaternion } from 'three';
import type { P2, P3, Look, Entity, With, Events, EventArgs, Made, Tie } from './parts';
import { RULES } from './rules';
import type { Land } from './land';

const SQUARE = 6, // metres
  square = (x: number, z: number) => ((x & 0x3fff) << 14) | (z & 0x3fff); // far apart may share one: near() checks

export class World {
  t = 0;
  entities = new Map<number, Entity>();
  listeners: ((...event: EventArgs) => void)[] = [];
  land!: Land;
  me!: Entity;
  load!: Entity; // what has to get there
  light = 0; // which one it has to get to. See journey.ts
  taken = new Set<string>(); // of what lay about when the land was made, all that is still somewhere. See scatter.ts
  noises: { p: P2; r: number; by: Entity | null; t: number }[] = [];
  seeks: { who: Entity; way: Generator<void, P2[]>; then: (path: P2[]) => void }[] = []; // who is looking for a way somewhere
  next = 1;
  private lists = new Map<string, Entity[]>();
  private squares = new Map<number, Entity[]>();
  constructor(
    public phys: RAPIER.World,
    public R: typeof RAPIER,
  ) {}
  add(name: string, look: Look, parts: Partial<Entity> & Pick<Entity, 'body'>): Entity {
    const e: Entity = { id: this.next++, name, look, ...parts };
    this.entities.set(e.id, e);
    this.changed();
    this.place(e);
    return e;
  }
  /** Takes something out of whoever's hands it is in. Where it goes next is up to the caller. */
  detach(item: Entity) {
    const holder = item.item?.in;
    if (!holder) return;
    holder.walker!.load = holder.walker!.load.filter(i => i !== item);
    item.item!.in = null;
  }
  /** The only way anything leaves the world. Nothing is left holding it, and it is left holding nothing. */
  remove(e: Entity) {
    if (e.dead) return;
    this.detach(e);
    for (const i of [...(e.walker?.load ?? [])]) {
      this.detach(i);
      i.body.rb.setEnabled(true);
      this.put(i);
    }
    for (const t of [...(e.ties ?? []), ...(e.rope?.holds ?? [])]) this.unlash(t);
    this.free(e);
    e.dead = true;
    if (e.seed) this.taken.delete(e.seed);
    this.entities.delete(e.id);
    this.changed();
    this.phys.removeRigidBody(e.body.rb);
  }
  /** The only way two things that were tied together come apart. */
  unlash(t: Tie) {
    for (const e of [t.a, t.b]) e.ties = e.ties!.filter(o => o !== t);
    t.rope.rope!.holds = t.rope.rope!.holds!.filter(o => o !== t);
    this.phys.removeImpulseJoint(t.joint, true);
    for (const { ties, walker: s } of [t.a, t.b]) if (s && !ties!.length) Object.assign(s, { state: 'down', t: 1.2 }); // and gets up by themselves
  }
  /** Nobody has hold of it, and it has hold of nothing. */
  private free(e: Entity) {
    for (const who of e.grips ?? []) who.walker!.towing = null;
    const t = e.walker?.towing;
    if (t) t.grips = t.grips!.filter(o => o !== e);
    e.grips = undefined;
  }
  ray(from: P3, dir: P3) {
    return new this.R.Ray(from, dir);
  }
  /** Tells physics where something is. */
  put(e: Entity) {
    e.body.rb.setTranslation(e.body.pos, true);
  }
  /** Something came, went, or gained or lost a part: the lists below are out of date. */
  changed() {
    this.lists.clear();
  }
  /** Everything with this part. */
  with<K extends keyof Entity>(k: K) {
    let l = this.lists.get(k);
    if (!l) this.lists.set(k, (l = [...this.entities.values()].filter(e => e[k] !== undefined)));
    return l as unknown as readonly With<K>[];
  }
  private place(e: Entity) {
    const { x, z } = e.body.pos,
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
          const q = e.body.pos,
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
  /** Anyone near enough to hear this looks up. */
  noise(p: P2, r: number, by: Entity | null, made?: Made) {
    this.noises.push({ p: { x: p.x, z: p.z }, r, by, t: this.t });
    if (made) this.sound(p, r, made);
  }
  /** The same for you alone: nobody looks up at it. */
  sound(p: P2, r: number, made: Made) {
    this.emit('sound', { ...made, p: { x: p.x, z: p.z }, r });
  }
}

const UP = new Vector3(0, 1, 0);

export const at = (e: Entity): Vector3 => e.body.pos;

export const flat = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);

/** Where someone is, and on which floor. */
export const footing = (w: World, e: Entity): P2 => {
  const { pos, half } = e.body,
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
  new Vector3(x, y, z).applyQuaternion(e.walker?.state === 'up' ? e.walker.q : e.body.q).add(e.body.pos);

export const facing = (e: Entity): P2 => ({ x: Math.sin(e.walker!.yaw), z: Math.cos(e.walker!.yaw) });

/** 0 upright, PI/2 on its side. */
export const tilt = (e: Entity) => Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (e.body.q.x ** 2 + e.body.q.z ** 2))));

/** Whoever has someone up on their head. */
export const heldUp = (e: Entity) => (e.walker ? (e.item?.in ?? null) : null);

/** Kilos someone has to carry, their share of what they lift with others included. */
export const loadOf = (e: Entity) => e.walker!.load.reduce((n, i) => n + i.body.mass, e.walker!.bears);

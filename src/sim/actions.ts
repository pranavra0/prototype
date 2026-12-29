// What can be done to what. An action names the capabilities it needs, never an object, and anyone may use it:
// the player and everybody else go through start() and are held to the same checks.
import { BURNT, COOKED } from './matter';
import { Vector3, Quaternion } from 'three';
import type { P2, ActionId, Acting, Entity } from './parts';
import { type World, at, flat, yawQ, leanQ, local, tilt, seat, cargo, carriedBy, driver, riders } from './world';
import { floorAt } from './decks';
import { light } from './fire';
import { canLift, inHands, take, drop, sit, stow, nearestHitch, grab, letGo } from './hands';
import { knot, loosen, peg, surface, tie } from './links';
import { trusts, warmTo } from './bonds';
import { grudge } from './grudges';
import { open } from './harm';
import { mouth } from './maker';
import { intake, stores } from './fuelling';
import { hanging, holdOf } from './climbing';
import { hub, hubNear } from './hubs';
import { KINDS, thing } from './make';
import { askOf } from './asks';
import { pleads } from './pleading';
import { agree } from './prizes';
import { ate } from './sides';
import { hit } from './sounds';
import { splash } from './water';

/** hands: 'room' for one more, 'full' when something must be held. tool: what the held thing must be able to do. ready: its present condition, and the action that would restore it. */
export interface Need {
  hands: 'room' | 'full' | 'any';
  tool?: (held: Entity) => boolean;
  ready?: (held: Entity) => boolean;
  restore?: ActionId;
}

export interface Action {
  label: string; // a word or two. What it is done to is marked on screen
  key: 'tap' | 'hold' | 'nod' | null; // how the player asks for it. A tap takes, or puts what you hold to something. Held: what else there is to do
  offers(target: Entity, w: World, who?: Entity): boolean; // does this target allow it at all, now?
  need: Need;
  fits?(target: Entity, held: Entity): boolean;
  fix?: ActionId; // fix: action on the same target that could make offers() true
  range: number;
  dur: number;
  hold?: boolean;
  freedom?: number; // seconds, whether it lasts as long as the key is held, and walking speed left meanwhile
  begin?(w: World, who: Entity, a: Acting): void;
  tick?(w: World, who: Entity, a: Acting, dt: number): boolean;
  done?(w: World, who: Entity, a: Acting): void;
  pose?(w: World, who: Entity, a: Acting, item: Entity): { at: Vector3; q: Quaternion };
}

export const space = (e: Entity) => (e.liquid ? e.liquid.capacity - e.liquid.amount : 0);

const lying = (e: Entity) => tilt(e) > 0.6,
  held = (t: Entity) => !!t.item?.in?.walker;

export const front = (who: Entity, d: number): P2 => ({
  x: who.body!.pos.x + Math.sin(who.walker!.yaw) * d,
  z: who.body!.pos.z + Math.cos(who.walker!.yaw) * d,
});

export const loose = (t: Entity) => !!t.item && !!t.body && !t.walker && !t.item.in;

/** Where someone holds a bucket that is not full to let water in: down on its side, and coming level as it fills. */
/** What there is under a point, on the floor they are on. */
const under = (w: World, who: Entity, p: P2) =>
  floorAt(w, p.x, p.z, who.body!.pos.y - who.body!.half.y - who.walker!.lift + 0.3);

export function dipped(w: World, e: Entity, i: Entity) {
  const s = e.walker!,
    l = i.liquid;
  if (!i.pail || !l || space(i) < 0.3) return null;
  const h = e.body!.half,
    p = [0.2, 0.45, 0.7] // the deepest they can reach
      .map(d => local(e, 0, 0, h.z + i.body!.half.z + d))
      .reduce((a, b) => (w.land.depth(b.x, b.z) > w.land.depth(a.x, a.z) + 0.05 ? b : a)),
    level = w.land.level(p.x, p.z),
    ground = w.land.y(p.x, p.z);
  if (level < ground + 0.1) return null;
  const turn = 1 - l.amount / l.capacity,
    rim = (Math.cos(turn) * i.pail.height) / 2 - Math.sin(turn) * i.pail.rim, // how high its low side is
    arms = e.body!.pos.y - h.y - s.lift - 0.6; // no lower than they can reach
  p.y = Math.max(level - 0.12 - rim, ground + 0.2, arms);
  return { at: p, q: yawQ(s.yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), turn)) };
}

export const ACTIONS: Record<ActionId, Action> = {
  pickup: {
    label: 'take',
    key: 'tap',
    range: 0.95,
    dur: 0,
    need: { hands: 'room' },
    offers: t => !!t.item && !!t.body && !seat(t) && !held(t) && !t.rope?.b && !hanging(t),
    done: (w, who, a) => {
      const from = a.target.item!.in;
      take(w, who, a.target);
      if (from && a.target.item!.owner && a.target.item!.owner !== who && !(a.target.goods && who.agent))
        w.emit('stolen', { item: a.target, by: who, from: a.target.item!.owner });
    },
  },
  putdown: {
    label: 'put down',
    key: null,
    range: 9,
    dur: 0,
    need: { hands: 'full' },
    offers: held,
    fits: (t, h) => t === h,
    done: (w, who, a) => {
      const p = a.point ?? front(who, 0.95),
        b = a.target.body!;
      b.q.copy(yawQ(who.walker!.yaw));
      drop(
        w,
        a.target,
        new Vector3(p.x, Math.max(under(w, who, p) + b.half.y + 0.05, who.body!.pos.y - who.body!.half.y - 0.2), p.z),
        new Vector3(),
      );
      b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    },
  },
  load: {
    label: 'load',
    key: 'tap',
    range: 1.15,
    dur: 0,
    need: { hands: 'full' },
    offers: t => !!t.bed && cargo(t).includes(null),
    fits: (_t, h) => !!h.item && !h.tool,
    done: (w, who, a) => {
      const i = who.walker!.load.at(-1)!;
      drop(w, i);
      stow(a.target, i);
      i.item!.owner = who;
      w.emit('pleased', { who });
    },
  },
  enter: {
    label: 'get in',
    key: 'tap',
    range: 1,
    dur: 0,
    need: { hands: 'any' },
    offers: t => riders(t).includes(null),
    done: (w, who, a) => {
      while (who.walker!.load.length) {
        const i = who.walker!.load.at(-1)!;
        drop(w, i);
        if (!i.tool) stow(a.target, i);
      }
      sit(a.target, who);
      if (who === w.me) w.van = a.target;
      w.noise(at(who), 14, who, { ...hit(w, a.target), mass: who.body!.mass });
    },
  },
  /** Hands on something too heavy to pick up. The more there are, the more of it comes off the ground. */
  grab: {
    label: 'grab',
    key: 'tap',
    range: 0.95,
    dur: 0,
    need: { hands: 'any' },
    offers: (t, _w, who) =>
      !!t.body &&
      !t.trunk &&
      !t.maker &&
      !seat(t) &&
      !t.item?.in &&
      (!!t.cart || (!!who && !canLift(who, t))) &&
      (!t.walker || t.walker.state === 'down') &&
      (t.grips?.length ?? 0) < (t.cart ? 2 : 12),
    done: (_w, who, a) => grab(who, a.target),
  },
  release: {
    label: 'let go',
    key: null,
    range: 9,
    dur: 0,
    need: { hands: 'full' },
    offers: t => !!t.grips?.length,
    fits: (t, h) => t === h,
    done: (_w, who) => letGo(who),
  },
  /** One end, then the other. */
  tie: {
    label: 'tie',
    key: 'tap',
    range: 1.1,
    dur: 0.4,
    need: { hands: 'full', tool: t => !!t.rope },
    offers: (t, _w, who) => !!t.body && !t.rope && !t.trunk && !seat(t) && !(t.item?.in && t.item.in === who),
    fits: (t, h) => h.rope!.a?.id !== t.id,
    done: (w, who, a) => {
      const { target: t } = a,
        i = who.walker!.load.at(-1)!;
      i.item!.last = who;
      tie(w, i, { id: t.id, p: surface(t, who.body!.pos) });
      w.emit('tied', { who, to: t });
      if (t.agent && !trusts(t, who)) grudge(w, t, who, 0.5, 'tying them up');
    },
  },
  peg: {
    label: 'tie to the ground',
    key: 'hold',
    range: 9,
    dur: 0.4,
    need: { hands: 'full' },
    offers: (t, w, who) => !!who && !!t.rope && t.item!.in === who && (knot(w, t, front(who, 0.7))?.d ?? 9) > 1.2,
    fits: (t, h) => t === h,
    done: (w, who, a) => {
      a.target.item!.last = who;
      tie(w, a.target, peg(w, front(who, 0.7), who.body!.pos.y));
      w.emit('tied', { who, to: null });
    },
  },
  /** The rest of it comes away in your hands. */
  untie: {
    label: 'untie',
    key: 'hold',
    range: 1.2,
    dur: 1,
    need: { hands: 'any' },
    offers: t => !!t.rope?.a && (!t.item!.in || !!t.item!.in.walker),
    done: (w, who, a) => {
      const k = knot(w, a.target, who.body!.pos),
        s = who.walker!;
      if (!k) return;
      loosen(w, a.target, k.which);
      if (!a.target.item!.in && !s.towing && s.load.length < s.carry) take(w, who, a.target);
    },
  },
  upright: {
    label: 'stand up',
    key: 'hold',
    range: 0.8,
    dur: 0,
    need: { hands: 'any' },
    offers: t => !!t.pail && loose(t) && lying(t),
    done: (w, _who, a) => {
      const b = a.target.body!;
      b.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      b.pos.y += 0.1;
      w.put(a.target);
      b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    },
  },
  topple: {
    label: 'tip over',
    key: null,
    range: 0.8,
    dur: 0,
    need: { hands: 'any' },
    offers: t => !!t.pail && loose(t) && !lying(t),
    done: (_w, who, a) => {
      const b = a.target.body!,
        d = flat(b.pos, who.body!.pos) || 1,
        x = (b.pos.x - who.body!.pos.x) / d,
        z = (b.pos.z - who.body!.pos.z) / d;
      a.target.item!.last = who;
      b.rb.setLinvel({ x: x * 1.2, y: 1.5, z: z * 1.2 }, true);
      b.rb.setAngvel({ x: z * 8, y: 0, z: -x * 8 }, true);
    },
  },
  absorb: {
    label: 'mop up',
    key: 'tap',
    range: 1.15,
    dur: 12,
    hold: true,
    freedom: 0.3,
    offers: t => !!t.wet && !t.dead,
    need: { hands: 'full', tool: t => !!t.tool && !!t.liquid, ready: t => space(t) > 0.12, restore: 'transfer' },
    begin: (_w, _who, a) => {
      a.point = { x: at(a.target).x, z: at(a.target).z };
    },
    // it only moves the mop about: see filling() in systems.ts
    tick: (w, who, a) => {
      const t = who.walker!.load.at(-1)!;
      if (space(t) < 0.01) return true;
      if (a.t < 0.5 || w.water.near(a.point!, t.tool!.radius * 0.7).length) return false;
      const next = w.water.near(who.body!.pos, 1.5).sort((p, q) => flat(p.at, a.point!) - flat(q.at, a.point!))[0];
      if (!next) return true;
      a.point = { x: next.at.x, z: next.at.z };
      a.target = next;
      return false; // carry on with whatever wet floor is in reach
    },
    pose: (w, who, a, i) => {
      const y = who.walker!.yaw,
        s = Math.sin(a.t * 8) * 0.24,
        p = a.point!;
      return {
        at: new Vector3(p.x + Math.cos(y) * s, under(w, who, p) + i.body!.half.y + 0.05, p.z - Math.sin(y) * s),
        q: leanQ(-Math.sin(y) * 0.3 + Math.cos(y) * s * 0.5, -Math.cos(y) * 0.3 - Math.sin(y) * s * 0.5).multiply(
          yawQ(y),
        ),
      };
    },
  },
  transfer: {
    label: 'wring out',
    key: 'tap',
    range: 0.9,
    dur: 4,
    hold: true,
    fix: 'upright',
    offers: t => !!t.pail && !!t.liquid && loose(t) && !lying(t) && space(t) > 0.1,
    need: { hands: 'full', tool: t => !!t.tool && !!t.liquid && t.liquid.amount > 0.02 },
    fits: (t, h) => t !== h,
    tick: (_w, who, a, dt) => {
      const from = who.walker!.load.at(-1)!.liquid!,
        to = a.target.liquid!,
        n = Math.min(from.amount, to.capacity * 0.97 - to.amount, 2 * dt);
      if (a.t > 0.3 && n > 0) {
        from.amount -= n;
        to.amount += n;
      }
      return a.t > 0.8 && (from.amount < 0.01 || n <= 0);
    },
    pose: (_w, _who, a, i) => {
      const p = a.target.body!;
      return {
        at: new Vector3(p.pos.x, p.pos.y + p.half.y + i.body!.half.y + 0.12, p.pos.z),
        q: yawQ(Math.sin(a.t * 9) * 0.9),
      };
    },
  },
  scoop: {
    label: 'fill',
    key: 'tap',
    range: 1.2,
    dur: 1,
    hold: true,
    freedom: 0.2,
    need: { hands: 'full', tool: t => !!t.pail && space(t) > 0.3 },
    offers: (t, w, who) =>
      t.wet
        ? w.water.near(at(t), 0.9).reduce((n, c) => n + c.wet.amount, 0) > 0.5
        : !!t.pail && !!who && t.item!.in === who && !!dipped(w, who, t), // at a river, simply dip it in
    begin: (_w, who, a) => {
      a.point = a.target.pail ? front(who, 0.6) : { x: at(a.target).x, z: at(a.target).z };
    },
    tick: (w, who, a, dt) => {
      const t = who.walker!.load.at(-1)!;
      if (a.target.pail) return a.t > 2.5 || !dipped(w, who, t); // the river does the rest
      t.liquid!.amount += w.water.take(a.point!, 1.1, Math.min(space(t), 7 * dt)); // a puddle is too thin to dip into: by hand
      return space(t) < 0.05;
    },
    pose: (w, who, a, i) =>
      (a.target.pail && dipped(w, who, i)) || {
        at: new Vector3(a.point!.x, under(w, who, a.point!) + i.body!.half.y, a.point!.z),
        q: yawQ(who.walker!.yaw),
      },
  },
  /** Throws what is in the bucket at something, or just out in front. */
  douse: {
    label: 'throw water',
    key: 'tap',
    range: 2.3,
    dur: 0.35,
    freedom: 0.5,
    need: { hands: 'full', tool: t => !!t.pail && !!t.liquid, ready: t => t.liquid!.amount > 0.6, restore: 'scoop' },
    offers: t => !!t.stuff || !!t.tree,
    done: (w, who, a) => {
      const i = who.walker!.load.at(-1);
      if (!i?.liquid) return;
      const n = Math.min(i.liquid.amount, 3.5),
        p = a.target === i ? front(who, 1.6) : at(a.target),
        d = flat(p, who.body!.pos) || 1;
      i.liquid.amount -= n;
      w.emit('swung', { who });
      for (const k of [0.6, 0.85, 1, 1.12]) {
        const x = who.body!.pos.x + (p.x - who.body!.pos.x) * k,
          z = who.body!.pos.z + (p.z - who.body!.pos.z) * k;
        splash(w, new Vector3(x, under(w, who, { x, z }) + 0.4, z), n / 4, who, k > 0.8 ? 0.8 : 0.2);
      }
      void d;
    },
  },
  light: {
    label: 'light',
    key: 'hold',
    range: 9,
    dur: 0.25,
    need: { hands: 'full' },
    offers: t => !!t.stuff?.kindling && held(t) && !t.stuff!.burning && t.stuff!.wet < 0.2,
    fits: (t, h) => t === h,
    done: (w, who, a) => {
      const p = a.point ?? front(who, 1.15);
      drop(w, a.target, new Vector3(p.x, under(w, who, p) + 0.25, p.z), new Vector3());
      a.target.item!.last = who;
      light(w, a.target);
      w.emit('pleased', { who });
    },
  },
  eat: {
    label: 'eat',
    key: 'hold',
    range: 9,
    dur: 0.3,
    need: { hands: 'full' },
    offers: t => !!t.stuff?.edible && held(t),
    fits: (t, h) => t === h,
    done: (w, who, a) => eaten(w, who, a.target),
  },
  give: {
    label: 'give',
    key: 'tap',
    range: 1.3,
    dur: 0.2,
    need: { hands: 'full' },
    offers: (t, _w, who) => t !== who && !!t.agent && t.walker!.state === 'up' && !carriedBy(t),
    fits: (t, h) =>
      !!h.item && !h.walker && (!!h.stuff?.edible || (canLift(t, h) && t.walker!.load.length < t.walker!.carry)),
    done: (w, who, a) => {
      const i = inHands(who)!,
        { target: t } = a,
        liked = t.agent!.likes === i.item!.kind;
      if (i.stuff?.edible) {
        const good = i.stuff.done > BURNT ? 0.1 : i.stuff.done > COOKED ? 0.7 : 0.5;
        eaten(w, t, i);
        warmTo(w, t, who, good + (liked ? 0.2 : 0));
        return;
      }
      take(w, t, i);
      i.item!.owner = t;
      warmTo(w, t, who, liked ? 0.5 : 0.15);
      w.emit('pleased', { who: t });
    },
  },
  refuel: {
    label: 'refuel',
    key: 'tap',
    range: 1.5,
    dur: 0,
    need: { hands: 'full', tool: t => !!t.kilos },
    fits: (t, h) => t !== h,
    offers: t => (!!t.van && t.van.fuel < 0.99) || stores(t),
    done: (w, who, a) => {
      const i = who.walker!.load.at(-1)!,
        p = intake(a.target);
      i.body!.q.copy(a.target.body!.q);
      drop(w, i, p.setY(Math.max(p.y, under(w, who, p) + i.body!.half.y + 0.02)), new Vector3());
      i.body!.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
      w.emit('pleased', { who });
    },
  },
  /** Both only get it there. What comes of it is up to the machine: see fuelling.ts. */
  stoke: {
    label: 'put in',
    key: 'tap',
    range: 1.4,
    dur: 0,
    need: { hands: 'full', tool: t => !!t.kilos },
    offers: t => !!t.maker?.holds,
    done: (w, who, a) => {
      const p = mouth(a.target);
      drop(w, who.walker!.load.at(-1)!, p, new Vector3());
    },
  },
  switch: {
    label: 'switch',
    key: 'hold',
    range: 1.3,
    dur: 0.1,
    need: { hands: 'any' },
    offers: (t, _w, who) =>
      !!t.gear && (!t.item!.in || t.item!.in === who || !t.item!.in.walker) && (!t.rope || !!t.rope.b),
    done: (w, who, a) => {
      a.target.gear!.on = !a.target.gear!.on;
      a.target.touched = true;
      a.target.item!.last = who;
      w.noise(at(a.target), 5, who, { ...hit(w, a.target), mass: 4 });
      w.emit('switched', { who, item: a.target });
    },
  },
  /** Takes hold of it. From there on it is up to their arms: see climbing.ts. */
  climb: {
    label: 'climb',
    key: 'tap',
    range: 1.1,
    dur: 0,
    need: { hands: 'any' },
    offers: (t, _w, who) => !!hanging(t) && who?.walker!.climb === undefined && !who?.stuff?.machine,
    done: (_w, who, a) => {
      who.walker!.climb = a.target.id;
    },
  },
  /** Only holds it there. Whether it goes on is up to the hub: see hubs.ts. */
  mount: {
    label: 'put it on',
    key: 'tap',
    range: 1.3,
    dur: 0.3,
    need: { hands: 'full', tool: t => !!t.tyre },
    offers: t => !!t.van?.wheels?.some(o => o.off),
    done: (w, who, a) => {
      const i = who.walker!.load.at(-1)!,
        n = hubNear(a.target, who.body!.pos, true)!.i;
      i.body!.q.copy(a.target.body!.q);
      drop(w, i, hub(a.target, n, 0.3), new Vector3());
      i.body!.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    },
  },
  dismount: {
    label: 'take the wheel off',
    key: 'hold',
    range: 1.3,
    dur: 1.5,
    need: { hands: 'any' },
    offers: t => !!t.van?.wheels?.some(o => !o.off) && !driver(t) && Math.hypot(t.body!.vel.x, t.body!.vel.z) < 0.5,
    done: (w, who, a) => {
      const { target: v } = a,
        { i } = hubNear(v, who.body!.pos, false)!,
        p = hub(v, i, 0.45);
      v.van!.wheels![i].off = v.touched = true;
      const e = thing(w, 'wheel', p, p.y - KINDS.wheel.half[1]);
      e.body.q.copy(v.body!.q);
      e.body.rb.setRotation(e.body.q, true);
      e.touched = true;
      e.item.last = who;
      if (canLift(who, e) && !inHands(who)) take(w, who, e);
      w.noise(p, 12, who, hit(w, e));
    },
  },
  /** They ask, you nod. Again: you will not after all. It moves nothing: whether it is done is up to the world, see asks.ts. */
  agree: {
    label: 'agree',
    key: 'nod',
    range: 2.6,
    dur: 0,
    need: { hands: 'any' },
    offers: (t, w, who) => who === w.me && pleads(w, t),
    done: (w, _who, a) => agree(w, a.target, askOf(w, a.target)!.side),
  },
  open: {
    label: 'open',
    key: 'hold',
    range: 9,
    dur: 0,
    need: { hands: 'full' },
    offers: (t, w) => !!t.stuff?.holds && held(t) && !w.nav,
    fits: (t, h) => t === h,
    done: (w, who, a) => {
      drop(w, a.target, local(who, 0, 0, 0.9), new Vector3());
      open(w, a.target, who);
    },
  },
};

function eaten(w: World, who: Entity, food: Entity) {
  const d = food.stuff!.done,
    s = who.walker!;
  s.strength = Math.min(s.whole, s.strength + (d > BURNT ? 0.05 : d > COOKED ? 0.6 : 0.25));
  drop(w, food);
  w.remove(food);
  ate(w, who);
  w.emit('pleased', { who });
}

/** Beside the seat of the driver. */
export const doors = (v: Entity) => {
  const n = v.bed!.slots.length - v.van!.seats;
  return [-1, 1].map(s => local(v, s * (v.body!.half.x + 0.25), 0, v.bed!.slots[n][2] + 0.2));
};

/** Metres between the actor and the near edge of the target, for this action. */
export function reachOf(w: World, who: Entity, id: ActionId, t: Entity) {
  const me = who.body!.pos;
  if (id === 'untie') return knot(w, t, me)?.d ?? 99;
  if (id === 'grab' && t.cart) {
    const h = nearestHitch(who, t);
    return flat(me, local(t, h.x, h.y, h.z));
  }
  if (id === 'enter') return Math.min(...doors(t).map(p => flat(me, p)));
  if (t.van && id === 'refuel') return flat(me, intake(t));
  if (id === 'climb') return holdOf(t, who);
  if (id === 'mount' || id === 'dismount') return hubNear(t, me, id === 'mount')?.d ?? 99;
  if (id === 'pickup' && t.item?.in?.van) return reachOf(w, who, 'load', t.item.in); // out of the back
  if (t.van && id === 'load') {
    const { x, z } = t.body!.half;
    return Math.min(
      flat(me, local(t, 0, 0, -z - 0.5)),
      ...[-1, 1].map(s => flat(me, local(t, s * (x + 0.25), 0, -z * 0.52))),
    );
  }
  const h = t.body?.half;
  if (!h) return flat(me, at(t));
  if (h.x < 0.5 && h.z < 0.5) return flat(me, at(t)) - Math.min(h.x, h.z);
  const p = me.clone().sub(t.body!.pos).applyQuaternion(t.body!.q.clone().invert());
  return Math.hypot(Math.max(0, Math.abs(p.x) - h.x), Math.max(0, Math.abs(p.z) - h.z));
}

/** Why this cannot be done right now, or null if it can. */
export function blocked(w: World, who: Entity, id: ActionId, t: Entity): string | null {
  const a = ACTIONS[id],
    s = who.walker!,
    h = s.load.at(-1) ?? (id === 'release' ? s.towing : null);
  if (who.item?.in || s.state !== 'up') return 'not on their feet';
  if (t.dead || !a.offers(t, w, who)) return 'not possible now';
  if (a.need.hands === 'room' && (s.load.length >= s.carry || s.towing)) return 'hands are full';
  if (a.need.hands === 'full' && !h) return 'nothing in hand';
  if (id === 'pickup' && !canLift(who, t)) return 'too heavy';
  if (id === 'enter' && (who.body!.half.x > 0.6 || s.towing))
    return who.body!.half.x > 0.6 ? 'too big' : 'hands are full';
  if (id === 'untie' && knot(w, t, who.body!.pos)?.end.id === who.id) return 'cannot reach the knot';
  if (id === 'climb' && (s.towing || s.load.length)) return 'hands are full';
  if (id === 'grab' && (s.towing || s.load.length)) return 'hands are full';
  if (a.need.tool && !a.need.tool(h!)) return 'wrong tool';
  if (a.need.ready && !a.need.ready(h!)) return 'tool is not ready';
  if (a.fits && (!h || !a.fits(t, h))) return 'does not fit';
  if (Math.abs(at(t).y - who.body!.pos.y) > 1.9 && !t.tree && !t.rope) return 'too high';
  return reachOf(w, who, id, t) > a.range ? 'too far' : null;
}

export function start(w: World, who: Entity, id: ActionId, target: Entity, point: P2 | null = null): string | null {
  const s = who.walker!,
    why = s.acting ? 'busy' : blocked(w, who, id, target);
  if (why) return why;
  s.acting = { id, target, point, t: 0 };
  ACTIONS[id].begin?.(w, who, s.acting);
  w.emit('acted', { who, id, target, outcome: 'started' });
  if (!ACTIONS[id].dur) finish(w, who);
  return null;
}

function finish(w: World, who: Entity) {
  const a = who.walker!.acting!;
  who.walker!.acting = null;
  ACTIONS[a.id].done?.(w, who, a);
  w.emit('acted', { who, id: a.id, target: a.target, outcome: 'done' });
}

export function interrupt(w: World, who: Entity) {
  const a = who.walker!.acting;
  if (!a) return;
  who.walker!.acting = null;
  w.emit('acted', { who, id: a.id, target: a.target, outcome: 'interrupted' });
}

/** Actions take time, and the world can change under them. */
export function acting(w: World, dt: number) {
  for (const who of w.with('walker')) {
    const a = who.walker.acting;
    if (!a) continue;
    const def = ACTIONS[a.id],
      emptied = def.need.hands === 'full' && !inHands(who),
      moved = a.target.body && reachOf(w, who, a.id, a.target) > def.range * 1.4;
    if (
      who.walker.state !== 'up' ||
      emptied ||
      (a.target.dead && a.target.body) ||
      (!def.tick && !def.offers(a.target, w, who)) ||
      moved
    ) {
      interrupt(w, who);
      continue;
    }
    a.t += dt;
    if (def.tick ? def.tick(w, who, a, dt) || a.t > def.dur : a.t >= def.dur) finish(w, who);
  }
}

export interface Offer {
  id: ActionId;
  label: string;
  target: Entity;
  point?: P2;
}

const USES: ActionId[] = ['mount', 'stoke', 'refuel', 'transfer', 'douse', 'tie', 'give', 'load'];
/** What comes of putting this to that, for anyone. Nothing: it can only be put down there. */
export const useOn = (w: World, who: Entity, held: Entity, t: Entity): ActionId | null =>
  USES.find(id => {
    const { need, fits, offers } = ACTIONS[id];
    return (
      offers(t, w, who) &&
      (!need.tool || need.tool(held)) &&
      (!fits || fits(t, held)) &&
      (id !== 'douse' || !!t.stuff?.burning)
    );
  }) ?? null;

/** What a tap of E does. Empty hands take what you turn to, full ones put what they hold to it, or else down. */
export function handy(w: World, who: Entity, look: P2): Offer | null {
  const held = inHands(who),
    best = available(w, who, look, 'tap').find(o => !held || o.target === held || facing(who, o.target, look));
  if (best || !held || blocked(w, who, held === who.walker!.towing ? 'release' : 'putdown', held)) return best ?? null;
  if (held === who.walker!.towing) return { id: 'release', target: held, label: ACTIONS.release.label };
  const p = who.body!.pos;
  return {
    id: 'putdown',
    target: held,
    label: ACTIONS.putdown.label,
    point: { x: p.x + look.x * 0.95, z: p.z + look.z * 0.95 },
  };
}

/** How far to the side of where they look something is. */
function aside(who: Entity, t: Entity, look: P2) {
  const x = at(t).x - who.body!.pos.x,
    z = at(t).z - who.body!.pos.z,
    along = x * look.x + z * look.z;
  const size = t.body ? Math.max(t.body.half.x, t.body.half.z) : 0.5;
  return along < -size ? 9 : Math.max(0, Math.abs(x * look.z - z * look.x) - size);
}
const facing = (who: Entity, t: Entity, look: P2) => aside(who, t, look) < 0.3;

/** Everything someone could start doing this moment, best first. look: which way they are looking. */
export function available(w: World, who: Entity, look: P2, key?: Action['key']): Offer[] {
  const out: (Offer & { d: number })[] = [],
    p = who.body!.pos,
    top = inHands(who);
  if (who.item?.in) return [];
  for (const t of w.entities.values()) {
    if (
      t === who ||
      !(t.body || t.at) ||
      (!t.rope && flat(at(t), p) > (t.body ? 2.7 + Math.max(t.body.half.x, t.body.half.z) : 3.2))
    )
      continue;
    for (const id of Object.keys(ACTIONS) as ActionId[]) {
      const a = ACTIONS[id];
      const own = t === top;
      if (!a.key || (key && (own && id === 'douse' ? 'hold' : a.key) !== key) || blocked(w, who, id, t)) continue;
      if (id === 'douse' && !own && !t.stuff?.burning) continue;
      if (
        id === 'pickup' &&
        t.item!.in &&
        ((top && t.item!.in.bed && !top.tool) || t !== cargo(t.item!.in).filter(Boolean).at(-1))
      )
        continue; // off a van or cart: the last one first
      const living = id === 'pickup' && t.walker ? (t.walker.out > 0 ? 0 : 0.6) : 0; // things first, then people
      out.push({
        id,
        target: t,
        label: a.label,
        d: own
          ? id === 'douse'
            ? 3
            : id === 'peg'
              ? 0.9
              : 0.4
          : reachOf(w, who, id, t) * 0.4 +
            aside(who, t, look) +
            (top && useOn(w, who, top, t) === id ? -2 : a.need.hands === 'full' ? -1 : 0) +
            (id === 'grab' && t.van ? 0.8 : 0) +
            living,
      });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

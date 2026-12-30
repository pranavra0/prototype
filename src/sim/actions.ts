// What can be done to what. An action names the capabilities it needs, never an object, and anyone may use it:
// the player and everybody else go through start() and are held to the same checks.
import { Vector3 } from 'three';
import { hanging, holdOf } from './climbing';
import { light } from './fire';
import { drop, inHands, take } from './hands';
import { shove } from './harm';
import { attach, bind, bound, core, fit, goodSpot, lashable, touching, whole } from './lashing';
import { layAt } from './laying';
import { knot, loosen, peg, surface, tie } from './links';
import type { Acting, ActionId, Entity, P2, P3 } from './parts';
import { LAY } from './rules';
import { at, flat, heldUp, type World } from './world';

/** hands: 'room' for one more, 'full' when something must be held. tool: what the held thing must be able to do. */
interface Need {
  hands: 'room' | 'full' | 'any';
  tool?: (held: Entity) => boolean;
}

interface Action {
  label: string; // a word or two. What it is done to is marked on screen
  key: 'tap' | 'hold' | null; // how the player asks for it. A tap takes, or puts what you hold to something. Held: what else there is to do
  offers(target: Entity, w: World, who: Entity): boolean; // does this target allow it at all, now?
  need: Need;
  fits?(target: Entity, held: Entity): boolean;
  range: number;
  dur: number;
  done(w: World, who: Entity, a: Acting): void;
}

export const front = (who: Entity, d: number): P2 => ({
  x: who.body.pos.x + Math.sin(who.walker!.yaw) * d,
  z: who.body.pos.z + Math.cos(who.walker!.yaw) * d,
});

const held = (t: Entity) => !!t.item?.in;

export const ACTIONS: Record<ActionId, Action> = {
  pickup: {
    label: 'take',
    key: 'tap',
    range: LAY.takes,
    dur: 0,
    need: { hands: 'room' },
    offers: (t, _w, who) =>
      !!t.item && !held(t) && !whole(t).some(o => o === who || o === who.walker!.rides) && !t.rope?.b && !hanging(t),
    done: (w, who, a) => take(w, who, a.target),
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
        me = who.body.pos,
        d = flat(p, me) || 1,
        look = { x: (p.x - me.x) / d, z: (p.z - me.z) / d };
      drop(w, a.target, p.lay ?? layAt(w, who, a.target, look, 0, null, { ...p, y: 0 }), new Vector3());
    },
  },
  /** What they hold goes against that and is one with it: where they point, or else where it is of most use. The living are only
   *  put there. */
  set: {
    label: 'stick on',
    key: 'tap',
    range: LAY.takes,
    dur: 0,
    need: { hands: 'full', tool: h => !h.rope },
    offers: t => lashable(t),
    fits: (t, h) => t !== h,
    done: (w, who, a) => {
      const i = inHands(who)!,
        p: P2 = a.point ?? goodSpot(a.target, who.body.pos),
        pose = p.lay ?? fit(i, a.target, { x: p.x, y: p.on ?? at(a.target).y, z: p.z });
      drop(w, i, pose, new Vector3());
      if (!i.walker) attach(w, i, a.target, pose);
    },
  },
  /** Away with it, towards somewhere. */
  throw: {
    label: 'throw',
    key: null,
    range: 99,
    dur: 0,
    need: { hands: 'full' },
    offers: held,
    fits: (t, h) => t === h,
    done: (w, who, { point }) => {
      const p = point ?? front(who, 9),
        d = flat(p, who.body.pos) || 1;
      shove(w, who, { x: (p.x - who.body.pos.x) / d, z: (p.z - who.body.pos.z) / d }, d);
    },
  },
  /** From one to the other, whichever of the two burns. */
  light: {
    label: 'light',
    key: 'tap',
    range: 2,
    dur: 0.4,
    need: { hands: 'full', tool: h => !!h.fire },
    offers: t => !!t.fire,
    fits: (t, h) => t.fire!.on !== h.fire!.on,
    done: (w, who, a) => {
      for (const e of [a.target, who.walker!.load.at(-1)!]) light(w, e);
    },
  },
  /** It is one with whatever it touches from then on, or with them. */
  bind: {
    label: 'tie together',
    key: 'hold',
    range: LAY.takes,
    dur: 0,
    need: { hands: 'any' },
    offers: (t, w, who) => lashable(t) && !!bound(w, who, t).length,
    done: (w, who, a) => bind(w, who, a.target),
  },
  /** One end of a rope, then the other. */
  tie: {
    label: 'tie',
    key: 'tap',
    range: LAY.takes,
    dur: 0,
    need: { hands: 'full', tool: t => !!t.rope },
    offers: (t, _w, who) => !t.rope && t.item?.in !== who,
    fits: (t, h) => h.rope!.a?.id !== t.id,
    done: (w, who, a) => tie(w, who.walker!.load.at(-1)!, { id: a.target.id, p: surface(a.target, who.body.pos) }),
  },
  peg: {
    label: 'tie to the ground',
    key: 'hold',
    range: 9,
    dur: 0,
    need: { hands: 'full' },
    offers: (t, w, who) => !!t.rope && t.item!.in === who && (knot(w, t, front(who, 0.7))?.d ?? 9) > 1.2,
    fits: (t, h) => t === h,
    done: (w, who, a) => tie(w, a.target, peg(w, a.point ?? front(who, 0.7), who.body.pos.y)),
  },
  /** A tied rope goes round that as well, and stays in their hands. It slides there, so what hangs in it weighs half. */
  round: {
    label: 'run round',
    key: 'hold',
    range: LAY.takes,
    dur: 0,
    need: { hands: 'full', tool: h => !!h.rope?.a },
    offers: t => lashable(t) && !t.walker,
    fits: (t, h) => ![h.rope!.a, ...(h.rope!.round ?? [])].some(end => end!.id === t.id),
    done: (_w, who, { target: t }) => {
      const r = who.walker!.load.at(-1)!.rope!;
      (r.round ??= []).push({ id: t.id, p: surface(t, who.body.pos) });
    },
  },
  /** A knot of a rope, and they have it in their hands then. Or all that ties something to the rest. */
  untie: {
    label: 'untie',
    key: 'hold',
    range: LAY.takes,
    dur: 0,
    need: { hands: 'any' },
    offers: t => (!!t.ties?.length && !held(t)) || !!t.rope?.a,
    done: (w, who, { target: t }) => {
      const s = who.walker!,
        k = t.rope && knot(w, t, who.body.pos);
      for (const o of [...(t.ties ?? [])]) w.unlash(o);
      if (!k) return;
      loosen(w, t, k.which);
      if (!held(t) && !s.load.length && !t.rope!.b) take(w, who, t);
    },
  },
  give: {
    label: 'give',
    key: 'tap',
    range: 2,
    dur: 0,
    need: { hands: 'full' },
    offers: (t, _w, who) => t !== who && t.walker?.state === 'up' && !heldUp(t),
    fits: (t, h) => !h.walker && !h.rope?.a && !t.walker!.load.length,
    done: (w, who, a) => {
      take(w, a.target, inHands(who)!);
      w.emit('pleased', { who: a.target });
    },
  },
  /** Takes hold of it. From there on it is up to their arms: see climbing.ts. */
  climb: {
    label: 'climb',
    key: 'tap',
    range: 1.1,
    dur: 0,
    need: { hands: 'any' },
    offers: (t, _w, who) => !!hanging(t) && who.walker!.climb === undefined,
    done: (_w, who, a) => {
      who.walker!.climb = a.target.id;
    },
  },
};

/** Metres between the actor and the near edge of the target, for this action. */
export function reachOf(w: World, who: Entity, id: ActionId, t: Entity) {
  const me = who.body.pos;
  if (id === 'untie' && t.rope) return knot(w, t, me)?.d ?? 99;
  if (id === 'climb') return holdOf(t, who);
  return boxed(t, me);
}

function boxed(t: Entity, me: Vector3) {
  const h = t.body.half,
    p = me.clone().sub(t.body.pos).applyQuaternion(t.body.q.clone().invert());
  return Math.hypot(...(['x', 'y', 'z'] as const).map(k => Math.max(0, Math.abs(p[k]) - h[k] - (k === 'y' ? 0.6 : 0))));
}

/** Why this cannot be done right now, or null if it can. */
export function blocked(w: World, who: Entity, id: ActionId, t: Entity): string | null {
  const a = ACTIONS[id],
    s = who.walker!,
    h = inHands(who);
  if (who.item?.in || s.state !== 'up') return 'not on their feet';
  if (t.dead || t === who || !a.offers(t, w, who)) return 'not possible now';
  if (a.need.hands === 'room' && h) return 'hands full';
  if (a.need.hands === 'full' && !h) return 'nothing in hand';
  if (id === 'untie' && t.rope && knot(w, t, who.body.pos)?.end.id === who.id) return 'cannot reach the knot';
  if ((id === 'climb' || id === 'bind') && h) return 'hands full';
  if (a.need.tool && !a.need.tool(h!)) return 'wrong tool';
  if (a.fits && !a.fits(t, h!)) return 'does not fit';
  if (Math.abs(at(t).y - who.body.pos.y) > LAY.high && !t.rope) return 'too high';
  return reachOf(w, who, id, t) > a.range ? 'too far' : null;
}

export function start(w: World, who: Entity, id: ActionId, target: Entity, point: P2 | null = null): string | null {
  const s = who.walker!,
    why = s.acting ? 'busy' : blocked(w, who, id, target);
  if (why) return why;
  if (id === 'pickup') target = core(target); // hands on any of it are hands on all of it
  s.acting = { id, target, point, t: 0 };
  w.emit('acted', { who, id, target, outcome: 'started' });
  if (!ACTIONS[id].dur) finish(w, who);
  return null;
}

function finish(w: World, who: Entity) {
  const a = who.walker!.acting!;
  who.walker!.acting = null;
  ACTIONS[a.id].done(w, who, a);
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
    const def = ACTIONS[a.id];
    if (
      who.walker.state !== 'up' ||
      (def.need.hands === 'full' && !inHands(who)) ||
      a.target.dead ||
      !def.offers(a.target, w, who) ||
      reachOf(w, who, a.id, a.target) > def.range * 1.4
    ) {
      interrupt(w, who);
      continue;
    }
    a.t += dt;
    if (a.t >= def.dur) finish(w, who);
  }
}

export interface Offer {
  id: ActionId;
  label: string;
  target: Entity;
  point?: P2;
}

const USES: ActionId[] = ['tie', 'light', 'give', 'set'];
/** What comes of putting this to that, for anyone. Nothing: it can only be put down there. */
export const useOn = (w: World, who: Entity, held: Entity, t: Entity): ActionId | null =>
  USES.find(id => {
    const { need, fits, offers } = ACTIONS[id];
    return offers(t, w, who) && need.tool?.(held) !== false && fits!(t, held);
  }) ?? null;

/** The other thing there is to do, by holding the key. With nothing to put it to, what they hold is thrown. */
export function otherUse(w: World, held: Entity | null, t: Entity | null): ActionId | null {
  if (held) return !held.rope ? 'throw' : t ? null : 'peg';
  if (t && lashable(t) && touching(w, t).length) return 'bind';
  return t?.ties?.length || t?.rope?.a ? 'untie' : null;
}

/** What someone looks at: which way, and what the line of sight ends on, if that is a thing. */
export interface Sight extends P2 {
  thing?: Entity | null;
  spot?: P3;
  turn?: number; // which way round they mean to put what they hold
}

/** What a tap of E does. Empty hands take what you turn to, full ones put what they hold to it, or else down. */
export function handy(w: World, who: Entity, look: Sight): Offer | null {
  const has = inHands(who),
    // what they look at, or if that is nothing, what they stand in front of
    best = available(w, who, look, 'tap').find(
      o =>
        !has ||
        (look.thing ? o.target === look.thing : o.id !== 'set' && !o.target.walker && aside(who, o.target, look) < 0.2),
    );
  if (!has || (best && best.id !== 'set')) return best ?? null;
  const lay = layAt(w, who, has, look, look.turn, best?.target, look.spot),
    point = { x: lay.pos.x, z: lay.pos.z, lay };
  return best ? { ...best, point } : { id: 'putdown', target: has, label: ACTIONS.putdown.label, point };
}

/** How far to the side of where they look something is. */
function aside(who: Entity, t: Entity, look: P2) {
  const x = at(t).x - who.body.pos.x,
    z = at(t).z - who.body.pos.z,
    along = x * look.x + z * look.z,
    size = Math.max(t.body.half.x, t.body.half.z);
  return along < -size ? 9 : Math.max(0, Math.abs(x * look.z - z * look.x) - size);
}

/** Everything someone could start doing this moment, best first. */
export function available(w: World, who: Entity, look: Sight, key: Action['key']): Offer[] {
  const out: (Offer & { d: number })[] = [],
    p = who.body.pos,
    top = inHands(who),
    near = w.near(p, 6).filter(t => flat(at(t), p) < 1 + LAY.takes + Math.max(t.body.half.x, t.body.half.z));
  if (who.item?.in) return [];
  for (const t of new Set([...near, ...w.with('rope')]))
    for (const id of Object.keys(ACTIONS) as ActionId[]) {
      const a = ACTIONS[id];
      if (a.key !== key || blocked(w, who, id, t)) continue;
      const living = id === 'pickup' && t.walker ? 0.6 : 0, // things first, then people
        first = id === 'untie' ? 0.1 : 0;
      out.push({
        id,
        target: t,
        label: id === 'bind' && bound(w, who, t)[0] === who ? 'tie to you' : a.label,
        d:
          (t === top ? 0.9 : reachOf(w, who, id, t) * 0.4 + aside(who, t, look)) +
          living +
          first -
          (t === look.thing ? 1 : 0),
      });
    }
  return out.sort((a, b) => a.d - b.d);
}

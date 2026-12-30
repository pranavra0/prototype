// Things that are tied together are one thing from then on. It takes no time, and bare hands. That is all there is to building: a barrel floats, a wheel turns
// and somebody walks with whatever they are tied to, so what comes of it is up to the things.
import { Quaternion, Vector3 } from 'three';
import { clamp } from '../math';
import type { Entity, P2, P3, Pose, Tie } from './parts';
import { LASH } from './rules';
import { flat, type World } from './world';

const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

/** Loose, and nobody has it on their back. A rope is for what is apart: see links.ts. */
export const lashable = (e: Entity) => !!e.item && !e.item.in && !e.rope;

/** Everything that is one thing with it, itself included. */
export function whole(e: Entity): Entity[] {
  const all = [e];
  for (const o of all) for (const { a, b } of o.ties ?? []) for (const n of [a, b]) if (!all.includes(n)) all.push(n);
  return all;
}

/** The piece of it that stands for all of it: hands on any of them are hands on that one. */
export const core = (e: Entity) =>
  whole(e).reduce((a, b) => (b.walker || (!a.walker && a.body.mass >= b.body.mass) ? a : b));

const inverse = (e: Entity) => e.body.q.clone().invert();
const inside = (e: Entity, p: Vector3) => p.clone().clamp(e.body.half.clone().negate(), e.body.half);
/** The nearest point of it. */
export const within = (e: Entity, p: Vector3) =>
  inside(e, p.clone().sub(e.body.pos).applyQuaternion(inverse(e)))
    .applyQuaternion(e.body.q)
    .add(e.body.pos);

/** Where two things are nearest to each other, more or less, and how far apart. */
export function between(a: Entity, b: Entity) {
  let p = b.body.pos.clone(),
    q = p;
  for (let i = 0; i < 8; i++)
    for (const e of [a, b]) {
      q = p;
      p = within(e, p);
    }
  return { at: p.clone().lerp(q, 0.5), gap: p.distanceTo(q) };
}

/** What it touches and is not tied to yet. Whoever happens to stand there is left out of it, unless they are meant. */
export const touching = (w: World, e: Entity) =>
  w
    .near(e.body.pos, e.body.half.length() + 3.2)
    .filter(
      o => o !== e && lashable(o) && (e.walker || !o.walker) && !whole(e).includes(o) && between(e, o).gap < LASH.near,
    );

/** What would become one with that if someone tied it: all that it touches, or else they themselves. What is tied already takes
 *  only those who stand on it. */
export function bound(w: World, who: Entity, t: Entity): Entity[] {
  const by = touching(w, t);
  if (by.length || whole(t).includes(who)) return by;
  return !t.ties?.length || (who.body.pos.y > t.body.pos.y && between(who, t).gap < LASH.near) ? [who] : [];
}

/** Somebody who is tied to something turns and tips with it. */
function strap(e: Entity) {
  const s = e.walker;
  if (!s || s.state === 'down' || e.ties?.length) return;
  s.state = 'up';
  e.body.q.setFromAxisAngle(AXES[1], s.yaw);
  e.body.rb.setRotation(e.body.q, true);
  e.body.rb.setEnabledRotations(true, true, true, true);
}

/** Makes them one, as they are. */
export function join(w: World, a: Entity, b: Entity) {
  strap(a);
  strap(b);
  const { at } = between(a, b),
    [turns, on] = b.axle ? [b, a] : [a, b],
    sees = (e: Entity, p: Vector3) => p.clone().sub(e.body.pos).applyQuaternion(inverse(e)),
    axle = turns.axle ? AXES[0].clone().applyQuaternion(turns.body.q) : null,
    middle = axle ? turns.body.pos : at,
    pins: [Vector3, Vector3] = [sees(turns, middle), sees(on, middle)],
    data = axle
      ? w.R.JointData.revoluteWithAxes(pins[0], pins[1], AXES[0], axle.applyQuaternion(inverse(on)))
      : w.R.JointData.fixed(pins[0], inverse(turns), pins[1], inverse(on)),
    joint = w.phys.createImpulseJoint(data, turns.body.rb, on.body.rb, true),
    tie: Tie = { a: turns, b: on, at: pins, joint };
  joint.setContactsEnabled(false);
  for (const e of [a, b]) (e.ties ??= []).push(tie);
  w.changed();
  w.emit('tied', { at });
}

/** How something would sit against something else, if it were put to that point of it: flat on the side that was pointed at,
 *  turned that way as nearly as it goes. An axle points at what it carries, low down on it. */
export function fit(held: Entity, to: Entity, p: P3, way = held.body.q): Pose {
  const { half, pos, q } = to.body,
    own = held.body.half,
    back = inverse(to),
    at = inside(to, new Vector3(p.x, p.y, p.z).sub(pos).applyQuaternion(back)),
    down = new Vector3(0, -1, 0).applyQuaternion(back),
    under = AXES.reduce((a, b) => (Math.abs(b.dot(down)) > Math.abs(a.dot(down)) ? b : a)); // which of its axes is upright
  let side = AXES[0],
    most = -Infinity;
  for (const [i, a] of AXES.entries()) {
    const k = Math.abs(at.getComponent(i)) - half.getComponent(i); // how near to that side it is
    if (k > most + 1e-4 && !(held.axle && a === under)) {
      most = k;
      side = a;
    }
  }
  const out = side.clone().multiplyScalar(Math.sign(at.dot(side)) || 1),
    turn = held.axle ? new Quaternion().setFromUnitVectors(AXES[0], out) : squared(back.clone().multiply(way)),
    deep = (axis: Vector3) => {
      const v = axis.clone().applyQuaternion(turn.clone().invert());
      return Math.abs(v.x) * own.x + Math.abs(v.y) * own.y + Math.abs(v.z) * own.z;
    };
  if (held.axle) at.addScaledVector(under, Math.sign(under.dot(down)) * half.dot(under) * LASH.low - at.dot(under));
  for (const [i, a] of AXES.entries()) {
    const h = half.getComponent(i);
    if (a === side) at.setComponent(i, out.getComponent(i) * (h + deep(a) + 0.01));
    else if (!held.axle) {
      const most = Math.max(h - deep(a), 0); // no further over the edge than it has to be
      at.setComponent(i, clamp(at.getComponent(i), -most, most));
    }
  }
  return { pos: at.applyQuaternion(q).add(pos), q: q.clone().multiply(turn) };
}

/** The nearest quarter turn, all ways round. */
function squared(q: Quaternion) {
  const x = AXES[0].clone().applyQuaternion(q),
    y = AXES[1].clone().applyQuaternion(q),
    snap = (v: Vector3, but?: Vector3) => {
      const a = AXES.filter(a => !but || !a.dot(but)).reduce((a, b) =>
        Math.abs(b.dot(v)) > Math.abs(a.dot(v)) ? b : a,
      );
      return a.clone().multiplyScalar(Math.sign(a.dot(v)) || 1);
    },
    X = snap(x),
    Y = snap(y, X),
    first = new Quaternion().setFromUnitVectors(AXES[0], X),
    y1 = AXES[1].clone().applyQuaternion(first);
  return new Quaternion().setFromAxisAngle(X, Math.atan2(y1.clone().cross(Y).dot(X), y1.dot(Y))).multiply(first);
}

/** Where each piece of it would be, if this one were there. */
export function posed(e: Entity, { pos, q }: Pose): (Pose & { e: Entity })[] {
  const turn = q.clone().multiply(inverse(e));
  return whole(e).map(o => ({
    e: o,
    pos: o.body.pos.clone().sub(e.body.pos).applyQuaternion(turn).add(pos),
    q: turn.clone().multiply(o.body.q).normalize(),
  }));
}

/** Its corners, and points along its edges in between if it is long. */
export function* edges({ e, pos, q }: Pose & { e: Entity }) {
  const { half, round } = e.body,
    n = Math.ceil(half.x / 0.4),
    k = round ? 0.7 : 1; // or the corners of something round would stick out of it
  for (let i = -n; i <= n; i++)
    for (const y of [-1, 1])
      for (const z of [-1, 1])
        yield new Vector3(
          (i / n) * half.x * (round === 'y' ? k : 1),
          y * half.y * (round === 'x' ? k : 1),
          z * half.z * k,
        )
          .applyQuaternion(q)
          .add(pos);
}

/** Moves all of it, so that this piece is there. */
export function move(w: World, e: Entity, pose: Pose) {
  for (const { e: o, pos, q } of posed(e, pose)) {
    o.body.pos.copy(pos);
    o.body.q.copy(q);
    w.put(o);
    o.body.rb.setRotation(q, true);
  }
}

/** Puts it there and makes them one. */
export function attach(w: World, held: Entity, to: Entity, pose: Pose) {
  strap(to);
  strap(held);
  move(w, held, pose);
  for (const { body: b } of whole(held)) {
    b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.rb.setLinvel(to.body.rb.linvel(), true);
  }
  join(w, held, to);
  clear(w, held);
}

/** Up, all of it, if it would stick in the ground. */
export function clear(w: World, e: Entity) {
  const sunk = under(w, posed(e, e.body));
  if (sunk <= 0) return;
  for (const o of whole(e)) {
    o.body.pos.y += sunk + 0.02;
    w.put(o);
  }
}

/** How deep it would stick in the ground there. Below 0 it does not. */
export function under(w: World, all: (Pose & { e: Entity })[]) {
  let sunk = -Infinity;
  for (const o of all)
    for (const p of edges(o)) sunk = Math.max(sunk, w.land.y(p.x, p.z) - p.y + (o.e.walker?.lift ?? 0));
  return sunk;
}

/** Ties that and whatever becomes one with it. The lighter of two comes to the heavier. */
export function bind(w: World, who: Entity, t: Entity) {
  const kilos = (e: Entity) => whole(e).reduce((n, o) => n + o.body.mass, 0);
  for (const o of bound(w, who, t)) {
    const [held, to] = kilos(o) > kilos(t) ? [t, o] : [o, t],
      loose = held.axle || held.walker || to.walker || between(held, to).gap > LASH.touch,
      p = to === who ? within(who, who.body.pos.clone().sub(ahead(who))) : held.body.pos;
    if (loose) attach(w, held, to, fit(held, to, p));
    else join(w, held, to);
  }
}

const ahead = (e: Entity) => new Vector3(Math.sin(e.walker!.yaw), 0, Math.cos(e.walker!.yaw));

/** Too much strain, and a knot gives. */
export function lashings(w: World) {
  for (const e of w.with('ties'))
    for (const t of [...e.ties]) {
      if (t.a !== e) continue;
      if (knotAt(t).distanceTo(knotAt(t, 1)) > LASH.parts) part(w, t);
    }
}

/** Where it is, as one of the two sees it. */
export const knotAt = ({ a, b, at }: Tie, i: 0 | 1 = 0) => {
  const { q, pos } = (i ? b : a).body;
  return at[i].clone().applyQuaternion(q).add(pos);
};

/** It gives. */
export function part(w: World, t: Tie) {
  const at = knotAt(t);
  w.unlash(t);
  w.emit('parted', { at });
}

/** The free spot on something where one more would do the most good, for someone who stands there: low on the side they are at,
 *  away from what is on it already. */
export function goodSpot(to: Entity, from: P2) {
  const { half, pos, q } = to.body,
    others = whole(to).filter(o => o !== to);
  let best = pos.clone(),
    least = Infinity;
  for (const s of [-1, 1])
    for (const k of [-0.75, 0, 0.75])
      for (const long of [true, false]) {
        const p = (long ? new Vector3(k * half.x, 0, s * half.z) : new Vector3(s * half.x, 0, k * half.z))
            .applyQuaternion(q)
            .add(pos),
          c =
            flat(p, from) +
            others.reduce((n, o) => n + Math.max(0, 1.1 - o.body.pos.distanceTo(p)) * 6, 0) +
            (long ? 0 : 1);
        if (c >= least) continue;
        least = c;
        best = p;
      }
  return best;
}

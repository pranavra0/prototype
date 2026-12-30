// Things joined by a rope. It is a pull along a line, and everything the line touches feels it.
import { Vector3 } from 'three';
import { clamp } from '../math';
import type { End, Entity, P2, P3, Rope, With } from './parts';
import { drop } from './hands';
import { knock } from './harm';
import { decksNear, topAt } from './decks';
import { CLIMB, HAUL, RULES } from './rules';
import { hit } from './sounds';
import { flat, local, speed, type World } from './world';

/** A point of something that is pulled. Without a body it does not budge. */
export interface Side {
  e: Entity | null;
  at: Vector3;
}

/** Whoever takes the strain for this: the one holding it, or the one holding them. */
function bearer(e: Entity): Entity {
  for (let o = e.item?.in; o; o = e.item?.in) e = o;
  return e;
}

/** How much mass has to be moved to move this point. Less near the end of something long, which turns. */
function inertia({ e, at }: Side, sides = true) {
  if (!e) return 0; // one over it, so this is a mountain
  const b = e.body,
    r = b.half.lengthSq();
  return (1 + (e.walker || !sides ? 0 : 3 * Math.min(1, at.distanceToSquared(b.pos) / r))) / b.mass;
}

const moving = ({ e, at }: Side) =>
  !e ? new Vector3() : new Vector3().copy((e.walker ? e.body.rb.linvel() : e.body.rb.velocityAtPoint(at)) as Vector3);

/** Pushes a point for a moment. Whoever stands there leans against it. */
function shift({ e, at }: Side, n: Vector3, f: number, dt: number) {
  if (!e) return;
  const by = { x: n.x * f * dt, y: n.y * f * dt, z: n.z * f * dt },
    { rb, mass } = e.body;
  if (!e.walker) return rb.applyImpulseAtPoint(by, at, true);
  rb.applyImpulse(by, true);
  for (const k of ['x', 'y', 'z'] as const) e.walker.pull[k] += (n[k] * f) / mass;
}

/** A spring along a line. Each point of it is drawn its own way: an end one way, and a corner two ways at once, so whatever
 *  hangs in a loop of rope is held up twice. quick: how stiff. least and most: newtons it can push and pull with. Gives back
 *  how hard it pulls. */
export function pull(line: [Side, Vector3][], over: number, quick: number, least: number, most: number, dt: number) {
  let give = 0,
    apart = 0;
  for (const [s, n] of line) {
    give += inertia(s) * n.lengthSq();
    apart -= moving(s).dot(n);
  }
  const f = clamp((over * quick * quick + apart * quick * 1.1) / (give || 1), least, most);
  for (const [s, n] of line) shift(s, n, f, dt);
  return f;
}

// ---------- rope ----------

const side = (w: World, end: End): Side | null => {
  if (end.id === null) return { e: null, at: new Vector3(end.p.x, end.p.y, end.p.z) };
  const e = w.entities.get(end.id);
  if (!e) return null;
  return {
    e: e.stuck ? e.stuck.into : bearer(e),
    at: e.walker ? e.body.pos.clone() : local(e, end.p.x, end.p.y, end.p.z),
  };
};

/** What it was tied to has gone. */
const slipped = (w: World, end: End | null) => !!end && end.id !== null && !w.entities.has(end.id);

export function ropes(w: World, dt: number) {
  for (const { walker: s } of w.with('walker')) s.pull.x = s.pull.y = s.pull.z = 0;
  for (const e of w.with('rope')) {
    const r = e.rope;
    if (slipped(w, r.a) || slipped(w, r.b)) loosen(w, e, slipped(w, r.a) ? 'a' : 'b');
    r.line = null;
    if (!r.a) continue;
    const by = e.item!.in,
      stops = [r.a, ...(r.round ?? []), r.b].map(end =>
        end ? side(w, end) : { e: bearer(e), at: bearer(e).body.pos.clone() },
      );
    if (stops.some(s => !s)) continue; // some of it is far away
    const line = laid(w, stops as Side[]),
      [a, b] = [line[0], line.at(-1)!],
      ways = line.map(() => new Vector3());
    let d = 0;
    for (let i = 1; i < line.length; i++) {
      const n = line[i].at.clone().sub(line[i - 1].at);
      d += n.length();
      n.normalize();
      ways[i - 1].add(n);
      ways[i].sub(n);
    }
    r.line = line.map(s => s.at);
    if (r.b) rest(e, a.at, b.at);
    if (r.b && line.length < 3) trips(w, e as With<'rope'>, d);
    if (by && !r.b) {
      haul(r, by, ways.at(-1)!, d, dt);
      if (r.strain > by.body.mass * RULES.gravity * 0.5) hop(w, by, ways.at(-1)!);
    }
    const over = d - r.long;
    if (over <= 0 || (a.e === b.e && line.length < 3)) {
      r.strain *= Math.exp(-dt * 20);
      continue;
    }
    const most = by && !r.b ? by.body.mass * RULES.grasp : RULES.rope * 4;
    const f = pull(
      line.map((s, i) => [s, ways[i]]),
      over,
      22,
      0,
      most,
      dt,
    );
    r.strain += (f - r.strain) * Math.min(1, dt * 20);
    tug(a, ways[0], f, dt);
    tug(b, ways.at(-1)!, f, dt);
    if (r.strain > RULES.rope || over > 4) snap(w, e);
    else if (by && !r.b && f >= most) {
      r.long = Math.min(r.whole, d); // it runs through their hands, and at the end of it is gone
      if (d > r.whole) drop(w, e);
    }
  }
}

/** Hand over hand. The harder it pulls back the slower it goes, and what comes is whatever gives: the other end, or they do. */
function haul(r: Rope, by: Entity, way: Vector3, d: number, dt: number) {
  const s = by.walker!,
    k = s.want.haul,
    feet = s.grounded ? HAUL.feet / (Math.hypot(way.x, way.z) + 1e-3) : Infinity, // no more than they can stand against
    most = by.body.mass * Math.min(HAUL.might, feet);
  if (k < 0) r.long = Math.min(r.whole, r.long - k * HAUL.pace * dt);
  if (k <= 0 || s.state !== 'up') return;
  const left = clamp((1 - r.strain / most) * 2, 0, 1);
  r.long = Math.max(HAUL.least, Math.min(r.long, d) - k * left * HAUL.pace * dt);
}

/** The last of the way up a line: it pulls them in more than up by then, and they hang still under the edge. */
function hop(w: World, by: Entity, way: Vector3) {
  const { body: b, walker } = by,
    s = walker!;
  if (s.want.haul <= 0 || s.grounded || s.state !== 'up' || w.t - s.jumped < 0.5) return;
  if (way.y > 0.5 || b.vel.length() > 0.5) return;
  s.jumped = w.t;
  b.rb.setLinvel({ x: b.vel.x, y: RULES.jump, z: b.vel.z }, true);
}

/** That was too much for it. */
function snap(w: World, e: Entity) {
  w.noise(e.body.pos, 14, null, hit(w, e));
  w.emit('snapped', { rope: e });
  w.remove(e);
}

/** So many kilos hang from it: what it is tied to feels that, and it only holds so much. */
export function strained(w: World, e: Entity, kilos: number, dt: number) {
  const { a, line } = e.rope!,
    s = a && side(w, a);
  if (s?.e && line) shift(s, line[1].clone().sub(line[0]).normalize(), kilos * RULES.gravity, dt);
  if (kilos > CLIMB.holds) snap(w, e);
}

/** All the points of a rope that runs from one of these to the next, over whatever is in between. */
function laid(w: World, stops: Side[]): Side[] {
  const out = [stops[0]];
  for (const s of stops.slice(1)) {
    const edge = bend(w, out.at(-1)!, s);
    if (edge) out.push(edge);
    out.push(s);
  }
  return out;
}

/** Where a rope lies over the edge of the ground, or of something big, if it does. */
function bend(w: World, { at: a, e: from }: Side, { at: b, e: to }: Side): Side | null {
  const far = a.distanceTo(b),
    n = Math.min(12, Math.ceil(far * 2)),
    high = Math.max(a.y, b.y),
    decks = decksNear(w, a.clone().lerp(b, 0.5), far / 2).filter(d => d.e !== from && d.e !== to);
  let edge: Side | null = null,
    most = 0.02;
  for (let i = 1; i < n; i++) {
    const p = a.clone().lerp(b, i / n),
      on = decks.find(d => (d.top(p.x, p.z) ?? Infinity) < high && d.top(p.x, p.z)! > p.y), // not if all of it is below
      top = Math.max(w.land.y(p.x, p.z), on ? topAt([on], p.x, p.z)! : -Infinity);
    if (top - p.y <= most) continue;
    most = top - p.y;
    edge = { e: on && top > w.land.y(p.x, p.z) ? on.e : null, at: p.setY(top + (on ? 0.05 : 0.25)) };
  }
  return edge;
}

/** A tied rope is wherever its middle is. */
function rest(e: Entity, a: Vector3, b: Vector3) {
  const o = e.body;
  o.pos0.copy(o.pos);
  o.pos.copy(a).lerp(b, 0.5);
  o.vel.set(0, 0, 0);
  o.jolt.set(0, 0, 0);
}

/** A hard pull takes people off their feet. */
function tug({ e }: Side, n: Vector3, f: number, dt: number) {
  if (!e?.walker || e.walker.state !== 'up' || !e.walker.grounded) return;
  const hard = f / e.body.mass - HAUL.feet; // more than legs can hold
  if (hard > 0) knock(e, n, Math.min(hard, 60) * dt * 0.22);
}

/** Tight and low, it catches the feet of whoever does not look where they are going. */
function trips(w: World, e: With<'rope'>, d: number) {
  const [a, b] = e.rope.line!;
  if (d < e.rope.long * 0.85 || d < 0.5) return;
  for (const o of w.near(e.body.pos, d / 2 + 0.5)) {
    const s = o.walker;
    if (!s || o.id === e.rope.a!.id || o.id === e.rope.b!.id || s.state !== 'up' || !s.grounded || s.want.careful)
      continue;
    const p = o.body.pos,
      v = speed(o),
      q = nearestOn([a, b], p);
    if (v < 1.5 || flat(q, p) > 0.25 || w.t - s.tripped < 0.8) continue;
    const high = q.y - (p.y - o.body.half.y - s.lift);
    if (high < s.lift * 0.3 || high > s.lift + o.body.half.y) continue;
    s.tripped = w.t;
    knock(o, { x: o.body.vel.x / v, z: o.body.vel.z / v }, RULES.trip * clamp(v / 2.5, 0.6, 1.6));
    w.emit('trip', { who: o });
  }
}

/** The place on a rope nearest to something. */
export const nearestOn = (line: Vector3[], p: Vector3) =>
  line
    .slice(1)
    .map((b, i) => between(line[i], b, p))
    .reduce((a, b) => (b.distanceToSquared(p) < a.distanceToSquared(p) ? b : a));

function between(a: Vector3, b: Vector3, p: Vector3) {
  const ab = b.clone().sub(a),
    k = clamp(p.clone().sub(a).dot(ab) / (ab.lengthSq() || 1), 0, 1);
  return ab.multiplyScalar(k).add(a);
}

/** The place on something nearest to a point, as the thing itself sees it. */
export function surface(t: Entity, p: Vector3): P3 {
  if (t.walker) return { x: 0, y: 0, z: 0 };
  const b = t.body,
    q = p.clone().sub(b.pos).applyQuaternion(b.q.clone().invert());
  return {
    x: clamp(q.x, -b.half.x, b.half.x),
    y: clamp(q.y, -b.half.y, b.half.y),
    z: clamp(q.z, -b.half.z, b.half.z),
  };
}

/** Ties the free end. The first knot leaves the rest of it in your hands, the second pulls it tight. */
export function tie(w: World, rope: Entity, end: End) {
  const r = rope.rope!;
  if (!r.a) {
    r.a = end;
    return;
  }
  const stops = [r.a, ...(r.round ?? []), end].map(end => side(w, end));
  if (stops.some(s => !s)) return;
  if (rope.item!.in) drop(w, rope);
  r.b = end;
  const line = laid(w, stops as Side[]).map(s => s.at), // as long as the way it lies
    [a, b] = [line[0], line.at(-1)!];
  r.long = Math.min(
    r.whole,
    line.slice(1).reduce((n, p, i) => n + p.distanceTo(line[i]), 0.1),
  );
  rope.body.rb.setEnabled(false);
  rest(rope, a, b);
}

/** Undoes one knot. That end is loose again, and lies where it was. */
export function loosen(w: World, rope: Entity, which: 'a' | 'b') {
  const r = rope.rope!,
    end = r[which];
  if (!end) return;
  const strung = !!r.b,
    p = side(w, end)?.at ?? rope.body.pos.clone();
  if (which === 'a') r.a = r.b;
  r.b = null;
  r.round = undefined;
  r.long = r.whole;
  r.strain = 0;
  if (!strung) return;
  const b = rope.body;
  b.pos.set(p.x, Math.max(p.y, w.land.y(p.x, p.z) + b.half.y + 0.05), p.z);
  b.pos0.copy(b.pos);
  b.rb.setEnabled(true);
  w.put(rope);
  b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  b.vel.set(0, 0, 0);
  b.out.set(0, 0, 0);
}

/** The knot nearest to someone, and how far it is. */
export function knot(w: World, rope: Entity, p: P2): { which: 'a' | 'b'; d: number; end: End; at: Vector3 } | null {
  let best: ReturnType<typeof knot> = null;
  for (const which of ['a', 'b'] as const) {
    const end = rope.rope![which],
      s = end && side(w, end);
    if (!end || !s) continue;
    const d = flat(s.at, p);
    if (!best || d < best.d) best = { which, d, end, at: s.at };
  }
  return best;
}

/** Tied to the ground there, or as high as their hands to whatever stands within reach. */
export function peg(w: World, p: P2, hands: number): End {
  const [post] = w.land.postsNear(p, 0.9),
    { x, z } = post ?? p;
  return { id: null, p: { x, y: post ? clamp(hands, post.y + 0.2, post.y + post.h) : w.land.y(x, z) + 0.2, z } };
}

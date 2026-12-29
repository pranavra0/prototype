// Two things joined by something that gives a little: hands on something too heavy to pick up, or a rope.
// Both are the same pull between two points, and both ends feel it.
import { Vector3 } from 'three';
import { clamp } from '../math';
import type { End, Entity, P2, P3, With } from './parts';
import { grudge } from './grudges';
import { drop, letGo } from './hands';
import { knock } from './harm';
import { floorAt, STEP, structure, topAt } from './decks';
import { aloft, borne, raise } from './carrying';
import { CLIMB, GEAR, RULES } from './rules';
import { hit } from './sounds';
import { flat, local, speed, type World, seat } from './world';

/** One end of a pull. Without a body it does not budge. */
interface Side {
  e: Entity | null;
  at: Vector3;
}

/** Whoever or whatever takes the strain for this: the one holding it, or the vehicle they sit in. */
export function bearer(e: Entity): Entity {
  for (let o = seat(e) ?? e.item?.in; o; o = seat(e) ?? e.item?.in) e = o;
  return e;
}

/** How much mass has to be moved to move this point. Less near the end of something long, which turns. */
function inertia({ e, at }: Side, sides = true) {
  if (!e) return 0; // one over it, so this is a mountain
  const b = e.body!,
    r = b.half.lengthSq();
  return (1 + (e.walker || !sides ? 0 : 3 * Math.min(1, at.distanceToSquared(b.pos) / r))) / b.mass;
}

const moving = (w: World, { e, at }: Side) =>
  !e
    ? new Vector3()
    : new Vector3().copy((e.walker ? e.body!.rb.linvel() : e.body!.rb.velocityAtPoint(w.inner(at))) as Vector3);

/** Pushes a point for a moment. Whoever stands there leans against it. */
function shift(w: World, { e, at }: Side, n: Vector3, f: number, dt: number) {
  if (!e) return;
  const by = { x: n.x * f * dt, y: n.y * f * dt, z: n.z * f * dt },
    { rb, mass } = e.body!;
  if (!e.walker) return rb.applyImpulseAtPoint(by, w.inner(at), true);
  rb.applyImpulse(by, true);
  for (const k of ['x', 'y', 'z'] as const) e.walker.pull[k] += (n[k] * f) / mass;
}

/** A spring between two points, each drawn its own way, which is straight at the other unless a rope lies over an edge. quick: how stiff. least and most: newtons it can push and pull with. Gives back how hard it pulls. */
function pull(
  w: World,
  a: Side,
  b: Side,
  [na, nb]: [Vector3, Vector3],
  over: number,
  quick: number,
  least: number,
  most: number,
  dt: number,
) {
  const m = 1 / (inertia(a) + inertia(b) || 1),
    apart = -moving(w, a).dot(na) - moving(w, b).dot(nb),
    f = clamp(m * (over * quick * quick + apart * quick * 1.1), least, most);
  shift(w, a, na, f, dt);
  shift(w, b, nb, f, dt);
  return f;
}

// ---------- hands ----------

const high = new WeakSet<Entity>(); // what was off the ground a moment ago

/** Hands on something: it comes along, and what can be lifted of it is. */
export function gripping(w: World, dt: number) {
  const up = new Map<Entity, number>(); // what is being carried, and by how many times as many as it takes. 0: only pulled
  for (const who of w.with('walker')) {
    const s = who.walker,
      t = s.towing;
    s.bears = s.pull.x = s.pull.y = s.pull.z = 0;
    if (!t) continue;
    if (!up.has(t)) up.set(t, aloft(t) ? borne(t) : 0);
    const high = up.get(t)! > 0;
    if (high) s.grip = surface(t, who.body!.pos); // hand over hand
    const g = s.grip,
      at = local(t, g.x, g.y, g.z),
      p = who.body!.pos,
      d = Math.hypot(at.x - p.x, at.z - p.z) || 1e-3;
    if (
      seat(who) ||
      who.item?.in ||
      s.state !== 'up' ||
      t.item?.in ||
      d > RULES.arms + who.body!.half.x ||
      Math.abs(at.y - p.y) > 1.9
    ) {
      letGo(who);
      continue;
    }
    const strong = who.body!.mass * 16,
      me = { e: who, at: p },
      it = { e: t, at },
      n = new Vector3((at.x - p.x) / d, 0, (at.z - p.z) / d);
    pull(w, me, it, [n, n.clone().negate()], d - who.body!.half.x - 0.42, 10, -strong * 0.5, strong, dt);
    if (!s.grounded && t.body!.sub && who.body!.sub > 0.5) {
      // holding on to something that floats
      const deep = clamp((w.land.level(p.x, p.z) - p.y) / who.body!.half.y, 0, 1);
      shift(w, it, new Vector3(0, -1, 0), deep * who.body!.mass * 8, dt);
      shift(w, me, new Vector3(0, 1, 0), deep * who.body!.mass * 8, dt);
    }
    if (t.cart || !s.grounded) continue;
    if (high) {
      s.pull.x = s.pull.z = 0; // they lean on it as much as it on them
      s.bears = (who.body!.mass * RULES.lift) / Math.max(1, up.get(t)!);
      continue;
    }
    // Everybody takes as much of the weight as they can, and feels what they take.
    const most = who.body!.mass * RULES.lift * RULES.gravity * 1.1,
      rise = p.y - who.body!.half.y * 0.2 - at.y,
      f = clamp((rise * 200 - moving(w, it).y * 16) / inertia(it), 0, most);
    shift(w, it, new Vector3(0, 1, 0), f, dt);
    s.bears = f / RULES.gravity;
  }
  for (const [t, k] of up) {
    if (k) raise(w, t, dt);
    if (k && !high.has(t)) w.emit('hoisted', { item: t });
    if (k) high.add(t);
    else high.delete(t);
  }
}

// ---------- rope ----------

const side = (w: World, end: End): Side | null => {
  if (end.id === null) return { e: null, at: new Vector3(end.p.x, end.p.y, end.p.z) };
  const e = w.entities.get(end.id);
  return e?.body ? { e: bearer(e), at: e.walker ? e.body.pos.clone() : local(e, end.p.x, end.p.y, end.p.z) } : null;
};

/** What it was tied to has gone for good. Something far away is only written down, and still tied. */
const slipped = (w: World, end: End | null) =>
  !!end &&
  (end.id !== null ? !w.entities.has(end.id) && !w.written.has(end.id) : !!end.tree && w.land.gone.has(end.tree));

export function ropes(w: World, dt: number) {
  for (const e of w.with('rope')) {
    const r = e.rope;
    if (slipped(w, r.a) || slipped(w, r.b)) loosen(w, e, slipped(w, r.a) ? 'a' : 'b');
    r.line = null;
    if (!r.a) continue;
    if (e.gear?.on && r.strain < GEAR.stalls) r.long = Math.max(0.8, r.long - e.gear.reels! * dt); // it winds in
    const a = side(w, r.a),
      b = r.b ? side(w, r.b) : { e: bearer(e), at: e.body!.pos.clone() };
    if (!a || !b) continue; // the other end is far away
    const edge = bend(w, a.at, b.at),
      na = (edge ?? b.at).clone().sub(a.at),
      nb = (edge ?? a.at).clone().sub(b.at),
      d = edge ? na.length() + nb.length() : na.length(),
      over = d - r.long;
    r.line = edge ? [a.at, edge, b.at] : [a.at, b.at];
    if (r.b) rest(e, a.at, b.at);
    if (r.b && !edge) trips(w, e as With<'rope'>, d);
    if (over <= 0 || a.e === b.e) {
      r.strain *= Math.exp(-dt * 20);
      continue;
    }
    na.normalize();
    nb.normalize();
    const f = pull(w, a, b, [na, nb], over, 22, 0, RULES.rope * 4, dt);
    r.strain += (f - r.strain) * Math.min(1, dt * 20);
    tug(a, na, f, dt);
    tug(b, nb, f, dt);
    if (r.strain > RULES.rope || over > 4) {
      w.noise(e.body!.pos, 14, null, hit(w, e));
      w.emit('snapped', { rope: e });
      snap(w, e);
    } else if (!r.b && b.e?.walker && e.item!.in === b.e && f > b.e.body!.mass * RULES.grasp) drop(w, e); // out of their hands
  }
}

/** A rope is gone. From a winch it only comes off. */
function snap(w: World, e: Entity) {
  if (!e.gear) return w.remove(e);
  if (e.rope!.b) loosen(w, e, 'b');
  if (e.rope!.a) loosen(w, e, 'a');
}

/** Whether a rope pulls hard at it. */
export const towed = (w: World, e: Entity) =>
  w.with('rope').some(({ rope: r }) => r.strain > RULES.heave && (r.a?.id === e.id || r.b?.id === e.id));

/** So many kilos hang from it: what it is tied to feels that, and it only holds so much. */
export function strained(w: World, e: Entity, kilos: number, dt: number) {
  const { a, line } = e.rope!,
    s = a && side(w, a);
  if (s?.e && line) shift(w, s, line[1].clone().sub(line[0]).normalize(), kilos * RULES.gravity, dt);
  if (kilos <= CLIMB.holds) return;
  w.noise(e.body!.pos, 14, null, hit(w, e));
  w.emit('snapped', { rope: e });
  snap(w, e);
}

/** Where a rope lies over the edge of the ground, or of a floor, if it does. */
function bend(w: World, a: Vector3, b: Vector3): Vector3 | null {
  const n = Math.min(12, Math.ceil(flat(a, b) * 2)),
    from = Math.max(a.y, b.y) + 0.4,
    decks =
      Math.abs(a.y - b.y) > 1.5 ? w.land.boxesOver(a.clone().lerp(b, 0.5), flat(a, b) / 2 + 0.5).map(structure) : [],
    top = (x: number, z: number) =>
      Math.max(w.land.y(x, z), (decks.length ? topAt(decks, x, z, from - STEP) : null) ?? -1e9);
  let edge: Vector3 | null = null,
    most = 0.02;
  for (let i = 1; i < n; i++) {
    const p = a.clone().lerp(b, i / n),
      over = top(p.x, p.z) - p.y;
    if (over > most) {
      most = over;
      edge = p.setY(p.y + over + 0.25);
    }
  }
  return edge;
}

/** A tied rope is wherever its middle is. */
function rest(e: Entity, a: Vector3, b: Vector3) {
  const o = e.body!;
  o.pos0.copy(o.pos);
  o.pos.copy(a).lerp(b, 0.5);
  o.vel.set(0, 0, 0);
  o.jolt.set(0, 0, 0);
}

/** A hard pull takes people off their feet. */
function tug({ e }: Side, n: Vector3, f: number, dt: number) {
  if (!e?.walker || e.walker.state !== 'up') return;
  const hard = f / e.body!.mass - 22; // more than legs can hold
  if (hard > 0) knock(e, n, Math.min(hard, 60) * dt * 0.22);
}

/** Tight and low, it catches the feet of whoever does not look where they are going. */
function trips(w: World, e: With<'rope'>, d: number) {
  const [a, b] = e.rope.line!;
  if (d < e.rope.long * 0.85 || d < 0.5) return;
  for (const o of w.near(e.body!.pos, d / 2 + 0.5)) {
    const s = o.walker;
    if (!s || o.id === e.rope.a!.id || o.id === e.rope.b!.id || s.state !== 'up' || !s.grounded || s.want.careful)
      continue;
    const p = o.body!.pos,
      v = speed(o),
      q = nearestOn([a, b], p);
    if (v < 1.5 || flat(q, p) > 0.25 || w.t - s.tripped < 0.8) continue;
    const high = q.y - (p.y - o.body!.half.y - s.lift);
    if (high < s.lift * 0.3 || high > s.lift + o.body!.half.y) continue;
    s.tripped = w.t;
    knock(o, { x: o.body!.vel.x / v, z: o.body!.vel.z / v }, RULES.trip * clamp(v / 2.5, 0.6, 1.6));
    w.emit('trip', { who: o });
    const by = e.item?.last;
    if (by && by !== o) grudge(w, o, by, 0.3, 'the rope');
  }
}

/** The place on a rope nearest to something. */
export function nearestOn(line: Vector3[], p: P3) {
  if (line.length < 3) return between(line[0], line[1], p);
  const [q, o] = [between(line[0], line[1], p), between(line[1], line[2], p)];
  return flat(q, p) < flat(o, p) ? q : o;
}

function between(a: Vector3, b: Vector3, p: P3) {
  const ab = b.clone().sub(a),
    k = clamp(new Vector3(p.x - a.x, 0, p.z - a.z).dot(ab) / (ab.lengthSq() || 1), 0, 1);
  return ab.multiplyScalar(k).add(a);
}

/** The place on something nearest to a point, as the thing itself sees it. */
export function surface(t: Entity, p: Vector3): P3 {
  if (t.walker) return { x: 0, y: 0, z: 0 };
  const b = t.body!,
    q = p.clone().sub(b.pos).applyQuaternion(b.q.clone().invert());
  return {
    x: clamp(q.x, -b.half.x, b.half.x),
    y: clamp(q.y, -b.half.y, b.half.y),
    z: clamp(q.z, -b.half.z, b.half.z),
  };
}

/** Metres there are of it. */
export const whole = (rope: Entity) => (rope.gear ? GEAR.cable : RULES.ropeLong);

/** Ties the free end. The first knot leaves the rest of it in your hands, the second pulls it tight. */
export function tie(w: World, rope: Entity, end: End) {
  const r = rope.rope!;
  rope.touched = true;
  const t = end.id === null ? null : w.entities.get(end.id);
  if (t) t.touched = true;
  if (!r.a) {
    r.a = end;
    return;
  }
  const a = side(w, r.a),
    b = side(w, end);
  if (!a || !b) return;
  if (rope.item!.in) drop(w, rope);
  r.b = end;
  const edge = bend(w, a.at, b.at); // as long as the way it lies
  r.long = Math.min(whole(rope), (edge ? a.at.distanceTo(edge) + edge.distanceTo(b.at) : a.at.distanceTo(b.at)) + 0.1);
  rope.body!.rb.setEnabled(false);
  rest(rope, a.at, b.at);
}

/** Undoes one knot. That end is loose again, and lies where it was. */
export function loosen(w: World, rope: Entity, which: 'a' | 'b') {
  const r = rope.rope!,
    end = r[which];
  if (!end) return;
  const strung = !!r.b,
    p = side(w, end)?.at ?? rope.body!.pos.clone();
  if (which === 'a') r.a = r.b;
  r.b = null;
  r.long = whole(rope);
  if (rope.gear) rope.gear.on = false;
  r.strain = 0;
  if (!strung) return;
  const b = rope.body!;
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

/** Tied to the ground there, or to a tree if one is in reach. */
export function peg(w: World, p: P2, from = -Infinity): End {
  const t = w.land.boxesNear(p, 1.1).find(b => b.tree && b.w < 1);
  if (t) return { id: null, p: { x: t.x, y: w.land.y(t.x, t.z) + 0.35, z: t.z }, tree: t.tree };
  return { id: null, p: { x: p.x, y: floorAt(w, p.x, p.z, from) + 0.2, z: p.z } };
}

// Carrying something heavy together. With enough hands on it, it comes off the ground and goes where they go, and everyone
// keeps to a place round it that has something to stand on. That is also how it gets out over a gap: those in front run out of
// ground, move back along it, and the rest hold on until the other end is over something.
import { Quaternion, Vector3 } from 'three';
import { angleDiff, clamp } from '../math';
import { type Deck, decksKnown, decksNear, topAt, under } from './decks';
import { start } from './actions';
import { burden, might } from './hands';
import { whole } from './lashing';
import type { Entity, P2, Rest } from './parts';
import { type Me, known } from './planning';
import { CARRY, RULES } from './rules';
import { route } from './route';
import { hopUp, wade } from './steering';
import { flat, speed, type World } from './world';

/** Whoever has a hand on it and something under their feet. */
const bearers = (t: Entity) =>
  (t.grips ?? []).filter(e => e.walker!.grounded && e.walker!.state === 'up' && !e.item?.in);

/** How much of its weight they can lift between them. From 1 on they carry it, and over that they have hands to spare. */
export function borne(t: Entity) {
  const hands = bearers(t);
  if (t.walker || t.item!.in || hands.length < 2) return 0; // one alone lifts it where they hold it, and the rest hangs down
  return hands.reduce((n, e) => n + might(e), 0) / burden(t) + 1e-6;
}

const up = new WeakSet<Entity>();

/** Whether they have it off the ground. Harder to get it there than to keep it there. */
export function aloft(t: Entity) {
  const is = borne(t) >= (up.has(t) ? CARRY.keep : 1);
  if (is) up.add(t);
  else if (!t.grips?.length) up.delete(t); // put down: next time it takes all of them again
  return is;
}

/** Holds it up as high as their hands, and tilted as they stand. Hands slide along it, so whoever stands beside it cannot pull
 *  it lengthwise: where they cannot walk on, they pass it along. */
export function raise(w: World, t: Entity, dt: number) {
  const hands = bearers(t),
    b = t.body,
    n = hands.length,
    mid = new Vector3(),
    top = Math.max(...hands.map(e => e.body.pos.y));
  for (const e of hands) mid.addScaledVector(e.body.pos, 1 / n);
  let xx: number = CARRY.level,
    zz: number = CARRY.level,
    xz = 0,
    xy = 0,
    zy = 0;
  for (const e of hands) {
    const d = e.body.pos.clone().sub(mid);
    xx += d.x * d.x;
    zz += d.z * d.z;
    xz += d.x * d.z;
    xy += d.x * d.y;
    zy += d.z * d.y;
  }
  const det = xx * zz - xz * xz,
    gx = (xy * zz - zy * xz) / det, // how steep it is where they stand
    gz = (zy * xx - xy * xz) / det,
    high =
      (mid.y + top) / 2 +
      (hands.reduce((k, e) => k + e.body.half.y, 0) / n) * CARRY.clear +
      gx * (b.pos.x - mid.x) +
      gz * (b.pos.z - mid.z) +
      b.half.y,
    v = b.rb.linvel(),
    spin = b.rb.angvel(),
    q = b.rb.rotation(),
    up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion(q.x, q.y, q.z, q.w));
  if (up.y < 0) up.negate();
  const lift = clamp(
      RULES.gravity + (high - b.pos.y) * CARRY.stiff - v.y * CARRY.firm,
      0,
      RULES.gravity * clamp(borne(t), 1, 1.5),
    ),
    turn = up.cross(new Vector3(-gx, 1, -gz).normalize()).multiplyScalar(CARRY.stiff);
  const way = ways.get(t),
    goal = way?.yaw,
    turnTo = goal === undefined ? 0 : clamp(half(angleDiff(yawOf(t), goal)), -0.6, 0.6);
  const { x, z } = way && way.next > w.t - 0.5 ? way.dir : { x: 0, z: 0 }, // someone has it in mind now
    pass = Math.max(0, CARRY.pass * (way?.far ?? 0) - v.x * x - v.z * z) * CARRY.firm * dt;
  b.rb.setLinvel({ x: v.x + x * pass, y: v.y + lift * dt, z: v.z + z * pass }, true);
  for (const o of whole(t))
    if (o !== t && !o.walker?.grounded)
      o.body.rb.applyImpulse({ x: 0, y: RULES.gravity * o.body.mass * dt, z: 0 }, true); // its share of the hands
  b.rb.setAngvel(
    {
      x: spin.x + (turn.x - spin.x * CARRY.firm) * dt,
      y: spin.y + (turnTo * CARRY.stiff * 0.4 - spin.y * CARRY.firm) * dt, // and between them they turn it
      z: spin.z + (turn.z - spin.z * CARRY.firm) * dt,
    },
    true,
  );
}

// ---------- where everyone goes ----------

interface Pose extends P2 {
  yaw: number; // of its long side
}

const yawOf = (t: Entity) => {
  const x = new Vector3(1, 0, 0).applyQuaternion(t.body.q);
  return Math.atan2(-x.z, x.x);
};

export const poseOf = (t: Entity): Pose => ({ x: t.body.pos.x, z: t.body.pos.z, yaw: yawOf(t) });

/** Places round it for this many, on ground they can stand on, each to whoever is nearest.
 *  now: how it is at the moment, if the pose is where it will be next. Everyone keeps the place they have by it, and goes along with
 *  that. By where the places will be, someone beside it could be at the next one already, and stand there for good. */
export function places(w: World, t: Entity, pose: Pose, hands: Entity[], now = pose): Map<number, P2> {
  const { half } = t.body,
    decks = decksNear(w, pose, half.x + 3, t),
    out = new Map<number, P2>(),
    left = [...hands];
  const by = ({ x, z, yaw }: Pose, a: number, b: number): P2 => ({
    x: x + a * Math.cos(yaw) + b * Math.sin(yaw),
    z: z - a * Math.sin(yaw) + b * Math.cos(yaw),
  });
  const turned = (a: number, b: number) => ({ p: by(pose, a, b), was: by(now, a, b) });
  /** Whether there is ground all the way, and not a gap in between. */
  const across = (a: P2, b: P2, feet: number) => {
    const d = flat(a, b);
    for (let k = 0.3; k < d; k += 0.3)
      if (under(w.land, decks, a.x + ((b.x - a.x) * k) / d, a.z + ((b.z - a.z) * k) / d, feet).y < feet - RULES.ledge)
        return false;
    return true;
  };
  for (const row of [0, 1]) {
    if (!left.length) break;
    const r = Math.max(...left.map(e => e.body.half.x)),
      off = CARRY.arm + r + row * CARRY.apart,
      free: ReturnType<typeof turned>[] = [];
    const line = (long: number, put: (k: number) => (typeof free)[0]) => {
      const n = Math.max(1, Math.floor((long * 2) / Math.max(CARRY.apart, r * 2.2)) + 1);
      for (let i = 0; i < n; i++) free.push(put(n < 2 ? 0 : -long + (i / (n - 1)) * long * 2));
    };
    for (const k of [-1, 1]) {
      line(half.x * 0.95, a => turned(a, k * (half.z + off)));
      line(half.z * 0.95, b => turned(k * (half.x + off), b));
    }
    // The furthest from any place chooses first
    const far = (e: Entity) => Math.min(...free.map(({ was }) => flat(was, e.body.pos)));
    for (const e of [...left].sort((a, b) => far(b) - far(a) || a.id - b.id)) {
      const b = e.body,
        feet = b.pos.y - b.half.y - e.walker!.lift,
        high = b.half.y * 2 + e.walker!.lift;
      let best = -1,
        least = Infinity;
      free.forEach(({ p, was }, i) => {
        const on = under(w.land, decks, p.x, p.z, feet),
          steep = !on.deck && w.land.surface(p.x, p.z).n.y < 0.88,
          d = flat(was, b.pos) + (steep ? 3 : 0) + Math.max(0, feet - on.y) * 2;
        if (d >= least || on.y < feet - CARRY.drop || on.deep > high * 0.7 || !across(b.pos, p, feet)) return;
        least = d;
        best = i;
      });
      if (best < 0) continue;
      out.set(e.id, free[best].p);
      free.splice(best, 1);
      left.splice(left.indexOf(e), 1);
    }
  }
  return out;
}

/** What those who carry something have in mind together. Worked out again all the time, so it is never written down. */
interface Way {
  next: number;
  at: Map<number, P2>;
  dir: P2;
  far: number; // and how far, up to a metre
  lost?: boolean; // there is no way they know of
  yaw?: number; // how they mean to turn it
  sliding: boolean; // lined up, and on its way out
  close: number;
  since: number;
  path: P2[]; // to `to`, with something like that in hand
  to: P2;
  look: number; // when that is worked out again
}
const ways = new WeakMap<Entity, Way>();

const wayOf = (t: Entity) => {
  let c = ways.get(t);
  if (!c)
    ways.set(
      t,
      (c = {
        next: 0,
        at: new Map(),
        dir: { x: 0, z: 0 },
        far: 0,
        sliding: false,
        close: 1e9,
        since: 0,
        path: [],
        to: { x: 0, z: 0 },
        look: 0,
      }),
    );
  return c;
};

/** The same way, but down the middle of whatever is narrow, so that there is room for them on both sides. */
function roomy(w: World, t: Entity, path: P2[], from: P2, feet: number): P2[] {
  const out = t.body.half.z + CARRY.arm + 0.3;
  return path.map((q, i) => {
    const a = path[i - 1] ?? from,
      b = path[i + 1] ?? q,
      d = flat(a, b) || 1,
      n = { x: -(b.z - a.z) / d, z: (b.x - a.x) / d },
      decks = decksNear(w, q, out + 2, t);
    if (!decks.length) return q;
    const y = under(w.land, decks, q.x, q.z, feet + 1).y;
    let best = q,
      least = Infinity;
    for (const k of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) {
      let c = Math.abs(k) * 0.1;
      for (const s of [-out, -out / 2, 0, out / 2, out])
        c += Math.max(0, y - under(w.land, decks, q.x + n.x * (k + s), q.z + n.z * (k + s), y).y);
      if (c >= least - 1e-3) continue;
      least = c;
      best = { x: q.x + n.x * k, z: q.z + n.z * k };
    }
    return best;
  });
}

/** With room for all of it if there is any such way, or else squeezing through. */
function overland(w: World, me: Me, t: Entity, to: P2, feet: number): P2[] {
  const p = t.body.pos,
    decks = decksKnown(me, t),
    careful = { ...wade(me), bold: false },
    lying = known(me)
      .filter(
        e => e !== t && e.body && !e.dead && !e.item?.in && !e.walker && e.body.mass > 20 && flat(e.body.pos, to) > 3,
      )
      .filter(e => e.body.pos.y - e.body.half.y < w.land.y(e.body.pos.x, e.body.pos.z) + 0.6) // else it may be the way over
      .map(e => e.body.pos);
  const roomy = route(w.land, p, to, careful, decks, feet, t.body.half.z + CARRY.arm + 1.2, lying);
  return roomy.length ? roomy : route(w.land, p, to, careful, decks, feet);
}

/** Which way it has to go now. With something heavy it pays to know the way before setting out. */
function heading(w: World, me: Me, t: Entity, c: Way, to: P2): P2 {
  const p = t.body.pos;
  if (w.t >= c.look || flat(c.to, to) > 1.5) {
    const had = flat(c.to, to) > 1.5 ? [] : c.path,
      feet = Math.max(...bearers(t).map(e => e.body.pos.y - e.body.half.y - e.walker!.lift)); // whoever is up on it already
    c.to = { x: to.x, z: to.z };
    c.look = w.t + 4;
    if (flat(p, to) < 3) c.path = [];
    else {
      c.path = roomy(w, t, overland(w, me, t, to, feet), p, feet);
      if (!c.path.length) c.path = had; // halfway over something it is hard to see
      c.lost = !c.path.length;
    }
  }
  while (c.path.length > 1 && (flat(p, c.path[0]) < 1.3 || flat(p, c.path[1]) < flat(c.path[0], c.path[1])))
    c.path.shift(); // there, or past it
  if (c.lost && flat(p, to) >= 3) return { x: 0, z: 0 }; // better to stand there than to drop it in the river
  const q = c.path[0] ?? to,
    d = flat(p, q) || 1;
  return { x: (q.x - p.x) / d, z: (q.z - p.z) / d };
}

/** Everyone walks to where their place will be in a moment, and it comes along between them. True once it is there. */
export function march(w: World, me: Me, t: Entity, to: P2, near: number, lay: Rest | null): boolean {
  const c = wayOf(t),
    p = t.body.pos,
    hands = bearers(t),
    boss = [me.agent.boss, w.me].find(e => !!e && hands.includes(e)) ?? null, // you lead, if you have hold of it
    led = !!boss,
    first = hands.find(e => e !== boss && e.agent?.task?.carry === t) === me, // one of them knows the way
    spare = borne(t) - 1,
    i = me.walker.want;
  let there = false;
  if (first) {
    let { x, z } = c.dir,
      yaw = yawOf(t),
      far: number = CARRY.ahead;
    if (led) {
      // after whoever they follow, who has hold of it too
      ({ x, z } = boss.walker!.want);
      far *= 0.6;
    } else if (lay) {
      const from = lay.over ? lay.from : lay,
        d = flat(p, from);
      if (d > 3 && !c.sliding) {
        ({ x, z } = heading(w, me, t, c, from));
        yaw = along(yaw, x, z, t);
        c.close = 1e9;
      } else {
        const turn = half(angleDiff(yaw, lay.yaw));
        if (d < 0.4 && Math.abs(turn) < 0.12) c.sliding = true;
        const goal = c.sliding ? lay : from,
          left = flat(p, goal);
        // Straight along first, and never off to one side
        const a = { x: Math.cos(lay.yaw), z: -Math.sin(lay.yaw) },
          on = (goal.x - p.x) * a.x + (goal.z - p.z) * a.z,
          off = { x: goal.x - p.x - a.x * on, z: goal.z - p.z - a.z * on },
          go = { x: a.x * on + off.x * 2, z: a.z * on + off.z * 2 },
          far1 = Math.hypot(go.x, go.z) || 1;
        x = go.x / far1;
        z = go.z / far1;
        far = Math.min(far, left);
        yaw += clamp(turn, -0.5, 0.5);
        if (left < c.close - 0.1) {
          c.close = left;
          c.since = w.t;
        }
        // Let go while it is still moving, it would slide on into the gap
        there = c.sliding && speed(t) < 0.3 && (left < 0.12 || inPlace(t, lay, w.t - c.since > 1 ? 0.35 : 0.12));
        if (!there && w.t - c.since > 6) {
          c.sliding = false; // back, and try again
          c.close = 1e9;
          c.since = w.t;
        }
      }
    } else {
      there = flat(p, to) < near;
      if (there) far = 0;
      else {
        ({ x, z } = heading(w, me, t, c, to));
        yaw = along(yaw, x, z, t);
      }
    }
    c.dir = { x, z };
    c.far = Math.min(1, far);
    c.yaw = led ? undefined : yaw;
    if (w.t >= c.next) {
      c.next = w.t + 0.1;
      far *= 1 + clamp(spare, 0, 1) * 0.5;
      c.at = places(
        w,
        t,
        { x: p.x + x * far, z: p.z + z * far, yaw },
        hands.filter(e => e !== boss),
        poseOf(t),
      );
    }
  }
  const at = c.at.get(me.id),
    d = at ? flat(at, me.body.pos) : 0;
  i.face = p;
  i.jump = false;
  i.x = at && d > 0.05 ? ((at.x - me.body.pos.x) / d) * Math.min(1, d / 0.35) : 0;
  i.z = at && d > 0.05 ? ((at.z - me.body.pos.z) / d) * Math.min(1, d / 0.35) : 0;
  if (!at && !there) {
    i.x = c.dir.x * 0.7; // no room for them: along with it, so that they do not hold it back
    i.z = c.dir.z * 0.7;
  }
  i.hurry = clamp(Math.max(spare, (d - CARRY.ahead) * 0.8), 0, 1);
  hopUp(w, me, i);
  return there;
}

/** Whether it is where it was to lie, or as good as. slack: metres along it. */
export function inPlace(t: Entity, lay: Rest, slack = 0.35) {
  const p = t.body.pos,
    c = Math.cos(lay.yaw),
    s = -Math.sin(lay.yaw),
    [x, z] = [p.x - lay.x, p.z - lay.z];
  return (
    lay.over &&
    Math.abs(x * c + z * s) < slack &&
    Math.abs(z * c - x * s) < CARRY.aside &&
    Math.abs(half(angleDiff(yawOf(t), lay.yaw))) < 0.25 &&
    p.y > lay.y
  );
}

/** Turned half round it is the same. */
const half = (a: number) => (a > Math.PI / 2 ? a - Math.PI : a < -Math.PI / 2 ? a + Math.PI : a);

/** Long things go lengthwise, so that they fit between other things. */
const along = (yaw: number, x: number, z: number, t: Entity) =>
  t.body.half.x < t.body.half.z * 1.3 || (!x && !z)
    ? yaw
    : yaw + clamp(half(angleDiff(yaw, Math.atan2(-z, x))), -0.4, 0.4);

/** Puts it down, all at once. */
export function setDown(w: World, t: Entity) {
  ways.delete(t);
  for (const e of [...(t.grips ?? [])]) start(w, e, 'release', t);
}

// ---------- where it would lie ----------

/** How something would come to rest there: with an end on either side, if there is a gap it reaches over, else as it is. */
export function restAt(w: World, t: Entity, spots: P2[]): Rest {
  const { half } = t.body;
  if (half.x > half.z * 1.3)
    for (const p of spots) {
      const r = over(w, t, p);
      if (r) return r;
    }
  const p = spots.at(-1)!;
  return { x: p.x, z: p.z, y: standing(w, t, p), yaw: yawOf(t), over: false, from: p };
}

const standing = (w: World, t: Entity, p: P2, decks: Deck[] = decksNear(w, p, 1, t)) =>
  Math.max(w.land.y(p.x, p.z), topAt(decks, p.x, p.z) ?? -1e9);

const CELL = 0.25;

function over(w: World, t: Entity, p: P2): Rest | null {
  const { half, pos } = t.body,
    R = CARRY.reach,
    n = Math.ceil((R + half.x + half.z) / CELL),
    decks = decksNear(w, p, R + half.x + half.z + 1, t),
    high = new Float32Array((2 * n + 1) ** 2);
  for (let i = -n; i <= n; i++)
    for (let k = -n; k <= n; k++)
      high[(i + n) * (2 * n + 1) + k + n] = standing(w, t, { x: p.x + i * CELL, z: p.z + k * CELL }, decks);
  const y = (a: number, b: number) =>
    high[(clamp(Math.round(a / CELL), -n, n) + n) * (2 * n + 1) + clamp(Math.round(b / CELL), -n, n) + n];
  let best: Rest | null = null,
    score = 0;
  for (let a = 0; a < 16; a++) {
    const yaw = (a * Math.PI) / 16,
      c = Math.cos(yaw),
      s = -Math.sin(yaw);
    for (let u = -R; u <= R; u += CELL)
      for (let v = -R; v <= R; v += CELL * 2) {
        const x = u * c - v * s,
          z = u * s + v * c;
        if (Math.hypot(u, v) > R) continue;
        const low = (k: number, side: number) => y(x + k * c - side * s, z + k * s + side * c),
          ends = [-1, 1].map(e =>
            Math.min(low(e * (half.x - 0.1), -half.z * 0.7), low(e * (half.x - 0.1), half.z * 0.7)),
          ),
          top = Math.max(...ends);
        if (Math.abs(ends[0] - ends[1]) > CARRY.even) continue;
        // How much of it lies on something, from each end inwards
        const rest = [-1, 1].map(e => {
          let k = 0;
          while (k < half.x && Math.abs(low(e * (half.x - 0.1 - k), 0) - top) < CARRY.even) k += CELL / 2;
          return k;
        });
        const gap = half.x * 2 - rest[0] - rest[1];
        if (gap < CARRY.gap || Math.min(...rest) < 0.2) continue;
        let clear = true;
        for (let k = -half.x + rest[0] + 0.1; k < half.x - rest[1] - 0.1; k += CELL) {
          const h = low(k, 0);
          if (h > top - CARRY.fall) clear = false; // nothing there worth going over
        }
        if (!clear) continue;
        const good = 2 + Math.min(...rest) - Math.hypot(u, v) * 0.4 - Math.abs(ends[0] - ends[1]);
        if (good <= score) continue;
        score = good;
        const side = Math.sign((pos.x - p.x - x) * c + (pos.z - p.z - z) * s) || 1, // from where it is now
          back = half.x * 2 - rest[side < 0 ? 0 : 1] + CARRY.shy;
        best = {
          x: p.x + x,
          z: p.z + z,
          y: top,
          yaw,
          over: true,
          from: { x: p.x + x + c * side * back, z: p.z + z + s * side * back },
        };
      }
  }
  return best;
}

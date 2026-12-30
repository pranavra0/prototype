// Getting from one place to another, round walls, drops and other people.
import { rnd, angleDiff } from '../math';
import type { P2, Entity } from './parts';
import { RULES } from './rules';
import { type World, flat, speed } from './world';
import { seek, type Wade } from './route';
import { type Deck, decksKnown, decksNear, topAt, under } from './decks';

/** How deep someone will go: to the waist, or anywhere if they are brave. */
export const wade = (me: Entity): Wade => ({
  deep: (me.body.half.y * 2 + me.walker!.lift) * 0.5,
  bold: me.walker!.temper.brave > 0.6 || me.body.sub > 0.5, // already in it
});

/** Heads for a point, round walls and away from drops. */
export function go(w: World, me: Entity, to: P2, hurry: number, near = 0.5) {
  const m = me.walker!.legs,
    b = me.body,
    i = me.walker!.want,
    d = flat(b.pos, to),
    feet = b.pos.y - b.half.y - me.walker!.lift,
    off = Math.abs(feet - (to.on ?? feet)); // floors between here and there
  if (d < near && off < 1.2) {
    m.lost = 0;
    i.x = i.z = 0;
    return true;
  }
  if (w.t >= m.next) {
    m.next = w.t + rnd(0.18, 0.28);
    const via = wayRound(w, me, to, d, off > 1.2),
      straight = Math.atan2(via.x - b.pos.x, via.z - b.pos.z),
      was = Math.atan2(m.x, m.z);
    const lying = w.near(b.pos, 2.5).filter(
      o =>
        o !== me.walker!.towing &&
        !o.item?.in &&
        !o.walker &&
        o.body.mass > 6 &&
        flat(o.body.pos, to) > 1 &&
        o.body.pos.y - o.body.half.y < w.land.y(o.body.pos.x, o.body.pos.z) + 0.6, // else it may be the way over
    );
    const { deep: waist, bold } = wade(me),
      deep = via === to ? waist : waist * 1.4; // a route has already seen to that, more or less
    let best = straight,
      score = 1e9;
    const decks = decksNear(w, b.pos, 4),
      on = (x: number, z: number) => under(w.land, decks, x, z, feet);
    if (speed(me) < 0.4) m.still += 0.23;
    else m.still = 0;
    if (m.still > 0.4) hopUp(w, me, { x: Math.sin(straight), z: Math.cos(straight) }, decks);
    for (const o of [0, 0.4, -0.4, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2]) {
      const a = straight + o + (m.still > 1.5 ? rnd(-1, 1) : 0),
        x = Math.sin(a),
        z = Math.cos(a),
        far = via.on === undefined ? Math.min(3, d) : Math.max(0.8, Math.min(3, flat(b.pos, via))); // up there, no further than the next step
      let c = Math.abs(o) + Math.abs(angleDiff(was, a)) * 0.25;
      if (c >= score) continue; // it only gets worse from here
      for (const l of lying) {
        const dx = l.body.pos.x - b.pos.x,
          dz = l.body.pos.z - b.pos.z,
          on = dx * x + dz * z;
        if (on > 0 && on < far && Math.abs(dx * z - dz * x) < b.half.x + l.body.half.x + 0.15) c += 1.5; // round it, not through it
      }
      for (const k of [0.5, 1]) {
        const X = b.pos.x + x * far * k,
          Z = b.pos.z + z * far * k,
          deck = decks.length > 0 && on(X, Z).deck;
        if (!deck && w.land.surface(X, Z).n.y < 0.74 && via === to) c += 2.5; // a route has already seen to that
      }
      if (c >= score) continue;
      const { drop, wet, end } = along(w, decks, b.pos, x, z, far, feet);
      if (drop) c += 6;
      if (wet > deep) c += !bold ? 6 : decks.length ? 1.6 : 0.3; // nobody gets wet for nothing
      if (c >= score) continue;
      const up = (end - feet + 0.25) / far; // along the ground, or a hill looks like a wall
      if (
        w.land.postsNear({ x: b.pos.x + (x * far) / 2, z: b.pos.z + (z * far) / 2 }, far / 2 + 0.5).length &&
        w.phys.castRay(w.ray(b.pos, { x, y: up, z }), far + b.half.x, true, w.R.QueryFilterFlags.ONLY_FIXED)
      )
        c += 2;
      if (c < score) {
        score = c;
        best = a;
      }
    }
    m.x = Math.sin(best);
    m.z = Math.cos(best);
    const ahead = b.half.z + 0.9;
    m.wait = !bold && on(b.pos.x + m.x * ahead, b.pos.z + m.z * ahead).deep > deep;
    const over = Math.min(3, d),
      shy = !bold && on(b.pos.x + Math.sin(straight) * over, b.pos.z + Math.cos(straight) * over).deep > deep;
    if (shy && !m.path.length && w.t - m.moan > 25) {
      m.moan = w.t;
      w.emit('balked', { who: me });
    }
  }
  if (m.wait) {
    i.x = i.z = 0;
    i.face = to;
    return false;
  }
  i.x = m.x;
  i.z = m.z;
  const steep = w.land.surface(b.pos.x + m.x * 0.8, b.pos.z + m.z * 0.8).n.y < 0.84;
  i.hurry = steep ? 0 : hurry;
  i.careful ||= (steep || (b.sub > 0.15 && b.sub < 0.6)) && me.walker!.temper.care > 0.25; // the rest find out
  keepRight(w, me);
  return false;
}

/** What it is like to walk that way: a drop, how deep it gets, and how high they end up. */
function along(w: World, decks: Deck[], p: P2, x: number, z: number, far: number, feet: number) {
  let end = feet,
    wet = 0,
    drop = false;
  const step = decks.length ? 0.4 : far / 2;
  for (let k = step; k < Math.max(far, 0.4) + 0.01; k += step) {
    const on = under(w.land, decks, p.x + x * k, p.z + z * k, end);
    if (decks.length && on.y < end - RULES.ledge) drop = true;
    wet = Math.max(wet, on.deep);
    end = on.y;
  }
  return { drop, wet, end };
}

/** Whatever they were about to do, or whoever they made way for: not over the edge, but along it, or back from it if they are too
 *  close. Whoever only stopped there would stand there for good, and everyone behind them too. Unless they are stuck up there. */
export function mindEdge(w: World, me: Entity) {
  const i = me.walker!.want,
    b = me.body,
    k = Math.hypot(i.x, i.z);
  if (!me.walker!.grounded || me.walker!.legs.still > 8) return;
  let decks: Deck[] | undefined; // mostly nobody has to know
  const feet = b.pos.y - b.half.y - me.walker!.lift,
    low = (x: number, z: number) =>
      w.land.y(x, z) < feet - RULES.ledge &&
      under(w.land, (decks ??= decksNear(w, b.pos, 3)), x, z, feet).y < feet - RULES.ledge,
    v = speed(me);
  if (v > 0.5 && low(b.pos.x + b.vel.x * 0.25, b.pos.z + b.vel.z * 0.25)) {
    i.x = -b.vel.x / v; // too fast: lean back
    i.z = -b.vel.z / v;
    i.hurry = 0;
  } else if (k > 0.05) {
    const a = Math.atan2(i.x, i.z),
      safe = [0, 0.4, -0.4, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2].find(
        o => !low(b.pos.x + Math.sin(a + o) * 0.4, b.pos.z + Math.cos(a + o) * 0.4),
      );
    if (safe === 0) return;
    i.x = safe === undefined ? 0 : Math.sin(a + safe) * k;
    i.z = safe === undefined ? 0 : Math.cos(a + safe) * k;
    i.hurry = 0;
  }
}

const HOP = 0.45; // metres more than a step that a jump gets them up
/** Up onto what is in front of them, if their legs are too short for it. */
export function hopUp(w: World, me: Entity, dir: P2, decks?: Deck[]) {
  if (speed(me) > 0.4 || Math.hypot(dir.x, dir.z) < 0.5) return;
  const b = me.body,
    ahead = b.half.x + 0.25,
    feet = b.pos.y - b.half.y - me.walker!.lift,
    top = topAt(decks ?? decksNear(w, b.pos, 2), b.pos.x + dir.x * ahead, b.pos.z + dir.z * ahead, feet + HOP);
  if (top !== null && top - feet > me.walker!.lift * 0.6) me.walker!.want.jump = true;
}

const pick = ({ x, z, on }: P2): P2 => ({ x, z, on: typeof on === 'number' ? on : undefined });

/** Somebody is thinking about the way. A little every step, one after the other. */
export function thinking(w: World) {
  const s = w.seeks[0];
  if (!s) return;
  const { done, value } = s.who.dead ? { done: true, value: [] } : s.way.next();
  if (!done) return;
  w.seeks.shift();
  s.then(value as P2[]);
}

/** Something big was put down there, so there may be a way over now: whoever is near looks for one once more. */
export function lookAgain(w: World, e: Entity) {
  if (Math.max(e.body.half.x, e.body.half.z) < 1) return;
  for (const { body, walker } of w.with('agent'))
    if (flat(body!.pos, e.body.pos) < RULES.over)
      Object.assign(walker!.legs, { path: [], lost: 0, round: 0, since: w.t });
}

/** No closer for a while: something is in the way. Look for the way round it, and follow that for a time. */
function wayRound(w: World, me: Entity, to: P2, d: number, floors: boolean): P2 {
  const m = me.walker!.legs,
    p = me.body.pos;
  const feet = p.y - me.body.half.y - me.walker!.lift;
  if (w.t < m.round && m.still > 3 && m.path.length) {
    // Too narrow, or something is in the way that nobody could know of: not through there again
    const [q] = m.path,
      k = Math.min(1, 1.2 / (flat(p, q) || 1));
    m.shut = [
      ...(m.shut ?? []).filter(o => w.t < o.until).slice(-7),
      { x: p.x + (q.x - p.x) * k, z: p.z + (q.z - p.z) * k, until: w.t + 90 },
    ];
    m.path = [];
    m.round = m.still = 0;
    m.close = d;
    m.since = -9;
  }
  if (w.t < m.round) {
    for (let k = Math.min(3, m.path.length - 1); k >= 0; k--) {
      const { on } = m.path[k];
      if (flat(p, m.path[k]) > (on === undefined ? 1.6 : 0.7) || Math.abs((on ?? feet) - feet) > 0.6) continue;
      m.path.splice(0, k + 1);
      break;
    }
    const [next] = m.path,
      off = next?.on !== undefined && (flat(p, next) > 5 || Math.abs(next.on - feet) > 3); // they fell, or went past
    if (next && !off && !(floors && m.still > 3)) return next;
    if (m.path.length && !(m.path[0].on !== undefined && flat(p, m.path[0]) > 5)) m.lost += 2; // it looked better than it is
    m.path = [];
    m.round = 0;
    m.close = d;
    m.since = w.t;
  }
  if (m.since < 1e9 && (d < m.close - 1 || d > m.close + 25 || w.t - m.since > 20)) {
    m.close = d;
    m.since = w.t; // when they were last getting somewhere
  }
  if (w.t - m.since > (floors ? 0.4 : 2.5) && (d > 4 || floors)) {
    m.since = 1e9; // until they have thought of something
    w.seeks.push({
      who: me,
      way: seek(
        w.land,
        { x: p.x, z: p.z },
        { ...pick(to) },
        wade(me),
        decksKnown(me),
        feet,
        0,
        [],
        (m.shut ?? []).filter(o => w.t < o.until),
      ),
      then: path => {
        m.path = path;
        m.round = path.length ? w.t + 25 : 0;
        if (!path.length && floors) m.lost++;
        m.since = w.t + rnd(0, 1.5) + (floors ? 1 + m.lost * 3 : 0); // less often if there is no way
      },
    });
  }
  return to;
}

/** Go round people rather than through them. */
function keepRight(w: World, me: Entity) {
  const i = me.walker!.want,
    p = me.body.pos;
  for (const o of w.near(p, 0.8 + me.body.half.x + me.walker!.temper.care * 0.7)) {
    if (o === me || !o.walker || o.item?.in) continue;
    const dx = o.body.pos.x - p.x,
      dz = o.body.pos.z - p.z,
      d = Math.hypot(dx, dz),
      r = 0.8 + me.body.half.x + me.walker!.temper.care * 0.7;
    if (d > r || d < 0.01 || (dx * i.x + dz * i.z) / d < 0.2) continue;
    const k = (1 - d / r) * 1.4,
      x = i.x,
      z = i.z;
    i.x += -z * k * 0.8 - (dx / d) * k * 0.5;
    i.z += x * k * 0.8 - (dz / d) * k * 0.5;
  }
  const m = Math.hypot(i.x, i.z);
  if (m > 1) {
    i.x /= m;
    i.z /= m;
  }
}

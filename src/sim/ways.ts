// Going far. A few spots are joined by ways, and whoever has somewhere to be plans along those, or straight across the wild.
// Only the goal is ever kept: the plan is made again whenever it turns out not to work. They believe a way is open until they
// see that it is not, and then remember that for a while.
import type { P2, P3, Trip } from './parts';
import type { Me } from './planning';
import { decksKnown, STEP, under } from './decks';
import { passable } from './crossings';
import { RULES, TOWNS } from './rules';
import { JOINED } from './trails';
import { flat, type World } from './world';
import { rnd } from '../math';
import { wade } from './steering';

const FAR = new Set(['long', 'trek', 'home', 'lead']); // what they go far for
const AHEAD = 10, // metres they look along a way
  LOOK = 4, // and between two points of the country beyond
  STRIDE = 0.4,
  SIDES = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.5, -1.5]; // metres off the middle of a way that are still on it

const nearest = (pts: P2[], p: P2) => pts.reduce((k, q, i) => (flat(q, p) < flat(pts[k], p) ? i : k), 0);

const pace = (me: Me) => RULES.wild + me.walker.temper.care * 0.5; // what a metre with nothing to follow counts for

/** What it takes to go straight there, with nothing to follow. Anyone can see a cliff or a river from afar. */
function across(w: World, me: Me, a: P2, b: P2) {
  const d = flat(a, b),
    { land } = w,
    { deep, bold } = wade(me);
  let bad = false,
    y = land.y(a.x, a.z);
  for (let k = LOOK; k < d && !bad; k += LOOK) {
    const x = a.x + ((b.x - a.x) * k) / d,
      z = a.z + ((b.z - a.z) * k) / d,
      h = land.y(x, z);
    bad = Math.abs(h - y) > LOOK * RULES.foothold || (!bold && land.depth(x, z) > deep);
    y = h;
  }
  return d * pace(me) + (bad ? RULES.ford : 0);
}

/** One way to get to a spot, or to the end of it all. */
interface Lead {
  spot: number; // GOAL: where they want to be
  cost: number; // at least
  wild: [P2, P2] | null; // the part of it straight across, that nobody has looked at yet
  legs: P2[];
  before: Lead | null;
  way: number;
}
const GOAL = -1;

/** The least trouble from here to there, as far as they know. Only what may still turn out best is looked at closely, for the
 *  valley is wide. */
function plan(w: World, me: Me, to: P2): Trip {
  const { spots, ways } = w.land.web,
    here = { x: me.body.pos.x, z: me.body.pos.z },
    done = new Set<number>(),
    open: Lead[] = [];
  const cross = (spot: number, a: P2, b: P2, more: number, legs: P2[], before: Lead | null, way: number) =>
    open.push({ spot, cost: flat(a, b) * pace(me) + more, wild: [a, b], legs, before, way });
  cross(GOAL, here, to, 0, [to], null, -1);
  spots.forEach((p, i) => cross(i, here, p, 0, [p], null, -1));
  ways.forEach((way, n) => {
    if (me.agent.shut.has(n) || !passable(w, way)) return;
    const k = nearest(way.pts, here),
      share = k / (way.pts.length - 1 || 1);
    cross(way.a, here, way.pts[k], way.long * share, way.pts.slice(0, k + 1).reverse(), null, n);
    cross(way.b, here, way.pts[k], way.long * (1 - share), way.pts.slice(k), null, n);
  });
  for (;;) {
    const l = open.reduce((a, b) => (b.cost < a.cost ? b : a));
    if (l.wild) {
      const [a, b] = l.wild;
      l.cost += across(w, me, a, b) - flat(a, b) * pace(me);
      l.wild = null;
      continue;
    }
    if (l.spot === GOAL) {
      const legs: Trip['legs'] = [];
      for (let o: Lead | null = l; o; o = o.before) legs.unshift({ pts: o.legs, way: o.way });
      return { to, legs, close: Infinity, since: w.t, seen: w.t };
    }
    open.splice(open.indexOf(l), 1);
    if (done.has(l.spot)) continue;
    done.add(l.spot);
    cross(GOAL, spots[l.spot], to, l.cost, [to], l, -1);
    ways.forEach((way, n) => {
      if (me.agent.shut.has(n) || !passable(w, way) || (way.a !== l.spot && way.b !== l.spot)) return;
      const on = way.a === l.spot;
      open.push({
        spot: on ? way.b : way.a,
        cost: l.cost + way.long,
        wild: null,
        legs: on ? way.pts : [...way.pts].reverse(),
        before: l,
        way: n,
      });
    });
  }
}

/** Where along these points it stops being possible, starting at that height. Null: not as far as they can see. */
function barred(w: World, me: Me, pts: P2[], y: number): P3 | null {
  const { deep, bold } = wade(me),
    decks = decksKnown(w, me, pts[0], AHEAD + 4);
  let a = pts[0],
    far = 0;
  for (const b of pts.slice(1)) {
    const d = flat(a, b),
      n = Math.ceil(d / STRIDE);
    for (let i = 1; i <= n; i++) {
      if ((far += d / n) > AHEAD) return null;
      const x = a.x + ((b.x - a.x) * i) / n,
        z = a.z + ((b.z - a.z) * i) / n,
        on = under(w.land, decks, x, z, y),
        drop = y - on.y > 1.2 && !(bold && on.deep > 0.5);
      if (on.y > y + STEP || drop || (on.deep > deep && !bold)) return { x, y, z };
      y = on.y;
    }
    a = b;
  }
  return null;
}

/** The same way, but some metres to the side. */
const beside = (pts: P2[], by: number) =>
  by
    ? pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(pts.length - 1, i + 1)],
          d = flat(a, b) || 1;
        return { x: p.x - ((b.z - a.z) / d) * by, z: p.z + ((b.x - a.x) / d) * by };
      })
    : pts;

/** How far to the side of a way it goes on, or where it stops if it does not anywhere. from: where they come from, if not from
 *  the way itself. */
function gone(w: World, me: Me, pts: P2[], y: number, from: P2 | null): number | P3 {
  let first: P3 | null = null;
  for (const by of SIDES) {
    const at = barred(w, me, [...(from ? [from] : []), ...beside(pts, by)], y);
    if (!at) return by;
    first ??= at;
  }
  return first!;
}

/** Whoever comes by and sees that a way is open again knows it from then on. */
function reopened(w: World, me: Me) {
  let news = false;
  for (const [n, s] of me.agent.shut) {
    if (s.until > w.t) {
      if (flat(s.at, me.body.pos) > AHEAD) continue;
      const { pts } = w.land.web.ways[n],
        k = nearest(pts, s.at),
        there = pts.slice(Math.max(0, k - 3), k + 4), // either side of it
        [p] = there;
      if (typeof gone(w, me, there, under(w.land, decksKnown(w, me, p, 2), p.x, p.z, Infinity).y, null) !== 'number')
        continue;
    }
    me.agent.shut.delete(n);
    news = true;
  }
  return news;
}

/** It does not go on here. They remember that, and are at a loss for a moment. */
function shut(w: World, me: Me, way: number, at: P3) {
  const A = me.agent;
  if (way >= 0) A.shut.set(way, { at, until: w.t + RULES.shut });
  else if (A.task?.key !== 'long') {
    // off to one side, and from there again
    for (let k = 0; k < 8 && !A.aside; k++) {
      const a = rnd(0, 6.283),
        d = rnd(10, 24),
        p = { x: at.x + Math.sin(a) * d, z: at.z + Math.cos(a) * d };
      if (w.land.firm(p)) A.aside = { p, until: w.t + 22 };
    }
  } else if (A.want) {
    A.want.rest = w.t + RULES.later;
    w.emit('gaveUp', { who: me });
  }
  A.trip = null;
  A.freeze = w.t + RULES.puzzled * 0.9;
  A.turn = { t: w.t + RULES.puzzled * 0.5, to: A.want?.p ?? at };
  A.lost = w.t + RULES.puzzled;
  me.walker.gaze = me.body.pos.clone().set(at.x, at.y, at.z);
  me.walker.gazeUntil = A.freeze;
  w.emit('blocked', { who: me, at });
}

/** The next point to walk to on the way there. Null if they have run out of ideas for now. */
export function onward(w: World, me: Me, to: P2): P2 | null {
  const A = me.agent,
    p = me.body.pos,
    { legs } = me.walker;
  if (w.t < A.freeze) return null; // taking it in
  if (A.aside && (w.t > A.aside.until || flat(A.aside.p, p) < 2.5)) A.aside = undefined;
  if (A.aside) return A.aside.p;
  if (reopened(w, me)) A.trip = null;
  let t = A.trip;
  if (!t || flat(t.to, to) > 1) t = A.trip = plan(w, me, to);
  if (w.t - t.seen > 1.5 || !FAR.has(A.task?.key ?? '')) t.since = w.t; // they are at something else
  t.seen = w.t;
  const next = () => {
    t.legs.shift();
    t.close = Infinity;
  };
  while (t.legs.length > 1 && flat(p, t.legs[0].pts[t.legs[0].pts.length - 1]) < 2) next();
  const { way } = t.legs[0];
  let { pts } = t.legs[0];
  const k = nearest(pts, p);
  if (way >= 0 && flat(p, pts[k]) < 3) {
    const found = gone(w, me, pts.slice(k + 1), p.y - me.body.half.y - me.walker.lift, p);
    if (typeof found !== 'number') {
      shut(w, me, way, found);
      return null;
    }
    pts = beside(pts, found);
  }
  const far = flat(p, pts[k]) + pts.slice(k + 1).reduce((n, q, i) => n + flat(q, pts[k + i]), 0);
  if (far < t.close - 1) {
    t.close = far;
    t.since = w.t;
    legs.close = 1e9; // so it does not look like standing still, though the point moves along with them
    legs.since = w.t;
  } else if (w.t - t.since > RULES.stuck) {
    shut(w, me, way, { x: p.x, y: p.y, z: p.z });
    return null;
  }
  let i = k;
  while (i < pts.length - 1 && flat(p, pts[i]) < 5) i++;
  return pts[i];
}

/** Which way they go from one to the other: along the paths, and not past him unless that is where they are from or going to.
 *  Null: they cannot. */
export function between(w: World, a: { home: P2; id?: string }, b: { home: P2; id?: string }): P2[] | null {
  const { spots, ways } = w.land.web,
    his = a.id === 'his' || b.id === 'his',
    at = (t: { home: P2; id?: string }) => spots.findIndex(p => flat(p, t.home) < (t.id === 'his' ? 14 : JOINED)),
    [from, to] = [at(a), at(b)],
    cost = spots.map((_, i) => (i === from ? 0 : Infinity)),
    by = spots.map(() => -1),
    open = new Set(spots.keys());
  while (open.size) {
    const i = [...open].reduce((m, j) => (cost[j] < cost[m] ? j : m));
    open.delete(i);
    if (i === to || cost[i] === Infinity) break;
    ways.forEach((way, n) => {
      if ((way.his && !his) || !passable(w, way) || (way.a !== i && way.b !== i)) return;
      const o = way.a === i ? way.b : way.a;
      if (cost[i] + way.long < cost[o]) ((cost[o] = cost[i] + way.long), (by[o] = n));
    });
  }
  if (from < 0 || to < 0 || cost[to] === Infinity) return null;
  const via: P2[] = [];
  for (let i = to; i !== from;) {
    const way = ways[by[i]],
      pts = way.b === i ? [...way.pts].reverse() : way.pts,
      n = Math.max(1, Math.round(way.long / TOWNS.stage));
    for (let k = 1; k <= n; k++) via.unshift({ ...pts[Math.round((k / n) * (pts.length - 1))] });
    i = way.a === i ? way.b : way.a;
  }
  return via.slice(1); // it starts where they are
}

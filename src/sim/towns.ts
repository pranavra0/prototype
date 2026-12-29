// How camps get on. What one has is what lies by its fire, and what it makes, uses or sends away is a real thing that comes from
// there or goes there. Near you they do all of it themselves (wants.ts). Far off it goes on in rough strokes, four times a day.
import { rnd, seeded } from '../math';
import type { Entity, Goods, P2, Trek } from './parts';
import { KEEPERS } from './keepers';
import { regionOf } from './land';
import { yearn } from './loads';
import { file, replan, spotOf, unfile } from './life';
import * as make from './make';
import { placedNear } from './sites';
import { type Rec, write } from './records';
import { onwards } from './residents';
import { RULES, TOWNS } from './rules';
import { JOINED } from './trails';
import type { Place } from './valley';
import { at, flat, type World } from './world';

export interface Town {
  id: string; // the same as its place in the valley
  p: P2; // where its fire is
  folk: number[]; // who lives there, by id
  makes: Goods | null; // what they go out for
  none: Goods | null; // and what they seldom find
  feeds: boolean; // a vehicle or a machine stands near
  tick: number; // quarters of a day it has been through
  lit: boolean; // there was wood for the fire
  meals: number; // still to be had today
  bad: number; // days short of something, one after another
  good: number; // and days without want
  coming: [Goods, number][]; // what somebody is on the way with, and until when that counts
}

/** Something that lies there, whether or not it is real just now. */
interface Lot {
  id: number;
  kind: string;
  e?: Entity;
  r?: Rec;
}

const LIGHT: Goods[] = ['wood', 'fuel', 'food', 'crate', 'rope'], // what one person can carry
  keyAt = (p: P2) => regionOf(p.x) + ',' + regionOf(p.z);

/** Regions within r metres. */
function round(p: P2, r: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = regionOf(p.x - r); i <= regionOf(p.x + r); i++)
    for (let k = regionOf(p.z - r); k <= regionOf(p.z + r); k++) out.push([i, k]);
  return out;
}

const level = (w: World, p: P2, y: number) =>
  p.on === undefined || y < w.land.y(p.x, p.z) + 0.1 || Math.abs(y - p.on) < 3;

/** What lies within so far of a place, and nobody has in hand. */
export function lots(w: World, p: P2, r: number = TOWNS.yard): Lot[] {
  const out: Lot[] = [];
  for (const e of w.near(p, r))
    if (e.item && !e.walker && !e.item.in && !e.stuff?.burning && !e.rope?.a && level(w, p, at(e).y))
      out.push({ id: e.id, kind: e.look, e });
  for (const [i, k] of round(p, r))
    for (const o of w.notes.get(i + ',' + k)?.recs ?? [])
      if (!o.walker && !o.burning && !o.rope && flat(spotOf(o), p) < r && level(w, p, o.at[1]))
        out.push({ id: o.id, kind: o.look, r: o });
  return out;
}

export const countOf = (l: Lot[], kind: Goods) => l.filter(o => o.kind === kind).length;

const uses = (t: Town): Goods[] => (t.feeds ? ['wood', 'food', 'fuel'] : ['wood', 'food']);

/** What it uses, and has next to none of. */
export const lacks = (t: Town, l: Lot[]) => uses(t).filter(k => countOf(l, k) < TOWNS.few);

/** Off the ground and onto paper, for somebody to carry off. */
function take(w: World, o: Lot): Rec {
  let r = o.r;
  if (o.e) {
    r = write(w, o.e);
    w.forget(o.e);
  } else unfile(w, r!);
  if (w.seeded(r!.id)) w.gone.add(r!.id);
  r!.touched = true;
  return r!;
}

const fresh = (w: World, look: Goods, p: P2): Rec => ({
  id: w.next++,
  look,
  name: look,
  t: w.t,
  at: [p.x, p.on ?? 0, p.z],
  touched: true,
});

const person = (w: World, id: number) => {
  const e = w.entities.get(id);
  return e?.agent && !e.dead ? e.agent : w.written.get(id)?.agent;
};

/** The town someone belongs to, as long as they do. */
export const townOf = (w: World, a: { want?: { den?: string } | null } | undefined) =>
  a?.want?.den ? w.towns.get(a.want.den) : undefined;

// ---------- the beginning ----------

/** The people of every camp, and what they have. Once, in a new valley. */
export function settle(w: World) {
  for (const [i, c] of (w.land.valley?.camps ?? []).entries())
    seeded(w.land.hash(i, 0, 903) * 2 ** 32, () => {
      const t = found(w, c, Math.round(rnd(...KEEPERS.camp.many)) + (c.big ? 2 : 0));
      for (const [kind, n] of stock(c))
        for (let k = 0; k < n; k++) {
          const a = rnd(0, 6.283),
            d = kind === 'fuel' ? rnd(5, 5.9) : rnd(2.2, 4.4); // not by the fire, if they can help it
          file(w, fresh(w, kind, { x: c.x + Math.sin(a) * d, z: c.z + Math.cos(a) * d }));
        }
      t.feeds = feeding(w, t);
      const folk = t.folk.map(id => w.written.get(id)!),
        out = yearn(w, t, folk);
      if (!out) return;
      unfile(w, out);
      delete out.plan;
      file(w, out);
    });
}

/** What a camp begins with: enough for a day or two, and much of what it makes. */
const stock = (c: Place): [Goods, number][] => [
  ['wood', c.makes === 'wood' ? 6 : 3],
  ['food', c.makes === 'food' ? 6 : 3],
  ...(c.makes === 'wood' || c.makes === 'food' ? [] : [[c.makes, 4] as [Goods, number]]),
];

/** From now on there is a camp there, with so many people. */
function found(w: World, c: Place, many: number) {
  const p = { x: c.x, z: c.z },
    t: Town = {
      ...{ id: c.id, p, folk: [], makes: c.makes, none: c.none, feeds: false },
      ...{ tick: quarter(w, c.id), lit: true, meals: 0, bad: 0, good: 0, coming: [] },
    };
  w.towns.set(t.id, t);
  for (let i = 0; i < many; i++)
    join(w, t, { x: c.x + Math.sin(i * 2.4) * 2.4, z: c.z + Math.cos(i * 2.4) * 2.4 }, false);
  return t;
}

/** Somebody new lives there from now on. */
function join(w: World, t: Town, from: P2, live: boolean) {
  const e = make.stranger(w, from, { ...t.p }, t.folk.length < 2 ? rnd(0.85, 1.25) : undefined), // two who can lift a log
    { temper } = e.walker!;
  e.agent!.want = { what: 'keep', p: { ...t.p }, about: 'tower', since: w.t, rest: 0, den: t.id };
  temper.shy = Math.min(0.2, temper.shy);
  e.touched = true;
  t.folk.push(e.id);
  if (live) return;
  const r = write(w, e);
  w.forget(e);
  file(w, r);
}

/** Is there anything near that runs on fuel? */
function feeding(w: World, t: Town) {
  const r = TOWNS.near;
  if (w.near(t.p, r).some(e => e.van || e.maker)) return true;
  return round(t.p, r).some(
    ([i, k]) =>
      placedNear(w.land, i, k).some(p => p.what !== 'tank' && flat(p, t.p) < r) ||
      w.notes.get(i + ',' + k)?.recs.some(o => (o.fuel !== undefined || o.maker) && flat(spotOf(o), t.p) < r),
  );
}

// ---------- how a day goes ----------

/** Quarters of a day since the beginning. Each camp has its own idea of the time, so they do not all come at once. */
function quarter(w: World, den: string) {
  let h = 0;
  for (let i = 0; i < den.length; i++) h = (h * 31 + den.charCodeAt(i)) % 97;
  return Math.floor((w.days + w.clock) * 4 - (h / 97) * 0.8);
}

/** Twice a second: sees to those whose time has come. */
export function townLife(w: World) {
  for (const t of [...w.towns.values()]) {
    const now = quarter(w, t.id);
    if (now <= t.tick) continue;
    t.tick = now;
    pass(w, t);
  }
}

/** A quarter of a day goes by: they look for things, eat, and sit by the fire twice. Then it shows how that went. */
function pass(w: World, t: Town) {
  const part = ((t.tick % 4) + 4) % 4,
    live = w.live.has(keyAt(t.p));
  t.folk = t.folk.filter(id => {
    const a = person(w, id);
    return a && !('boss' in a ? a.boss : a.yours) && a.want?.den === t.id;
  });
  if (!t.folk.length) return over(w, t);
  if (part === 0) {
    t.feeds = feeding(w, t);
    t.meals = Math.ceil(t.folk.length / TOWNS.eat);
  }
  if (!live) {
    if (part > 0) eat(w, t);
    if (part === 3 || (part === 2 && t.folk.length > TOWNS.eat)) burn(w, t); // a big fire takes more
  } else if (part === 3) t.lit = w.camps.some(c => flat(c.p, t.p) < 9);
  if (part < 2) send(w, t);
  if (part === 3) evening(w, t, live);
}

function eat(w: World, t: Town) {
  for (const o of lots(w, t.p)) {
    if (t.meals <= 0) return;
    if (o.kind !== 'food') continue;
    take(w, o);
    t.meals--;
  }
}

function burn(w: World, t: Town) {
  const log = lots(w, t.p).find(o => o.kind === 'wood');
  t.lit = !!log;
  if (log) take(w, log);
}

function over(w: World, t: Town) {
  w.towns.delete(t.id);
  w.emit('town', { what: 'over', town: t.id });
}

/** One of them has had enough, and becomes somebody on their way to somewhere. */
function off(w: World, t: Town, id: number) {
  const e = w.entities.get(id),
    r = w.written.get(id),
    want = onwards(w, t.p, rnd(0, 1));
  if (e?.agent) Object.assign(e.agent, { want, trek: null });
  else if (r?.agent) {
    replan(w, r, () => {
      delete r.agent!.trek;
      if (want) r.agent!.want = want;
      else delete r.agent!.want;
    });
  }
}

function evening(w: World, t: Town, live: boolean) {
  const poor = !t.lit || t.meals > 0;
  t.bad = poor ? t.bad + 1 : 0;
  t.good = poor ? 0 : t.good + 1;
  if (t.bad >= TOWNS.bad && t.folk.length > TOWNS.stay) {
    const id = t.folk.pop()!;
    off(w, t, id);
    w.emit('town', { what: 'left', town: t.id });
  } else if (
    t.folk.length < KEEPERS.camp.many[0] ? rnd(0, 1) < TOWNS.over : t.good >= TOWNS.good && t.folk.length < TOWNS.full
  ) {
    const from = live ? comesFrom(w, t.p) : t.p;
    if (!from) return;
    join(w, t, from, live);
    t.good = 0;
    w.emit('town', { what: 'came', town: t.id });
  }
}

/** Out of your sight, and somewhere to walk from. */
export function comesFrom(w: World, to: P2): P2 | null {
  for (let k = 0; k < 24; k++) {
    const a = rnd(0, 6.283),
      d = rnd(40, 62),
      q = { x: to.x + Math.sin(a) * d, z: to.z + Math.cos(a) * d };
    if (flat(q, at(w.me)) > 38 && w.live.has(keyAt(q)) && w.land.firm(q) && w.land.bare(q)) return q;
  }
  return null;
}

// ---------- on the road ----------

/** Who goes out for what, and who takes something to another camp. Somebody always stays, unless they are alone. */
function send(w: World, t: Town) {
  const l = lots(w, t.p),
    free = t.folk.filter(id => {
      const a = person(w, id),
        e = w.entities.get(id),
        r = w.written.get(id);
      if (!a || a.trek || (a.want && a.want.thing !== undefined)) return false;
      return e ? e.walker!.out <= 0 && !e.item?.in && !e.walker!.load.length : !!r && !r.tied && !r.load?.length;
    });
  t.coming = t.coming.filter(([, until]) => until > w.t);
  const go = (trek: Omit<Trek, 'back' | 'since'>) => setOut(w, free.pop()!, { ...trek, back: false, since: w.t }),
    room = () => free.length > 0 && (t.folk.length < 2 || free.length > 1);
  // What is wanted first, then what there is always more of
  const look = [...lacks(t, l), t.makes].filter((k, i, all) => k && all.indexOf(k) === i) as Goods[];
  // To others, as long as there is plenty
  for (const kind of LIGHT) {
    let n = countOf(l, kind);
    if (n < TOWNS.much || !room()) continue;
    const others = [...w.towns.values()]
      .filter(o => o !== t && flat(o.p, t.p) < TOWNS.apart && !o.coming.some(c => c[0] === kind))
      .sort((a, b) => flat(a.p, t.p) - flat(b.p, t.p));
    for (const o of others) {
      if (!lacks(o, lots(w, o.p)).includes(kind)) continue;
      const way = between(w, t, o);
      if (!way || way.length * TOWNS.stage > TOWNS.apart) continue;
      for (let i = 0; i < 2 && n >= TOWNS.much && room(); i++, n--) {
        go({ kind, to: { ...o.p }, via: way.map(p => ({ ...p })), town: o.id });
        w.emit('town', { what: 'sent', town: t.id, kind });
      }
      o.coming.push([kind, w.t + flat(o.p, t.p) / 1.2 + RULES.day * 0.4]);
      break;
    }
  }
  for (const kind of look) {
    const short = TOWNS.most - countOf(l, kind);
    for (let i = 0; i < Math.min(2, short) && room(); i++) {
      const a = rnd(0, 6.283),
        d = rnd(...TOWNS.out);
      for (let k = 0; k < 8; k++) {
        const to = { x: t.p.x + Math.sin(a + k * 0.8) * d, z: t.p.z + Math.cos(a + k * 0.8) * d };
        if (!w.land.firm(to)) continue;
        go({ kind, to, via: [], town: null });
        break;
      }
    }
  }
}

function setOut(w: World, id: number, trek: Trek) {
  const e = w.entities.get(id),
    r = w.written.get(id);
  if (e?.agent) e.agent.trek = trek;
  else if (r?.agent)
    replan(w, r, () => {
      if (!trek.town || load(w, r, trek)) r.agent!.trek = trek;
    });
}

/** Far off: one of those that lie at home goes along. */
function load(w: World, r: Rec, trek: Trek) {
  const o = lots(w, r.agent!.home).find(o => o.kind === trek.kind);
  if (o) (r.load ??= []).push(take(w, o));
  return !!o;
}

/** Far off, someone has got to where they were going. */
export function arrived(w: World, r: Rec) {
  const a = r.agent!,
    trek = a.trek!,
    put = (p: P2) => {
      for (const i of r.load ?? []) {
        i.at = [p.x + rnd(-2, 2), p.on === undefined ? 0 : p.on + 0.4, p.z + rnd(-2, 2)];
        i.t = w.t;
        file(w, i);
      }
      delete r.load;
    };
  if (trek.back) {
    if (r.load) w.emit('town', { what: 'brought', town: a.want?.den ?? '', kind: trek.kind });
    put(a.home);
    delete a.trek;
    return;
  }
  const own = townOf(w, a);
  if (trek.town) {
    const o = w.towns.get(trek.town);
    if (o) {
      if (r.load) w.emit('town', { what: 'brought', town: o.id, kind: trek.kind });
      put(o.p);
      const swap = theirs(w, own, o, trek.kind);
      if (swap) {
        r.load = [take(w, swap)];
        trek.kind = swap.kind as Goods;
      }
    }
    const way = o && own && between(w, o, own);
    trek.via = way ? way.map(p => ({ ...p })) : [];
  } else if (own && (trek.kind === own.makes || rnd(0, 1) < (trek.kind === own.none ? TOWNS.scarce : TOWNS.luck))) {
    r.load = [fresh(w, trek.kind, spotOf(r))];
    w.emit('town', { what: 'found', town: own.id, kind: trek.kind });
  } else w.emit('town', { what: 'nothing', town: own?.id ?? '', kind: trek.kind });
  trek.back = true;
  trek.to = { ...a.home };
}

/** What there is most of there, for the way back. Not what they brought, and nothing there is enough of at home. */
export function theirs(w: World, own: Town | undefined, o: Town, brought: Goods): Lot | null {
  const l = lots(w, o.p),
    mine = own ? lots(w, own.p) : [],
    kind = LIGHT.filter(k => k !== brought && countOf(l, k) >= 3 && countOf(mine, k) < TOWNS.most).sort(
      (a, b) => countOf(l, b) - countOf(l, a),
    )[0];
  return l.find(x => x.kind === kind) ?? null;
}

// ---------- the way there ----------

/** Which way they go from one to the other: along the paths, and not past him. Null: they cannot. */
export function between(w: World, a: Town, b: Town): P2[] | null {
  const { spots, ways } = w.land.web,
    at = (t: Town) => spots.findIndex(p => flat(p, t.p) < JOINED),
    [from, to] = [at(a), at(b)],
    cost = spots.map((_, i) => (i === from ? 0 : Infinity)),
    by = spots.map(() => -1),
    open = new Set(spots.keys());
  while (open.size) {
    const i = [...open].reduce((m, j) => (cost[j] < cost[m] ? j : m));
    open.delete(i);
    if (i === to || cost[i] === Infinity) break;
    ways.forEach((way, n) => {
      if (way.his || (way.a !== i && way.b !== i)) return;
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

/** Near you somebody has eaten. */
export function ate(w: World, e: Entity) {
  const t = townOf(w, e.agent);
  if (t && t.meals > 0) t.meals--;
}

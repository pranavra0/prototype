// Who belongs together, what they have and how they get on. What a camp has is what lies by its fire. Near you they do all of it
// themselves (wants.ts). Far off it goes on in rough strokes, four times a day.
import { rnd, seeded } from '../math';
import type { Entity, Goods, P2 } from './parts';
import { type Ask, asking, asksAtFirst, isKept } from './asks';
import { sendOut } from './carriers';
import { claim, greedy, hisSide, scatter, tolls } from './him';
import { KEEPERS } from './keepers';
import { regionOf } from './land';
import { file, replan, spotOf, unfile } from './life';
import * as make from './make';
import { placedNear } from './sites';
import { type Rec, write } from './records';
import { atFire, forget, hearth } from './news';
import { lookOf, onwards, whereIs } from './residents';
import { HIM, TOWNS } from './rules';
import type { Place, Sign } from './valley';
import { at, flat, type World } from './world';

/** Everyone who sticks together: a camp, or him and his. */
export interface Side {
  id: string; // the same as its place in the valley. 'his' for his place, whoever lives there now
  sign: Sign;
  home: P2; // where its fire is
  folk: number[]; // who lives there, by id
  lord: number | null; // who is at the head of them, dead or alive, by id. Only at his place
  makes: Goods | null; // what they go out for
  none: Goods | null; // and what they seldom find
  needs: Goods[]; // what they cannot do without
  mood: Record<string, number>; // towards other sides, -1 to 1
  knows: number[]; // what they have heard, by fact id. Only what one of them brought home
  ask: Ask | null; // one at a time
  gave: number | null; // what they gave for the last one, by id. They leave it be
  feeds: boolean; // a vehicle or a machine stands near
  tick: number; // quarters of a day it has been through
  lit: boolean; // there was wood for the fire
  meals: number; // still to be had today
  bad: number; // days short of something, one after another
  good: number; // and days without want
  coming: [Goods, number][]; // what somebody is on the way with, and until when that counts
}

/** Something that lies there, whether or not it is real just now. */
export interface Lot {
  id: number;
  kind: string;
  e?: Entity;
  r?: Rec;
}

/** What is used up, and what they go out to look for when it runs low. */
export const DAILY: string[] = ['wood', 'food', 'fuel'];
const keyAt = (p: P2) => regionOf(p.x) + ',' + regionOf(p.z);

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
    if (
      e.item &&
      !e.walker &&
      !e.item.in &&
      !isKept(w, e.id) &&
      !e.stuff?.burning &&
      !e.rope?.a &&
      level(w, p, at(e).y)
    )
      out.push({ id: e.id, kind: e.look, e });
  for (const [i, k] of round(p, r))
    for (const o of w.notes.get(i + ',' + k)?.recs ?? [])
      if (!o.walker && !isKept(w, o.id) && !o.burning && !o.rope && flat(spotOf(o), p) < r && level(w, p, o.at[1]))
        out.push({ id: o.id, kind: o.look, r: o });
  return out;
}

export const countOf = (l: Lot[], kind: Goods) => l.filter(o => o.kind === kind).length;

/** What it needs, and has next to none of. */
export const lacks = (t: Side, l: Lot[]) =>
  [...t.needs, ...(t.feeds ? (['fuel'] as const) : [])].filter(
    (k, i, all) => all.indexOf(k) === i && countOf(l, k) < (DAILY.includes(k) ? TOWNS.few : 1),
  );

/** Off the ground and onto paper, for somebody to carry off. */
export function spend(w: World, o: Lot): Rec {
  let r = o.r;
  if (o.e) {
    r = write(w, o.e);
    w.forget(o.e);
  } else unfile(w, r!);
  if (w.seeded(r!.id)) w.gone.add(r!.id);
  r!.touched = true;
  return r!;
}

export const fresh = (w: World, look: Goods, p: P2): Rec => ({
  id: w.next++,
  look,
  name: look,
  t: w.t,
  at: [p.x, p.on ?? 0, p.z],
  touched: true,
});

export const someone = (w: World, id: number) => {
  const e = w.entities.get(id);
  return e?.agent && !e.dead ? e.agent : w.written.get(id)?.agent;
};

/** The camp someone belongs to, if it is one and it is still there. */
export const sideOf = (w: World, a: { side: string } | undefined) => (a?.side ? w.sides.get(a.side) : undefined);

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
    });
  hisSide(w);
  asksAtFirst(w);
}

/** What a camp begins with: enough for a day or two, and much of what it makes. */
const stock = (c: Place): [Goods, number][] => [
  ['wood', c.makes === 'wood' ? 6 : 3],
  ['food', c.makes === 'food' ? 6 : 3],
  ...(c.makes === 'wood' || c.makes === 'food' ? [] : [[c.makes, 4] as [Goods, number]]),
];

/** A side with nobody in it yet, at its place. */
export function shell(w: World, c: Place): Side {
  const heavy = w.land.hash(Math.round(c.x), Math.round(c.z), 641),
    needs = [...new Set<Goods>(['wood', 'food', ...(c.none ? [c.none] : [])])],
    t: Side = {
      ...{
        id: c.id,
        sign: { ...c.sign },
        home: { x: c.x, z: c.z },
        folk: [],
        lord: null,
        makes: c.makes,
        none: c.none,
        needs,
      },
      ...{ mood: {}, knows: [], ask: null, gave: null, feeds: false },
      ...{ tick: quarter(w, c.id), lit: true, meals: 0, bad: 0, good: 0, coming: [] },
    };
  if (heavy < TOWNS.heavy) needs.push(heavy < TOWNS.heavy / 2 ? 'beam' : 'slab');
  w.sides.set(t.id, t);
  return t;
}

/** From now on there is a camp there, with so many people. */
function found(w: World, c: Place, many: number) {
  const t = shell(w, c);
  for (let i = 0; i < many; i++)
    moveIn(w, t, { x: c.x + Math.sin(i * 2.4) * 2.4, z: c.z + Math.cos(i * 2.4) * 2.4 }, false);
  return t;
}

/** Somebody new lives there from now on. */
export function moveIn(w: World, t: Side, from: P2, live: boolean) {
  const e = greedy(w, t)
      ? make.guard(w, from, { ...t.home })
      : make.stranger(w, from, { ...t.home }, t.folk.length < 2 ? rnd(0.85, 1.25) : undefined), // two who can lift a log
    { temper } = e.walker!;
  e.agent!.want = { what: 'keep', p: { ...t.home }, about: 'tower', since: w.t, rest: 0 };
  e.agent!.side = t.id;
  temper.shy = Math.min(0.2, temper.shy);
  e.touched = true;
  t.folk.push(e.id);
  if (live) return;
  const r = write(w, e);
  w.forget(e);
  file(w, r);
}

/** Is there anything near that runs on fuel? */
function feeding(w: World, t: Side) {
  const r = TOWNS.near;
  if (w.near(t.home, r).some(e => e.van || e.maker)) return true;
  return round(t.home, r).some(
    ([i, k]) =>
      placedNear(w.land, i, k).some(p => p.what !== 'tank' && flat(p, t.home) < r) ||
      w.notes.get(i + ',' + k)?.recs.some(o => (o.fuel !== undefined || o.maker) && flat(spotOf(o), t.home) < r),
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
export function sideLife(w: World) {
  forget(w);
  for (const t of [...w.sides.values()]) {
    const now = quarter(w, t.id);
    if (now <= t.tick) continue;
    t.tick = now;
    pass(w, t);
  }
}

/** How many of them eat, and feel the cold. */
const alive = (w: World, t: Side) => t.folk.filter(id => lookOf(w, id) !== 'guard').length;

/** A quarter of a day goes by: they look for things, eat, and sit by the fire twice. Then it shows how that went. */
function pass(w: World, t: Side) {
  const part = ((t.tick % 4) + 4) % 4,
    live = w.live.has(keyAt(t.home));
  t.folk = t.folk.filter(id => {
    const a = someone(w, id);
    return a && !('boss' in a ? a.boss : a.yours) && a.side === t.id;
  });
  t.knows = t.knows.filter(id => w.facts.has(id));
  for (const id of t.folk) {
    const a = someone(w, id)!,
      p = whereIs(w, id);
    if (p && atFire(t, a.home, p)) hearth(w, t, a);
  }
  scatter(w, t);
  if (!t.folk.length) return t.id === 'his' ? undefined : over(w, t); // that stays, for whoever takes it
  if (part === 0) {
    t.feeds = feeding(w, t);
    t.meals = Math.floor(alive(w, t) / TOWNS.eat + rnd(0, 1)); // one alone eats now and then
    tolls(w, t);
  }
  if (!live) {
    if (part > 0) eat(w, t);
    if (part === 1 && rnd(0, 1) < TOWNS.wears) wear(w, t);
    if (part === 3 || (part === 2 && alive(w, t) > TOWNS.eat)) burn(w, t); // a big fire takes more
  } else if (part === 3) t.lit = w.camps.some(c => flat(c.p, t.home) < 9);
  if (!greedy(w, t)) {
    asking(w, t);
    if (part < 2) sendOut(w, t);
    claim(w, t);
  }
  if (part === 3) evening(w, t, live);
}

function eat(w: World, t: Side) {
  for (const o of lots(w, t.home)) {
    if (t.meals <= 0) return;
    if (o.kind !== 'food') continue;
    spend(w, o);
    t.meals--;
  }
}

/** Ropes fray and crates break: whatever they need and do not eat or burn is used up as well, only slower. */
function wear(w: World, t: Side) {
  const it = lots(w, t.home).find(o => o.kind === t.none && !DAILY.includes(o.kind));
  if (it) spend(w, it);
}

function burn(w: World, t: Side) {
  const log = lots(w, t.home).find(o => o.kind === 'wood');
  t.lit = !!log;
  if (log) spend(w, log);
}

function over(w: World, t: Side) {
  w.sides.delete(t.id);
  w.emit('town', { what: 'over', town: t.id });
}

/** One of them has had enough, and becomes somebody on their way to somewhere. */
export function leaves(w: World, t: Side, id: number) {
  const e = w.entities.get(id),
    r = w.written.get(id),
    want = onwards(w, t.home, rnd(0, 1), lookOf(w, id) === 'guard');
  if (e?.agent) Object.assign(e.agent, { want, trek: null, side: '' });
  else if (r?.agent) {
    replan(w, r, () => {
      delete r.agent!.trek;
      r.agent!.side = '';
      if (want) r.agent!.want = want;
      else delete r.agent!.want;
    });
  }
}

function evening(w: World, t: Side, live: boolean) {
  const poor = !t.lit || t.meals > 0;
  t.bad = poor ? t.bad + 1 : 0;
  t.good = poor ? 0 : t.good + 1;
  if (t.bad >= TOWNS.bad && t.folk.length > TOWNS.stay) {
    const off = (id: number) => id !== t.ask?.from && id !== t.lord,
      posted = (id: number) => flat(someone(w, id)!.home, t.home) > HIM.holds, // what they hold is given up last
      id = t.folk.findLast(id => off(id) && !posted(id)) ?? t.folk.findLast(off)!;
    t.folk.splice(t.folk.indexOf(id), 1);
    leaves(w, t, id);
    w.emit('town', { what: 'left', town: t.id });
  } else if (
    t.folk.length < KEEPERS.camp.many[0] ? rnd(0, 1) < TOWNS.over : t.good >= TOWNS.good && t.folk.length < TOWNS.full
  ) {
    const from = live ? comesFrom(w, t.home) : t.home;
    if (!from) return;
    moveIn(w, t, from, live);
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

/** Near you somebody has eaten. */
export function ate(w: World, e: Entity) {
  const t = sideOf(w, e.agent);
  if (t && t.meals > 0) t.meals--;
}

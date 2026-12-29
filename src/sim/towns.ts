// How camps get on. What one has is what lies by its fire, and what it makes, uses or sends away is a real thing that comes from
// there or goes there. Near you they do all of it themselves (wants.ts). Far off it goes on in rough strokes, four times a day.
import { rnd } from '../math';
import type { Entity, Goods, P2, Trek } from './parts';
import { type Who } from './countries';
import { KEEPERS } from './keepers';
import { CHUNK, regionOf } from './land';
import { yearn, yearning } from './loads';
import { file, put, replan, spotOf, unfile } from './life';
import * as make from './make';
import { placedNear, sitesNear } from './sites';
import { type Rec, write } from './records';
import { densIn, isTown, lies, type Lived, moveIn, named, onwards } from './residents';
import { RULES, TOWNS } from './rules';
import { at, flat, type World } from './world';

export interface Town {
  id: string; // which spot, and which ones since the beginning have it
  den: string;
  who: Who;
  p: P2; // where its fire is
  folk: number[]; // who lives there, by id
  makes: Goods | null; // what they go out for, as the country has plenty of it
  none: Goods; // and what it has none of
  feeds: boolean; // a vehicle or a machine stands near
  tick: number; // quarters of a day it has been through
  lit: boolean; // there was wood for the fire
  meals: number; // still to be had today
  bad: number; // days short of something, one after another
  good: number; // and days without want
  coming: [Goods, number][]; // what somebody is on the way with, and until when that counts
  asked?: [to: string, day: number, way: P2[] | null][]; // the ways to others it has looked for. Not written down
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

// ---------- getting to know them ----------

/** Everything a region needs to be put together the same way twice. */
const settled = (w: World, cx: number, cz: number) =>
  sitesNear(w.land, { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK }, CHUNK * 0.75).every(s => s.done);

/** All they might want something from has been worked out, a slice at a time. All at once would be a hitch. */
const surveyed = (w: World, p: P2) =>
  sitesNear(w.land, p, yearning(w, p) ? TOWNS.reach[1] + CHUNK * 3 : CHUNK * 1.5).every(s => s.done);

/** The camps of one region, before anybody comes there. */
export function openTowns(w: World, cx: number, cz: number) {
  if (!w.land.wild || !settled(w, cx, cz)) return;
  for (const l of densIn(w, cx, cz)) {
    if (!isTown(l.who) || w.towns.has(named(l))) continue;
    if (w.live.has(cx + ',' + cz)) continue; // they come on foot, see moving.ts
    const home = { x: l.den.spot.x, z: l.den.spot.z, on: l.den.spot.up ? l.den.spot.y : undefined };
    if (!l.round)
      for (const [i, k] of round(home, TOWNS.yard)) {
        if (w.live.has(i + ',' + k) || !settled(w, i, k)) continue;
        for (const o of lies(w, i, k)) {
          if (!(o.kind in make.KINDS) || flat(o, home) > TOWNS.yard || w.gone.has(o.id) || w.written.has(o.id))
            continue;
          w.gone.add(o.id);
          file(w, { ...fresh(w, o.kind as Goods, o), id: o.id, at: [o.x, o.y ?? 0, o.z] });
        }
      }
    const made = moveIn(w, cx, cz, l).map(e => {
      const r = write(w, e);
      w.forget(e);
      w.gone.add(r.id);
      r.touched = true;
      return r;
    });
    const t = found(
        w,
        l,
        made.map(r => r.id),
      ),
      out = t && yearn(w, t, made);
    for (const r of made) r === out ? put(w, r) : file(w, r);
  }
}

/** From now on there is a camp there, with these people. */
export function found(w: World, l: Lived, folk: number[]) {
  const { spot } = l.den,
    { plenty, none } = l.site.country,
    p = { x: spot.x, z: spot.z, on: spot.up ? spot.y : undefined },
    makes = LIGHT.includes(plenty) ? plenty : 'wood';
  if (!folk.length) return null;
  const t: Town = {
    id: named(l),
    den: l.den.id,
    who: l.who!,
    p,
    folk,
    makes: makes === none ? null : makes,
    none,
    feeds: false,
    tick: quarter(w, l.den.id),
    lit: true,
    meals: 0,
    bad: 0,
    good: 0,
    coming: [],
  };
  t.feeds = feeding(w, t);
  t.lit = countOf(lots(w, p), 'wood') > 0;
  w.towns.set(t.id, t);
  return t;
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

/** Twice a second: gets to know one camp nearby, and sees to those whose time has come. */
export function townLife(w: World) {
  if (!w.land.wild) return;
  const p = at(w.me);
  for (const s of sitesNear(w.land, p, TOWNS.known))
    for (const d of s.done ? s.dens : []) {
      const key = keyAt(d.spot);
      if (!w.asked.has(key) && surveyed(w, d.spot)) {
        w.asked.add(key);
        openTowns(w, regionOf(d.spot.x), regionOf(d.spot.z));
      }
    }
  for (const t of [...w.towns.values()]) {
    const now = quarter(w, t.den);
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
    if (moved(w, t)) return;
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

/** Somebody else has the spot now, or nobody. */
function moved(w: World, t: Town) {
  const l = densIn(w, regionOf(t.p.x), regionOf(t.p.z)).find(l => l.den.id === t.den);
  if (!l || named(l) === t.id) return false;
  w.emit('town', { what: 'moved', town: t.id });
  w.towns.delete(t.id);
  w.asked.delete(keyAt(t.p)); // whoever it is now, they may be another camp
  if (!w.live.has(keyAt(t.p))) for (const id of t.folk) off(w, t, id);
  return true;
}

function over(w: World, t: Town) {
  w.towns.delete(t.id);
  w.cleared.set(t.den, w.days);
  if (w.held.has(t.den)) w.held.set(t.den, null);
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
  if (t.bad >= TOWNS.bad) {
    const id = t.folk.pop()!;
    off(w, t, id);
    w.emit('town', { what: 'left', town: t.id });
    if (!t.folk.length) over(w, t);
  } else if (t.good >= TOWNS.good && t.folk.length < KEEPERS[t.who].many[1]) {
    const from = live ? comesFrom(w, t.p) : t.p;
    if (!from) return;
    const e = make.stranger(w, from, { ...t.p });
    e.agent!.want = { what: 'keep', p: { ...t.p }, about: 'tower', since: w.t, rest: 0, den: t.id };
    e.walker!.temper.shy = Math.min(0, e.walker!.temper.shy);
    e.touched = true;
    t.folk.push(e.id);
    t.good = 0;
    if (!live) {
      const r = write(w, e);
      w.forget(e);
      file(w, r);
    }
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
  const look = [...lacks(t, l).filter(k => k !== t.none), t.makes].filter(
    (k, i, all) => k && all.indexOf(k) === i,
  ) as Goods[];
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
      if (!way) continue;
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
  } else if (own && (trek.kind === own.makes || rnd(0, 1) < TOWNS.luck)) {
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

const LOOK = 5; // metres between two points of the country they look at

/** Can anyone walk straight from here to there? Something that lies over the water will do. */
function passable(w: World, a: P2, b: P2) {
  const d = flat(a, b),
    n = Math.ceil(d / LOOK);
  let y = w.land.shape(a.x, a.z);
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      z = a.z + ((b.z - a.z) * i) / n,
      h = w.land.shape(x, z),
      over = () => w.crossings.some(c => Math.hypot(c.x - x, c.z - z) < 12);
    if ((w.land.level(x, z) - h > 1 || Math.abs(h - y) > (d / n) * 1.1) && !over()) return false;
    y = h;
  }
  return true;
}

/** Which way they go from one to the other: straight, some way round, or over what somebody has laid there. Null: they cannot. */
export function between(w: World, a: Town, b: Town): P2[] | null {
  a.asked = a.asked?.filter(o => o[1] === w.days) ?? [];
  const had = a.asked.find(o => o[0] === b.id);
  if (had) return had[2];
  const d = flat(a.p, b.p) || 1,
    side = (k: number): P2 => ({
      x: (a.p.x + b.p.x) / 2 + ((b.p.z - a.p.z) / d) * k,
      z: (a.p.z + b.p.z) / 2 - ((b.p.x - a.p.x) / d) * k,
    }),
    over = w.crossings.filter(c => flat(c, a.p) + flat(c, b.p) < d + TOWNS.ways),
    ways: P2[][] = [[], ...over.map(c => [{ x: c.x, z: c.z }]), ...[0.5, -0.5, 1, -1].map(k => [side(k * TOWNS.ways)])];
  const way = ways.find(via => [a.p, ...via, b.p].every((p, i, all) => !i || passable(w, all[i - 1], p))) ?? null;
  a.asked.push([b.id, w.days, way]);
  return way;
}

/** Somebody has laid something over a gap, or taken it away: everyone thinks again. */
export function newWay(w: World) {
  for (const t of w.towns.values()) t.asked = undefined;
}

/** Near you somebody has eaten. */
export function ate(w: World, e: Entity) {
  const t = townOf(w, e.agent);
  if (t && t.meals > 0) t.meals--;
}

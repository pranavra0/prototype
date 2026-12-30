// Who lives in each spot, and what lies about. The same every time, whoever comes and from wherever.
import { seeded } from '../math';
import type { Entity, Goods, Look, P2, Toy, Want } from './parts';
import type { Placed } from './placed';
import { GEAR, type Vehicle, VEHICLES } from './rules';
import { him } from './him';
import { at, type World } from './world';
import { CHUNK, regionOf } from './land';
import {
  wood,
  fuel,
  food,
  crate,
  bucket,
  cart,
  vehicle,
  rope,
  beam,
  slab,
  stranger,
  guard,
  brute,
  goblin,
  maker,
  mimic,
  thing,
} from './make';
import { type Den, KEEPERS, type Who } from './keepers';
import { placedIn, type Site, sitesNear } from './sites';

const make = {
  ...{ wood, fuel, food, crate, rope, beam, slab, mimic },
  bucket: (w: World, p: P2) => bucket(w, p, 0),
  cart: (w: World, p: P2) => cart(w, p),
};

const here = (w: World, cx: number, cz: number) => ({
  inside: (p: P2) => regionOf(p.x) === cx && regionOf(p.z) === cz,
  sites: sitesNear(w.land, { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK }, CHUNK * 0.75),
});

/** Every spot in a region that somebody lives in, but for the camps. */
export function densIn(w: World, cx: number, cz: number) {
  const { inside, sites } = here(w, cx, cz);
  return sites
    .flatMap(site => site.dens.filter(d => inside(d.spot)).map(den => ({ site, den })))
    .map((l, at) => ({ ...l, at }));
}
type Lived = ReturnType<typeof densIn>[number];

/** Those who are left of the ones the seed has living there, by id. */
export function dwelling(w: World, den: Den): number[] {
  const [cx, cz] = [regionOf(den.spot.x), regionOf(den.spot.z)],
    l = densIn(w, cx, cz).find(l => l.den === den);
  if (!l) return [];
  const first = w.numbers(cx, cz, 1, (l.at % 16) * 8);
  return Array.from({ length: KEEPERS[den.who].many[0] }, (_, i) => first + i).filter(id => exists(w, id));
}

/** Real, written down, or still just as the seed makes it. */
export const exists = (w: World, id: number) =>
  w.entities.has(id) || w.written.has(id) || (w.seeded(id) && !w.gone.has(id));

/** Which side those who live there are on. */
export const sideAt = (site: Pick<Site, 'id'>, den: Den) =>
  site.id === 'his' || site.id === 'bridge' ? 'his' : den.id;

/** Where something is now, or where the seed puts it if nobody has been there. */
export function whereIs(w: World, id: number): P2 | null {
  const e = w.entities.get(id),
    r = w.written.get(id);
  if (e) return flatOf(e.item?.in ? at(e.item.in) : at(e));
  if (r) return { x: r.at[0], z: r.at[2] };
  if (!w.seeded(id) || w.gone.has(id)) return null;
  const { cx, cz, round, n } = w.numbered(id);
  if (round === 1) return densIn(w, cx, cz).find(l => l.at % 16 === n >> 3)?.den.spot ?? null;
  return (round === 31 ? placedIn(w.land, cx, cz)[n] : lies(w, cx, cz)[n]) ?? null;
}
/** All that the seed has put within reach of there and that is still there, wherever it is now, the nearest first. */
export function findable(
  w: World,
  from: P2,
  [least, most]: [number, number],
  ok: (kind: Look, p: Placed | null) => boolean,
): { id: number; kind: Look; p: P2 }[] {
  const { valley } = w.land,
    sites = valley ? sitesNear(w.land, from, most) : [],
    near = (p: P2) => Math.hypot(p.x - from.x, p.z - from.z) < most,
    keys = (l: P2[]) => new Set(l.filter(near).map(p => regionOf(p.x) + ',' + regionOf(p.z))),
    out: { id: number; kind: Look; p: P2 }[] = [],
    add = (id: number, kind: Look) => {
      const p = exists(w, id) ? whereIs(w, id) : null,
        d = p ? Math.hypot(p.x - from.x, p.z - from.z) : Infinity;
      if (p && d >= least && d <= most) out.push({ id, kind, p });
    };
  for (const key of keys(sites.flatMap(s => s.loose.filter(l => ok(l.kind, null))))) {
    const [cx, cz] = key.split(',').map(Number);
    for (const l of lies(w, cx, cz)) if (l.kind !== 'mimic' && ok(l.kind, null)) add(l.id, l.kind);
  }
  for (const key of keys(sites.flatMap(s => s.placed.filter(p => ok(p.what, p))))) {
    const [cx, cz] = key.split(',').map(Number);
    placedIn(w.land, cx, cz).forEach((p, n) => p && ok(p.what, p) && add(w.numbers(cx, cz, 31, n), p.what));
  }
  const far = (p: P2) => Math.hypot(p.x - from.x, p.z - from.z);
  return out.sort((a, b) => far(a.p) - far(b.p));
}

/** What something is, wherever it is. */
export function lookOf(w: World, id: number): Look | null {
  const it = w.entities.get(id) ?? w.written.get(id);
  if (it) return it.look;
  if (!w.seeded(id) || w.gone.has(id)) return null;
  const { cx, cz, round, n } = w.numbered(id);
  if (round === 31) return placedIn(w.land, cx, cz)[n]?.what ?? null;
  if (round !== 1) return lies(w, cx, cz)[n]?.kind ?? null;
  const who = densIn(w, cx, cz).find(l => l.at % 16 === n >> 3)?.den.who;
  return who
    ? (
        { him: 'person', beast: 'brute', guards: 'guard', little: 'goblin', camp: 'person', raiders: 'person' } as const
      )[who]
    : null;
}

const flatOf = ({ x, z }: P2): P2 => ({ x, z });

/** Those who live in a spot are made. The same ones every time. */
const moveIn = (w: World, cx: number, cz: number, l: Lived): Entity[] =>
  seeded(w.land.hash(cx + l.at * 97, cz, 902) * 2 ** 32, () => w.sow(cx, cz, () => dwellers(w, l), 1, (l.at % 16) * 8));

/** The same, for one spot. */
export function dwellersOf(w: World, den: Den): Entity[] {
  const [cx, cz] = [regionOf(den.spot.x), regionOf(den.spot.z)],
    l = densIn(w, cx, cz).find(l => l.den === den);
  return l ? moveIn(w, cx, cz, l) : [];
}

const toys = Object.fromEntries(
  (Object.keys(GEAR.found) as Toy[]).map(k => [k, (w: World, p: P2, y?: number) => thing(w, k, p, y)]),
) as Record<Toy, (w: World, p: P2, y?: number) => Entity>;

type Lies = P2 & { kind: keyof typeof make | Toy; y?: number };

/** Everything the seed leaves lying in one region, in an order that never changes: that is where its numbers come from. */
export function lies(w: World, cx: number, cz: number): (Lies & { id: number })[] {
  const { inside, sites } = here(w, cx, cz),
    out: Lies[] = [];
  for (const s of sites) {
    for (const l of s.loose) if (inside(l)) out.push(l);
    for (const d of s.dens) if (inside(d.spot)) hoard(w, s, d, l => out.push(l));
    if (s.form !== 'basin' || !inside(s)) continue;
    out.push({ kind: 'bucket', x: s.x + 3, z: s.z });
    if (w.land.hash(s.i, 0, s.salt + 851) < 0.4) out.push({ kind: 'cart', x: s.x + 5.5, z: s.z });
  }
  return out.map((l, n) => ({ ...l, id: w.numbers(cx, cz) + n }));
}

/** The same, made. */
export function lying(w: World, cx: number, cz: number, poured: boolean) {
  for (const l of lies(w, cx, cz)) ({ ...make, ...toys })[l.kind](w, l, l.y);
  if (poured) return;
  const { inside, sites } = here(w, cx, cz);
  for (const s of sites) if (s.form === 'basin' && inside(s)) w.water.add(s, 16, null, cx + ',' + cz);
}

/** On the same floor, a little to the side. */
const round = (p: P2 & { y: number; up: boolean }, a: number, d: number): P2 => ({
  x: p.x + Math.sin(a) * d,
  z: p.z + Math.cos(a) * d,
  on: p.up ? p.y : undefined,
});

/** What those who live there have got together. */
function hoard(w: World, site: Site, den: Den, add: (l: Lies) => void) {
  const h = (n: number) => w.land.hash(site.i * 11 + den.n, 0, site.salt + 800 + n),
    spot = (n: number, d: number) => round(den.spot, h(n) * 6.283, d),
    { plenty, none } = site,
    { who } = den,
    put = (kind: Goods, n: number, d: number) => {
      const p = spot(n, d);
      if (kind !== none) add({ ...p, kind, y: p.on });
    },
    chests = (n: number, traps: number) => {
      for (let i = 0; i < n; i++)
        if (h(20 + i) < traps) add({ ...spot(30 + i, 2.2), kind: 'mimic' });
        else put('crate', 30 + i, 2.2);
    };
  if (who === 'raiders') chests(2 + Math.floor(h(5) * 2), 0);
  if (who === 'guards') {
    put('fuel', 6, 1.5);
    chests(2 + Math.floor(h(7) * 3), 0.25);
  }
  if (who === 'beast') {
    put('food', 8, 1.2);
    chests(1, 0);
  }
  if (who === 'little') {
    put('food', 9, 1);
    put('wood', 10, 1.4);
  }
  for (let i = 0; i < 2; i++) if (h(11 + i) < 0.6) put(plenty, 13 + i, 2.8);
}

/** Which wheel is missing, or -1: the last one to need one took it from there. */
export function bareHub(w: World, p: Placed) {
  const h = w.land.hash(p.x * 7, p.z * 7, 61),
    V: Vehicle | null = p.what === 'maker' || p.what === 'tank' ? null : VEHICLES[p.what];
  return V?.wheels && h < GEAR.bare ? Math.floor((h / GEAR.bare) * V.wheels.at.length) : -1;
}

/** What stands in one region for whoever finds it. Each has a number of its own, whatever has become of the others. */
export function standing(w: World, cx: number, cz: number) {
  placedIn(w.land, cx, cz).forEach((p, n) => {
    if (!p) return;
    const at = { x: p.x, z: p.z, on: p.on };
    w.sow(
      cx,
      cz,
      () => {
        if (p.what === 'maker') maker(w, at, p.yaw);
        else if (p.what === 'tank') thing(w, 'tank', at, p.on, p.yaw);
        else {
          const { van } = vehicle(w, p.what, at, p.yaw);
          van!.fuel = p.fuel;
          const n = van!.wheels ? bareHub(w, p) : -1;
          if (n >= 0) van!.wheels![n].off = true;
        }
      },
      31,
      n,
    );
  });
}

function dwellers(w: World, { site, den }: Lived) {
  const h = (n: number) => w.land.hash(site.i * 11 + den.n, 0, site.salt + 880 + n),
    { spot, over, who } = den,
    [least, most] = KEEPERS[who].many,
    n = Math.round(least + h(1) * (most - least)),
    home: P2 = { x: spot.x, z: spot.z, on: spot.up ? spot.y : undefined };
  for (let i = 0; i < n; i++) {
    const make: Record<Who, typeof stranger> = {
        ...{ him, camp: stranger, raiders: stranger, guards: guard, beast: brute, little: goblin },
      },
      e = make[who](w, round(spot, i * 2.4, i ? 1.7 : 0), home);
    if (who === 'raiders') {
      const { temper } = e.walker!;
      Object.assign(temper, { grab: 0.7 + h(20 + i) * 0.4, shy: 0, care: Math.max(0.4, temper.care) });
      e.agent!.sight = 26;
      e.color = '#3f4247';
    }
    e.agent!.want = {
      what: who === 'raiders' || who === 'beast' ? 'bring' : 'keep',
      p: who === 'raiders' ? { x: over.x, z: over.z, on: over.up ? over.y : undefined } : home,
      about: 'tower',
      since: w.t,
      rest: 0,
    };
    e.agent!.side = sideAt(site, den);
  }
}

/** Everyone the seed has living in one region. */
export const living = (w: World, cx: number, cz: number): Entity[] =>
  densIn(w, cx, cz).flatMap(l => moveIn(w, cx, cz, l));

/** The next thing to go and see, for somebody who is only passing through: a camp, or something big. alone: no camps, for those nobody wants there. */
export function onwards(w: World, from: P2, pick: number, alone = false): Want | null {
  const all = sitesNear(w.land, from, 700, 'big').filter(
    s => ((s.form === 'camp' && !alone) || s.ruin) && Math.hypot(s.x - from.x, s.z - from.z) > 90,
  );
  if (!all.length) return null;
  const s = all[Math.floor(pick * all.length)],
    open = s.spots.filter(o => !o.up),
    p = open[Math.floor(pick * 977) % Math.max(1, open.length)] ?? s;
  return { what: 'reach', p: { x: p.x, z: p.z }, about: 'tower', since: w.t, rest: 0, roams: true };
}

// Who lives in each spot, and what lies about. The same every time, whoever comes and from wherever.
import { rnd, seeded } from '../math';
import type { Entity, Goods, P2, Toy } from './parts';
import type { Placed } from './placed';
import { GEAR, type Vehicle, VEHICLES } from './rules';
import type { World } from './world';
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
  maker,
  thing,
} from './make';
import { type Den, KEEPERS, type Who } from './keepers';
import { placedIn, type Site, sitesNear } from './sites';

const make = {
  ...{ wood, fuel, food, crate, rope, beam, slab },
  bucket: (w: World, p: P2) => bucket(w, p, 0),
  cart: (w: World, p: P2) => cart(w, p),
};

const here = (w: World, cx: number, cz: number) => ({
  inside: (p: P2) => regionOf(p.x) === cx && regionOf(p.z) === cz,
  sites: sitesNear(w.land, { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK }, CHUNK * 0.75),
});

/** Every spot in a region that somebody lives in. */
function densIn(w: World, cx: number, cz: number) {
  const { inside, sites } = here(w, cx, cz);
  return sites
    .flatMap(site => site.dens.filter(d => inside(d.spot)).map(den => ({ site, den })))
    .map((l, at) => ({ ...l, at }));
}
type Lived = ReturnType<typeof densIn>[number];

/** Those who live in a spot are made. The same ones every time. */
const moveIn = (w: World, cx: number, cz: number, l: Lived): Entity[] =>
  seeded(w.land.hash(cx + l.at * 97, cz, 902) * 2 ** 32, () => w.sow(cx, cz, () => dwellers(w, l), 1, (l.at % 16) * 8));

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
    { plenty } = site,
    { who } = den,
    put = (kind: Goods, n: number, d: number) => {
      const p = spot(n, d);
      add({ ...p, kind, y: p.on });
    },
    chests = (n: number) => {
      for (let i = 0; i < n; i++) put('crate', 30 + i, 2.2);
    };
  if (who === 'camp')
    for (let i = 0; i < 3; i++) {
      put('wood', 40 + i, 2.6 + i * 0.7);
      put('food', 50 + i, 2.9 + i * 0.6);
    }
  if (who === 'raiders') chests(2 + Math.floor(h(5) * 2));
  if (who === 'guards') {
    put('fuel', 6, 1.5);
    chests(2 + Math.floor(h(7) * 3));
  }
  for (let i = 0; i < 2; i++) if (h(11 + i) < 0.6) put(plenty, 13 + i, 2.8);
}

/** Which wheel is missing, or -1: the last one to need one took it from there. */
function bareHub(w: World, p: Placed) {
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
    { spot, who } = den,
    [least, most] = KEEPERS[who].many,
    n = Math.round(least + h(1) * (most - least)),
    home: P2 = { x: spot.x, z: spot.z, on: spot.up ? spot.y : undefined };
  for (let i = 0; i < n; i++) {
    const make: Record<Who, typeof stranger> = { camp: stranger, raiders: stranger, guards: guard },
      size = who === 'camp' && i < 2 ? rnd(0.85, 1.25) : undefined, // somebody has to do the lifting
      e = make[who](w, round(spot, i * 2.4, i || who === 'camp' ? 1.9 : 0), home, size);
    if (who === 'camp') e.walker!.temper.shy = Math.min(0.2, e.walker!.temper.shy); // they are used to company
    if (who === 'raiders') {
      const { temper } = e.walker!;
      Object.assign(temper, { grab: 0.7 + h(20 + i) * 0.4, shy: 0, care: Math.max(0.4, temper.care) });
      e.agent!.sight = 26;
      e.color = '#3f4247';
    }
    e.agent!.side = den.id;
  }
}

/** Everyone the seed has living in one region. */
export const living = (w: World, cx: number, cz: number): Entity[] =>
  densIn(w, cx, cz).flatMap(l => moveIn(w, cx, cz, l));

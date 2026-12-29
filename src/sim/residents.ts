// Who lives in each spot, and what lies about. The same every time, whoever comes and from wherever.
import { seeded } from '../math';
import type { Entity, Goods, P2, Toy, Want } from './parts';
import { GEAR } from './rules';
import type { World } from './world';
import { countryAt, type Who } from './countries';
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
import { type Den, KEEPERS, keepers } from './keepers';
import { placedIn, type Site, sitesNear } from './sites';

export const WANDERERS = 16; // numbers kept for them in each region. What stands there comes after
const ROAM = 170; // metres between people out on their own, more or less

const make = {
  ...{ wood, fuel, food, crate, rope, beam, slab, mimic },
  bucket: (w: World, p: P2) => bucket(w, p, 0),
  cart: (w: World, p: P2) => cart(w, p),
};

const here = (w: World, cx: number, cz: number) => ({
  inside: (p: P2) => regionOf(p.x) === cx && regionOf(p.z) === cz,
  sites: sitesNear(w.land, { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK }, CHUNK * 0.75).filter(s => s.done),
});

/** Every spot in a region that somebody could live in, and who does now. */
export function densIn(w: World, cx: number, cz: number) {
  const { inside, sites } = here(w, cx, cz);
  let at = 0; // which one of the region
  return sites.flatMap(site => {
    const mine = site.dens.filter(d => inside(d.spot));
    if (!mine.length) return [];
    const { now, news } = keepers(w.land, site, w.days, w.cleared);
    return mine.map(den => ({ at: at++, site, den, who: now[den.n], round: news.filter(c => c.den === den).length }));
  });
}
/** Those who live off what they have, and off one another. */
export const isTown = (who: Who | null) => who === 'camp' || who === 'settlement';
export type Lived = ReturnType<typeof densIn>[number];

/** Which spot that is, and which ones since the beginning have it. */
export const named = ({ den, round }: Pick<Lived, 'den' | 'round'>) => den.id + '#' + round;

/** Those who live in a spot are made. The same ones every time. from: where they come from, if they are only on their way. */
export function moveIn(w: World, cx: number, cz: number, l: Lived, from: P2 | null = null): Entity[] {
  if (!l.who) return [];
  return seeded(w.land.hash(cx + l.at * 97, cz, 902 + l.round) * 2 ** 32, () =>
    w.sow(cx, cz, () => dwellers(w, l, l.who!, from), 1 + (l.round % 30), (l.at % 16) * 8),
  );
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
    for (const d of s.dens) if (inside(d.spot) && d.first) hoard(w, s, d, d.first, l => out.push(l));
    if (s.form !== 'basin' || !inside(s)) continue;
    out.push({ kind: 'bucket', x: s.x + 3, z: s.z });
    if (w.land.hash(s.i, s.k, s.salt + 851) < 0.4) out.push({ kind: 'cart', x: s.x + 5.5, z: s.z });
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

/** What whoever had it first has got together there. */
function hoard(w: World, site: Site, den: Den, who: Who, add: (l: Lies) => void) {
  const h = (n: number) => w.land.hash(site.i * 11 + den.n, site.k, site.salt + 800 + n),
    spot = (n: number, d: number) => round(den.spot, h(n) * 6.283, d),
    { plenty, none } = site.country,
    put = (kind: Goods, n: number, d: number) => {
      const p = spot(n, d);
      if (kind !== none) add({ ...p, kind, y: p.on });
    },
    chests = (n: number, traps: number) => {
      for (let i = 0; i < n; i++)
        if (h(20 + i) < traps) add({ ...spot(30 + i, 2.2), kind: 'mimic' });
        else put('crate', 30 + i, 2.2);
    };
  if (who === 'camp') {
    for (let i = 0; i < 3; i++) put('wood', 1 + i, 2.6);
    put('food', 4, 1.6);
  }
  if (who === 'settlement') {
    for (let i = 0; i < 4; i++) put('wood', 1 + i, 3);
    for (let i = 0; i < 3; i++) put('food', 40 + i, 2.4);
  }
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
          const h = w.land.hash(p.x * 7, p.z * 7, 61); // the last one to need a wheel took one from it
          if (van!.wheels && h < GEAR.bare) van!.wheels[Math.floor((h / GEAR.bare) * van!.wheels.length)].off = true;
        }
      },
      31,
      WANDERERS + n,
    );
  });
}

function dwellers(w: World, l: Lived, who: Who, from: P2 | null) {
  const { site, den } = l,
    h = (n: number) => w.land.hash(site.i * 11 + den.n, site.k, site.salt + 880 + n + l.round * 50),
    { spot, over } = den,
    [least, most] = KEEPERS[who].many,
    n = Math.round(least + h(1) * (most - least)),
    home: P2 = { x: spot.x, z: spot.z, on: spot.up ? spot.y : undefined };
  for (let i = 0; i < n; i++) {
    const p = from ? { x: from.x + (i % 3), z: from.z + Math.floor(i / 3) } : round(spot, i * 2.4, i ? 1.7 : 0),
      e = { camp: stranger, settlement: stranger, raiders: stranger, guards: guard, beast: brute, little: goblin }[who](
        w,
        p,
        home,
      ),
      { temper } = e.walker!,
      want: Want = {
        what: from ? 'have' : who === 'raiders' || who === 'beast' ? 'bring' : 'keep',
        p: who === 'raiders' && !from ? { x: over.x, z: over.z, on: over.up ? over.y : undefined } : home,
        about: 'tower',
        since: w.t,
        rest: 0,
        den: named(l),
      };
    if (who === 'raiders') {
      Object.assign(temper, { grab: 0.7 + h(20 + i) * 0.4, shy: 0, care: Math.max(0.4, temper.care) });
      e.agent!.sight = 26;
      e.color = '#3f4247';
    }
    if (isTown(who)) temper.shy = h(2) < 0.4 ? 0.4 + h(3) * 0.4 : Math.min(0, temper.shy); // they take you in, or they do not
    e.agent!.want = want;
  }
}

/** Everyone the seed has living in one region. */
export function living(w: World, cx: number, cz: number): Entity[] {
  const out: Entity[] = [];
  out.push(...seeded(w.land.hash(cx, cz, 901) * 2 ** 32, () => w.sow(cx, cz, () => wanderers(w, cx, cz), 31)));
  for (const l of densIn(w, cx, cz)) {
    w.held.set(l.den.id, l.who);
    if (!isTown(l.who)) out.push(...moveIn(w, cx, cz, l)); // those are in towns.ts
  }
  return out;
}

/** The next thing in sight for somebody who is only passing through. */
export function onwards(w: World, from: P2, pick: number): Want | null {
  const all = sitesNear(w.land, from, 420, 'big').filter(s => Math.hypot(s.x - from.x, s.z - from.z) > 90);
  if (!all.length) return null;
  const s = all[Math.floor(pick * all.length)],
    p = s.spots.filter(o => !o.up)[Math.floor(pick * 977) % Math.max(1, s.spots.filter(o => !o.up).length)] ?? s;
  return { what: 'reach', p: { x: p.x, z: p.z }, about: 'tower', since: w.t, rest: 0, roams: true };
}

/** Those who live nowhere in particular, and are on their way to somewhere they can see. */
function wanderers(w: World, cx: number, cz: number) {
  const { inside } = here(w, cx, cz),
    middle = { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK };
  let left = WANDERERS;
  for (let i = -1; i <= 1; i++)
    for (let k = -1; k <= 1; k++) {
      const I = Math.floor(middle.x / ROAM) + i,
        K = Math.floor(middle.z / ROAM) + k,
        h = (salt: number) => w.land.hash(I, K, 300 + salt),
        start = I === 0 && K === 0, // never quite alone at the beginning
        ok = (p: P2) => w.land.firm(p) && w.land.bare(p),
        first = (n: number) => ({ x: 14 + h(1 + n * 10) * 22, z: 14 + h(2 + n * 10) * 22 }), // all in the first region
        q = start
          ? first(
              Math.max(
                0,
                [0, 1, 2, 3, 4, 5, 6, 7].findIndex(n => ok(first(n))),
              ),
            )
          : { x: (I + 0.2 + h(1) * 0.6) * ROAM, z: (K + 0.2 + h(2) * 0.6) * ROAM };
      if (!inside(q) || (h(3) > 0.12 + countryAt(w.land, q).full * 0.4 && !start)) continue;
      if (!ok(q)) continue;
      if ((left -= 2) < 0) return;
      const e = stranger(w, q);
      e.agent!.want = onwards(w, q, h(4));
      if (e.agent!.want && h(5) < 0.5) e.agent!.want.rest = w.t + h(6) * 90;
      if (h(7) < 0.3 && !start)
        stranger(w, { x: q.x + 1.5, z: q.z }, q).agent!.want = e.agent!.want && { ...e.agent!.want };
    }
}

// Where everything is that was ever built, and what is left of it. All of it is a function of the seed. What a site is can be
// told at once. How it looks takes some working out, so that is done a little at a time before anybody gets there.
import type { Box, Land } from './land';
import type { Goods, P2, Toy } from './parts';
import { type Country, countryAt } from './countries';
import { BITS, formOf, type FormName, type Kit } from './forms';
import { ruin } from './ruin';
import { Built, read, type Spot } from './spots';
import { inWay, overlap, placing, type Placed } from './placed';
import { type Den, settle } from './keepers';
import { GEAR, PLACED, WORLD } from './rules';

/** Ground blown up against it. */
export interface Heap {
  x: number;
  z: number;
  r: number;
  h: number;
}

export interface Site {
  id: string;
  form: FormName;
  big: boolean;
  i: number;
  k: number;
  salt: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  long: number;
  r: number; // metres that hold all of it
  country: Country;
  heaps: Heap[];
  done: boolean; // the rest is known
  boxes: Box[];
  by: Map<string, Box[]>; // the same, by region
  loose: { kind: Goods | Toy; x: number; y?: number; z: number }[]; // what lies about there
  spots: Spot[];
  dens: Den[];
  placed: Placed[]; // see placed.ts
}

const smooth = (a: number, b: number, v: number) => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** What each land knows of its own. */
interface Known {
  sites: Map<string, Site | null>;
  heaps: Map<number, Heap[]>;
  built: Site[];
  placed: Map<string, Placed[]>; // by region
}
const known = new WeakMap<Land, Known>();
const of = (land: Land) => {
  let o = known.get(land);
  if (!o) known.set(land, (o = { sites: new Map(), heaps: new Map(), built: [], placed: new Map() }));
  return o;
};

const WIDEST = 780; // metres from the middle of a site to its furthest corner

function plan(land: Land, big: boolean, i: number, k: number): Site | null {
  const salt = big ? 2000 : 3000,
    h = (n: number) => land.hash(i, k, salt + n),
    size = big ? WORLD.apart : WORLD.bits,
    x = (i + 0.15 + h(1) * 0.7) * size,
    z = (k + 0.15 + h(2) * 0.7) * size,
    country = countryAt(land, { x, z });
  if (h(3) > (big ? WORLD.built : WORLD.strewn * (0.35 + country.full))) return null;
  if (!big && (Math.hypot(x, z) < 34 || land.raw(x, z) < land.level(x, z) + 1.2)) return null;
  const { forms } = country,
    form = big
      ? forms[h(4) < 0.6 ? 0 : 1 + Math.floor(h(5) * (forms.length - 1))]
      : BITS[Math.floor(h(4) * BITS.length)];
  return site(
    land,
    { id: (big ? 'B' : 's') + i + ',' + k, form, big, i, k, salt, x, z, yaw: h(6) * Math.PI, country },
    h,
  );
}

type Start = Pick<Site, 'id' | 'form' | 'big' | 'i' | 'k' | 'salt' | 'x' | 'z' | 'yaw' | 'country'>;

function site(land: Land, s: Start, h: (n: number) => number): Site {
  const F = formOf(s.form),
    vast = s.big && h(8) < WORLD.vast ? 1.3 : 1, // once in a long while
    long = Math.min(1400, (F.long[0] + (F.long[1] - F.long[0]) * h(7) ** 1.5) * vast),
    sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw),
    ends = s.big ? [-0.4, -0.2, 0, 0.2, 0.4] : [0],
    grounds = ends
      .map(e => Math.max(land.raw(s.x + sin * long * e, s.z + cos * long * e), land.level(s.x, s.z) + 1.4))
      .sort((a, b) => a - b),
    heaps: Heap[] = [];
  if (s.big && s.form !== 'gate') {
    const buried = s.country.ruin === 'buried',
      n = Math.round((buried ? 3 : 1) * (0.6 + h(20)) * (1 + long / 420));
    for (let j = 0; j < n; j++) {
      const high = (buried ? 9 : 5) + h(30 + j) * (buried ? 13 : 9),
        side = (h(40 + j) < 0.5 ? 1 : -1) * F.wide * (0.6 + h(50 + j) * 0.5),
        along = (h(60 + j) - 0.5) * long;
      heaps.push({ x: s.x + side * cos + along * sin, z: s.z - side * sin + along * cos, r: high * 2.5, h: high });
    }
  }
  return {
    ...s,
    long,
    y: grounds[grounds.length >> 1],
    r: long / 2 + F.wide + 30,
    heaps,
    done: false,
    boxes: [],
    by: new Map(),
    loose: [],
    spots: [],
    dens: [],
    placed: [],
  };
}

/** The thing on the horizon. How far it is, and what it is, is not settled: this is something enormous to walk towards. */
function gate(land: Land): Site {
  const a = land.hash(1, 2, 400) * 6.283,
    x = Math.sin(a) * WORLD.gate,
    z = Math.cos(a) * WORLD.gate,
    s = site(
      land,
      { id: 'gate', form: 'gate', big: true, i: 0, k: 0, salt: 4000, x, z, yaw: a, country: countryAt(land, { x, z }) },
      n => land.hash(0, 0, 4000 + n),
    );
  s.r = 380;
  return s;
}

function cell(land: Land, big: boolean, i: number, k: number) {
  const { sites } = of(land),
    key = (big ? 'B' : 's') + i + ',' + k;
  let s = sites.get(key);
  if (s === undefined) sites.set(key, (s = plan(land, big, i, k)));
  return s;
}

export function horizon(land: Land): Site | null {
  if (!land.wild) return null;
  const { sites } = of(land);
  let s = sites.get('gate');
  if (s === undefined) sites.set('gate', (s = gate(land)));
  return s;
}

/** All that comes within so far of a point. */
export function sitesNear(land: Land, p: P2, range: number, which: 'all' | 'big' = 'all'): Site[] {
  const out: Site[] = [];
  if (!land.wild) return out;
  const far = horizon(land)!;
  for (const big of which === 'big' ? [true] : [true, false]) {
    const size = big ? WORLD.apart : WORLD.bits,
      r = range + (big ? WIDEST : 45);
    for (let i = Math.floor((p.x - r) / size); i <= Math.floor((p.x + r) / size); i++)
      for (let k = Math.floor((p.z - r) / size); k <= Math.floor((p.z + r) / size); k++) {
        const s = cell(land, big, i, k);
        if (s && Math.hypot(s.x - p.x, s.z - p.z) < range + s.r) out.push(s);
      }
  }
  if (Math.hypot(far.x - p.x, far.z - p.z) < range + far.r) out.push(far);
  return out;
}

/** How much higher the ground is there for what has been blown up against things. */
export function heaped(land: Land, x: number, z: number) {
  const { heaps } = of(land),
    i = Math.floor(x / 64),
    k = Math.floor(z / 64),
    key = (i + 2 ** 22) * 2 ** 23 + k + 2 ** 22;
  let l = heaps.get(key);
  if (!l) {
    if (heaps.size > 20_000) heaps.clear();
    const m = { x: (i + 0.5) * 64, z: (k + 0.5) * 64 };
    l = sitesNear(land, m, 100, 'big').flatMap(s => s.heaps.filter(o => Math.hypot(o.x - m.x, o.z - m.z) < o.r + 46));
    heaps.set(key, l);
  }
  let up = 0;
  for (const o of l) {
    const d = Math.hypot(o.x - x, o.z - z) / o.r;
    if (d < 1) up = Math.max(up, o.h * (1 - d) * (0.85 + 0.15 * smooth(1, 0, d)));
  }
  return up;
}

/** Works out all the rest of it, in slices. */
export function* raise(land: Land, s: Site): Generator<void> {
  if (s.done) return;
  const F = formOf(s.form),
    sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw),
    kit: Kit = { h: n => land.hash(s.i * 7 + n, s.k * 13 + (n >> 8), s.salt + 100), long: s.long, out: [] },
    out = (x: number, z: number): P2 => ({ x: s.x + x * cos + z * sin, z: s.z - x * sin + z * cos });
  F.build(kit);
  yield;
  const loose =
    s.form === 'gate'
      ? []
      : yield* ruin(kit, s.big ? s.country.ruin : null, (x, z) => {
          const p = out(x, z);
          return land.shape(p.x, p.z) - s.y;
        });
  yield;
  const boxes: Box[] = [];
  for (const { dark, ...p } of kit.out) {
    const q = out(p.x, p.z);
    if (Math.hypot(q.x, q.z) < WORLD.clear + Math.hypot(p.w, p.d) / 2) continue; // you start in the open
    boxes.push({ ...p, x: q.x, y: s.y + p.y, z: q.z, yaw: p.yaw + s.yaw, color: s.country.tones[+dark] });
  }
  const built = new Built(boxes),
    spots = yield* read(land, built),
    placed = yield* placing(land, s, spots, built);
  if (s.done) return; // somebody could not wait for it
  s.boxes = boxes;
  s.loose = loose.map(l => ({ kind: l.kind, ...out(l.x, l.z) }));
  for (const b of boxes) {
    const key = Math.floor(b.x / 48) + ',' + Math.floor(b.z / 48),
      l = s.by.get(key);
    if (l) l.push(b);
    else s.by.set(key, [b]);
  }
  s.spots = spots;
  s.dens = settle(land, s, spots);
  strew(land, s);
  s.placed = placed;
  const o = of(land);
  for (const p of placed) o.placed.set(p.region, [...(o.placed.get(p.region) ?? []), p]);
  s.done = true;
  o.built.push(s);
}

/** What lies about there: a little of anything, and much of what the country has plenty of. Some of it where nobody can get to. */
function strew(land: Land, s: Site) {
  const { country: c } = s,
    h = (n: number) => land.hash(s.i, s.k, s.salt + 900 + n),
    kinds: Goods[] = ['wood', 'fuel', 'food', 'crate', 'rope', 'beam', 'slab', c.plenty, c.plenty, c.plenty, c.plenty],
    n = s.big ? Math.round(WORLD.finds * (0.6 + h(1)) * (1 + s.long / 300)) : h(1) < 0.5 ? 1 : 0;
  for (let j = 0; j < n && s.spots.length; j++) {
    const p = s.spots[Math.floor(h(10 + j) * s.spots.length)],
      heap = 1 + Math.floor(h(100 + j) * 3);
    if (s.dens.some(d => d.first && Math.hypot(d.spot.x - p.x, d.spot.z - p.z) < 20)) continue; // they have it already
    for (let i = 0; i < heap; i++) {
      const kind = kinds[Math.floor(h(200 + j * 5 + i) * kinds.length)];
      if (kind !== c.none)
        s.loose.push({ kind, x: p.x + i * 0.9 - 0.9, y: p.up ? p.y : undefined, z: p.z + h(300 + j * 5 + i) });
    }
  }
  // And now and then something out of the ordinary
  (Object.keys(GEAR.found) as Toy[]).forEach((kind, i) => {
    if (!s.spots.length || h(400 + i) >= (s.big ? GEAR.found[kind] : GEAR.bits)) return;
    const p = s.spots[Math.floor(h(420 + i) * s.spots.length)];
    s.loose.push({ kind, x: p.x + h(440 + i) - 0.5, y: p.up ? p.y : undefined, z: p.z + h(460 + i) - 0.5 });
  });
}

/** All of it, now. */
export function raised(land: Land, s: Site): Site {
  for (const g = raise(land, s); !g.next().done;);
  return s;
}

/** What stands in a region, in an order that never changes. Null: something else is in the way of it. */
export function placedIn(land: Land, cx: number, cz: number): (Placed | null)[] {
  const sites = sitesNear(land, { x: (cx + 0.5) * 48, z: (cz + 0.5) * 48 }, 60).map(s => raised(land, s)),
    { placed } = of(land),
    order = (a: Placed, b: Placed) => (a.site === b.site ? a.row - b.row : a.site < b.site ? -1 : 1),
    about: Placed[] = [];
  for (let i = -1; i <= 1; i++)
    for (let k = -1; k <= 1; k++) about.push(...(placed.get(cx + i + ',' + (cz + k)) ?? []));
  return [...(placed.get(cx + ',' + cz) ?? [])]
    .sort(order)
    .slice(0, PLACED.most)
    .map(p =>
      about.some(o => o.site !== p.site && order(o, p) < 0 && overlap(o, p)) ||
      sites.some(s => s.id !== p.site && s.boxes.some(b => inWay(b, p)))
        ? null
        : p,
    );
}

/** Whatever will stand there, whether or not somebody has taken it since. */
export const placedNear = (land: Land, cx: number, cz: number): Placed[] => of(land).placed.get(cx + ',' + cz) ?? [];

/** The nearest one that has not been worked out yet. */
export function unraised(land: Land, p: P2, range: number, which: 'all' | 'big') {
  let best: Site | null = null,
    d = Infinity;
  for (const s of sitesNear(land, p, range, which)) {
    const far = Math.hypot(s.x - p.x, s.z - p.z) - s.r;
    if (s.done || far >= d) continue;
    best = s;
    d = far;
  }
  return best;
}

/** What is far behind can be worked out again. */
export function forgetSites(land: Land, p: P2) {
  const o = of(land);
  if (o.built.length < 260) return;
  const far = (s: Site) => Math.hypot(s.x - p.x, s.z - p.z) - s.r;
  o.built.sort((a, b) => far(a) - far(b));
  for (const s of o.built.splice(160)) {
    o.sites.delete(s.id);
    for (const p of s.placed) {
      const left = o.placed.get(p.region)?.filter(l => l.site !== s.id);
      if (left?.length) o.placed.set(p.region, left);
      else o.placed.delete(p.region);
    }
  }
}

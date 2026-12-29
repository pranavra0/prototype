// Everything that was ever built in the valley, and what is left of it. What stands where is chosen in fill.ts. Here each is put
// together, all of them before you start.
import type { Box, Land } from './land';
import type { Goods, P2, Toy } from './parts';
import { formOf, type FormName, type Kit } from './forms';
import { type Ruin, ruin } from './ruin';
import { Built, read, type Spot } from './spots';
import { inWay, overlap, placing, type Placed } from './placed';
import { type Den, settle, type Who } from './keepers';
import { GEAR, PLACED, WORLD } from './rules';
import { smooth } from '../math';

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
  big: boolean; // to be seen from afar
  i: number; // which one it is
  salt: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  long: number;
  r: number; // metres that hold all of it
  ruin: Ruin | null;
  tones: [string, string]; // light and dark
  plenty: Goods; // of what lies about there
  none: Goods | null;
  folk: Who[]; // who gets a spot there, if there is one for them
  stands: Placed['what'][];
  prize: Toy | null; // for all to see
  ways: number[]; // the directions that have to stay open
  heaps: Heap[];
  boxes: Box[];
  by: Map<string, Box[]>; // the same, by region
  loose: { kind: Goods | Toy; x: number; y?: number; z: number }[]; // what lies about there
  spots: Spot[];
  dens: Den[];
  placed: Placed[]; // see placed.ts
}

type Start = Pick<Site, 'id' | 'form' | 'i' | 'x' | 'z' | 'yaw' | 'tones' | 'plenty'> & Partial<Site>;

/** One of them, before anything is known of how it looks. */
export function site(land: Land, s: Start): Site {
  const F = formOf(s.form),
    big = s.big ?? false,
    salt = big ? 2000 : 3000,
    h = (n: number) => land.hash(s.i, 0, salt + n),
    long = s.long ?? F.long[0] + (F.long[1] - F.long[0]) * h(7),
    sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw),
    ends = big ? [-0.4, -0.2, 0, 0.2, 0.4] : [0],
    grounds = ends
      .map(e => Math.max(land.bed(s.x + sin * long * e, s.z + cos * long * e), land.level(s.x, s.z) + 1.4))
      .sort((a, b) => a - b),
    heaps: Heap[] = [];
  if (big && s.ruin) {
    const buried = s.ruin === 'buried',
      n = Math.round((buried ? 3 : 1) * (0.6 + h(20)) * (1 + long / 420));
    for (let j = 0; j < n; j++) {
      const high = (buried ? 7 : 4) + h(30 + j) * (buried ? 7 : 5),
        side = (h(40 + j) < 0.5 ? 1 : -1) * F.wide * (0.6 + h(50 + j) * 0.5),
        along = (h(60 + j) - 0.5) * long;
      heaps.push({ x: s.x + side * cos + along * sin, z: s.z - side * sin + along * cos, r: high * 2.5, h: high });
    }
  }
  return {
    ...{
      salt,
      y: grounds[grounds.length >> 1],
      r: long / 2 + F.wide + 30,
      ruin: null,
      none: null,
      folk: [],
      stands: [],
    },
    ...{ prize: null, ways: [], boxes: [], by: new Map(), loose: [], spots: [], dens: [], placed: [] },
    ...s,
    big,
    long,
    heaps,
  };
}

/** What each land knows of its own. */
interface Known {
  heaps: Map<number, Heap[]>;
  placed: Map<string, Placed[]>; // by region
}
const known = new WeakMap<Land, Known>();
const of = (land: Land) => {
  let o = known.get(land);
  if (!o) known.set(land, (o = { heaps: new Map(), placed: new Map() }));
  return o;
};

/** All that comes within so far of a point. */
export const sitesNear = (land: Land, p: P2, range: number, which: 'all' | 'big' = 'all'): Site[] =>
  land.valley?.sites.filter(s => (s.big || which === 'all') && Math.hypot(s.x - p.x, s.z - p.z) < range + s.r) ?? [];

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

/** Works out all the rest of it. */
export function raise(land: Land, s: Site) {
  const sin = Math.sin(s.yaw),
    cos = Math.cos(s.yaw),
    kit: Kit = { h: n => land.hash(s.i * 7 + n, n >> 8, s.salt + 100), long: s.long, ways: s.ways, out: [] },
    out = (x: number, z: number): P2 => ({ x: s.x + x * cos + z * sin, z: s.z - x * sin + z * cos });
  formOf(s.form).build(kit);
  const loose = ruin(kit, s.ruin, (x, z) => {
    const p = out(x, z);
    return land.shape(p.x, p.z) - s.y;
  });
  for (const { dark, ...p } of kit.out) {
    const q = out(p.x, p.z);
    if (Math.hypot(q.x, q.z) < WORLD.clear + Math.hypot(p.w, p.d) / 2) continue; // you start in the open
    const b = { ...p, x: q.x, y: s.y + p.y, z: q.z, yaw: p.yaw + s.yaw, color: s.tones[+dark] },
      key = Math.floor(b.x / 48) + ',' + Math.floor(b.z / 48),
      l = s.by.get(key);
    s.boxes.push(b);
    if (l) l.push(b);
    else s.by.set(key, [b]);
  }
  const built = new Built(s.boxes);
  s.loose.push(...loose.map(l => ({ kind: l.kind, ...out(l.x, l.z) })));
  s.spots = read(land, built, s.form === 'camp' ? s : null);
  s.dens = settle(land, s, s.spots);
  if (s.form !== 'camp') strew(land, s);
  if (s.prize) {
    const p = s.spots.find(p => Math.hypot(p.x - s.x, p.z - s.z) > 4) ?? s;
    s.loose.push({ kind: s.prize, x: p.x, z: p.z });
  }
  s.placed = placing(land, s, s.spots, built);
  const { placed } = of(land);
  for (const p of s.placed) placed.set(p.region, [...(placed.get(p.region) ?? []), p]);
}

/** What lies about there: a little of anything, and much of what there is plenty of. Some of it where nobody can get to. */
function strew(land: Land, s: Site) {
  const h = (n: number) => land.hash(s.i, 0, s.salt + 900 + n),
    { plenty: c } = s,
    kinds: Goods[] = ['wood', 'fuel', 'food', 'crate', 'rope', 'beam', 'slab', c, c, c],
    n = s.big ? Math.round(WORLD.finds * (0.6 + h(1)) * (1 + s.long / 300)) : h(1) < 0.5 ? 1 : 0;
  for (let j = 0; j < n && s.spots.length; j++) {
    const p = s.spots[Math.floor(h(10 + j) * s.spots.length)],
      heap = 1 + Math.floor(h(100 + j) * 3);
    if (s.dens.some(d => Math.hypot(d.spot.x - p.x, d.spot.z - p.z) < 20)) continue; // they have it already
    for (let i = 0; i < heap; i++) {
      const kind = kinds[Math.floor(h(200 + j * 5 + i) * kinds.length)];
      if (kind !== s.none)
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

/** What stands in a region, in an order that never changes. Null: something else is in the way of it. */
export function placedIn(land: Land, cx: number, cz: number): (Placed | null)[] {
  const sites = sitesNear(land, { x: (cx + 0.5) * 48, z: (cz + 0.5) * 48 }, 60),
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

// Where feet have been. The ground shows it, in squares of two metres, and forgets it again when nobody comes. Only how it looks.
import type { P2 } from './parts';
import { CHUNK, regionOf } from './land';
import { WEAR } from './rules';
import { at, flat, type World } from './world';

export interface Worn {
  cells: Uint8Array;
  day: number; // up to when it has faded
  news: number; // goes up when it looks different
}

const N = CHUNK / 2,
  last = new WeakMap<object, number>(); // the square each of them was in

function region(w: World, key: string): Worn {
  let r = w.worn.get(key);
  if (!r) {
    if (w.worn.size >= WEAR.regions) {
      // the faintest of the others goes. Not looked for too well: the oldest few are compared
      const old = [...w.worn].slice(0, 20).map(([k, v]) => ({ k, n: v.cells.reduce((a, b) => a + b, 0) }));
      w.worn.delete(old.sort((a, b) => a.n - b.n)[0].k);
    }
    w.worn.set(key, (r = { cells: new Uint8Array(N * N), day: w.days, news: 0 }));
  }
  fade(w, r);
  return r;
}

function fade(w: World, r: Worn) {
  if (r.day >= w.days) return;
  const k = WEAR.fades ** (w.days - r.day);
  r.cells.forEach((v, i) => (r.cells[i] = v * k));
  r.day = w.days;
  r.news++;
}

function tread(w: World, x: number, z: number, by: number) {
  const r = region(w, regionOf(x) + ',' + regionOf(z)),
    i = Math.floor((x - regionOf(x) * CHUNK) / 2) * N + Math.floor((z - regionOf(z) * CHUNK) / 2),
    was = r.cells[i];
  r.cells[i] = Math.min(255, was + by);
  if (was >> 4 !== r.cells[i] >> 4) r.news++;
}

/** Everyone near, a few times a second: they count for every square they come into. */
export function treading(w: World) {
  if (!w.land.wild) return;
  for (const e of w.with('walker')) {
    if (!e.walker.grounded || e.item?.in) continue;
    const { x, y, z } = at(e),
      here = Math.floor(x / 2) * 65_536 + Math.floor(z / 2);
    if (last.get(e) === here) continue;
    last.set(e, here);
    if (y - e.body!.half.y - e.walker.lift < w.land.y(x, z) + 0.4 && !w.land.depth(x, z)) tread(w, x, z, WEAR.step);
  }
}

/** Somebody far away went from here to there. */
export function trodden(w: World, a: P2, b: P2) {
  const n = Math.ceil(flat(a, b) / 2);
  for (let i = 0; i < n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n,
      z = a.z + ((b.z - a.z) * i) / n;
    tread(w, x, z, WEAR.step);
    tread(w, x + 2, z, WEAR.step / 2); // nobody walks as straight as that
    tread(w, x, z + 2, WEAR.step / 2);
  }
}

/** How much it shows there, from 0 to 1. */
export function wornAt(w: World, x: number, z: number) {
  const one = (a: number, b: number) => {
    const r = w.worn.get(Math.floor(a / N) + ',' + Math.floor(b / N));
    return r ? r.cells[(((a % N) + N) % N) * N + (((b % N) + N) % N)] : 0;
  };
  const x0 = Math.floor(x / 2 - 0.5),
    z0 = Math.floor(z / 2 - 0.5),
    u = x / 2 - 0.5 - x0,
    v = z / 2 - 0.5 - z0,
    n =
      (one(x0, z0) * (1 - u) + one(x0 + 1, z0) * u) * (1 - v) +
      (one(x0, z0 + 1) * (1 - u) + one(x0 + 1, z0 + 1) * u) * v;
  return Math.max(0, Math.min(1, (n - WEAR.shows) / (WEAR.plain - WEAR.shows)));
}

/** To be written down: sixteen shades will do. */
export const packed = (w: World): [string, number, string][] =>
  [...w.worn].flatMap(([key, r]) => {
    if (!r.cells.some(v => v > 15)) return [];
    let s = '';
    for (const v of r.cells) s += (v >> 4).toString(16);
    s = s.replace(/0+$/, '').replace(/0{2,18}/g, z => String.fromCharCode(103 + z.length - 2)); // g to w: that many in a row
    return [[key, r.day, s] as [string, number, string]];
  });

export const unpacked = (l: [string, number, string][]) =>
  new Map<string, Worn>(
    l.map(([key, day, short]) => {
      const s = short.replace(/[g-w]/g, c => '0'.repeat(c.charCodeAt(0) - 101));
      const cells = new Uint8Array(N * N);
      for (let i = 0; i < s.length; i++) cells[i] = parseInt(s[i], 16) * 16 + (s[i] === '0' ? 0 : 8);
      return [key, { cells, day, news: 0 }];
    }),
  );

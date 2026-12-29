// Where in the valley what goes: his place, the fords and the camps.
import { lerp } from '../math';
import type { Land } from './land';
import type { Goods, P2 } from './parts';
import { along, banks, byRiver, riverAt, stretch } from './rivers';
import { VALLEY } from './rules';
import { inGorge, type Place, type SignShape } from './valley';

const flat = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z);
const { middle: M } = VALLEY;

const SHAPES: SignShape[] = ['ring', 'cross', 'triangle', 'square', 'diamond', 'bars', 'hook'],
  COLORS = ['#dd2a20', '#2f74d0', '#f0b81e', '#3f9a3a', '#8a4fc0', '#f4f1ea', '#e8711c'],
  MAKES: Goods[] = ['wood', 'food', 'fuel', 'rope', 'crate'];

/** A high spot in the middle that is by the river, but not so high that no path gets up there. */
export function hisPlace(land: Land): Place | null {
  let best: P2 | null = null,
    high = -Infinity;
  for (let i = 0; i < 160; i++) {
    const a = i * 2.4,
      d = VALLEY.his * Math.sqrt(i / 160),
      p = { x: M.x + Math.sin(a) * d, z: M.z + Math.cos(a) * d },
      r = riverAt(land, p.x, p.z);
    if (!r || r.d < r.half + VALLEY.yard + 42 || r.d > r.half + 140 || inGorge(land, p, VALLEY.yard + 20)) continue;
    const y = Math.min(land.raw(p.x, p.z) - land.level(p.x, p.z), VALLEY.hill[1]);
    if (y > high) ((high = y), (best = p));
  }
  if (!best) return null;
  return {
    ...{ ...best, id: 'his', r: VALLEY.yard, mast: { ...best, y: 0 }, big: true },
    y: land.level(best.x, best.z) + Math.max(high, VALLEY.hill[0]),
    sign: { shape: 'star', color: '#1b1a1f' },
    makes: 'crate',
    none: null,
  };
}

/** Where the river can be waded, well away from the bridge: where the banks are gentle. */
export function fords(land: Land, bridge: number, n: number) {
  const out: number[] = [];
  for (const side of [-1, 1]) {
    let best = 0,
      how = Infinity;
    for (let u = 170; u < 500; u += 12) {
      const at = side * u,
        [a, b] = banks(land, at, 34);
      if (Math.abs(at - bridge) < 150 || Math.abs(at - land.lie.gorge.u) < 60) continue;
      if (Math.max(flat(a, M), flat(b, M)) > 560) continue;
      const steep = [a, b].reduce((s, p) => s + Math.abs(land.raw(p.x, p.z) - land.level(p.x, p.z) - 3), 0),
        cost = steep + land.hash(at, n, 510) * 14;
      if (cost < how) ((how = cost), (best = at));
    }
    if (how < Infinity) out.push(best);
  }
  // Now and then there is only one
  return out.length > 1 && land.hash(n, 1, 511) < 0.35 ? [out[land.hash(n, 2, 511) < 0.5 ? 0 : 1]] : out;
}

/** The best places to live: flat, near water, with higher ground about. */
export function chosen(land: Land, his: Place, n: number): Place[] {
  const all: (P2 & { how: number; y: number; side: number })[] = [];
  for (let x = -580; x <= 580; x += 34)
    for (let z = -580; z <= 580; z += 34) {
      const h = (s: number) => land.hash(x + s, z, 520 + n),
        p = { x: M.x + x + (h(1) - 0.5) * 30, z: M.z + z + (h(2) - 0.5) * 30 };
      if (flat(p, M) > 585 || flat(p, his) < 215 || Math.hypot(p.x, p.z) < 170) continue;
      if (byRiver(land, p, VALLEY.camp + 8) || inGorge(land, p, 30)) continue;
      const y = land.raw(p.x, p.z);
      if (y < land.level(p.x, p.z) + 1.8) continue;
      const about = (r: number) =>
          [0, 1, 2, 3, 4, 5].map(i => land.raw(p.x + Math.sin(i * 1.05) * r, p.z + Math.cos(i * 1.05) * r) - y),
        uneven = Math.max(...about(VALLEY.camp + 3).map(Math.abs)),
        over = about(48).filter(o => o > 3).length / 6,
        r = riverAt(land, p.x, p.z);
      if (uneven > 9) continue;
      const how = over * 0.8 - uneven * 0.12 + (r ? 0.5 * (1 - r.d / 160) : 0) + h(3) * 0.9;
      all.push({ ...p, y, how, side: Math.sign(along(land, p).v - stretch(land, along(land, p).u).v) });
    }
  all.sort((a, b) => b.how - a.how);
  const most = Math.round(lerp(...VALLEY.camps, land.hash(n, 3, 511))),
    out: typeof all = [];
  // Some on either side of the river, whatever is best
  for (const need of [1, -1, 0])
    for (const p of all) {
      if (need ? out.filter(o => o.side === need).length >= 2 : out.length >= most) break;
      if ((!need || p.side === need) && out.every(o => flat(o, p) >= VALLEY.apart)) out.push(p);
    }
  if ([1, -1].some(s => out.filter(o => o.side === s).length < 2)) return [];
  const order = <T>(l: T[], salt: number) =>
      l
        .map((v, i) => ({ v, r: land.hash(i, salt, 512) }))
        .sort((a, b) => a.r - b.r)
        .map(o => o.v),
    shapes = order(SHAPES, 1),
    colors = order(COLORS, 2),
    makes = order(MAKES, 3);
  return out.map((p, i) => ({
    ...{ x: p.x, z: p.z, y: Math.max(p.y, land.level(p.x, p.z) + 2.2), r: VALLEY.camp },
    mast: { x: p.x, y: 0, z: p.z },
    id: 'camp' + i,
    sign: { shape: shapes[i], color: colors[i] },
    makes: makes[i % makes.length],
    none: makes[(i + 2) % makes.length], // which somebody else has plenty of
    big: i === 0,
  }));
}

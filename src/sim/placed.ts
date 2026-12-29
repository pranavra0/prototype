// What stands about at a site that is worth going out of your way for: something to drive, an old machine, a tank. It is a
// function of the site and what is left of it, and knows nothing of who lives there or whether anyone can get at it.
import type { Box, Land } from './land';
import type { P2 } from './parts';
import { MAKER, PLACED, VEHICLES, type VehicleKind } from './rules';
import type { Site } from './sites';
import { topOf, thick } from './solid';
import type { Built, Spot, Trait } from './spots';

export interface Placed extends P2 {
  site: string;
  row: number;
  what: VehicleKind | 'maker' | 'tank';
  region: string;
  y: number; // what it stands on
  yaw: number;
  fuel: number;
  half: [number, number]; // the room it takes up, to the side and along
  high: number;
  r: number;
}

const ROWS = ['vehicle', 'maker', 'tank'] as const;

/** The room something needs on the floor, and over it. */
function room(what: Placed['what']): { half: [number, number]; high: number } {
  if (what === 'maker') return { half: [MAKER.half[0] + 0.2, MAKER.mouth + 0.5], high: MAKER.half[1] * 2 + 0.3 };
  if (what === 'tank') return { half: [0.95, 0.6], high: 1.1 };
  const V = VEHICLES[what],
    off = 'lifters' in V ? V.lifters.hover : V.wheels.radius + V.wheels.travel;
  return {
    half: [V.half[0] + 0.25, V.half[2] + 0.25],
    high: off + V.half[1] + ('cab' in V ? V.cab.half[1] * 2 : 1.4) + 0.3,
  };
}

/** Points all over a piece of floor, at most so far apart. */
function* over({ x, z, yaw, half }: Pick<Placed, 'x' | 'z' | 'yaw' | 'half'>, step = 0.8): Generator<P2> {
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    [n, m] = half.map(h => Math.ceil((h * 2) / step));
  for (let i = 0; i <= n; i++)
    for (let k = 0; k <= m; k++) {
      const u = ((i / n) * 2 - 1) * half[0],
        v = ((k / m) * 2 - 1) * half[1];
      yield { x: x + u * c + v * s, z: z - u * s + v * c };
    }
}

/** There is a floor under all of it, and nothing in it or too low over it. */
function fits(land: Land, built: Built, p: Placed): boolean {
  for (const q of over(p)) {
    if (p.on === undefined) {
      const y = land.shape(q.x, q.z);
      if (Math.abs(y - p.y) > PLACED.uneven || y < land.level(q.x, q.z) + 0.2) return false;
      if (built.blocked(q.x, q.z, Math.max(y, p.y) + 0.1, p.y + p.high)) return false;
    } else {
      if (land.shape(q.x, q.z) > p.y + 0.1 || built.blocked(q.x, q.z, p.y + 0.12, p.y + p.high)) return false;
      if (!built.blocked(q.x, q.z, p.y - 0.12, p.y + 0.12)) return false;
    }
  }
  return true;
}

/** A piece of a structure is in the room something takes up. */
export function inWay(b: Box, p: Placed): boolean {
  if (Math.hypot(b.x - p.x, b.z - p.z) > Math.hypot(b.w, b.d) / 2 + p.r) return false;
  for (const q of over(p)) {
    const top = topOf(b, q.x, q.z);
    if (top !== null && top > p.y + 0.12 && top - thick(b) < p.y + p.high) return true;
  }
  return false;
}

export const overlap = (a: Placed, b: Placed) =>
  Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r && a.y < b.y + b.high && b.y < a.y + a.high;

export function* placing(land: Land, s: Site, spots: Spot[], built: Built): Generator<void, Placed[]> {
  const out: Placed[] = [];
  for (const [row, name] of ROWS.entries()) {
    const h = (n: number, m = 0) => land.hash(s.i * 31 + n, s.k * 17 + m, s.salt + 700 + row * 7),
      { big, small, likes } = PLACED[name];
    if (h(0) >= (s.big ? big : small) || (name === 'tank' && s.country.none === 'fuel')) continue;
    const what = name === 'vehicle' ? pick(h(1)) : name,
      { half, high } = room(what),
      weight = (p: Spot) => Object.entries(likes).reduce((n, [k, v]) => n + p[k as Trait] * v, 1);
    // Whichever comes first in this order is picked as often as its weight says, among those with room
    const order = spots
      .map((p, i) => ({ p, i, at: -Math.log(1 - h(2, i + 1)) / weight(p) }))
      .sort((a, b) => a.at - b.at || a.i - b.i);
    let n = 0;
    search: for (const { p, i } of order) {
      if (++n % 4 === 0) yield;
      const under = p.up
        ? built.over(p.x, p.z).find(b => Math.abs((topOf(b, p.x, p.z) ?? Infinity) - p.y) < 0.1)
        : null;
      for (let k = 0; k < 10; k++) {
        const a = h(3, i) * 6.283 + k * 2.4,
          d = k * 0.35, // a little to the side, if it has to be
          x = p.x + Math.sin(a) * d,
          z = p.z + Math.cos(a) * d,
          it: Placed = {
            site: s.id,
            row,
            what,
            region: Math.floor(x / 48) + ',' + Math.floor(z / 48),
            x,
            z,
            y: p.up ? p.y : land.shape(x, z),
            on: p.up ? p.y : undefined,
            yaw: under ? under.yaw + (Math.floor(h(4, i) * 4) + k) * (Math.PI / 2) : a,
            fuel: PLACED.fuel[0] + h(5) * (PLACED.fuel[1] - PLACED.fuel[0]),
            half,
            high,
            r: Math.hypot(...half),
          };
        if (out.some(o => overlap(o, it)) || !fits(land, built, it)) continue;
        out.push(it);
        break search;
      }
    }
  }
  return out;
}

function pick(v: number): VehicleKind {
  const all = Object.entries(PLACED.kinds) as [VehicleKind, number][];
  let left = v * all.reduce((n, [, k]) => n + k, 0);
  return all.find(([, n]) => (left -= n) < 0)?.[0] ?? all[0][0];
}

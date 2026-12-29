// What happened to it since. Whatever breaks off lies below where it was: as rubble that may be climbed, and as beams and slabs
// that can be carried. A kind of ruin does the same to every form.
import type { Kit, Piece } from './forms';
import type { Ruin } from './countries';
import { rooted, unheld } from './held';
import { WORLD } from './rules';

export interface Loose {
  kind: 'beam' | 'slab';
  x: number;
  z: number;
}

/** Where it gave way: so far along, and how wide about. */
interface Break {
  z: number;
  r: number;
}

const reach = (p: Piece) => Math.max(p.w, p.d) / 2;

/** Blocks in a heap, the biggest in the middle. ground: how high that is there. */
function rubble(
  k: Kit,
  x: number,
  z: number,
  n: number,
  size: number,
  salt: number,
  ground: (x: number, z: number) => number,
) {
  for (let i = 0; i < n; i++) {
    const r = (s: number) => k.h(salt + i * 6 + s),
      a = r(0) * 6.283,
      d = r(1) * size * 1.6,
      big = size * (1 - d / (size * 3)) * (0.5 + r(2) * 0.6),
      X = x + Math.sin(a) * d,
      Z = z + Math.cos(a) * d,
      tip = (r(3) - 0.5) * 0.7;
    k.out.push({
      x: X,
      y: ground(X, Z) + big * 0.08,
      z: Z,
      w: big * 1.2,
      h: big * 0.5,
      d: big * 1.7,
      yaw: r(4) * 6.283,
      tip,
      dark: r(5) < 0.5,
    });
  }
}

/** kind: null if time has been kind to it. Either way it has to stand on what is there. */
export function* ruin(k: Kit, kind: Ruin | null, ground: (x: number, z: number) => number): Generator<void, Loose[]> {
  const { h, long } = k,
    loose: Loose[] = [],
    pieces = k.out,
    top = pieces.reduce((n, p) => Math.max(n, p.y + p.h / 2), 0);
  const breaks: Break[] = Array.from(
    {
      length: !kind
        ? 0
        : Math.round((kind === 'snapped' || kind === 'tilted' ? 1 : 0.4) * WORLD.broken * (1 + long / 170)),
    },
    (_, i) => ({ z: (h(9000 + i) - 0.5) * long, r: 8 + h(9100 + i) * 16 }),
  );
  if (kind === 'sunk') {
    // one end more than the other
    const by = top * (0.12 + h(9200) * 0.3),
      way = h(9201) < 0.5 ? 1 : -1;
    for (const p of pieces) p.y -= by * (0.5 + Math.round(((way * p.z) / long) * 8) / 8);
  }
  const fallen: { x: number; z: number; size: number }[] = [],
    fall = (p: Piece) =>
      fallen.push({ x: p.x, z: p.z, size: Math.min(7, Math.max(2, Math.cbrt(p.w * Math.min(p.h, 12) * p.d) * 0.5)) });
  k.out = pieces.filter((p, i) => {
    const b = breaks.find(b => Math.abs(p.z - b.z) < b.r + reach(p) * 0.3);
    if (!b || p.y + p.h / 2 < 3) return true;
    const r = h(10000 + i);
    if (kind === 'tilted' && p.h < 2.5 && p.d > 8 && !p.tip) {
      if (r > 0.75) return true;
      // one end holds, the other has come down
      const tip = (r < 0.37 ? 1 : -1) * (0.2 + h(20000 + i) * 0.24);
      p.tip = tip;
      p.y -= (p.d / 2) * Math.sin(Math.abs(tip));
      return true;
    }
    if (r > (kind === 'snapped' ? 0.7 : 0.35)) return true;
    fall(p);
    if (p.h > 14) {
      // the foot of it still stands
      const low = p.y - p.h / 2,
        left = Math.max(4, (0.2 + h(20000 + i) * 0.6) * (p.y + p.h / 2));
      p.h = left - low;
      p.y = low + p.h / 2;
      return true;
    }
    return false;
  });
  // what stood on that, or hung from it, comes down too
  yield* rooted(k.out, ground);
  const loosened = yield* unheld(k.out, ground);
  for (const p of loosened) if (p.w * p.h * p.d > 12) fall(p);
  k.out = k.out.filter(p => !loosened.has(p));
  fallen.sort((a, b) => b.size - a.size);
  fallen.slice(0, 40).forEach((f, i) => {
    rubble(k, f.x, f.z, 3 + Math.floor(h(30000 + i) * 3), f.size, 31000 + i * 40, ground);
    if (h(40000 + i) < WORLD.loose)
      loose.push({
        kind: h(41000 + i) < 0.5 ? 'beam' : 'slab',
        x: f.x + (h(42000 + i) - 0.5) * 16,
        z: f.z + (h(43000 + i) - 0.5) * 16,
      });
  });
  return loose;
}

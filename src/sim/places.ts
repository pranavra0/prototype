// Things worth walking towards. Big ones can be seen from far off, small ones are found on the way.
// Where they are and what they look like depends only on the seed.
import type { Box, Land } from './land';
import { riverAt } from './rivers';

export interface Place {
  id: string;
  kind: string;
  big: boolean;
  x: number;
  z: number;
  y: number;
  r: number;
  boxes: Box[];
}

const BIG = 240,
  SMALL = 85;

const GREY = '#9aa1a9',
  DARK = '#6f767e';

function make(land: Land, big: boolean, i: number, k: number): Place | null {
  const h = (salt: number) => land.hash(i, k, salt + (big ? 100 : 200)),
    size = big ? BIG : SMALL;
  const { x, z } = ashore(land, (i + 0.3 + h(1) * 0.4) * size, (k + 0.3 + h(2) * 0.4) * size, big ? 48 : 18);
  if (!big && (Math.hypot(x, z) < 34 || h(3) > 0.62)) return null;
  if (!big) for (const p of placesNear(land, x, z, 62, 'big')) if (p) return null;
  const y = Math.max(land.raw(x, z), land.level(x, z) + 1.4), // in a lake, it is an island
    boxes: Box[] = [],
    id = (big ? 'B' : 's') + i + ',' + k;
  const box = (dx: number, dy: number, dz: number, w: number, high: number, d: number, yaw = 0, color = GREY) =>
    boxes.push({ x: x + dx, y: y + dy + high / 2 - 0.3, z: z + dz, w, h: high, d, yaw, color });
  const P = (kind: string, r: number): Place => ({ id, kind, big, x, z, y, r, boxes });
  if (big) {
    const kind = ['tower', 'arch', 'slab', 'stairs'][Math.floor(h(4) * 4)];
    if (kind === 'tower') {
      let at = 0,
        w = 7;
      for (let n = 0; n < 5; n++) {
        const t = 9 + h(10 + n) * 6;
        box((h(20 + n) - 0.5) * 2, at, (h(30 + n) - 0.5) * 2, w, t, w, h(40 + n) * 0.5, n % 2 ? DARK : GREY);
        at += t - 0.3;
        w *= 0.82;
      }
    }
    if (kind === 'arch') {
      const t = 26 + h(10) * 14;
      box(-9, 0, 0, 5, t, 5);
      box(9, 0, 0, 5, t, 5);
      box(0, t - 0.5, 0, 26, 5, 6, 0, DARK);
    }
    if (kind === 'slab') box(0, 0, 0, 4, 34 + h(10) * 18, 13, h(11) * 3, DARK);
    if (kind === 'stairs')
      for (let n = 0; n < 7; n++) box((n - 3) * 3, 0, 0, 3, 5 + n * 4.5, 6, 0, n % 2 ? DARK : GREY);
    // Broken walls round it, to hide behind and to come in between.
    for (let n = 0; n < 9; n++) {
      if (h(50 + n) < 0.25) continue;
      const a = (n / 9) * Math.PI * 2,
        d = 14 + h(60 + n) * 5;
      box(
        Math.sin(a) * d,
        0,
        Math.cos(a) * d,
        4 + h(70 + n) * 3,
        1.5 + h(80 + n) * 2.2,
        0.8,
        a + (h(90 + n) - 0.5) * 0.7,
      );
    }
    return P(kind, 24);
  }
  const roll = h(5),
    kind =
      roll < 0.22
        ? 'stash'
        : roll < 0.4
          ? 'lair'
          : roll < 0.58
            ? 'nest'
            : roll < 0.7
              ? 'shelf'
              : roll < 0.84
                ? 'shelter'
                : 'pool';
  if (kind === 'stash') box(0, 0, 0, 0.9, 5, 0.9, h(6));
  if (kind === 'lair')
    for (let n = 0; n < 5; n++) {
      const a = n * 1.1 + h(6) * 6;
      box(Math.sin(a) * 5.5, 0, Math.cos(a) * 5.5, 2 + h(10 + n) * 1.5, 1.6 + h(20 + n) * 2, 1.8, a, DARK);
    }
  if (kind === 'nest')
    for (let n = 0; n < 4; n++) {
      const a = (n * Math.PI) / 2 + h(6);
      box(Math.sin(a) * 4, 0, Math.cos(a) * 4, 1.3, 1.5, 1.3, a, '#a08d72');
    }
  if (kind === 'shelf') {
    box(0, 0, 0, 5, 5.5, 5, h(6));
  } // too high to climb. The van can reach it
  if (kind === 'pool')
    for (let n = 0; n < 4; n++) {
      const a = (n * Math.PI) / 2 + h(6);
      box(Math.sin(a) * 4.5, 0, Math.cos(a) * 4.5, 1, 0.9, 1, a, DARK);
    }
  if (kind === 'shelter') {
    box(0, 0, -2.4, 6, 3, 0.5);
    box(-2.8, 0, 0, 0.5, 3, 5);
    box(2.8, 0, 0, 0.5, 3, 5);
    box(0, 3, 0, 6.2, 0.4, 5.4, 0, DARK);
  }
  return P(kind, kind === 'lair' ? 9 : 7);
}

/** Not in the way of a river: moved aside until it has room. */
function ashore(land: Land, x: number, z: number, room: number) {
  const r = riverAt(land, x, z),
    need = r ? r.half + room + 4 - r.d : 0;
  if (!r || need <= 0) return { x, z };
  const { x: ux, z: uz } = land.down,
    side = x * uz - z * ux > r.v ? 1 : -1,
    by = side * need * 1.35; // it may run at a slant
  return { x: x + uz * by, z: z - ux * by };
}

/** The thing on the horizon. How far it is, and what it is, is not settled: this is something enormous to walk towards. */
export function gate(land: Land): Place {
  const a = land.hash(1, 2, 400) * 6.283,
    { x, z } = ashore(land, Math.sin(a) * 2600, Math.cos(a) * 2600, 48),
    y = Math.max(land.raw(x, z), land.level(x, z) + 1.4),
    side = { x: Math.cos(a), z: -Math.sin(a) }; // facing you
  const box = (off: number, from: number, h: number, w: number, d: number, color: string): Box => ({
    x: x + side.x * off,
    y: y + from + h / 2,
    z: z + side.z * off,
    w,
    h,
    d,
    yaw: a,
    color,
  });
  const boxes = [
    box(-90, -60, 520, 34, 34, GREY),
    box(90, -60, 430, 34, 34, GREY),
    box(0, 380, 40, 300, 44, DARK),
    box(-90, 460, 60, 20, 20, DARK),
  ];
  return { id: 'gate', kind: 'gate', big: true, x, z, y, r: 24, boxes };
}

export function placesNear(land: Land, x: number, z: number, range: number, which: 'all' | 'big' = 'all'): Place[] {
  const out: Place[] = [];
  if (land.plain) return out;
  for (const big of which === 'big' ? [true] : [true, false]) {
    const s = big ? BIG : SMALL;
    for (let i = Math.floor((x - range) / s); i <= Math.floor((x + range) / s); i++)
      for (let k = Math.floor((z - range) / s); k <= Math.floor((z + range) / s); k++) {
        const key = ((i + 2 ** 22) * 2 ** 23 + k + 2 ** 22) * 2 + +big;
        let p = land.places.get(key);
        if (p === undefined) land.places.set(key, (p = make(land, big, i, k)));
        if (p && Math.hypot(p.x - x, p.z - z) < range) out.push(p);
      }
  }
  const far = land.horizon;
  if (far && Math.hypot(far.x - x, far.z - z) < range) out.push(far);
  return out;
}

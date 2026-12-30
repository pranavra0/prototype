// What was built, long ago. Each form is a small recipe for something with a character of its own. It knows nothing about the
// hills it stands in, about the others, or about who might live in it. A new one is a function, and a name in fill.ts.
import type { Box } from './land';

/** A box, counted from the middle of the site and the ground there. It runs along z. */
export type Piece = Omit<Box, 'color'> & { dark: boolean };

export interface Kit {
  h(n: number): number; // 0 to 1, always the same for the same number
  long: number; // metres
  ways?: number[]; // the directions somebody comes from
  out: Piece[];
}

/** How big one is, and how much of it there may be. */
interface Form {
  long: [number, number]; // metres, from the shortest to the longest
  wide: number; // from its middle line to where the ground beside it is free
  build(k: Kit): void;
}

export const GAP = 2.3, // metres missing from the small bridge
  MIDDLE = 3.4; // and in the middle of his, that can come down
const DEEP = 16; // metres it goes on under the ground, for the hills

/** y: of its underside. */
function put(k: Kit, x: number, y: number, z: number, w: number, h: number, d: number, dark = false, yaw = 0) {
  k.out.push({ x, y: y + h / 2, z, w, h, d, yaw, dark });
}

/** A plank to walk up, from one point to another. y: of its top. */
function ramp(k: Kit, a: number[], b: number[], w: number, dark = true, thick = 0.5) {
  const run = Math.hypot(b[0] - a[0], b[2] - a[2]),
    yaw = Math.atan2(b[0] - a[0], b[2] - a[2]),
    tip = Math.atan2(a[1] - b[1], run),
    in_ = (thick / 2) * Math.sin(tip);
  k.out.push({
    x: (a[0] + b[0]) / 2 - Math.sin(yaw) * in_,
    y: (a[1] + b[1]) / 2 - (thick / 2) * Math.cos(tip),
    z: (a[2] + b[2]) / 2 - Math.cos(yaw) * in_,
    w,
    h: thick,
    d: Math.hypot(run, b[1] - a[1]) + 0.2,
    yaw,
    tip,
    dark,
  });
}

/** Flights going back and forth along a side, with somewhere to turn at each end. side: which way is out. */
function flights(k: Kit, x: number, z: number, from: number, to: number, side: number, run = 20) {
  const n = Math.max(1, Math.ceil((to - from) / (run * 0.44))),
    up = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const lane = x + side * (i % 2 ? 1.4 : 4),
      dir = i % 2 ? -1 : 1,
      y = from + up * i;
    ramp(k, [lane, y, z - (dir * run) / 2], [lane, y + up, z + (dir * run) / 2], 2.4);
    put(k, x + side * 2.7, y + up - 0.5, z + dir * (run / 2 + 1.4), 5.4, 0.5, 3, true);
  }
}

const SEG = 24;

function wall(k: Kit) {
  const { h, long } = k,
    high = 26 + h(1) * 34,
    T = 8,
    n = Math.round(long / SEG),
    side = h(2) < 0.5 ? 1 : -1,
    low = 8 + h(3) * 3,
    mid = high * (0.55 + h(4) * 0.15);
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5 - n / 2) * SEG,
      r = (s: number) => h(100 + i * 9 + s),
      stairs = i % 7 === 3;
    if (r(0) < 0.16 && !stairs) {
      put(k, 0, -DEEP, z - 8.2, T, 13 + DEEP, SEG - 16.4);
      put(k, 0, -DEEP, z + 8.2, T, 13 + DEEP, SEG - 16.4);
      put(k, 0, 13, z, T, high - 13, SEG);
    } else put(k, 0, -DEEP, z, T, high + DEEP, SEG);
    if (stairs) {
      flights(k, (side * T) / 2, z, -4, low, side);
      flights(k, (side * T) / 2, z, low, high, side);
    } else {
      if (r(1) < 0.8) put(k, side * (T / 2 + 1.4), low - 0.8, z, 2.8, 0.8, SEG, true);
      if (r(2) < 0.6) put(k, -side * (T / 2 + 1.2), mid - 0.8, z, 2.4, 0.8, SEG, true);
    }
    for (const s of [-1, 1]) if (r(4 + s) < 0.45) put(k, s * (T / 2 - 0.4), high, z + r(6) * 8 - 4, 0.8, 1.3, 9, true);
    if (r(7) < 0.12) put(k, 0, high, z, 5, 5 + r(8) * 14, 6, true);
  }
}

function decks(k: Kit) {
  const { h } = k,
    P = 22,
    S = 9.4,
    nx = 2 + Math.floor(h(1) * 3),
    nz = Math.max(3, Math.round(k.long / P)),
    nf = 3 + Math.floor(h(2) * 3.5),
    X = (i: number) => (i + 0.5 - nx / 2) * P,
    Z = (j: number) => (j + 0.5 - nz / 2) * P;
  const up = Array.from({ length: nf }, (_, f) =>
    [0, 1].map(s => [h(20 + f * 4 + s) * nx, h(40 + f * 4 + s) * (nz - 1)].map(Math.floor)),
  );
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const top = S * (nf - (h(300 + i * 20 + j) < 0.3 ? 1 : 0)) + (h(500 + i * 20 + j) < 0.2 ? 6 : 0);
      put(k, (i - nx / 2) * P, -DEEP, (j - nz / 2) * P, 2.2, top + DEEP - 0.9, 2.2, true);
    }
  for (let f = 0; f < nf; f++) {
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const r = h(1000 + f * 400 + i * 20 + j);
        if (up[f].some(([a, b]) => a === i && b === j) || r < 0.12 + f * 0.06) continue;
        put(k, X(i), S * (f + 1) - 0.9, Z(j), P, 0.9, P);
        if (r > 0.86) put(k, X(i) - 6, S * (f + 1), Z(j) + 10, 9, 5, 1, true);
        if (r > 0.93) put(k, X(i) - 10, S * (f + 1), Z(j) + 4, 1, 5, 11, true);
      }
    for (const [i, j] of up[f])
      ramp(k, [X(i), f ? S * f : -6, Z(j) - P / 2 - (f ? 0 : 13)], [X(i), S * (f + 1), Z(j) + P / 2], 4);
  }
}

function shaft(k: Kit) {
  const { h } = k,
    R = 16 + h(1) * 16,
    high = 38 + h(2) * 45,
    n = 14,
    T = 3,
    a = (i: number) => (i / n) * Math.PI * 2,
    side = 2 * (R + T / 2) * Math.tan(Math.PI / n) + 0.3,
    at = (i: number, r: number, y: number) => [Math.sin(a(i)) * r, y, Math.cos(a(i)) * r];
  for (let i = 0; i < n; i++) {
    const [x, , z] = at(i, R, 0),
      open = h(10 + i) < 0.2 || i === 0;
    put(k, x, open ? 7 : -DEEP, z, side, high - (open ? 7 : -DEEP) - (h(30 + i) < 0.25 ? 6 : 0), T, i % 2 > 0, a(i));
  }
  const r = R - T / 2 - 1.5,
    step = 2 * r * Math.sin(Math.PI / n) * 0.42;
  for (let i = 0; -1 + step * (i + 1) < high; i++)
    if (h(60 + i) > 0.08) ramp(k, at(i + 0.5, r, -1 + step * i), at(i + 1.5, r, -1 + step * (i + 1)), 3);
  for (let j = 0; j < 4; j++)
    if (h(200 + j) < 0.6) {
      const b = h(210 + j) * 3.14; // right across
      for (const s of [-1, 1])
        put(k, (Math.sin(b) * s * (R - 1)) / 2, 10 + j * 12, (Math.cos(b) * s * (R - 1)) / 2, 2.4, 0.8, R - 1, true, b);
    }
}

function stair(k: Kit) {
  const { h } = k,
    D = 9,
    U = 4.2,
    W = 24,
    n = Math.round(k.long / D);
  for (let i = 0; i < n; i++) {
    const z = (i + 0.5 - n / 2) * D;
    put(k, 0, -DEEP, z, W, DEEP + U * (i + 1), D, i % 2 > 0);
  }
  for (const s of h(1) < 0.35 ? [-1, 1] : [h(2) < 0.5 ? -1 : 1])
    for (let i = 0; i < n; i += 2) {
      const z = (i - n / 2) * D;
      if (h(20 + i) > 0.1)
        ramp(k, [s * (W / 2 + 1.4), U * i - 1, z], [s * (W / 2 + 1.4), U * (i + 2) - 1, z + D * 2], 2.8, true, 1);
    }
  const top = U * n,
    z = (n * D) / 2 - D / 2;
  for (const s of [-1, 1]) put(k, s * 8, top, z, 3, 16, 4, true);
  put(k, 0, top + 16, z, 22, 3, 5, true);
}

function span(k: Kit) {
  const { h } = k,
    high = 17 + h(1) * 24,
    n = Math.round(k.long / SEG),
    W = 10,
    channel = h(2) < 0.45,
    twin = h(3) < 0.25;
  const run = (y: number, side: number) => {
    for (let i = 0; i < n; i++) {
      const z = (i + 0.5 - n / 2) * SEG,
        r = (s: number) => h(100 + side * 5000 + i * 9 + s);
      if (r(0) > 0.04) put(k, 0, y - 1.6, z, W, 1.6, SEG);
      if (channel) for (const s of [-1, 1]) if (r(2 + s) < 0.85) put(k, s * (W / 2 - 0.5), y, z, 1, 3, SEG, true);
      if (!channel && r(4) < 0.3) put(k, r(5) < 0.5 ? 4.4 : -4.4, y, z, 0.8, 1.2, 14, true);
      if (r(6) < 0.05) put(k, 0, y, z + 4, 6, 4.5, 7, true); // something somebody left on it
    }
  };
  run(high, 0);
  if (twin) run(high + 9, 1);
  for (let i = 0; i <= n; i += 2) {
    put(k, 0, -DEEP - 8, (i - n / 2) * SEG, 5, high - 1.6 + DEEP + 8, 5, true);
    if (twin) for (const s of [-1, 1]) put(k, s * 4.4, high, (i - n / 2) * SEG, 1.2, 7.4, 1.6, true);
    if (i % 8 === 4 && h(700 + i) < 0.6) flights(k, W / 2, (i - n / 2) * SEG, -4, high, 1, 18);
  }
  for (const s of [-1, 1])
    if (h(4 + s) < 0.6)
      for (let j = 0, y = high, z = (s * n * SEG) / 2; y > -4; j++, y -= 8.8, z += s * 20)
        ramp(k, [0, y - 8.8, z + s * 20], [0, y, z], 8, false, 1);
}

function hall(k: Kit) {
  const { h } = k,
    P = 22,
    nx = 2 + Math.floor(h(1) * 3),
    nz = Math.max(3, Math.round(k.long / P)),
    high = 22 + h(2) * 18,
    X = (nx * P) / 2,
    Z = (nz * P) / 2,
    door = Math.floor(h(3) * nx),
    back = Math.floor(h(4) * nz);
  /** One panel of the outside, with a way through it or without. */
  const panel = (x: number, z: number, along: boolean, open: boolean) => {
    const slab = (off: number, y: number, d: number, t: number) =>
      put(k, x + (along ? 0 : off), y, z + (along ? off : 0), 1.6, t, d, false, along ? 0 : Math.PI / 2);
    if (!open) return slab(0, -DEEP, P, high + DEEP);
    slab(-7.5, -DEEP, 7, 9 + DEEP);
    slab(7.5, -DEEP, 7, 9 + DEEP);
    slab(0, 9, P, high - 9);
  };
  for (let i = 0; i < nx; i++) {
    panel((i + 0.5) * P - X, -Z, false, i === door);
    panel((i + 0.5) * P - X, Z, false, h(20 + i) < 0.12);
  }
  for (let j = 0; j < nz; j++) {
    panel(-X, (j + 0.5) * P - Z, true, j === back);
    panel(X, (j + 0.5) * P - Z, true, h(40 + j) < 0.08);
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      if (h(100 + i * 20 + j) > 0.16) put(k, (i + 0.5) * P - X, high, (j + 0.5) * P - Z, P, 1.2, P, true);
  for (let i = 1; i < nx; i++)
    for (let j = 1; j < nz; j++) put(k, i * P - X, -DEEP, j * P - Z, 2.8, high + DEEP, 2.8, true);
  // a gallery along one side, and a room at the far end with one way in
  const y = 8.4 + h(5) * 2;
  for (let j = 1; j < nz; j++) put(k, X - 3.8, y - 0.8, (j + 0.5) * P - Z, 6, 0.8, P);
  ramp(k, [X - 3.8, -1, P * 0.15 - Z + 1.5], [X - 3.8, y, P * 1.02 - Z], 4);
  const deep = Z - P * (0.8 + h(6) * 0.5),
    gap = (Math.floor(h(7) * nx) + 0.5) * P - X;
  for (let i = 0; i < nx; i++) {
    const x = (i + 0.5) * P - X;
    if (x !== gap) put(k, x, -DEEP, deep, P, DEEP + y - 0.8, 1.2, true);
    else for (const s of [-1, 1]) put(k, x + s * 6.6, -DEEP, deep, 8.8, DEEP + y - 0.8, 1.2, true);
  }
}

function stacks(k: Kit) {
  const { h } = k,
    P = 28,
    nx = 2 + Math.floor(h(1) * 2.6),
    nz = Math.max(2, Math.round(k.long / P)),
    S = 8.4,
    wide = 11 + h(2) * 4,
    X = (i: number) => (i + 0.5 - nx / 2) * P,
    Z = (j: number) => (j + 0.5 - nz / 2) * P,
    tall = (i: number, j: number) => 24 + h(10 + i * 20 + j) ** 2 * 95,
    /** Each has a landing all round it at every storey. Those next to it have theirs half a storey further up. */
    landing = (i: number, j: number, f: number) => S * f + ((i + j) % 2 ? S / 2 : 0) + 4;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const high = tall(i, j);
      put(k, X(i), -DEEP, Z(j), wide, high + DEEP, wide, h(600 + i * 20 + j) < 0.4);
      if (h(700 + i * 20 + j) < 0.4)
        put(k, X(i) + 2, high, Z(j) - 2, wide * 0.5, 6 + h(800 + i * 20 + j) * 16, wide * 0.5, true);
      for (let f = 0; landing(i, j, f) < high - 3 && f < 9; f++) {
        const y = landing(i, j, f);
        if (h(2000 + f * 400 + i * 20 + j) < 0.8) put(k, X(i), y - 0.7, Z(j), wide + 6, 0.7, wide + 6, true);
        if (j + 1 >= nz) continue;
        // up to the next one, or on up from there
        const a = Z(j) + wide / 2 + 2.6,
          b = Z(j + 1) - wide / 2 - 2.6;
        for (const g of [f - 1, f, f + 1]) {
          const to = landing(i, j + 1, g);
          if (g < 0 || Math.abs(to - y) > S * 0.6 || to > tall(i, j + 1) - 3) continue;
          if (h(6000 + f * 400 + i * 20 + j + g * 7) < 0.6)
            ramp(k, [X(i) + (to > y ? -4 : 4), y, a], [X(i) + (to > y ? -4 : 4), to, b], 2.6);
        }
      }
      if ((i + j) % 2 === 0 && h(900 + i * 20 + j) < 0.5) {
        const s = i ? 1 : -1;
        ramp(k, [X(i) + s * (wide / 2 + 13.5), -2, Z(j)], [X(i) + s * (wide / 2 + 2.9), 4, Z(j)], 3);
      }
    }
}

function frame(k: Kit) {
  const { h } = k,
    P = 12,
    S = 5,
    nx = 2 + Math.floor(h(1) * 2),
    nz = Math.max(3, Math.round(k.long / P)),
    X = (i: number) => (i - nx / 2) * P,
    Z = (j: number) => (j - nz / 2) * P,
    tall = (j: number) => 2 + Math.floor((h(2) * 0.5 + h(30 + Math.floor(j / 2)) * 0.9) * 6); // storeys. It was never finished
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const nf = Math.max(tall(j), tall(j - 1));
      put(k, X(i), -DEEP, Z(j), 1.3, nf * S + DEEP + (h(100 + i * 9 + j) < 0.3 ? 4 : -1), 1.3, true);
    }
  for (let j = 0; j <= nz; j++)
    for (let f = 1; f <= tall(j); f++)
      for (let i = 0; i <= nx; i++) {
        const r = (s: number) => h(1000 + s * 7000 + f * 400 + i * 30 + j);
        if (i < nx && r(0) < 0.75) put(k, X(i) + P / 2, f * S - 1, Z(j), P, 1, 1.4);
        if (j < nz && r(1) < 0.8) put(k, X(i), f * S - 1, Z(j) + P / 2, 1.4, 1, P);
        if (i < nx && j < nz && r(2) < 0.13) put(k, X(i) + P / 2, f * S - 0.3, Z(j) + P / 2, P, 0.3, P); // a floor somebody began
        if (j < nz && r(3) < 0.09)
          ramp(k, [X(i) + 1.8, (f - 1) * S - (f > 1 ? 0 : 1), Z(j)], [X(i) + 1.8, f * S, Z(j) + P], 2.4);
      }
}

/** His: a flat deck on two legs, with a post at every corner. */
function bridge(k: Kit) {
  const { long } = k,
    half = (long - MIDDLE) / 2,
    n = Math.ceil(half / 12),
    d = half / n;
  k.out.push({ x: 0, y: -0.4, z: 0, w: 6.4, h: 0.8, d: MIDDLE, yaw: 0, dark: true, falls: 'bridge' });
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const z = s * (MIDDLE / 2 + (i + 0.5) * d);
      put(k, 0, -0.8, z, 6.4, 0.8, d);
      for (const x of [-3, 3]) put(k, x, 0, z, 0.4, 0.5, d, true);
    }
  for (const s of [-1, 1]) {
    put(k, 0, -DEEP, s * long * 0.17, 4.6, DEEP - 0.8, 1.8, true);
    for (const x of [-3.6, 3.6]) put(k, x, -6, s * (long / 2 - 1), 1, 12, 1, true);
  }
}

/** Over the river, for people. The middle of it fell in long ago. */
function plank(k: Kit) {
  for (const s of [-1, 1]) {
    const long = (k.long - GAP) / 2;
    put(k, 0, -0.5, s * (GAP / 2 + long / 2), 2.6, 0.5, long);
    for (const at of [GAP / 2 + 0.7, k.long / 2 - 4]) put(k, 0, -DEEP, s * at, 1.6, DEEP - 0.5, 0.8, true);
    for (const x of [-1.4, 1.4]) put(k, x, -1, s * (GAP / 2 + 1.2), 0.3, 2.4, 0.3, true); // and what held it
  }
}

// Small things, found on the way. Mostly a corner of something that used to be bigger.
const corner = (k: Kit) => {
    const high = 3 + k.h(1) * 1.5;
    put(k, 0, -3, -3, 7, high + 3, 0.8);
    put(k, -3.3, -3, 0.4, 0.8, high + 3, 6);
    if (k.h(2) < 0.6) put(k, 3.3, -3, 0, 0.8, high + 3, 4.5);
    put(k, 0, high, 0, 7.6, 0.6, 6.4, true);
  },
  lean = (k: Kit) => {
    put(k, 0, -3, -4, 5, 7.5, 1.4);
    ramp(k, [0, -1, 7], [0, 4.4, -3.6], 5);
    if (k.h(1) < 0.5) put(k, 5, -2, 3, 1.4, 4 + k.h(2) * 5, 3, true);
  },
  stub = (k: Kit) => {
    put(k, 0, -4, 0, 3.4, 15 + k.h(1) * 16, 3.4);
    put(k, 1, -2, 5, 3, 3.4, 4, true, k.h(2) * 2);
  },
  shelf = (k: Kit) => put(k, 0, -3, 0, 5, 8.4, 5), // too high to climb. The van can reach it
  basin = (k: Kit) => {
    for (let n = 0; n < 4; n++) {
      const a = (n * Math.PI) / 2 + k.h(1);
      put(k, Math.sin(a) * 4.5, -1, Math.cos(a) * 4.5, 1, 1.8, 1, true, a);
    }
  },
  nook = (k: Kit) => {
    for (let n = 0; n < 6; n++) {
      if (n === 2) continue;
      const a = n * 1.05 + k.h(1) * 6;
      put(
        k,
        Math.sin(a) * 5.4,
        -2,
        Math.cos(a) * 5.4,
        4 + k.h(10 + n) * 1.5,
        4.4 + k.h(20 + n) * 2.5,
        1.8,
        n % 2 > 0,
        a,
      );
    }
    if (k.h(3) < 0.6) put(k, 0, 3.4 + k.h(4), 0, 10, 0.8, 10, true, k.h(1) * 6);
  };

/** Two or three shelters round a fire, open towards it, and a pole to be seen by. */
function camp(k: Kit) {
  const { h, ways = [] } = k,
    off = (a: number) => Math.min(9, ...ways.map(b => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))))),
    taken: number[] = [],
    order = Array.from({ length: 16 }, (_, i) => i * 0.3927 + h(1)).sort(
      (a, b) => Math.min(off(b), 1) - Math.min(off(a), 1),
    );
  for (const a of order) {
    if (taken.length === 3 || (taken.length === 2 && (h(2) < 0.4 || off(a) < 0.5))) break;
    if (taken.some(b => Math.cos(a - b) > 0.35)) continue;
    const part: Kit = { h: n => h(n + taken.length * 40 + 50), long: 8, out: [] },
      [sin, cos] = [Math.sin(a + Math.PI), Math.cos(a + Math.PI)];
    (taken.length === 1 ? lean : corner)(part);
    for (const p of part.out)
      k.out.push({
        ...p,
        x: Math.sin(a) * 9.5 + p.x * cos + p.z * sin,
        z: Math.cos(a) * 9.5 - p.x * sin + p.z * cos,
        yaw: p.yaw + a + Math.PI,
      });
    taken.push(a);
  }
  put(k, POLE.x, -3, POLE.z, 0.4, POLE.high + 3, 0.4, true);
}
/** Where that pole is, from the fire. */
export const POLE = { x: 2.6, z: 2.6, high: 14 };

export const FORMS = {
  wall: { long: [420, 1300], wide: 8, build: wall },
  decks: { long: [66, 176], wide: 40, build: decks },
  shaft: { long: [60, 60], wide: 34, build: shaft },
  stair: { long: [90, 260], wide: 16, build: stair },
  span: { long: [480, 1300], wide: 8, build: span },
  hall: { long: [66, 180], wide: 38, build: hall },
  stacks: { long: [84, 200], wide: 44, build: stacks },
  frame: { long: [60, 130], wide: 20, build: frame },
  bridge: { long: [40, 60], wide: 5, build: bridge },
  plank: { long: [20, 40], wide: 3, build: plank },
  camp: { long: [28, 28], wide: 14, build: camp },
  corner: { long: [8, 8], wide: 5, build: corner },
  lean: { long: [10, 10], wide: 4, build: lean },
  stub: { long: [8, 8], wide: 4, build: stub },
  shelf: { long: [5, 5], wide: 4, build: shelf },
  basin: { long: [9, 9], wide: 6, build: basin },
  nook: { long: [11, 11], wide: 7, build: nook },
} satisfies Record<string, Form>;

export type FormName = keyof typeof FORMS;
export const formOf = (name: FormName): Form => FORMS[name];
export const BITS: FormName[] = ['corner', 'lean', 'stub', 'shelf', 'basin', 'nook'];

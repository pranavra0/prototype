// The country comes in pieces about a kilometre across, each with a few big decisions of its own. Everything built in one, what
// happened to it, what lies about and who is there follows from those.
import type { Goods, P2 } from './parts';
import type { Land } from './land';
import type { FormName } from './forms';
import { WORLD } from './rules';

export type Ruin = 'snapped' | 'tilted' | 'sunk' | 'buried';
export type Who = 'camp' | 'settlement' | 'raiders' | 'guards' | 'beast' | 'little';

export interface Country {
  id: string;
  forms: FormName[]; // the first is what it is known for
  ruin: Ruin;
  plenty: Goods;
  none: Goods;
  full: number; // 0 nobody at all, 1 as many as there is room for
  folk: Who[]; // who there is, if there is anybody
  tones: [string, string]; // light and dark
}

const FORMS: FormName[] = ['wall', 'decks', 'shaft', 'stair', 'span', 'hall', 'stacks', 'frame'],
  RUINS: Ruin[] = ['snapped', 'tilted', 'sunk', 'buried'],
  GOODS: Goods[] = ['wood', 'fuel', 'food', 'crate', 'rope', 'beam', 'slab'],
  FOLK: Who[] = ['camp', 'raiders', 'guards', 'beast', 'little'],
  TONES: [string, string][] = [
    ['#9aa1a9', '#6f767e'],
    ['#a8a196', '#7b746a'],
    ['#8f9c9b', '#65706f'],
    ['#b3b1ad', '#87857f'],
    ['#8b8f9c', '#5d6170'],
  ];

const made = new WeakMap<Land, Map<string, Country>>();

function make(land: Land, i: number, k: number): Country {
  const h = (n: number) => land.hash(i, k, 1000 + n);
  /** Some of a list, in an order of its own. */
  const some = <T>(l: readonly T[], n: number, salt: number) =>
    l
      .map((v, j) => ({ v, r: h(salt + j) }))
      .sort((a, b) => a.r - b.r)
      .slice(0, n)
      .map(o => o.v);
  const [plenty, none] = some(GOODS, 2, 20);
  return {
    id: i + ',' + k,
    forms: some(FORMS, h(1) < 0.5 ? 2 : 3, 10),
    ruin: RUINS[Math.floor(h(2) * RUINS.length)],
    plenty,
    none,
    full: h(3) < WORLD.empty ? 0.08 : 0.35 + h(4) * 0.65,
    folk: some(FOLK, h(5) < 0.4 ? 2 : 3, 30),
    tones: TONES[Math.floor(h(6) * TONES.length)],
  };
}

/** The one a point is in. The edges are ragged. */
export function countryAt(land: Land, p: P2): Country {
  let all = made.get(land);
  if (!all) made.set(land, (all = new Map()));
  const S = WORLD.country,
    x = p.x + (land.noise(p.x / 210, p.z / 210, 90) - 0.5) * 420,
    z = p.z + (land.noise(p.x / 210, p.z / 210, 91) - 0.5) * 420;
  let best = Infinity,
    I = 0,
    K = 0;
  for (let i = Math.floor(x / S) - 1; i <= Math.floor(x / S) + 1; i++)
    for (let k = Math.floor(z / S) - 1; k <= Math.floor(z / S) + 1; k++) {
      const d = Math.hypot((i + land.hash(i, k, 92)) * S - x, (k + land.hash(i, k, 93)) * S - z);
      if (d >= best) continue;
      best = d;
      I = i;
      K = k;
    }
  const id = I + ',' + K;
  let c = all.get(id);
  if (!c) all.set(id, (c = make(land, I, K)));
  return c;
}

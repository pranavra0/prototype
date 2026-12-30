// What stands and lies in the valley: his building and his bridge, the camps, the ruins and the small things on the way, and who
// and what is to be found at each. Where people live was chosen in valley.ts.
import { BITS, type FormName, formOf, POLE } from './forms';
import type { Who } from './keepers';
import type { Land } from './land';
import type { Goods, P2, Toy } from './parts';
import type { Placed } from './placed';
import { byRiver } from './rivers';
import type { Ruin } from './ruin';
import { type VehicleKind, VALLEY, WORLD } from './rules';
import { raise, site, type Site } from './sites';
import { topOf } from './solid';
import { inGorge, type Place, type Valley } from './valley';

const HIS: FormName[] = ['hall', 'decks', 'stacks', 'stair', 'shaft'],
  RUINS: FormName[] = ['wall', 'span', 'frame', 'decks', 'stacks', 'shaft', 'stair', 'hall'],
  KINDS: Ruin[] = ['snapped', 'tilted', 'sunk', 'buried'],
  GOODS: Goods[] = ['wood', 'fuel', 'food', 'crate', 'rope', 'beam', 'slab'],
  FOLK: Who[][] = [['raiders'], ['beast'], ['little'], ['raiders', 'little'], [], []],
  PRIZES: (Toy | VehicleKind)[] = ['bike', 'hauler', 'winch', 'lifter', 'drum', 'lamp', 'siren'],
  CARS: VehicleKind[] = ['bike', 'hauler', 'van'],
  LONG = 210, // metres, the most for a ruin
  DARK: [string, string] = ['#50525c', '#2c2d34'],
  TONES: [string, string][] = [
    ['#9aa1a9', '#6f767e'],
    ['#a8a196', '#7b746a'],
    ['#8f9c9b', '#65706f'],
    ['#b3b1ad', '#87857f'],
    ['#8b8f9c', '#5d6170'],
  ];

const flat = (a: P2, b: P2) => Math.hypot(a.x - b.x, a.z - b.z),
  bearing = (a: P2, b: P2) => Math.atan2(b.x - a.x, b.z - a.z);

export function fill(land: Land, v: Valley) {
  const h = (a: number, b = 0) => land.hash(a, b, 600),
    /** The same list in another order. */
    mixed = <T>(l: readonly T[], salt: number) =>
      l
        .map((o, i) => ({ o, r: h(salt, i) }))
        .sort((a, b) => a.r - b.r)
        .map(o => o.o),
    between = ([a, b]: [number, number], salt: number) => Math.round(a + h(salt) * (b - a)),
    tones = mixed(TONES, 1),
    { his, bridge, camps, sites } = v;

  const lair = site(land, {
    ...{ id: 'his', form: HIS[Math.floor(h(2) * HIS.length)], i: 0, big: true, x: his.x, z: his.z, y: his.y },
    ...{ yaw: bearing(v.door, his), long: 88, tones: DARK, plenty: 'crate' },
    folk: ['guards', 'guards'],
    stands: ['maker', 'hauler', 'tank'],
  });
  sites.push(lair);
  const [a, b] = bridge;
  sites.push(
    site(land, {
      ...{ id: 'bridge', form: 'bridge', i: 1, big: true, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 },
      ...{ y: land.bed(a.x, a.z) + 0.04, yaw: bearing(a, b), long: flat(a, b) + 4, tones: DARK, plenty: 'crate' },
    }),
  );
  if (v.plank) {
    const [p, q] = v.plank;
    sites.push(
      site(land, {
        ...{ id: 'plank', form: 'plank', i: 2, big: true, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 },
        ...{
          y: land.bed(p.x, p.z) + 0.04,
          yaw: bearing(p, q),
          long: flat(p, q) + 3,
          tones: ['#8d7a63', '#5c4d3e'],
          plenty: 'beam',
        },
      }),
    );
  }
  const prizes = mixed(PRIZES, 3);
  camps.forEach((c, i) => {
    const prize = prizes[i % prizes.length],
      car = prize === 'bike' || prize === 'hauler' || prize === 'van';
    sites.push(
      site(land, {
        ...{ id: c.id, form: 'camp', i: 10 + i, big: true, x: c.x, z: c.z, y: c.y, yaw: 0 },
        ...{ tones: tones[i % tones.length], plenty: c.makes, none: c.none, ways: out(land, c) },
        ...{ stands: car ? [prize] : [], prize: car ? null : prize },
      }),
    );
  });

  ruins(land, v, between(WORLD.ruins, 4), mixed(RUINS, 5), (s, n) => {
    const kinds = mixed(KINDS, 6);
    return { ...s, ruin: kinds[n % 4], tones: tones[(n + 2) % 5], plenty: GOODS[Math.floor(h(7, n) * 7)] };
  });
  const wild = sites.filter(s => s.id.startsWith('ruin')),
    some = <T>(l: T[], n: number) => Array.from({ length: n }, (_, i) => l[i % l.length]),
    stands: Placed['what'][] = [
      ...some<Placed['what']>(['maker'], between(WORLD.makers, 8)),
      ...some(mixed(CARS, 9), between(WORLD.vehicles, 10)),
      ...some<Placed['what']>(['tank'], between(WORLD.tanks, 11)),
    ];
  stands.forEach((what, i) => wild[i % wild.length]?.stands.push(what));
  mixed(FOLK.slice(0, Math.max(3, wild.length)), 12).forEach((who, i) => wild[i]?.folk.push(...who));
  bits(land, v, tones);

  for (const s of sites) raise(land, s);
  posts(
    land,
    v,
    lair,
    sites.find(s => s.id === 'bridge')!,
  );
  for (const p of [his, ...camps])
    p.mast = mast(
      p,
      sites.find(s => s.id === p.id)!,
    );
}

/** Which ways the paths leave a camp. */
const out = (land: Land, p: Place) =>
  land.web.ways.flatMap(({ pts }) =>
    [pts, [...pts].reverse()].filter(l => flat(l[0], p) < 4).map(l => bearing(p, l[Math.min(8, l.length - 1)])),
  );

/** Big ones, clear of everything people use. */
function ruins(
  land: Land,
  v: Valley,
  many: number,
  forms: FormName[],
  more: (s: Pick<Site, 'id' | 'form' | 'i' | 'x' | 'z' | 'yaw'>, n: number) => Parameters<typeof site>[1],
) {
  const { middle: M } = VALLEY;
  for (let n = 0; n < many; n++) {
    const form = forms[n % forms.length],
      F = formOf(form),
      h = (k: number, s: number) => land.hash(k, n, 610 + s);
    for (let k = 0; k < 240; k++) {
      const a = h(k, 1) * 6.283,
        d = 540 * Math.sqrt(h(k, 2)),
        [x, z, yaw] = [M.x + Math.sin(a) * d, M.z + Math.cos(a) * d, h(k, 3) * 3.142],
        long = Math.min(LONG, Math.max(F.long[0], F.long[0] + (F.long[1] - F.long[0]) * h(k, 4))) * (1 - k / 480),
        steps = Math.ceil(long / 24),
        line = Array.from({ length: steps + 1 }, (_, i): P2 => {
          const o = (i / steps - 0.5) * long;
          return { x: x + Math.sin(yaw) * o, z: z + Math.cos(yaw) * o };
        }),
        wide = Math.min(F.wide, 30);
      const free = line.every(
        p =>
          flat(p, M) < 600 &&
          Math.hypot(p.x, p.z) > 110 + wide &&
          !byRiver(land, p, wide + 4) &&
          land.bed(p.x, p.z) > land.level(p.x, p.z) + 0.5 &&
          land.offTrail(p.x, p.z) > Math.min(18, wide + 4) &&
          (form === 'span' || !inGorge(land, p, wide)) &&
          v.camps.every(c => flat(c, p) > 60 + wide) &&
          v.sites.every(s => s.form === 'camp' || flat(s, p) > s.long / 2 + wide + (s.id === 'his' ? 90 : 40)),
      );
      if (!free) continue;
      v.sites.push(site(land, { ...more({ id: 'ruin' + n, form, i: 20 + n, x, z, yaw }, n), big: true, long }));
      break;
    }
  }
}

/** Small ones, found on the way: something to sit behind, and now and then something to take. */
function bits(land: Land, v: Valley, tones: [string, string][]) {
  const S = WORLD.bits,
    { middle: M } = VALLEY;
  let i = 100;
  for (let x = M.x - 600; x < M.x + 600; x += S)
    for (let z = M.z - 600; z < M.z + 600; z += S) {
      const h = (s: number) => land.hash(Math.round(x), Math.round(z), 640 + s),
        p = { x: x + (0.15 + h(1) * 0.7) * S, z: z + (0.15 + h(2) * 0.7) * S };
      if (h(3) > WORLD.strewn || flat(p, M) > 610 || Math.hypot(p.x, p.z) < 34 || byRiver(land, p, 8)) continue;
      if (land.bed(p.x, p.z) < land.level(p.x, p.z) + 1.2 || land.offTrail(p.x, p.z) < 11) continue;
      if (flat(p, v.his) < 95 || v.camps.some(c => flat(c, p) < 42) || inGorge(land, p, 8)) continue;
      if (v.sites.some(s => s.big && flat(s, p) < s.long / 2 + 20)) continue;
      const form = BITS[Math.floor(h(4) * BITS.length)];
      v.sites.push(
        site(land, {
          ...{ id: 's' + i, form, i: i++, ...p, yaw: h(5) * 6.283, tones: tones[Math.floor(h(6) * 5)] },
          plenty: GOODS[Math.floor(h(7) * 7)],
        }),
      );
    }
}

/** He is where the way comes in, by his fire, with some of his. And some always stand at the bridge. */
function posts(land: Land, v: Valley, lair: Site, bridge: Site) {
  const post = (s: Site, name: string, who: Who, { x, z }: P2) => {
      const spot = {
        ...{ x, z, y: land.shape(x, z), covered: 0, high: 0, narrow: 0, closed: 0, deep: 0, wet: 0 },
        ...{ up: false, reach: true, wide: true },
      };
      s.dens.push({ id: s.id + '/' + name, n: s.dens.length, spot, over: spot, who });
    },
    from = (a: P2, b: P2, by: number) => {
      const k = by / flat(a, b);
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    },
    near = [...v.bridge].sort((p, q) => flat(p, v.his) - flat(q, v.his));
  post(lair, 'him', 'him', from(v.door, v.his, 12));
  post(lair, 'door', 'guards', from(v.door, v.his, 6));
  post(bridge, 'end', 'guards', from(near[0], near[1], -5));
}

/** What the sign is on: their pole, or the tallest thing he has. */
function mast(p: Place, s: Site) {
  if (p.id !== 'his') return { x: p.x + POLE.x, y: p.y + POLE.high, z: p.z + POLE.z };
  const b = s.boxes.reduce((m, b) => (b.y + b.h / 2 > m.y + m.h / 2 ? b : m));
  return { x: b.x, y: (topOf(b, b.x, b.z) ?? b.y) + 12, z: b.z };
}

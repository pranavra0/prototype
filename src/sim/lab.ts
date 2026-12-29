// The lab: a small piece of country laid out by hand, with everything in it that can come between someone and where they want
// to be. The rules are the same as anywhere. The seed decides who is there, what lies about, and when it begins, so a number
// brings back exactly what happened.
import type RAPIER from '@dimforge/rapier3d-compat';
import { clamp, lerp, rnd } from '../math';
import type { Box, Lay } from './land';
import { beam, crate, food, fuel, goblin, guard, maker, rope, slab, thing, stranger, vehicle, wood } from './make';
import type { P2 } from './parts';
import { begin, you } from './scenes';
import { even, type Trail, trailTo, web } from './trails';
import { flat } from './world';

const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};

/** Where things are. The river runs along z, the bridge crosses it at 0, and the ford is further down. */
export const LAB = {
  camp: { x: -46, z: 8 },
  tower: { x: 46, z: -10 },
  maker: { x: -21.5, z: -12.5 },
  tank: { x: 19, z: -2 },
  ford: 46,
  half: 5, // of the river
  end: 13, // of the bridge, from its middle
  gap: 1.15, // half of what has fallen out of it
  top: 2.6, // of the bridge
};

const middle = (z: number) => 7 * Math.sin(z / 32) * smooth(4, 24, Math.abs(z)), // straight under the bridge
  shallow = (z: number) => Math.exp(-(((z - LAB.ford) / 8) ** 2));

const LAY: Lay = {
  level: 0,
  high(x, z) {
    const d = Math.abs(x - middle(z)),
      { half } = LAB;
    if (d < half) return -lerp(2.3, 0.3, shallow(z)) * (1 - (d / half) ** 2);
    const bank = 2.5 * smooth(half, half + 8 + 14 * shallow(z), d),
      hill = 8 * smooth(22, 31 + 24 * Math.exp(-(((z - 22) / 13) ** 2)), x), // too steep to go straight up, but for one side
      rise = 4 * smooth(20, 60, -x) * smooth(5, 40, -z);
    return bank + hill + rise + 0.5 * Math.sin(x / 9) * Math.sin(z / 11) * smooth(14, 26, d);
  },
  current(x, z) {
    const off = Math.abs(x - middle(z)) / LAB.half;
    return { x: 0, z: off < 1 ? 0.9 * (1 - off * off) : 0 };
  },
};

const GREY = '#9aa1a9',
  DARK = '#6f767e';

function structures(): Box[] {
  const { camp, tower, end, gap, top } = LAB,
    out: Box[] = [];
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0, color = GREY) =>
    out.push({ x, y, z, w, h, d, yaw, color });
  for (const s of [-1, 1]) {
    box((s * (gap + end)) / 2, top - 0.3, 0, end - gap, 0.6, 4); // what is left of the bridge
    box(s * 4.2, -0.4, 0, 1.2, 5.2, 3, 0, DARK);
  }
  box(0.3, -1.9, 2.6, 2.1, 0.5, 3.6, 0.5, DARK); // and what is not
  for (let n = 0, y = LAY.high(tower.x, tower.z); n < 4; n++, y += 7)
    // the thing to walk to
    box(tower.x + 6, y + 3.4, tower.z, 5 - n * 0.7, 7.2, 5 - n * 0.7, n * 0.12, n % 2 ? DARK : GREY);
  const y = LAY.high(camp.x, camp.z - 6);
  box(camp.x, y + 1.4, camp.z - 8.4, 6, 3, 0.5); // somewhere out of the wind
  for (const s of [-1, 1]) box(camp.x + s * 2.8, y + 1.4, camp.z - 6, 0.5, 3, 5);
  box(camp.x, y + 3, camp.z - 6, 6.2, 0.4, 5.4, 0, DARK);
  return out;
}

export function lab(phys: RAPIER.World, R: typeof RAPIER, seed = 1) {
  const w = begin(phys, R, seed, false, structures(), LAY),
    { land } = w,
    { camp, tower, end, ford } = LAB;
  // Trails to both ends of the bridge, and longer ones to the ford. Nothing is worn into the crossings themselves.
  const bare = (x: number, z: number) => land.raw(x, z),
    trail = (a: P2, b: P2) => trailTo(land, bare, a, b) as Trail,
    wade = { a: { x: middle(ford) - 12, z: ford }, b: { x: middle(ford) + 12, z: ford } },
    west = { x: -end, z: 0 },
    east = { x: end, z: 0 };
  land.trails = [trail(camp, west), trail(east, tower), trail(camp, wade.a), trail(wade.b, tower)];
  land.web = web([...land.trails.map(t => t.way), even([west, east]), even([wade.a, wade.b])]);
  land.keep({ x: 0, z: 0 }, true);

  const near = (p: P2, r: number): P2 => {
    for (let n = 0; ; n++) {
      const q = { x: p.x + rnd(-r, r), z: p.z + rnd(-r, r) };
      if (n > 40 || (land.firm(q) && !land.boxesOver(q, 1.5).length && !w.near(q, 1).length)) return q;
    }
  };
  w.me = you(w, { x: -27, z: -9 });
  w.me.walker!.yaw = 1.3; // towards the bridge
  w.clock = rnd(0.02, 0.6);
  for (let i = 0; i < 6; i++) wood(w, near(rnd(0, 1) < 0.7 ? camp : tower, 7));
  for (let i = 0; i < 4; i++) food(w, near(rnd(0, 1) < 0.6 ? camp : tower, 8));
  for (let i = 0; i < 3; i++) slab(w, near({ x: -19, z: -5 }, 3.5));
  for (let i = 0; i < 3; i++) beam(w, near({ x: rnd(0, 1) < 0.6 ? -20 : 20, z: 7 }, 4));
  for (let i = 0; i < 2; i++) rope(w, near({ x: -19, z: 3 }, 6));
  for (let i = 0; i < 2; i++) crate(w, near({ x: 19, z: -7 }, 5));
  vehicle(w, 'van', near({ x: -32, z: -16 }, 3), rnd(0, 6.28)).van!.fuel = rnd(0, 0.5);
  if (rnd(0, 1) < 0.5) guard(w, near({ x: 16, z: ford - 6 }, 5));
  if (rnd(0, 1) < 0.5) {
    const p = near({ x: -20, z: 30 }, 6);
    for (let i = 0; i < 2; i++) goblin(w, near(p, 2), p);
  }
  // Two want to be over there, one over here, and one is at home where they are.
  const people: [P2, P2 | null][] = [
    [camp, tower],
    [camp, tower],
    [tower, camp],
    [camp, null],
  ];
  for (const [from, to] of people) {
    const e = stranger(w, near(from, 5));
    if (to)
      e.agent!.want = {
        what: 'reach',
        p: { ...to },
        about: to === tower ? 'tower' : 'fire',
        since: 0,
        rest: rnd(0, 25),
      };
  }
  // A machine that has run dry, with a little fuel beside it, and a lot of it over the river
  maker(w, LAB.maker, -1.2);
  for (const z of [-7.6, -11.2]) fuel(w, { x: -24.4, z });
  thing(w, 'tank', LAB.tank);
  w.survey();
  return w;
}

/** How someone in the water, on the bridge or anywhere else at the river is getting over it. Null: they are not. */
export function crossing(p: { x: number; y: number; z: number }, sub: number, seated: boolean) {
  if (Math.abs(p.x - middle(p.z)) > LAB.half - 1) return null;
  if (seated) return 'by vehicle';
  if (flat({ x: 0, z: p.z }, { x: 0, z: 0 }) < 2.2 && p.y > LAB.top) return 'over the bridge';
  return sub > 0.55 ? 'swimming' : 'by the ford';
}

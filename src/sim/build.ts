// Things that stand there, put together from pieces. Every piece is one of its own: it can be knocked out, burn, or be tied to.
import { rnd } from '../math';
import type { Look, P2 } from './parts';
import type { Box } from './land';

/** Something that stands there. */
export interface Built {
  name: string;
  boxes: Box[];
  at: P2; // its middle
  r: number; // metres it takes up
  top: (P2 & { on: number }) | null; // somewhere to stand on it, high up
  inside: P2 | null; // somewhere to be shut in
  gate?: { p: P2; w: number; h: number; yaw: number }; // a gap that something should shut
}

let count = 0;

/** Puts pieces together round a point: x and z are metres from it, turned by yaw. y is where the underside of a piece is. */
class Builder {
  boxes: Box[] = [];
  constructor(
    public at: P2,
    public y: number,
    public yaw: number,
  ) {}
  spot(x: number, z: number): P2 {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    return { x: this.at.x + x * c + z * s, z: this.at.z - x * s + z * c };
  }
  add(look: Look, [x, y, z]: number[], [w, h, d]: number[], turn = 0, tip?: number) {
    const p = this.spot(x, z);
    this.boxes.push({
      ...p,
      y: this.y + y + h / 2,
      w,
      h,
      d,
      yaw: this.yaw + turn,
      tip,
      look,
      id: `${look} ${count++}`,
    });
    return this;
  }
  /** From the ground at z = far up to that height at z = near. */
  ramp(look: Look, x: number, near: number, far: number, high: number, wide = 1.5) {
    const run = Math.abs(far - near),
      tip = Math.atan2(high, run) * Math.sign(far - near),
      long = Math.hypot(run, high) + 0.2;
    return this.add(look, [x, high / 2 - 0.16, (near + far) / 2], [wide, 0.14, long], 0, tip);
  }
}
type Plan = (b: Builder, look: Look, up: boolean) => Omit<Built, 'boxes' | 'at' | 'name'>;

/** How thick a wall of that is. */
const thin = (look: Look) => (look === 'stone' ? 0.35 : look === 'iron' ? 0.1 : 0.16);

const PLANS = {
  /** Floors on posts. up: whether there is a way up. */
  tower(b, look, up) {
    const floors = rnd(0, 1) < 0.5 ? 1 : 2,
      h = 2.7;
    for (let f = 0; f < floors; f++) {
      for (const x of [-1.7, 1.7])
        for (const z of [-1.7, 1.7]) b.add(look, [x, f ? f * h : -0.6, z], [0.28, h - 0.18 + (f ? 0 : 0.6), 0.28]);
      b.add('timber', [0, (f + 1) * h - 0.18, 0], [4, 0.18, 4]);
    }
    if (up) b.ramp('timber', 1.1, 2, 7.2, h);
    return { r: up ? 7 : 4, top: { ...b.at, on: b.y + floors * h }, inside: b.at };
  },
  /** Four walls and a roof, with a way in. */
  hut(b, look) {
    const t = thin(look),
      s = 2.6,
      h = 2.6;
    b.add(look, [0, -0.5, -s], [s * 2, h + 0.5, t]);
    for (const x of [-s, s])
      for (const z of [-1.3, 1.3]) b.add(look, [x, -0.5, z], [t, h + 0.5, 2.6 - (z > 0 ? t : 0)]);
    for (const x of [-1.75, 1.75]) b.add(look, [x, -0.5, s], [1.7, h + 0.5, t]);
    b.add('timber', [0, h, 0], [s * 2 + 0.8, 0.18, s * 2 + 0.8]);
    return {
      r: 4.4,
      top: { ...b.at, on: b.y + h + 0.18 },
      inside: b.at,
      gate: { p: b.spot(0, s), w: 1.7, h, yaw: b.yaw },
    };
  },
  /** A fence all round, too high to get over. */
  pen(b, look) {
    const t = thin(look),
      s = 4.2,
      h = 2.5;
    for (const z of [-s, s])
      for (const x of [-2.9, 0, 2.9]) if (z < 0 || x) b.add(look, [x, -0.6, z], [2.8, h + 0.6, t]);
    for (const x of [-s - 0.1, s + 0.1]) for (const z of [-2.75, 0, 2.75]) b.add(look, [x, -0.6, z], [t, h + 0.6, 2.7]);
    return { r: 6, top: null, inside: b.at, gate: { p: b.spot(0, s), w: 2.9, h, yaw: b.yaw } };
  },
  wall(b, look) {
    for (const x of [-6, -3, 0, 3, 6]) b.add(look, [x, -0.8, 0], [2.96, 3.6 + (x % 2 ? 0.5 : 0), thin(look) + 0.1]);
    return { r: 7, top: null, inside: null };
  },
  /** One slab on uprights, and not much holding it. */
  dolmen(b, look) {
    for (const x of [-1.6, 1.6]) b.add(look === 'iron' ? 'iron' : 'stone', [x, -0.5, 0], [0.5, 2.8, 1.6]);
    b.add('stone', [0, 2.3, 0], [4.6, 0.35, 2.4]);
    return { r: 3.5, top: { ...b.at, on: b.y + 2.65 }, inside: null };
  },
  /** Solid, and steep all round. */
  block(b, _look, up) {
    b.add('stone', [0, -1, 0], [4, 3.6, 4]);
    b.add('stone', [3, -1, 0], [2, 2.3, 3]);
    if (up) b.add('stone', [4.6, -1, 0], [1.2, 1.65, 3]);
    return { r: 5, top: { ...b.at, on: b.y + 2.6 }, inside: null };
  },
  /** A long way over the ground, on legs. */
  scaffold(b, look, up) {
    const h = 2.8;
    for (const x of [-5, -1.7, 1.7, 5]) {
      for (const z of [-0.7, 0.7]) b.add(look, [x, -0.6, z], [0.22, h + 0.42, 0.22]);
    }
    for (const x of [-3.4, 0, 3.4]) b.add('timber', [x, h - 0.18, 0], [3.38, 0.18, 1.9]);
    if (up) b.ramp('timber', 4, 0.9, 6, h, 1.3);
    return { r: 6.5, top: { ...b.spot(-3.4, 0), on: b.y + h }, inside: null };
  },
  /** Steps that go up and stop. */
  stairs(b) {
    for (let i = 0; i < 6; i++) b.add('stone', [0, -0.6, 3 - i * 1.1], [2.2, 0.6 + (i + 1) * 0.42, 1.1]);
    return { r: 4, top: { ...b.spot(0, -2.5), on: b.y + 6 * 0.42 }, inside: null };
  },
} satisfies Record<string, Plan>;
export type PlanName = keyof typeof PLANS;
export const PLAN_NAMES = Object.keys(PLANS) as PlanName[];

export function build(plan: PlanName, at: P2, y: number, yaw = 0, look: Look = 'timber', up = true): Built {
  const b = new Builder(at, y, yaw);
  return { ...PLANS[plan](b, look, up), boxes: b.boxes, at, name: `the ${plan}` };
}

// Recipes: everything that can be put into the world.
import { Quaternion, Vector3 } from 'three';
import { rnd } from '../math';
import { MATTER } from './matter';
import type { Agent, Body, Entity, Item, Look, P2, P3, Temper, Walker, With } from './parts';
import { RULES } from './rules';
import { type World, yawQ } from './world';

type V3 = [number, number, number];

function body(
  w: World,
  look: Look,
  p: P3,
  half: Vector3,
  mass: number,
  o: { upright?: boolean; yaw?: number; round?: 'x' | 'y' } = {},
): Body {
  const { R, phys } = w,
    q = yawQ(o.yaw ?? 0);
  const rb = phys.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z)
      .setRotation(q)
      .setAngularDamping(0.8)
      .setCanSleep(!o.upright)
      .setCcdEnabled(mass < 60),
  );
  const col = phys.createCollider(
    shape(R, half, 0.03, o.round)
      .setMass(mass)
      .setFriction(MATTER[look].along ?? MATTER[look].grip)
      .setFrictionCombineRule(R.CoefficientCombineRule.Min) // or the side of a block would hold them up
      .setRestitution(0.1),
    rb,
  );
  if (o.upright) rb.setEnabledRotations(false, false, false, true);
  const pos = new Vector3(p.x, p.y, p.z);
  return {
    rb,
    col,
    half,
    mass,
    pos,
    q,
    vel: new Vector3(),
    pos0: pos.clone(),
    q0: q.clone(),
    out: new Vector3(),
    jolt: new Vector3(),
    sub: 0,
    round: o.round,
  };
}

/** A block, or something that rolls. */
function shape(R: World['R'], half: Vector3, e: number, round?: 'x' | 'y') {
  if (!round) return R.ColliderDesc.roundCuboid(half.x - e, half.y - e, half.z - e, e);
  if (round === 'y') return R.ColliderDesc.roundCylinder(half.y - e, half.x - e, e);
  return R.ColliderDesc.roundCylinder(half.x - e, half.y - e, e).setRotation(
    new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2),
  );
}

const item = (kind: Look): Item => ({ kind, in: null, thrown: null });

/** Everything loose. long: a log may be up to that much longer. */
const KINDS: Record<
  Exclude<Look, 'person'>,
  { half: V3; mass: number; round?: 'x' | 'y'; long?: number; parts?: () => Partial<Entity> }
> = {
  load: { half: [1.1, 0.42, 0.65], mass: 120 },
  log: { half: [0.9, 0.15, 0.17], mass: 15, long: 1.6 },
  drum: { half: [0.36, 0.5, 0.36], mass: 9, round: 'y' },
  wheel: { half: [0.18, 0.55, 0.55], mass: 13, round: 'x', parts: () => ({ axle: true }) },
  brazier: {
    half: [0.26, 0.3, 0.26],
    mass: 14,
    round: 'y',
    parts: () => ({ fire: { on: true, heat: 0, left: Infinity } }),
  },
  rope: {
    half: [0.2, 0.09, 0.2],
    mass: 2,
    parts: () => ({ rope: { a: null, b: null, long: 10, whole: 10, strain: 0, line: null } }),
  },
};

export function thing(w: World, look: keyof typeof KINDS, p: P2, more: Partial<Entity> = {}) {
  const k = KINDS[look],
    half = new Vector3(...k.half),
    longer = 1 + rnd(0, k.long ?? 0),
    yaw = rnd(0, 6.28),
    left = MATTER[look].burns;
  half.x *= longer;
  return w.add(look, look, {
    body: body(w, look, { x: p.x, y: w.land.y(p.x, p.z) + half.y + 0.1, z: p.z }, half, k.mass * longer, {
      yaw,
      round: k.round,
    }),
    item: item(look),
    ...(left && { fire: { on: false, heat: 0, left } }),
    ...k.parts?.(),
    ...more,
  }) as With<'item' | 'body'>;
}

const walker = (o: Partial<Walker>): Walker => ({
  walk: RULES.walk,
  run: RULES.run,
  lift: 0.26,
  yaw: 0,
  want: { x: 0, z: 0, hurry: 0, careful: false, jump: false, face: null },
  phase: 0,
  side: 1,
  lean: { x: 0, z: 0 },
  drift: 0,
  state: 'up',
  t: 0,
  from: new Quaternion(),
  falls: 0,
  grounded: true,
  air: 0,
  jumped: -9,
  slip: 0,
  accel: { x: 0, z: 0 },
  q: new Quaternion(),
  bob: 0,
  tip: { x: 0, z: 0 },
  gaze: null,
  gazeUntil: 0,
  load: [],
  carry: 1,
  towing: null,
  grip: { x: 0, y: 0, z: 0 },
  pull: { x: 0, y: 0, z: 0 },
  bears: 0,
  tripped: -9,
  acting: null,
  temper: { brave: rnd(0, 1), care: rnd(0, 1), haste: rnd(0, 1), obey: rnd(0.4, 1) } satisfies Temper,
  poise: 1,
  legs: {
    x: 0,
    z: 0,
    next: 0,
    still: 0,
    path: [],
    close: 1e9,
    since: 0,
    round: 0,
    wait: false,
    lost: 0,
    moan: -99,
  },
  strength: 1,
  whole: o.strength ?? 1,
  hitAt: -9,
  ...o,
});

/** size: 1 is an ordinary person. Weight, pace and strength follow from it. */
export function person(w: World, name: string, p: P2, size = 1, color?: string) {
  const half = new Vector3(0.28, 0.42, 0.23).multiplyScalar(size),
    lift = 0.26 * size;
  return w.add(name, 'person', {
    body: body(w, 'person', { x: p.x, y: w.land.y(p.x, p.z) + half.y + 0.3, z: p.z }, half, 60 * size ** 3, {
      upright: true,
    }),
    walker: walker({ lift, walk: RULES.walk * size ** 0.4, run: RULES.run * size ** 0.4, strength: size }),
    item: item('person'),
    color,
  });
}

/** Someone who goes along with somebody. */
export function mate(w: World, boss: Entity, p: P2, size: number, color: string) {
  const e = person(w, newName(), p, size, color),
    agent: Agent = {
      next: rnd(0, 0.4),
      seen: new Map(),
      task: null,
      avoid: new Map(),
      freeze: 0,
      lost: 0,
      sight: 16,
      boss,
      order: null,
    };
  e.agent = agent;
  e.walker!.poise = rnd(0.7, 1.4);
  w.changed();
  return e;
}

const pick = <T>(list: readonly T[]) => list[Math.floor(rnd(0, list.length))];
const newName = () =>
  pick(['B', 'D', 'G', 'K', 'M', 'N', 'P', 'T', 'W', 'Z', 'Br', 'Sn']) +
  pick(['o', 'u', 'a', 'i', 'e', 'oo']) +
  pick(['', 'b', 'g', 'mp', 'nk', 'rt', 'bo', 'lo', 'mmy', 'zz']);

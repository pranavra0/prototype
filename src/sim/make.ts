// Recipes: everything that can be put into the world.
import { Vector3, Quaternion } from 'three';
import { rnd, smooth } from '../math';
import type { Agent, Body, Entity, Fluid, Gear, Item, Look, P2, P3, Rope, Sense, Temper, Walker, With } from './parts';
import { MATTER } from './matter';
import { type V3, type Vehicle, type VehicleKind, GEAR, RULES, VEHICLES, VESSEL } from './rules';
import { footing, type World, yawQ } from './world';

export function body(
  w: World,
  p: P3,
  half: Vector3,
  mass: number,
  o: { upright?: boolean; yaw?: number; friction?: number; round?: 'x' | 'y' } = {}, // round: about which axis
): Body {
  const { R, phys } = w,
    q = yawQ(o.yaw ?? 0);
  const rb = phys.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z)
      .setRotation(q)
      .setAngularDamping(0.8)
      .setCanSleep(false)
      .setCcdEnabled(mass < 60),
  );
  const e = 0.03,
    col = phys.createCollider(
      shape(R, half, e, o.round)
        .setMass(mass)
        .setFriction(o.friction ?? 0.7)
        .setRestitution(0.1),
      rb,
    );
  if (o.upright) {
    rb.setEnabledRotations(false, false, false, true);
    col.setFrictionCombineRule(R.CoefficientCombineRule.Min); // or the side of a block would hold them up
  }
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

/** What it is put on. */
const under = (w: World, p: P2) => p.on ?? w.land.y(p.x, p.z);

export const item = (kind: Look): Item => ({ kind, in: null, slot: 0, thrown: null, last: null, owner: null });

type Thing = With<'item' | 'body'>;

/** Everything loose that comes in one size. */
const KINDS = {
  crate: { half: [0.34, 0.34, 0.34], mass: 16 },
  food: { half: [0.17, 0.12, 0.17], mass: 3 },
  wheel: { half: [0.21, 0.6, 0.6], mass: 30, round: 'x' },
  tarp: { half: [1.1, 0.04, 1.1], mass: 5 },
  bucket: { half: [0.3, 0.27, 0.3], mass: 4 },
  drum: { half: [0.36, 0.5, 0.36], mass: 16, round: 'y' },
  bottle: { half: [0.42, 0.15, 0.15], mass: 14, round: 'x' },
  rope: { half: [0.2, 0.09, 0.2], mass: 2 },
  cord: { half: [0.2, 0.09, 0.2], mass: 2 },
  wire: { half: [0.2, 0.09, 0.2], mass: 2 },
  winch: { half: [0.24, 0.18, 0.22], mass: 14 },
  lifter: { half: [0.36, 0.12, 0.36], mass: 30 },
  fan: { half: [0.45, 0.45, 0.22], mass: 24 },
  pad: { half: [0.6, 0.1, 0.6], mass: 28 },
  horn: { half: [0.2, 0.22, 0.26], mass: 8 },
  burner: { half: [0.26, 0.16, 0.26], mass: 16 },
  battery: { half: [0.3, 0.2, 0.2], mass: 20 },
  switch: { half: [0.24, 0.07, 0.24], mass: 5 },
} satisfies Partial<Record<Look, { half: V3; mass: number; round?: 'x' | 'y' }>>;
export type Kind = keyof typeof KINDS;

export const machine = (does: Partial<Gear>): Gear => ({ on: false, runs: false, cell: GEAR.cell, ...does });
const line = (long: number, more: Partial<Rope> = {}): Rope => ({
  a: null,
  b: null,
  long,
  whole: long,
  strain: 0,
  line: null,
  ...more,
});

/** What there is to it besides being a thing. */
const PARTS: Partial<Record<Kind, () => Partial<Entity>>> = {
  tarp: () => ({ sail: 4.8 }),
  bottle: () => ({ gas: VESSEL.gas }),
  rope: () => ({ rope: line(RULES.ropeLong) }),
  cord: () => ({ rope: line(4, { give: 420 }) }),
  wire: () => ({ rope: line(12, { wire: true }) }),
  winch: () => ({ gear: machine({ reels: 0.7 }), rope: line(GEAR.cable) }),
  lifter: () => ({ gear: machine({ lifts: 300 }) }),
  fan: () => ({ gear: machine({ blows: 15 }) }),
  pad: () => ({ gear: machine({ kicks: 13, ready: 0 }) }),
  horn: () => ({ gear: machine({ loud: 30 }) }),
  burner: () => ({ gear: machine({ heats: 1.5 }) }),
  battery: () => ({ source: { live: true, charge: GEAR.charge } }),
};

export function thing(w: World, kind: Kind, p: P2, y?: number, yaw = rnd(0, 6.28), more: Partial<Entity> = {}) {
  const k: { half: V3; mass: number; round?: 'x' | 'y' } = KINDS[kind],
    half = new Vector3(...k.half);
  return w.add(kind, kind, {
    body: body(w, { x: p.x, y: (y ?? under(w, p)) + half.y + 0.05, z: p.z }, half, k.mass, { yaw, round: k.round }),
    item: item(kind),
    ...PARTS[kind]?.(),
    ...more,
  }) as Thing;
}

/** A loose piece of any size, of whatever it is made of. */
export function chunk(w: World, look: Look, p: P3, half: Vector3, q: Quaternion, mass?: number) {
  const { heft } = MATTER[look],
    b = body(w, p, half, mass ?? 8 * half.x * half.y * half.z * (heft ?? 200));
  b.q.copy(q);
  b.q0.copy(q);
  b.rb.setRotation(q, true);
  const name = look === 'timber' ? (half.x > 0.9 ? 'beam' : 'log') : look === 'stone' ? 'slab' : look;
  return w.add(name, look, { body: b, item: item(look) }) as Thing;
}

const lying = (look: Look, half: V3) => (w: World, p: P2, y?: number, yaw?: number) =>
  chunk(
    w,
    look,
    { x: p.x, y: (y ?? under(w, p)) + half[1] + 0.05, z: p.z },
    new Vector3(...half),
    yawQ(yaw ?? rnd(0, 6.28)),
  );
export const timber = lying('timber', [0.45, 0.13, 0.13]),
  /** Long and heavy. Good for getting across things. */
  beam = lying('timber', [2.3, 0.15, 0.2]),
  slab = lying('stone', [1.5, 0.12, 0.85]),
  girder = lying('iron', [1.6, 0.09, 0.14]);

const holding = (what: Fluid, amount: number, capacity: number, dry: number) => ({
  liquid: { what, amount: Math.min(amount, capacity), capacity, dry },
});

export function bucket(w: World, p: P2, what: Fluid = 'water', litres = 7) {
  const e = thing(w, 'bucket', p, undefined, 0, { pail: { rim: 0.3, height: 0.54 }, ...holding(what, litres, 9, 4) });
  e.home = { x: p.x, z: p.z };
  return e;
}
/** Shut, so it can roll and float with all that is in it. */
export const drum = (w: World, p: P2, what: Fluid = 'water', litres = 26, y?: number) =>
  thing(w, 'drum', p, y, 0, holding(what, litres, 26, 16));

export const toggle = (w: World, p: P2, sense: Sense, y?: number) =>
  thing(w, 'switch', p, y, 0, { name: `${sense} switch`, source: { live: false, charge: GEAR.charge, sense } });

/** Something heavy that goes up when it runs, with whatever is on it: a lift, or a gate. */
export function hoist(w: World, p: P3, half: V3, rises: number, yaw = 0) {
  const b = body(w, p, new Vector3(...half), 2000, { yaw });
  b.rb.setBodyType(w.R.RigidBodyType.KinematicVelocityBased, true);
  return w.add(half[1] > half[0] || half[1] > half[2] ? 'gate' : 'lift', 'hoist', {
    body: b,
    gear: machine({ rises, low: p.y }),
  });
}

/** Two things joined by a wire, a rope or a cord from the start. */
export function strung(w: World, kind: 'rope' | 'cord' | 'wire', a: Entity, b: Entity) {
  const e = thing(w, kind, a.body!.pos),
    far = a.body!.pos.distanceTo(b.body!.pos) + 0.6;
  Object.assign(e.rope!, {
    a: { id: a.id, p: { x: 0, y: a.body!.half.y, z: 0 } },
    b: { id: b.id, p: { x: 0, y: b.body!.half.y, z: 0 } },
    long: far,
    whole: Math.max(far, e.rope!.whole),
  });
  e.body.rb.setEnabled(false);
  return e;
}

export function cart(w: World, p: P2, yaw = 0) {
  const half = new Vector3(0.5, 0.19, 0.95),
    hitches = [
      { x: 0, y: 0, z: 1.05 },
      { x: 0, y: 0, z: -1.05 },
    ],
    slots: [number, number, number][] = [
      [0, 0, 0.46],
      [0, 0, -0.46],
    ];
  return w.add('cart', 'cart', {
    body: body(w, { x: p.x, y: under(w, p) + 0.3, z: p.z }, half, 34, { yaw, friction: 0.02 }),
    cart: { hitches, spin: 0 },
    bed: { slots, items: [null, null], hold: 2.2 },
  });
}

/** Mostly a good deal of something or hardly any of it, so that it shows. */
const some = () => smooth(0.15, 0.85, rnd(0, 1));
export const temper = (): Temper => ({
  brave: some(),
  nosy: some(),
  tidy: some(),
  kind: some(),
  care: some(),
  haste: some(),
  greed: some(),
  obey: some(),
});

export const walker = (o: Partial<Walker> = {}): Walker => ({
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
  temper: temper(),
  mood: new Map(),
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
  out: 0,
  hitAt: -9,
  might: 1,
  ...o,
});

/** size: 1 is an ordinary person. Weight, pace and strength follow from it. */
export function person(w: World, name: string, p: P2, size = 1) {
  const half = new Vector3(0.28, 0.42, 0.23).multiplyScalar(size),
    lift = 0.26 * size;
  return w.add(name, 'person', {
    body: body(w, { x: p.x, y: under(w, p) + half.y + 0.3, z: p.z }, half, 60 * size ** 3, {
      upright: true,
      friction: 0,
    }),
    walker: walker({ lift, walk: RULES.walk * size ** 0.4, run: RULES.run * size ** 0.4, strength: size }),
    item: item('person'),
  });
}

export const agent = (home: P2, more: Partial<Agent> = {}): Agent => ({
  next: rnd(0, 0.4),
  seen: new Map(),
  task: null,
  options: [],
  avoid: new Map(),
  freeze: 0,
  scared: 0,
  lost: 0,
  after: new Map(),
  even: 0,
  home: { x: home.x, z: home.z, on: home.on },
  dir: { x: 0, z: 1 },
  sight: 12,
  bond: new Map(),
  boss: null,
  order: null,
  heard: null,
  ...more,
});

export const pick = <T>(list: readonly T[]) => list[Math.floor(rnd(0, list.length))];

const newName = () =>
  pick(['B', 'D', 'G', 'K', 'M', 'N', 'P', 'T', 'W', 'Z', 'Br', 'Sn']) +
  pick(['o', 'u', 'a', 'i', 'e', 'oo']) +
  pick(['', 'b', 'g', 'mp', 'nk', 'rt', 'bo', 'lo', 'mmy', 'zz']);

/** What each is like, and the colour that whoever has most of it wears. */
export const TRAITS: Record<keyof Temper, { much: string; little: string; color: string }> = {
  brave: { much: 'brave', little: 'timid', color: '#dd2a20' },
  nosy: { much: 'curious', little: '', color: '#8a5fb0' },
  tidy: { much: 'tidy', little: 'messy', color: '#2f9c95' },
  kind: { much: 'kind', little: 'cold', color: '#e08bb4' },
  care: { much: 'careful', little: 'clumsy', color: '#3d5a80' },
  haste: { much: 'rash', little: 'calm', color: '#e07b2c' },
  greed: { much: 'greedy', little: '', color: '#e3bd37' },
  obey: { much: 'obedient', little: 'stubborn', color: '#eee6da' },
};
const TRAIT = Object.keys(TRAITS) as (keyof Temper)[];
/** The two or three things about someone that anybody would notice first. */
export const nature = (t: Temper) =>
  TRAIT.map(k => ({ word: t[k] > 0.5 ? TRAITS[k].much : TRAITS[k].little, by: Math.abs(t[k] - 0.5) }))
    .filter(o => o.word && o.by > 0.3)
    .sort((a, b) => b.by - a.by)
    .slice(0, 3)
    .map(o => o.word);

/** Someone nobody wrote. Their body and their temper are all there is to them. side: whose they are. */
export function stranger(
  w: World,
  p: P2,
  side = '',
  like: Partial<Temper> = {},
  size = pick([0.62, 0.85, 1, 1, 1.35]),
) {
  const e = person(w, newName(), p, size),
    s = e.walker!,
    t = Object.assign(s.temper, like);
  s.poise = rnd(0.6, 1.5);
  s.yaw = rnd(0, 6.28);
  e.color = TRAITS[TRAIT.reduce((a, b) => (t[b] > t[a] ? b : a))].color;
  e.side = side;
  e.agent = agent(footing(w, e));
  w.changed();
  return e;
}

/** On the lookout for anyone from another side. */
export function hostile<T extends Entity>(w: World, e: T): T {
  e.mind = { state: 'idle', until: 0, goal: null, foe: null, alarm: 0, seenAt: -99, last: { x: 0, z: 0 }, heard: -99 };
  e.side = 'theirs';
  w.changed();
  return e;
}

/** A machine that walks. Heavy, hard to burn, and it does not like water. */
export function guard(w: World, p: P2) {
  const half = new Vector3(0.38, 0.62, 0.32),
    s = walker({ walk: 1.7, run: 4.5, yaw: rnd(0, 6.28), poise: 1.4 });
  Object.assign(s.temper, { tidy: 0, kind: 0, greed: 0, brave: 1 });
  const e = w.add(`Guard ${newName()}`, 'guard', {
    body: body(w, { x: p.x, y: under(w, p) + half.y + s.lift, z: p.z }, half, 110, { upright: true, friction: 0 }),
    walker: s,
    item: item('guard'),
  });
  e.agent = agent(footing(w, e));
  return hostile(w, e);
}

export function vehicle(w: World, kind: VehicleKind, p: P2, yaw = 0) {
  const V: Vehicle = VEHICLES[kind],
    [x, y, z] = V.half,
    extra = (V.cab ? 60 : 0) + (V.sides ? 10 : 0),
    b = body(
      w,
      { x: p.x, y: under(w, p) + (V.wheels ? V.wheels.radius + V.wheels.travel : 0.6), z: p.z },
      new Vector3(x, y, z),
      V.mass - extra,
      {
        yaw,
        friction: RULES.belly[0],
      },
    ),
    part = (half: V3, at: V3, mass: number) =>
      w.R.ColliderDesc.cuboid(...half)
        .setTranslation(...at)
        .setMass(mass);
  let back = z;
  if (V.cab) {
    w.phys.createCollider(part(V.cab.half, V.cab.at, 60).setFriction(0.5), b.rb);
    back = (V.cab.at[2] - V.cab.half[2] + z) / 2;
  }
  if (V.sides)
    for (const s of [-1, 1])
      w.phys.createCollider(part([0.05, 0.2, back], [s * (x - 0.05), y + 0.2, back - z], 5), b.rb);
  b.mass = V.mass;
  const slots = [...V.slots, ...V.seats];
  return w.add(kind, kind, {
    body: b,
    bed: { slots, items: slots.map(() => null), hold: V.hold },
    ...holding('fuel', V.tank, V.tank, V.mass),
    van: {
      seats: V.seats.length,
      charge: 1,
      near: true,
      bursting: false,
      throttle: 0,
      input: { go: 0, turn: 0, up: false },
      wheels: V.wheels?.at.map(() => ({ spin: 0, angle: 0, steer: 0, drop: V.wheels!.travel, slip: 0, weight: 0 })),
    },
  });
}

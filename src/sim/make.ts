// Recipes: everything that can be put into the world.
import { Vector3, Quaternion } from 'three';
import { rnd } from '../math';
import type {
  P2,
  Body,
  Item,
  ItemKind,
  Temper,
  Walker,
  MonsterState,
  Mind,
  Agent,
  Entity,
  Remains,
  With,
} from './parts';
import { type V3, type Vehicle, type VehicleKind, GEAR, MAKER, RULES, VEHICLES } from './rules';
import { type World, yawQ } from './world';

export function body(
  w: World,
  p: { x: number; y: number; z: number },
  half: Vector3,
  mass: number,
  o: { upright?: boolean; yaw?: number; friction?: number; round?: 'x' | 'y' } = {}, // round: about which axis
): Body {
  const { R, phys } = w,
    q = yawQ(o.yaw ?? 0);
  const rb = phys.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(p.x - w.base.x, p.y, p.z - w.base.z)
      .setRotation(q)
      .setAngularDamping(0.8)
      .setCanSleep(false)
      .setCcdEnabled(mass < 30),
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

export const item = (kind: ItemKind): Item => ({ kind, in: null, slot: 0, thrown: null, last: null, owner: null });

export const KINDS: Record<
  Exclude<ItemKind, 'living'>,
  { half: [number, number, number]; mass: number; round?: 'x' | 'y' }
> = {
  wood: { half: [0.45, 0.13, 0.13], mass: 8 },
  fuel: { half: [0.2, 0.26, 0.13], mass: 12 },
  food: { half: [0.17, 0.12, 0.17], mass: 3 },
  crate: { half: [0.34, 0.34, 0.34], mass: 16 },
  bucket: { half: [0.3, 0.27, 0.3], mass: 4 },
  mop: { half: [0.2, 0.62, 0.1], mass: 1.6 },
  rope: { half: [0.2, 0.09, 0.2], mass: 2 },
  beam: { half: [2.3, 0.15, 0.2], mass: 85 },
  slab: { half: [1.5, 0.12, 0.85], mass: 150 },
  tank: { half: [0.8, 0.42, 0.42], mass: 110 },
  drum: { half: [0.3, 0.45, 0.3], mass: 18, round: 'y' },
  tarp: { half: [1.1, 0.04, 1.1], mass: 5 },
  lifter: { half: [0.36, 0.12, 0.36], mass: 30 },
  lamp: { half: [0.14, 0.2, 0.14], mass: 2 },
  siren: { half: [0.2, 0.2, 0.26], mass: 6 },
  winch: { half: [0.24, 0.18, 0.22], mass: 14 },
  wheel: { half: [0.21, 0.6, 0.6], mass: 30, round: 'x' },
  carcass: { half: [0.85, 0.6, 0.95], mass: 260 },
  hull: { half: [0.38, 0.3, 0.75], mass: 34 },
};

/** What there is to it besides being a thing. */
function parts(kind: ItemKind): Partial<Entity> {
  if (kind === 'lifter' || kind === 'lamp' || kind === 'siren') return { gear: { on: false, ...GEAR[kind] } };
  if (kind === 'winch')
    return { gear: { on: false, ...GEAR.winch }, rope: { a: null, b: null, long: GEAR.cable, strain: 0, line: null } };
  if (kind === 'drum')
    return { pail: { rim: 0.28, height: 0.9 }, liquid: { amount: 0, capacity: 45, dry: 18 }, store: GEAR.store };
  if (kind === 'tarp') return { sail: 4.8 };
  return kind === 'wheel' ? { tyre: true } : {};
}

export function thing(w: World, kind: Exclude<ItemKind, 'living'>, p: P2, y?: number, yaw?: number) {
  const k = KINDS[kind],
    half = new Vector3(...k.half);
  return w.add(kind, kind, {
    kilos: kind === 'fuel' || kind === 'tank' ? k.mass : undefined,
    body: body(w, { x: p.x, y: (y ?? under(w, p)) + half.y + 0.12, z: p.z }, half, k.mass, {
      yaw: yaw ?? w.land.hash(p.x * 9, p.z * 9, 5) * 3,
      round: k.round,
    }),
    item: item(kind),
    ...parts(kind),
  }) as With<'item' | 'body'>;
}

/** What is left of somebody. was: who. */
export function remains(w: World, look: Remains, p: P2, y: number, was: number) {
  const e = thing(w, look, p, y) as Entity;
  e.was = was;
  e.touched = true;
  return e;
}

export const wood = (w: World, p: P2, y?: number) => thing(w, 'wood', p, y),
  fuel = (w: World, p: P2, y?: number) => thing(w, 'fuel', p, y);

export const food = (w: World, p: P2, y?: number) => thing(w, 'food', p, y),
  crate = (w: World, p: P2, y?: number) => thing(w, 'crate', p, y);

/** Long and heavy. Good for getting across things. */
export const beam = (w: World, p: P2, y?: number) => thing(w, 'beam', p, y),
  slab = (w: World, p: P2, y?: number) => thing(w, 'slab', p, y);

export function rope(w: World, p: P2, y?: number) {
  const e = thing(w, 'rope', p, y) as With<'item' | 'body' | 'rope'>;
  e.rope = { a: null, b: null, long: RULES.ropeLong, strain: 0, line: null };
  w.changed();
  return e;
}

export function bucket(w: World, p: P2, litres = 7) {
  const e = thing(w, 'bucket', p) as Entity;
  e.pail = { rim: 0.3, height: 0.54 };
  e.liquid = { amount: litres, capacity: 9, dry: 4 };
  e.home = { x: p.x, z: p.z };
  e.body!.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  return e;
}

export function mop(w: World, p: P2) {
  const e = thing(w, 'mop', p) as Entity;
  e.tool = { rate: 0.9, radius: 0.55 };
  e.liquid = { amount: 0, capacity: 2.6, dry: 1.6 };
  e.home = { x: p.x, z: p.z };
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

export const zone = (w: World, name: string, p: P2, wanted: boolean) =>
  w.add(name, 'zone', {
    at: new Vector3(p.x, under(w, p), p.z),
    zone: { half: 2.3, wanted, have: 0, total: 0, settled: 0 },
  });

export const temper = (): Temper => ({
  work: rnd(0.6, 1.1),
  tidy: rnd(0.2, 1.1),
  care: rnd(0.1, 0.9),
  haste: rnd(0.1, 0.9),
  obey: rnd(0.2, 1),
  grab: 0,
  shy: 0,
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
  legs: {
    x: 0,
    z: 0,
    next: 0,
    still: 0,
    path: [],
    pathAt: 0,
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
  hurtBy: null,
  hurtAt: -999,
  might: 1,
  chill: 1,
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
    item: item('living'),
  });
}

export interface Character {
  name: string;
  color: string;
  temper: Partial<Temper>;
  pace: number;
}

/** The five from the first room, wherever they happen to be. */
export const PEOPLE: Character[] = [
  { name: 'Rust', color: '#dd2a20', temper: { work: 1, tidy: 0.45, care: 0.1, haste: 0.8 }, pace: 1.02 },
  { name: 'Teal', color: '#2f9c95', temper: { work: 0.85, tidy: 1.15, care: 0.85, haste: 0.1 }, pace: 0.95 },
  { name: 'Plum', color: '#8a5fb0', temper: { work: 1, tidy: 0.55, care: 0.45, haste: 0.4 }, pace: 1 },
  { name: 'Moss', color: '#6f9a3c', temper: { work: 0.75, tidy: 0.95, care: 0.6, haste: 0.25 }, pace: 0.9 },
  { name: 'Chalk', color: '#eee6da', temper: { work: 0.95, tidy: 0.35, care: 0.25, haste: 0.6 }, pace: 1.05 },
];

export function villager(w: World, who: Character, p: P2, home: P2 = p) {
  const e = person(w, who.name, p),
    s = e.walker!;
  e.color = who.color;
  s.temper = { ...temper(), ...who.temper };
  s.walk *= who.pace;
  s.run *= who.pace;
  e.agent = agent(home);
  return e;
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
  trek: null,
  after: new Map(),
  even: 0,
  home: { x: home.x, z: home.z, on: home.on },
  side: '',
  knows: [],
  dir: { x: 0, z: 1 },
  sight: 12,
  bond: new Map(),
  boss: null,
  order: null,
  want: null,
  trip: null,
  shut: new Map(),
  tell: -9,
  likes: null,
  fears: null,
  ...more,
});

export const pick = <T>(list: readonly T[]) => list[Math.floor(rnd(0, list.length))];

const COATS = ['#dd2a20', '#2f9c95', '#8a5fb0', '#d08a48', '#e3bd37', '#eee6da', '#c86f98', '#3d5a80'];

const newName = () =>
  pick(['B', 'D', 'G', 'K', 'M', 'N', 'P', 'T', 'W', 'Z', 'Br', 'Sn']) +
  pick(['o', 'u', 'a', 'i', 'e', 'oo']) +
  pick(['', 'b', 'g', 'mp', 'nk', 'rt', 'bo', 'lo', 'mmy', 'zz']);

/** Someone nobody wrote. Their body and their temper are all there is to them. */
export function stranger(w: World, p: P2, home: P2 = p, size = rnd(0, 1) < 0.3 ? rnd(0.5, 0.7) : rnd(0.8, 1.35)) {
  const e = person(w, newName(), p, size);
  e.color = pick(COATS);
  e.walker!.temper.shy = rnd(-0.4, 0.6);
  e.agent = agent(home, {
    likes: pick(['wood', 'food', 'crate', 'fuel', 'bucket', null]),
    fears: pick(['fire', 'dark', 'noise', null, null, null]),
  });
  return e;
}

/** The van, or anything else that floats: they differ only in their numbers. */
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
    van: {
      seats: V.seats.length,
      fuel: 0.35,
      charge: 1,
      near: true,
      bursting: false,
      throttle: 0,
      input: { go: 0, turn: 0, up: false },
      wheels: V.wheels?.at.map(() => ({ spin: 0, angle: 0, steer: 0, drop: V.wheels!.travel, slip: 0, weight: 0 })),
    },
  });
}

export const van = (w: World, p: P2, yaw = 0) => vehicle(w, 'van', p, yaw),
  bike = (w: World, p: P2, yaw = 0) => vehicle(w, 'bike', p, yaw),
  hauler = (w: World, p: P2, yaw = 0) => vehicle(w, 'hauler', p, yaw);

export const mind = (kind: Mind['kind'], state: MonsterState = 'idle'): Mind => ({
  kind,
  state,
  until: 0,
  goal: null,
  foe: null,
  alarm: 0,
  seenAt: -99,
  last: { x: 0, z: 0 },
  next: 0,
  dir: { x: 0, z: 1 },
  visitor: false,
  kept: 0,
  heard: -99,
  self: null,
});

const beast = (
  w: World,
  name: Mind['kind'],
  p: P2,
  half: [number, number, number],
  mass: number,
  legs: Parameters<typeof walker>[0],
  self: Agent,
) => {
  const h = new Vector3(...half),
    s = walker({ chill: 0, ...legs });
  s.yaw = rnd(0, 6.28);
  Object.assign(s.temper, { work: 0, tidy: 0 }); // they help when told to
  return w.add(name, name, {
    body: body(w, { x: p.x, y: under(w, p) + h.y + s.lift, z: p.z }, h, mass, { upright: true, friction: 0 }),
    walker: s,
    item: item('living'),
    mind: mind(name),
    agent: self,
  });
};

export const guard = (w: World, p: P2, home: P2 = p) =>
  beast(w, 'guard', p, [0.38, 0.62, 0.32], 110, { walk: 1.7, run: 4.5 }, agent(home, { likes: 'fuel' }));

export const brute = (w: World, p: P2, home: P2 = p) =>
  beast(
    w,
    'brute',
    p,
    [0.85, 0.85, 0.7],
    420,
    { walk: 1.5, run: 8.6, lift: 0.5, strength: 2.2 },
    agent(home, { likes: 'food' }),
  );

/** Small and quick, with an eye for other people's things. Otherwise like anyone else. */
export function goblin(w: World, p: P2, home: P2 = p) {
  const half = new Vector3(0.2, 0.22, 0.18),
    s = walker({ walk: 2.4, run: 5.4, lift: 0.16, strength: 0.3, chill: 0, yaw: rnd(0, 6.28) });
  Object.assign(s.temper, { grab: rnd(0.8, 1.2), shy: rnd(0.5, 1), care: rnd(0.1, 0.45), obey: rnd(0.1, 0.8) });
  return w.add(newName(), 'goblin', {
    body: body(w, { x: p.x, y: under(w, p) + half.y + s.lift, z: p.z }, half, 28, {
      upright: true,
      friction: 0,
    }),
    walker: s,
    item: item('living'),
    agent: agent(home, { sight: 32, likes: 'food', fears: 'fire' }),
  });
}

/** Fresh out of the machine: a goblin that has nothing of its own, and cannot stand the cold. */
export function little(w: World, p: P2) {
  const e = goblin(w, p),
    s = e.walker!;
  e.color = '#c9c6a6';
  s.chill = MAKER.chill;
  Object.assign(s.temper, { grab: 0, shy: rnd(0, 0.3), obey: rnd(0.7, 1) });
  e.agent!.fears = null;
  return e;
}

/** Makes little ones, if it is given fuel. */
export const maker = (w: World, p: P2, yaw = 0) => {
  const half = new Vector3(...MAKER.half);
  const b = body(w, { x: p.x, y: under(w, p) + half.y - 0.1, z: p.z }, half, MAKER.mass, { yaw });
  b.rb.setBodyType(w.R.RigidBodyType.Fixed, true); // sunk into the ground long ago
  return w.add('machine', 'maker', {
    body: b,
    maker: { holds: MAKER.holds, due: 0, next: 0 },
  });
};

export function mimic(w: World, p: P2) {
  const e = thing(w, 'crate', p) as Entity;
  e.mind = mind('mimic', 'crate');
  return e;
}

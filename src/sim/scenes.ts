// Scenes. By chance: one thing in the way, one thing to do about it, and three kinds of things to do it with, each drawn without a
// thought for the others. Nobody has made sure that it can be done.
import type RAPIER from '@dimforge/rapier3d-compat';
import { rnd, seedRng } from '../math';
import type { Built } from './build';
import * as goals from './goals';
import type { Goal } from './goals';
import { remember } from './grudges';
import { copying } from './jobs';
import { Land } from './land';
import {
  bucket,
  drum,
  guard,
  hoist,
  hostile,
  person,
  pick,
  slab,
  stranger,
  strung,
  thing,
  timber,
  toggle,
  vehicle,
} from './make';
import type { Entity, P2, Sense } from './parts';
import { draw, type Draw, field, type Place, PUZZLES } from './places';
import { Pools } from './pools';
import { RULES } from './rules';
import { sit } from './hands';
import { shocks } from './showing';
import { ALL, friend } from './spawn';
import { World } from './world';

/** A world with a place in it, and you. */
function open(phys: RAPIER.World, R: typeof RAPIER, seed: number, stage: Draw, half: number) {
  seedRng(seed * 7919 + 13);
  const w = new World(phys, R),
    at = draw(stage, half);
  w.land = new Land(phys, R, at.lay);
  w.pools = new Pools(w);
  remember(w);
  copying(w);
  shocks(w);
  w.me = person(w, 'You', at.start);
  w.me.walker!.carry = RULES.maxLoad;
  w.me.side = 'ours';
  return [w, at] as const;
}
const maybe = (k: number) => rnd(0, 1) < k;
/** What it is all about: easy to tell, and there is nothing in it that anyone would open it for. */
function prize(e: Entity) {
  e.color = '#ffd23f';
  e.stuff!.holds = false;
}

// ---------- by chance ----------

/** Shuts a gap with a gate that goes up for a while when something is put on. */
function shut(w: World, b: Built, sense: Sense, plate: P2, out: P2) {
  const { p, w: wide, h, yaw } = b.gate!,
    y = w.land.y(p.x, p.z),
    gate = hoist(w, { x: p.x, y: y + h / 2 - 0.02, z: p.z }, [wide / 2, h / 2, 0.12], h * 0.95, yaw),
    s = toggle(w, plate, sense),
    power = thing(w, 'battery', out);
  strung(w, 'wire', s, gate);
  strung(w, 'wire', power, s);
}

/** What there is to bring about at the hard place. Each puts there whatever it is about, and leaves the rest alone. */
const AIMS: Record<string, (w: World, at: Place) => Goal | null> = {
  go: (_w, { goal: p }) => goals.getTo(p, p.say),
  fetch: (w, at) => {
    const e = ALL[pick(['crate', 'battery', 'barrel of water', 'wheel', 'horn'])](w, at.goal) as Entity;
    prize(e);
    return goals.bring(e, at.start, `that ${e.name}`, 'where you began');
  },
  deliver: (w, at) => {
    const e = ALL[pick(['crate', 'battery', 'barrel of water', 'wheel', 'cart'])](w, beside(at, -5)) as Entity;
    prize(e);
    return goals.bring(e, at.goal, `that ${e.name}`, at.goal.say);
  },
  /** Somebody who does as they please, and is easy to read. */
  coax: (w, at) => {
    const [how, e] = character(w, beside(at, -5));
    return goals.bring(e, at.goal, `${e.name}, who is ${how},`, at.goal.say);
  },
  rescue: (w, at) => {
    const [how, e] = character(w, at.goal);
    return goals.bring(e, at.start, `${e.name}, who is ${how},`, 'where you began');
  },
  defeat: (w, at) => goals.defeat([maybe(0.5) ? guard(w, at.goal) : hostile(w, stranger(w, at.goal, 'theirs'))]),
  wreck: (_w, at) => {
    const b = at.built.find(b => b.top && !b.gate);
    return b
      ? goals.wreck(
          b.boxes.map(b => b.id),
          b.at,
          b.name,
        )
      : null;
  },
};

/** One thing about them that is stronger than all the rest. */
const CHARACTERS: [string, Parameters<typeof stranger>[3]][] = [
  ['tidy', { tidy: 1, nosy: 0.1, greed: 0.1 }],
  ['curious', { nosy: 1, tidy: 0.1, greed: 0.1 }],
  ['greedy', { greed: 1, tidy: 0.1, nosy: 0.1 }],
  ['timid', { brave: 0, haste: 0.8 }],
  ['kind', { kind: 1, brave: 0.7 }],
];
function character(w: World, p: P2): [string, Entity] {
  const [how, like] = pick(CHARACTERS);
  return [how, stranger(w, p, '', like, 1)];
}

/** What you are given: three of these, whatever the trouble is. None was picked for any of it, and each is good for several things. */
const KIT: [string, number][] = [
  ['crate', 3],
  ['beam', 2],
  ['slab', 1],
  ['timber', 3],
  ['empty barrel', 3],
  ['barrel of fuel', 2],
  ['barrel of glue', 1],
  ['barrel of water', 2],
  ['rope', 2],
  ['cord', 2],
  ['winch', 1],
  ['tarp', 1],
  ['pad', 1],
  ['lifter', 2],
  ['fan', 1],
  ['bottle', 2],
  ['burner', 1],
  ['horn', 1],
  ['food', 2],
  ['cart', 1],
];
/** On the near side, x metres along from where you begin, and a little ahead. */
const beside = ({ start }: Place, x: number, z = 1.5): P2 => ({ x: start.x + x, z: start.z + z });

function chance(phys: RAPIER.World, R: typeof RAPIER, seed: number) {
  const [w, at] = open(phys, R, seed, half => PUZZLES[pick(Object.keys(PUZZLES))](half), 12);
  const shuttable = at.built.find(b => b.gate);
  if (shuttable)
    shut(w, shuttable, pick(['hand', 'weight', 'noise', 'heat', 'wet']), beside(at, 5, 3), beside(at, 7, 3));
  let goal: Goal | null = null;
  while (!goal) goal = AIMS[pick(Object.keys(AIMS))](w, at);
  w.goals = [goal];
  const left = [...KIT];
  for (const x of [-2.4, 0, 2.4]) {
    const [[what, n]] = left.splice(Math.floor(rnd(0, left.length)), 1);
    for (let i = 0; i < n; i++) ALL[what](w, beside(at, x, 2.6 + i * 0.9));
  }
  for (let i = maybe(0.6) ? 2 : 1; i > 0; i--) friend(w, beside(at, i * 3 - 4.5, -1), { obey: 0.8 });
  if (maybe(0.4)) character(w, beside(at, 8, 0));
  if (maybe(0.25))
    pick([() => (w.sky.rain = true), () => (w.sky.ice = true), () => (w.sky.gale = { x: 0, z: pick([-8, 8]) })])();
  return w;
}

// ---------- by hand ----------

type Scene = { name: string; about: string; begin(phys: RAPIER.World, R: typeof RAPIER, seed: number): World };

const made =
  (stage: Draw, half: number, fill: (w: World, at: Place) => Goal | null) =>
  (phys: RAPIER.World, R: typeof RAPIER, seed: number) => {
    const [w, at] = open(phys, R, seed, stage, half),
      goal = fill(w, at);
    if (goal) w.goals = [goal];
    return w;
  };

export const SCENES: Record<string, Scene> = {
  random: { name: 'By chance', about: 'One thing in the way, and three to do something about it with', begin: chance },
  spill: {
    name: 'Clean floors',
    about: 'Tidy people keep watch over a battery, and there is a good deal here that would run out',
    begin: made(field(['hut', { x: 0, z: 8 }, 'stone']), 18, (w, at) => {
      const battery = thing(w, 'battery', { x: 0, z: 7 });
      prize(battery);
      for (const x of [-2.4, 0, 2.4])
        hostile(
          w,
          stranger(w, { x, z: 12.5 - Math.abs(x) * 0.3 }, 'theirs', {
            tidy: 1,
            obey: 0.4,
            brave: 0.6,
            care: 0.1,
            haste: 0.8,
          }),
        );
      drum(w, { x: -6, z: 2 });
      drum(w, { x: 6, z: 3 });
      drum(w, { x: -3, z: at.start.z + 3 }, 'fuel');
      bucket(w, { x: 2, z: at.start.z + 2 });
      thing(w, 'cord', { x: 3, z: at.start.z + 3 });
      thing(w, 'bottle', { x: 4, z: at.start.z + 2 });
      friend(w, { x: 1, z: at.start.z });
      return goals.bring(battery, at.start, 'that battery', 'where you began');
    }),
  },
  powder: {
    name: 'Powder tower',
    about: 'Bring down a tower that stands in the wind',
    begin: made(field(['tower', { x: 4, z: 9 }, 'timber'], ['wall', { x: -2, z: -2 }, 'stone']), 18, (w, at) => {
      const b = at.built[0];
      w.sky.gale = { x: 3, z: 7 };
      for (const x of [-6, -5, -4]) drum(w, { x, z: -9 }, x === -5 ? 'water' : 'fuel');
      ALL.cart(w, { x: 1, z: -10 });
      thing(w, 'burner', { x: 5, z: -11 });
      thing(w, 'bottle', { x: 7, z: -9 });
      thing(w, 'winch', { x: 3, z: -13 });
      thing(w, 'rope', { x: 2, z: -12 });
      friend(w, { x: 2, z: at.start.z }, { brave: 0.9 });
      friend(w, { x: 4, z: at.start.z }, { brave: 0.1 });
      stranger(w, { x: 4, z: 14 }, '', { tidy: 0.9, brave: 0.9 });
      return goals.wreck(
        b.boxes.map(b => b.id),
        b.at,
        'the tower',
      );
    }),
  },
  gate: {
    name: 'What does it mind?',
    about: 'Shut in, with somebody who cannot leave a switch alone outside',
    begin: made(field(['pen', { x: 0, z: 0 }, 'iron']), 18, (w, at) => {
      const b = at.built[0];
      w.me.body!.pos.set(0, w.land.y(0, 0) + 1, 0);
      w.put(w.me);
      shut(w, b, pick(['noise', 'weight', 'wet', 'near', 'heat']), { x: 3, z: 9 }, { x: 6, z: 8 });
      thing(w, 'horn', { x: 9, z: 6 });
      thing(w, 'food', { x: 1, z: -2 });
      thing(w, 'crate', { x: -2, z: -2 });
      drum(w, { x: 2.6, z: 1 });
      thing(w, 'cord', { x: -2, z: 1.5 });
      timber(w, { x: -1, z: -3 });
      stranger(w, { x: 8, z: 12 }, '', { nosy: 1 });
      stranger(w, { x: -8, z: 10 }, '', { greed: 1 });
      stranger(w, { x: 2, z: 13 }, '', { tidy: 1 });
      return goals.getOut(b.at, 14);
    }),
  },
  hauler: {
    name: 'It will not stop',
    about: 'Something heavy is on its way here, and whoever drives it has made up their mind',
    begin: made(field(), 24, (w, at) => {
      const e = stranger(w, { x: at.goal.x + 4, z: at.goal.z }, '', { brave: 1, care: 0.2, nosy: 0, tidy: 0 }),
        v = vehicle(w, 'hauler', at.goal, Math.atan2(at.start.x - at.goal.x, at.start.z - at.goal.z));
      sit(v, e);
      e.agent!.errand = { to: at.start, after: 20 };
      drum(w, { x: 3, z: -10 }, 'glue');
      drum(w, { x: -3, z: -12 }, 'fuel');
      for (let i = 0; i < 2; i++) slab(w, { x: -6 + i * 3, z: -14 });
      thing(w, 'winch', { x: 5, z: -16 });
      thing(w, 'rope', { x: 6, z: -14 });
      thing(w, 'burner', { x: -7, z: -17 });
      friend(w, { x: at.start.x + 2, z: at.start.z });
      friend(w, { x: at.start.x - 2, z: at.start.z });
      return goals.stop(e, at.start, 70);
    }),
  },
  siege: {
    name: 'Visitors',
    about: 'They are after somebody who would rather not fight',
    begin: made(
      field(['hut', { x: 0, z: 0 }, 'timber'], ['scaffold', { x: 0, z: 11 }, 'timber', true]),
      18,
      (w, at) => {
        const e = stranger(w, { x: 0, z: 0 }, 'ours', { brave: 0.1, nosy: 0.6 });
        for (let i = 0; i < 3; i++)
          hostile(w, stranger(w, { x: -6 + i * 6, z: 15 }, 'theirs', { greed: i === 1 ? 1 : 0.2 })).agent!.errand = {
            to: { x: 0, z: 2 },
            after: 15,
          };
        drum(w, { x: 4, z: 5 });
        drum(w, { x: -4, z: 6 }, 'glue');
        drum(w, { x: 6, z: 4 }, 'fuel');
        const s = toggle(w, { x: 0, z: 9 }, 'near');
        strung(w, 'wire', s, thing(w, 'pad', { x: 2, z: 7 }));
        strung(w, 'wire', s, thing(w, 'battery', { x: 5, z: 9 }));
        thing(w, 'horn', { x: -6, z: 2 });
        thing(w, 'food', { x: 3, z: -5 });
        thing(w, 'rope', { x: -3, z: -5 });
        bucket(w, { x: 5, z: -2 });
        friend(w, { x: 2, z: at.start.z }, { brave: 0.8 });
        return goals.keepSafe(e, 80);
      },
    ),
  },
  room: {
    name: 'Sandbox',
    about: 'An empty room. Press Tab and put in whatever you like',
    begin: made(field(['tower', { x: 9, z: 9 }, 'timber', true]), 20, () => null),
  },
};

/** By name, for the tests as well. */
export const scene = (name: string, phys: RAPIER.World, R: typeof RAPIER, seed: number) =>
  (SCENES[name] ?? SCENES.random).begin(phys, R, seed);

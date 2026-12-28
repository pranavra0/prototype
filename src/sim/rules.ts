// Numbers worth playing with.

/** Numbers worth playing with. All in one place. */
export const RULES = {
  gravity: 22,
  walk: 2.7,
  run: 5,
  careful: 1.5,
  jump: 6.8,
  // Footing. Lean is how far off balance someone is: 0 upright, 1 falls over.
  recover: 2.4, // how fast a lean is corrected, per second
  carefulRecover: 2.2, // times that when careful
  catching: 1.3, // extra correction for walking into the lean, lost by walking away from it
  loose: 0.3, // lean from one step on loose ground at a run
  trip: 0.75, // lean from catching a stone at a run
  carefulGrip: 1.3,
  maxLoad: 4,
  beat: 0.4, // seconds of standing still before a big reaction. Half for the rash, up to twice for the careful
  nerves: 4, // seconds a fright lasts
  puzzled: 2.5, // and not knowing how
  news: 40, // seconds before wanting the same thing is worth showing again
  hold: 0.3, // seconds E is down before it is held and not tapped
  // Time
  day: 480,
  dusk: 0.56,
  night: 0.64,
  dawn: 0.95, // seconds in a day, and when it gets dark and light again as shares of it
  // Strength
  cold: 0.0047, // lost per second outside at night
  rest: 0.75, // share of their own that daylight alone brings back. Meant to be half, once people see to their wood
  hungry: 0.4, // and below which people look for food
  // Fire is a signal
  glow: 27, // metres a fire of size 1 is noticed from at night. Grows with the root of the size
  daylight: 0.5, // share of that by day
  bright: 3.5, // size of fire that brings trouble too
  // Company
  trust: 0.5, // how much someone must like you to come along
  warmth: 0.02, // liking gained per second by your fire
  lift: 0.6, // share of their own weight anyone can pick up
  parted: 70, // metres before a follower loses you
  patience: 40, // seconds the least obedient will stand where they were put
  heard: 24, // metres a call or an order carries
  thud: 0.2, // how much more noise something makes for its weight, if it is heavier than a crate
  dragged: 0.2, // share of a vehicle that has to be lifted to move it
  astray: 22, // metres you go before those with you stop doing as you did
  brawl: 2.5, // seconds after your last blow that they fight on
  pile: 3.6, // metres from a fire at which things for it are put down
  lookout: 3.6, // metres from the fire to whoever watches the dark
  serious: 0.9, // how cross someone must be to leave their work for it
  arms: 1.9, // metres before you lose hold of something heavy
  rope: 22000, // newtons until it snaps
  ropeLong: 8,
  grasp: 34, // pull, for their weight, that takes a rope out of someone's hands
  heatContact: 0.02, // small gaps allowed at touching surfaces
  // Water
  dense: 0.95, // weight for their size of someone of 60 kg. The heavy sink, the light bob
  paddle: 0.12, // share of their weight a swimmer holds up
  swim: 1.15, // metres a second
  drag: 2.2, // how soon the water takes something along
  steady: 9, // and how soon it stops rolling about
  sweep: 2, // how hard it pushes at legs
  topple: 7, // and how soon that has them over
  icy: 0.008, // strength lost per second up to the neck in it
  tiring: 0.005, // and by swimming
  breath: 0.035, // and with the head under
  damp: 0.9, // how cold it is to be soaked, next to a night outside
  pours: 14, // litres a second into a bucket held under
  skim: 800, // kilos the lifters of a vehicle can hold up over water
  // How much of the world is real
  near: 72, // metres to a region before it is made
  far: 96, // and before it is written down again
  forget: 120, // seconds something untouched stays written down
  lives: 4, // plans made each step for people far away
  restless: 0.12, // how often someone hasty moves on for good
  forgive: 0.012, // crossness lost per second
};

/** The shape of the water. */
export const RIVERS = {
  apart: 620, // metres from one to the next
  least: 2.5, // from the middle to the edge, for the smallest and the biggest
  most: 11,
  level: 9.5, // of the water. Hills are 0 to 30, so what is lower than this is a lake
  stretch: 400, // metres from one step down to the next
  drop: 1.2,
};

export type V3 = [number, number, number];

/** Holds a vehicle off the ground, and pushes it along by nothing but air. */
export interface Lifters {
  hover: number; // metres off the ground
  lift: number; // how stiff the lifters are. Weak ones sag under a load
  thrust: number; // how it pulls away for its weight. It pulls other things by its weight as well
  drag: number; // the more, the sooner it is as fast as it gets
  turn: number;
  burst: number;
  burstTime: number;
}

/** What a tyre does on the ground it is on. See traction() in wheels.ts. */
export interface Tyre {
  grip: number; // next to what the ground gives anyone
  bite: number; // and how much more of it on loose ground
  slick: number; // share of it lost in the wet
  roll: number; // share of the weight on it that it takes to keep it rolling
  sink: number; // and how much more on loose ground
}
export const TYRES = {
  small: { grip: 1, bite: 0, slick: 0.8, roll: 0.05, sink: 0 },
  lugged: { grip: 1.05, bite: 0.2, slick: 0.35, roll: 0.02, sink: 0.05 },
} satisfies Record<string, Tyre>;

/** An engine turns them, and they push as hard as they can hold on. */
export interface Wheels {
  at: V3[]; // where each is fixed. Those in front steer
  radius: number;
  width: number;
  tyre: keyof typeof TYRES;
  travel: number; // metres of spring
  sag: number; // how much of that its own weight takes up
  torque: number; // newton metres at all of them together, from standing
  top: number; // metres a second at which the engine has nothing left
  brake: number; // newton metres
  steer: number; // radians
}

export interface Vehicle {
  half: V3;
  mass: number;
  cab?: { half: V3; at: V3 }; // a solid front
  sides: boolean;
  color: string;
  lifters?: Lifters; // it has these
  wheels?: Wheels; // or these
  tank: number; // seconds of driving
  seats: V3[];
  slots: V3[];
  hold: number; // the knock it takes to throw the load off
}

const rows = (xs: number[], zs: number[]): V3[] => zs.flatMap(z => xs.map(x => [x, 0, z] as V3));

/** Those with lifters follow driving.ts, those with wheels wheels.ts. The rest is the same for all. */
export const VEHICLES = {
  van: {
    half: [1.05, 0.22, 2.1],
    mass: 690,
    cab: { half: [1.05, 0.62, 0.95], at: [0, 0.84, 1.1] },
    sides: true,
    color: '#e8e6df',
    lifters: {
      hover: 1.3,
      lift: 46,
      thrust: 10,
      drag: 0.62,
      turn: 1.1,
      burst: 6,
      burstTime: 1.1,
    },
    tank: 160,
    seats: [-0.62, 0, 0.62].map(x => [x, 0.92, 1.1] as V3),
    slots: rows([-0.5, 0.5], [-0.35, -1.05, -1.75]),
    hold: 5,
  },
  bike: {
    half: [0.34, 0.2, 1.15],
    mass: 130,
    sides: false,
    color: '#e0a068',
    lifters: {
      hover: 0.95,
      lift: 130,
      thrust: 15,
      drag: 0.62,
      turn: 1.9,
      burst: 9,
      burstTime: 0.8,
    },
    tank: 90,
    seats: [
      [0, 0.88, 0.1],
      [0, 0.88, -0.5],
    ],
    slots: [[0, 0, -0.95]],
    hold: 4,
  },
  hauler: {
    half: [1.45, 0.32, 3.2],
    mass: 1900,
    cab: { half: [1.45, 0.7, 0.8], at: [0, 1.02, 2.4] },
    sides: true,
    color: '#8fa3b5',
    wheels: {
      at: [1.75, -1.95].flatMap(z => [-1.25, 1.25].map(x => [x, -0.1, z] as V3)),
      radius: 0.6,
      width: 0.42,
      tyre: 'lugged',
      travel: 0.5,
      sag: 0.16,
      torque: 18000,
      top: 9,
      brake: 16000,
      steer: 0.6,
    },
    tank: 260,
    seats: [-0.8, 0, 0.8].map(x => [x, 1.02, 2.4] as V3),
    slots: rows([-0.85, 0, 0.85], [0.9, 0.05, -0.8, -1.65, -2.5]),
    hold: 7,
  },
} satisfies Record<string, Vehicle>;

export type VehicleKind = keyof typeof VEHICLES;
export const madeAs = (look: string): Vehicle => VEHICLES[look as VehicleKind];

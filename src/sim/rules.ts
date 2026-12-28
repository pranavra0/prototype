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
  // Time
  day: 480,
  dusk: 0.56,
  night: 0.64,
  dawn: 0.95, // seconds in a day, and when it gets dark and light again as shares of it
  cold: 0.0085, // strength lost per second outside at night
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
  arms: 1.9, // metres before you lose hold of something heavy
  rope: 22000, // newtons until it snaps
  ropeLong: 8,
  grasp: 34, // pull, for their weight, that takes a rope out of someone's hands
  heatContact: 0.02, // small gaps allowed at touching surfaces
  // How much of the world is real
  near: 72, // metres to a region before it is made
  far: 96, // and before it is written down again
  forget: 120, // seconds something untouched stays written down
  lives: 4, // plans made each step for people far away
  restless: 0.12, // how often someone hasty moves on for good
  forgive: 0.012, // crossness lost per second
};

export type V3 = [number, number, number];

export interface Vehicle {
  half: V3;
  mass: number;
  cab?: { half: V3; at: V3 }; // a solid front
  sides: boolean;
  color: string;
  hover: number; // metres off the ground
  lift: number; // how stiff the lifters are. Weak ones sag under a load
  thrust: number; // how it pulls away for its weight. It pulls other things by its weight as well
  drag: number; // the more, the sooner it is as fast as it gets
  turn: number;
  burst: number;
  burstTime: number;
  tank: number; // seconds of driving
  seats: V3[];
  slots: V3[];
  hold: number; // the knock it takes to throw the load off
}

const rows = (xs: number[], zs: number[]): V3[] => zs.flatMap(z => xs.map(x => [x, 0, z] as V3));

/** All driven by the same rules. */
export const VEHICLES = {
  van: {
    half: [1.05, 0.22, 2.1],
    mass: 690,
    cab: { half: [1.05, 0.62, 0.95], at: [0, 0.84, 1.1] },
    sides: true,
    color: '#e8e6df',
    hover: 1.3,
    lift: 46,
    thrust: 10,
    drag: 0.62,
    turn: 1.1,
    burst: 6,
    burstTime: 1.1,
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
    hover: 0.95,
    lift: 130,
    thrust: 15,
    drag: 0.62,
    turn: 1.9,
    burst: 9,
    burstTime: 0.8,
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
    hover: 1.15,
    lift: 46,
    thrust: 9,
    drag: 1.05,
    turn: 0.7,
    burst: 2,
    burstTime: 1.4,
    tank: 260,
    seats: [-0.8, 0, 0.8].map(x => [x, 1.02, 2.4] as V3),
    slots: rows([-0.85, 0, 0.85], [0.9, 0.05, -0.8, -1.65, -2.5]),
    hold: 7,
  },
} satisfies Record<string, Vehicle>;

export type VehicleKind = keyof typeof VEHICLES;
export const madeAs = (look: string): Vehicle => VEHICLES[look as VehicleKind];

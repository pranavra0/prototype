// Numbers worth playing with.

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
  // Strength
  mends: 0.008, // share of their own that comes back by itself each second
  out: 14, // seconds somebody lies there
  revived: 0.5, // share of their strength they have when somebody helps them up
  weak: 1 / 3, // share of their own strength below which it shows
  limp: 0.7, // how fast they still walk then, and how much they lift
  // Company
  trust: 0.5, // how much someone must like you to come along
  lift: 0.6, // share of their own weight anyone can pick up
  ledge: 1.5, // metres down that nobody walks off on their own
  footsteps: 60, // how many of yours they can follow, most of a metre each
  parted: 70, // metres before a follower loses you
  patience: 40, // seconds the least obedient will stand where they were put
  board: 20, // seconds a vehicle waits for the rest of those told to get in
  heard: 24, // metres a call or an order carries
  witness: 30, // metres from which somebody can tell what is going on
  thud: 0.2, // how much more noise something makes for its weight, if it is heavier than a crate
  dragged: 0.2, // share of a vehicle that has to be lifted to move it
  astray: 22, // metres you go before those with you stop doing as you did
  brawl: 2.5, // seconds after your last blow that they fight on
  pile: 3, // metres round a place that count as there
  serious: 0.9, // how cross someone must be to leave their work for it
  arms: 1.9, // metres before you lose hold of something heavy
  rope: 22000, // newtons until it snaps
  ropeLong: 8,
  grasp: 34, // pull, for their weight, that takes a rope out of someone's hands
  belly: [0.9, 0.1], // how a vehicle without wheels drags, left alone, and heaved along by hands or a rope
  heave: 3000, // newtons in a rope that do that. Someone climbing it is far less
  stoop: 0.45, // metres below where they touch it that they take hold of a vehicle
  heatContact: 0.02, // small gaps allowed at touching surfaces
  ice: 0.85, // share of the grip that is gone when it freezes
  rain: 0.25, // and when it rains
  // Water
  dense: 0.95, // weight for their size of someone of 60 kg. The heavy sink, the light bob
  paddle: 0.12, // share of their weight a swimmer holds up
  swim: 1.15, // metres a second
  drag: 2.2, // how soon the water takes something along
  steady: 9, // and how soon it stops rolling about
  sweep: 2, // how hard it pushes at legs
  topple: 7, // and how soon that has them over
  tiring: 0.005, // and by swimming
  breath: 0.035, // and with the head under
  pours: 14, // litres a second into a bucket held under
  skim: 800, // kilos the lifters of a vehicle can hold up over water
  // Getting about
  over: 40, // metres from which it is noticed that something big was put down
  foothold: 0.62, // how steep anyone will try to walk up
  forgive: 0.012, // crossness lost per second
  // What stands there, and what falls
  shrug: 0.25, // share of the blows it takes to break something below which one does nothing to it
  hangs: 8, // metres that a piece may hang out from what holds it
  splits: 8, // metres a second at which something long breaks in two
  ram: 200, // kilos times metres a second that count as one blow
  strewn: 110, // loose things in all, from which on nothing breaks up any smaller
  bursts: 6, // and at which a crate does, or a barrel springs a leak
};

/** Carrying something together, and laying it down. */
export const CARRY = {
  enough: 1.05, // share of its weight held up at which nobody else needs to take hold
  there: 1, // metres from where it should be that will do, if they can only drag it
  tries: 40, // seconds they pull at something that does not come
  keep: 0.4, // share of the hands it takes to lift it that will do to keep it up
  clear: 0.7, // how high they hold it: 0 by the middle, 1 over their heads
  stiff: 90, // how firmly they hold it there
  firm: 16,
  level: 1.2, // how far apart they have to stand to tilt it
  arm: 0.42, // metres between them and it
  apart: 0.6, // and between one and the next
  ahead: 1, // metres ahead of themselves they walk
  pass: 0.5, // metres a second they pass it along where they cannot walk on
  drop: 0.7, // metres down that nobody steps
  reach: 2.5, // metres from where you point that a gap is looked for
  gap: 0.8, // the least that is worth going over
  fall: 0.5, // and how deep
  even: 0.4, // how much higher one end may lie
  aside: 1.3, // metres to one side of where it was meant to lie that will do
  shy: 0.3, // metres from the edge where they line it up
};

/** Machines, and what they run on. */
export const GEAR = {
  cell: 40, // seconds something runs by itself, once it is switched on
  charge: 240, // machine seconds in a battery
  hover: 1.5, // metres off the ground a lifter keeps itself with nothing on it
  give: 0.6, // and how much lower with all it can take
  air: 15, // how much a square metre of cloth holds on to the air
  cable: 14, // metres of rope on a winch
  stalls: 20_000, // newtons at which it cannot pull any harder
  reach: 9, // metres in front of a fan that it is felt
  wide: 0.55, // and how wide it blows, as the cosine
  again: 1.1, // seconds until a pad has wound itself up
  climbs: 1.6, // metres a second a hoist goes up
  sinks: 2.2, // and down
  shock: 0.1, // strength it costs to be in the way of power
  spends: 12, // and what it takes out of a battery
  stuns: 3, // seconds a machine is no use after it
  conducts: 12, // metres through water
  heavy: 18, // kilos that press a plate
  loud: 9, // metres of noise that a switch hears, by the time it gets there
  hot: 0.5, // heat that closes a switch
  near: 3.2, // metres
  stays: 1.2, // seconds a switch stays closed after what closed it has gone
};

/** Barrels, bottles and glue. */
export const VESSEL = {
  tap: 1.4, // litres a second out of an open tap
  hole: 1.1, // and out of each hole
  pours: 3.5, // litres thrown at one go
  bursts: 1.5, // how hot a full one gets before it goes
  thrust: 420, // newtons behind a bottle
  jet: 5, // metres it blows
  gas: 9, // seconds of it
  dirty: 0.25, // litres in a patch that somebody tidy will not leave there
  mops: 1.1, // litres a second
};
export const GLUE = {
  sticks: 0.12, // litres on something for it to stick
  holds: 14_000, // newtons, for a litre of it
  parts: 0.3, // metres it stretches before it lets go
  slow: 0.28, // how fast anyone still walks in it
};

/** Going up a rope. */
export const CLIMB = {
  least: 1.7, // metres it has to hang
  pace: 1, // metres a second
  sees: 28, // metres from which someone would go to it
  holds: 900, // kilos of people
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
  tank: number; // litres of fuel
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
    tank: 12,
    seats: [-0.62, 0, 0.62].map(x => [x, 0.92, 1.1] as V3),
    slots: rows([-0.5, 0.5], [-0.35, -1.05, -1.75]),
    hold: 5,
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
    tank: 24,
    seats: [-0.8, 0, 0.8].map(x => [x, 1.02, 2.4] as V3),
    slots: rows([-0.85, 0, 0.85], [0.9, 0.05, -0.8, -1.65, -2.5]),
    hold: 7,
  },
} satisfies Record<string, Vehicle>;

export type VehicleKind = keyof typeof VEHICLES;
export const madeAs = (look: string): Vehicle => VEHICLES[look as VehicleKind];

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
  hangs: 32, // metres that something may hang out from what holds it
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
  rest: 0.75, // share of their own that daylight alone brings back
  yours: 0.5, // and of yours. With this for everybody, the cold knocks out twice as many in the camps
  hungry: 0.4, // and below which people look for food
  // Fire is a signal
  glow: 27, // metres a fire of size 1 is noticed from at night. Grows with the root of the size
  daylight: 0.5, // share of that by day
  bright: 3.5, // size of fire that brings trouble too
  weak: 1 / 3, // share of their own strength below which it shows
  limp: 0.7, // how fast they still walk then, and how much they lift
  // Camping
  wind: { over: 4, beside: 2.5, sides: 2 }, // metres to something solid overhead, or on so many sides, that keeps it off
  settled: 3, // seconds of sitting still by a fire until the night goes by faster
  hush: 40, // metres to anything that keeps you up
  rests: 4, // steps for every one, then
  hearth: 10, // seconds by a fire until that is where you wake up
  woken: 0.25, // share of your strength you wake with there when you have died
  // Company
  trust: 0.5, // how much someone must like you to come along
  warmth: 0.02, // liking gained per second by your fire
  lift: 0.6, // share of their own weight anyone can pick up
  ledge: 1.5, // metres down that nobody walks off on their own
  footsteps: 60, // how many of yours they can follow, most of a metre each
  parted: 70, // metres before a follower loses you
  patience: 40, // seconds the least obedient will stand where they were put
  heard: 24, // metres a call or an order carries
  thud: 0.2, // how much more noise something makes for its weight, if it is heavier than a crate
  dragged: 0.2, // share of a vehicle that has to be lifted to move it
  grill: 1.15, // metres from the middle of a fire that food is put down at
  fuelAway: 5.5, // and how far off fuel is
  ahead: 9, // metres somebody who knows the way goes ahead of you
  local: 600, // metres from home that anyone knows their way about
  astray: 22, // metres you go before those with you stop doing as you did
  brawl: 2.5, // seconds after your last blow that they fight on
  pile: 3.6, // metres from a fire at which things for it are put down
  lookout: 3.6, // metres from the fire to whoever watches the dark
  serious: 0.9, // how cross someone must be to leave their work for it
  arms: 1.9, // metres before you lose hold of something heavy
  rope: 22000, // newtons until it snaps
  ropeLong: 8,
  grasp: 34, // pull, for their weight, that takes a rope out of someone's hands
  full: 30, // kilos of fuel in a vehicle that has all it can take
  low: 0.2, // share of it below which whoever drives looks for more
  intake: 0.6, // metres from the hole in its back at which it runs in
  belly: [0.9, 0.1], // how a vehicle without wheels drags, left alone, and heaved along by hands or a rope
  heave: 3000, // newtons in a rope that do that. Someone climbing it is far less
  stoop: 0.45, // metres below where they touch it that they take hold of a vehicle
  hub: 0.75, // metres from an empty hub at which a wheel goes on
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
  // Going far
  longing: 0.6, // how much what they want in the long run weighs, next to what is pressing now
  there: 6.5, // metres from it that count as there
  tell: 1.8, // seconds they stop to look at where they are off to, before they set out
  wild: 1.5, // how much longer a way with nothing to follow seems. More to the careful
  ford: 150, // and how many metres of detour a cliff is worth, or deep water to those who will not go in
  foothold: 0.62, // how steep anyone will try to walk up
  shut: 240, // seconds someone remembers that a way was blocked
  stuck: 20, // seconds without getting anywhere before they try another way
  later: 90, // and before they try at all again, once they have run out of ways
  strain: 5.5, // seconds they pull at something that does not move
  breather: [18, 36] as [number, number], // and until they try again
  sojourn: [40, 160] as [number, number], // seconds somebody passing through stays before going on
  ambush: 34, // metres from which robbers go for somebody
  raid: 75, // and how far from home
  prowl: 95, // metres a beast goes from home at night
  restless: 0.12, // how often someone hasty moves on for good
  forgive: 0.012, // crossness lost per second
};

/** Carrying something together, and laying it down. */
export const CARRY = {
  enough: 1.05, // share of its weight held up at which nobody else needs to take hold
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

/** The old machine that makes little ones, out of fuel. */
export const MAKER = {
  half: [0.9, 1.1, 0.9] as V3,
  mass: 2600,
  holds: 20, // little ones in it
  each: 2.4, // kilos of fuel for one
  mouth: 1.5, // metres from its middle at which it takes fuel in, on the side with the hole
  wide: 0.9, // and how near to that
  every: 0.7, // seconds from one to the next
  sees: 25, // metres from which they go along with whoever they see first
  chill: 1.2, // how soon the cold gets them
};

/** The ways worn into the ground. */
export const TRAILS = {
  half: 3, // metres from the middle that are level
  worn: 1.7, // and that show
  grade: 0.2, // how steep it may be
  bend: 6, // points on each side it is evened out over, two metres apart
};

/** The lie of the valley. You start at 0, 0, on the edge of it. See valley.ts. */
export const VALLEY = {
  middle: { x: 0, z: 560 },
  rim: [650, 750] as [number, number], // metres from the middle at which the mountains begin, and are too steep by far
  high: 190, // metres they go up there, and half a metre for every one beyond
  camps: [5, 7] as [number, number],
  apart: 300, // metres between two of them
  his: 190, // metres from the middle to his place, at most
  hill: [12, 18] as [number, number], // metres above the river it lies
  yard: 46, // metres round it that are flat, and round a camp
  camp: 13,
  tries: 20, // at putting the camps and the fords somewhere else, before everything else is made anew as well
};

/** What stands and lies about in it. See node tests/survey.mjs for what comes of it. */
export const WORLD = {
  ruins: [4, 6] as [number, number], // big ones
  vehicles: [2, 3] as [number, number], // in those, besides the ones at camps and his
  makers: [1, 2] as [number, number],
  tanks: [1, 2] as [number, number],
  bits: 125, // metres between the small things
  strewn: 0.6, // how often there is one of those
  broken: 1.6, // how often things have given way
  hangs: 32, // metres that something may hang out from what holds it
  loose: 0.3, // how often what falls leaves something that can be carried
  finds: 1.6, // heaps of things lying about, for a small structure
  between: 24, // metres between two spots that are lived in
  quiet: 90, // metres from where you start that nobody lives
  clear: 16, // and that nothing is built
};

/** What stands about that is worth going out of your way for, whoever lives there: which spots each is found on more often than
 *  others. See placed.ts. */
export const PLACED = {
  likes: { vehicle: { high: 2, wet: 2 }, maker: { covered: 2, closed: 1 }, tank: { deep: 2, wet: 2 } },
  fuel: [0.1, 0.4] as [number, number], // share of its tank a vehicle starts with
  uneven: 0.8, // metres the ground may rise or fall under one
  most: 112, // in one region
};

/** How camps get on. What one has is what lies by its fire, so there is nothing here but how far, how often and how many.
 *  See sides.ts. */
export const TOWNS = {
  yard: 6, // metres from its fire that count as there
  few: 2, // of what it uses: fewer, and it lacks that
  much: 4, // of anything: that many, and some of it can go to others
  most: 6, // of what it makes, or brings back
  apart: 1100, // metres carriers will go, along the paths
  near: 30, // metres to a vehicle or a machine that is theirs to feed
  eat: 4, // people to one meal a day
  luck: 0.9, // how often somebody finds what they are not known for
  scarce: 0.4, // and what there is hardly any of round there
  full: 7, // people in one, at most
  stay: 2, // who hold out whatever happens
  over: 0.5, // how often a day somebody comes over the pass to a camp with hardly anybody left
  out: [100, 145] as [number, number], // metres they go to look for it
  bad: 2, // days short of something until people leave, one a day
  good: 2, // and days of plenty until another moves in
  stage: 40, // metres they go along a path at a time, far away
  heavy: 0.5, // how many of them need a beam or a slab as well
  wears: 0.5, // chance a day that a rope or a crate they need is used up
};

/** What camps ask for. See asks.ts. */
export const ASKS = {
  // How badly each is wanted. The most wanted one wins
  want: { heavy: 0.75, bring: 0.55, scarce: 0.65, way: 0.75, fire: 0.95, machine: 0.5, take: 0.45 },
  chance: 0.35, // and that much more or less of it is luck
  same: 0.2, // less for each other camp that asks for the same kind of thing
  grudge: -0.5, // how a side has to feel about another one before it wants somebody there gone
  begin: -0.75, // and how some of them do from the start
  sore: 3, // how many of those there are
  relief: 0.6, // how much better they feel about it once it is done
  heard: 30, // metres from which one of theirs sees somebody die, or something run
  fire: 6, // and anything else
  there: 10, // and somebody who wants to be there
  forever: 5, // days after which nobody will find out any more: by then it is forgotten
  reach: [50, 420] as [number, number], // metres to something heavy, or to a wreck
  goods: 3, // of a kind there have to be before some of it is given away
  prize: 15, // metres from the fire to what they would give
  spare: 4, // people, before one of them goes along with you for it
  start: [14, 21] as [number, number], // metres from where you begin to whoever asks you first
  sees: 26, // metres from which they look at you and hop
  close: 10, // and from which they show what it is
  hop: [2.5, 5] as [number, number], // seconds from one hop to the next
  look: 11, // and from one look over there to the next
  crowd: 4, // people a side has more of before some of them can go and live in his place
};

/** What people see, tell and hold against each other. See news.ts. */
export const NEWS = {
  mood: { killed: -1, hurt: -0.25, took: -0.25, broke: -0.6, gave: 0.3 }, // how a side feels about whoever did that to it
  lately: 90, // seconds after hurting somebody that their death is still your doing
  minor: 0.1, // a blow under this is not worth telling
  loud: 60, // metres from which everybody knows that something big came down
  carry: 30, // facts one person can keep in mind
  days: 5, // until they are forgotten
  tell: 2, // seconds two have to be together to tell each other
  near: 4, // and metres
  sees: 14, // metres at which a side that cannot stand somebody goes for them
  cross: 0.6, // how cross each of them is then
};

/** Him, and whoever comes after him. See him.ts. */
export const HIM = {
  size: [1.55, 1.9] as [number, number], // 1 is an ordinary person
  whole: 2, // strength
  colors: ['#7a1f2b', '#23222a', '#4b2a6b', '#1f4a3a', '#8a4a12'],
  toll: 0.6, // grab over which somebody at the head of a side takes what it lacks from others
  next: [0.2, 1] as [number, number], // what having his place does to whoever takes it over
  each: 2, // people sent out for that a day
  holds: 26, // metres from a place that count as being there
  settlers: 2, // who go together to live in it
  stock: [
    ['wood', 4],
    ['food', 4],
    ['crate', 3],
  ] as ['wood' | 'food' | 'crate', number][],
};

/** What can be switched on, and cloth. */
export const GEAR = {
  lifter: { lifts: 300 },
  lamp: { shines: 15 },
  siren: { loud: 60 },
  winch: { reels: 0.7 },
  hover: 1.5, // metres off the ground a lifter keeps itself with nothing on it
  give: 0.6, // and how much lower with all it can take
  wail: 0.8, // seconds from one howl to the next
  air: 15, // how much a square metre of cloth holds on to the air
  cable: 14, // metres of rope on a winch
  stalls: 20_000, // newtons at which it cannot pull any harder
  seen: 45, // metres a lamp is noticed from at night
  store: 60, // kilos of fuel a drum has room for
  found: { drum: 0.3, tarp: 0.22, lifter: 0.16, lamp: 0.22, siren: 0.14, winch: 0.16, wheel: 0.3 }, // how often there is one at something big
  bits: 0.03, // and any of them at something small
  bare: 0.5, // how often a vehicle on wheels has one missing
};

/** Going up a rope. */
export const CLIMB = {
  least: 1.7, // metres it has to hang
  pace: 1, // metres a second
  sees: 28, // metres from which someone would go to it
  holds: 900, // kilos of people
};

/** Paths that feet wear into the ground, from 0 to 255 for every two metres. */
export const WEAR = {
  step: 7, // for everyone who comes by
  shows: 30, // from here on it can be seen
  plain: 130, // and here it is a path
  fades: 0.8, // share of it left after a day
  regions: 240, // the most that are remembered
};

/** The shape of the water. */
export const RIVER = {
  least: 9, // metres from the middle to the edge, for the smallest and the biggest
  most: 13,
  wider: 1.4, // times that at a ford
  ford: 0.35, // and how deep it is there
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

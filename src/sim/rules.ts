// Numbers worth playing with.

export const RULES = {
  gravity: 22,
  walk: 2.7,
  run: 5,
  careful: 1.5,
  stuck: 0.25, // grip of a runner that lies still, until something gets it going
  treads: 0.06, // metres ahead of the middle of a barrel they step, for each metre a second it is too slow
  jump: 6.8,
  // Footing. Lean is how far off balance someone is: 0 upright, 1 falls over.
  recover: 3, // how fast a lean is corrected, per second
  legs: 24, // how hard legs push, for their weight. A slope, a stop and a turn all take from it
  bears: 90, // kilos carried that halve that
  skid: 0.043, // lean from asking more than there is, for each metre a second
  topples: 150, // kilos that double it
  blow: 7, // metres a second they have to be knocked by before it tips them
  trip: 0.75, // lean from catching a rope at a run
  puzzled: 2.5, // seconds of not knowing how
  hold: 0.2, // seconds E is down before it is held and not tapped
  // Strength
  mends: 0.012, // share of their own that comes back by itself each second
  revived: 0.5, // share of it they get up with when it was gone
  weak: 1 / 3, // share of their own strength below which it shows
  limp: 0.7, // how fast they still walk then
  heavy: 160, // kilos that halve the pace of someone of 60
  swings: 60, // and that halve how fast they start, stop and turn
  shoulder: 30, // kilos from which they carry it over their head
  throws: 18, // metres a second they throw something light
  hurls: 130, // kilos that halve that
  // Company
  ledge: 1.5, // metres down that nobody walks off on their own
  footsteps: 60, // how many of yours they can follow, most of a metre each
  begs: 8, // seconds after a call that someone down there is still waiting for a rope
  heard: 40, // metres a call or an order carries
  thud: 0.2, // how much more noise something makes for its weight, if it is heavier than a barrel
  astray: 22, // metres you go before those with you stop being as careful as you
  pile: 3, // metres round a place that count as there
  rope: 22000, // newtons until it snaps
  grasp: 110, // pull, for their weight, at which a rope runs through someone's hands
  // Water
  dense: 0.95, // weight for their size of someone of 60 kg. The heavy sink, the light bob
  paddle: 0.12, // share of their weight a swimmer holds up
  swim: 2.2, // metres a second
  stroke: 9, // and how fast they get to that
  drag: 2.2, // how soon the water takes something along
  heave: 7, // and how soon it stops bobbing
  steady: 9, // and how soon it stops rolling about
  sweep: 2, // how hard it pushes at legs
  tiring: 0.005, // and by swimming
  breath: 0.035, // and with the head under
  // Getting about
  scramble: 2.4, // metres a second they get up what is too steep to walk
  tires: 1.2, // metres of cliff that halve that, until they stand somewhere again
  mantle: 2, // and up onto things they jump at
  over: 40, // metres from which it is noticed that something big was put down
  foothold: 0.62, // how steep anyone will try to walk up
};

/** The country. It goes on for ever, and is crossed by one bad place after another. See land.ts. */
export const LAND = {
  apart: 48, // metres from the middle of one to the middle of the next
  bends: 14, // how far each wanders off its line
  high: 9, // metres between the lowest and the highest country
  hills: 2.6, // and of the hills on it
  steep: [0.12, 1.3], // metres across for each metre up, where it is worst and where it is best
  gap: [3, 7.5], // metres across, if it is dry
  deep: [2.5, 7],
  river: [6, 15], // if it is not
  drowns: [1.3, 2.4],
  bank: 1.3, // metres the water stands below the country beside it
  flow: 15, // cubic metres a second for each metre of depth. The narrower, the faster
};

/** What lies about there. */
export const SCATTER = {
  heaps: 2.2, // in a square of the land, on average
  trees: 7, // at most
  stones: 5,
};

/** Things with a rope wound round them. See lashing.ts. */
export const LASH = {
  touch: 0.16, // metres between them at which they are tied as they are
  near: 0.5, // and at which one is brought to the other first
  parts: 0.3, // metres a knot gives before it lets go
  low: 0.5, // how far down the side of something an axle goes: 0 the middle, 1 the bottom edge
};

/** On top of something with wheels. */
export const RIDE = {
  stiff: 2.5, // metres a second slower each second, by itself
  kicks: 7, // metres a second faster each second, up to the pace they walk at
  brakes: 4, // and slower
  turns: 1.5, // how far round it goes in a second, leaning all the way
  quick: 40, // how soon it does
  edge: 0.4, // metres from it that they keep
  shuffles: 6, // and how soon
  weighs: 4, // how many times their own weight they can still throw about
};

/** The way from one light to the next. */
export const JOURNEY = {
  leg: 3, // bad places in between
  aside: 70, // metres to either side
  near: 6, // metres from it that the load is there
  mast: 15, // and how high it hangs
};

/** Putting things down, and laying something long over a gap. */
export const LAY = {
  takes: 4.5, // metres they reach. Past where they can put something, or they could not take it back
  far: 3.5, // metres from their feet that they can put something
  high: 2.6, // and up from their feet, or down
  steep: 0.75, // how level the ground has to be for things to lie along it: 1 is flat
  reach: 2.5, // metres from where you point that a gap is looked for
  gap: 0.8, // the least that is worth going over
  fall: 0.5, // and how deep
  even: 0.4, // how much higher one end may lie
};

/** Pulling in a line, or yourself along it. */
export const HAUL = {
  pace: 1.4, // metres a second
  might: 60, // newtons for each kilo of them
  feet: 60, // and how much of that their feet hold, sideways, when they dig in
  least: 1.2, // metres that stay out
};

/** Sharp things. See sharp.ts. */
export const STICK = {
  fast: 5, // metres a second it takes
  deep: 0.3, // metres it goes in
};

/** Going up a rope. */
export const CLIMB = {
  least: 1.7, // metres it has to hang
  pace: 1, // metres a second
  sees: 28, // metres from which someone would go to it
  holds: 900, // kilos of people
};

/** See fire.ts. */
export const FIRE = {
  reach: 0.35, // metres it jumps
  catches: 1.5, // seconds in the flames until something burns
  hurts: 0.04,
  every: 0.5, // seconds
  knots: 3, // seconds a knot lasts in the flames, more or less
};

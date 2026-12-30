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
  recover: 2.4, // how fast a lean is corrected, per second
  carefulRecover: 2.2, // times that when careful
  catching: 1.3, // extra correction for walking into the lean, lost by walking away from it
  loose: 0.3, // lean from one step on loose ground at a run
  trip: 0.75, // lean from catching a stone at a run
  carefulGrip: 1.3,
  puzzled: 2.5, // seconds of not knowing how
  hold: 0.3, // seconds E is down before it is held and not tapped
  // Strength
  mends: 0.012, // share of their own that comes back by itself each second
  revived: 0.5, // share of it they get up with when it was gone
  weak: 1 / 3, // share of their own strength below which it shows
  limp: 0.7, // how fast they still walk then, and how much they lift
  // Company
  lift: 0.6, // share of their own weight anyone can pick up
  ledge: 1.5, // metres down that nobody walks off on their own
  footsteps: 60, // how many of yours they can follow, most of a metre each
  heard: 40, // metres a call or an order carries
  thud: 0.2, // how much more noise something makes for its weight, if it is heavier than a barrel
  astray: 22, // metres you go before those with you stop being as careful as you
  pile: 3, // metres round a place that count as there
  arms: 1.9, // metres before you lose hold of something heavy
  rope: 22000, // newtons until it snaps
  grasp: 34, // pull, for their weight, that takes a rope out of someone's hands
  // Water
  dense: 0.95, // weight for their size of someone of 60 kg. The heavy sink, the light bob
  paddle: 0.12, // share of their weight a swimmer holds up
  swim: 1.15, // metres a second
  drag: 2.2, // how soon the water takes something along
  heave: 7, // and how soon it stops bobbing
  steady: 9, // and how soon it stops rolling about
  sweep: 2, // how hard it pushes at legs
  topple: 7, // and how soon that has them over
  tiring: 0.005, // and by swimming
  breath: 0.035, // and with the head under
  // Getting about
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
  touch: 0.16, // metres between them that still count as touching
  beside: 0.7, // or somebody standing there who is meant
  near: 4, // metres a rope pulls together what is on its two ends
  parts: 0.3, // metres a knot gives before it lets go
  low: 0.5, // how far down the side of something an axle goes: 0 the middle, 1 the bottom edge
};

/** The way from one light to the next. */
export const JOURNEY = {
  leg: 3, // bad places in between
  aside: 70, // metres to either side
  near: 6, // metres from it that the load is there
  mast: 15, // and how high it hangs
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
};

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
  rope: 15000, // newtons until it snaps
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
  // Van
  hover: 1.3,
  thrust: 10,
  burst: 6,
  burstTime: 1.1,
  tank: 160,
};

// What things are made of. An entity is a bag of these parts; a rule looks for parts, never for a kind of thing.
import type { Telling } from './talk';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Vector3, Quaternion } from 'three';
import type { Box } from './land';
import type { Goal } from './goals';

export type P2 = { x: number; z: number; on?: number }; // on: how high, if it is not on the ground there

export type P3 = { x: number; y: number; z: number };

export interface Body {
  rb: RAPIER.RigidBody;
  col: RAPIER.Collider;
  half: Vector3;
  mass: number;
  pos: Vector3;
  q: Quaternion;
  vel: Vector3;
  pos0: Vector3;
  q0: Quaternion;
  out: Vector3; // the speed it should have after the physics step if nothing touches it
  jolt: Vector3; // the difference: a knock from outside
  sub: number; // share of it that is under water
}

/** Which model it is drawn with, and which line of MATTER it follows. The first three are also what structures are made of. */
export type Look =
  | 'timber'
  | 'stone'
  | 'iron'
  | 'crate'
  | 'food'
  | 'wheel'
  | 'tarp'
  | 'bucket'
  | 'drum'
  | 'bottle'
  | 'rope'
  | 'cord'
  | 'wire'
  | 'winch'
  | 'lifter'
  | 'fan'
  | 'pad'
  | 'horn'
  | 'burner'
  | 'hoist'
  | 'battery'
  | 'switch'
  | 'person'
  | 'guard'
  | 'van'
  | 'hauler'
  | 'cart'
  | 'tree'
  | 'blaze'
  | 'trunk'
  | 'wet';

/** What can be poured. See FLUIDS in matter.ts. */
export type Fluid = 'water' | 'fuel' | 'glue';

export type ActionId =
  | 'pickup'
  | 'putdown'
  | 'load'
  | 'enter'
  | 'grab'
  | 'release'
  | 'tie'
  | 'peg'
  | 'untie'
  | 'upright'
  | 'topple'
  | 'scoop'
  | 'mop'
  | 'douse'
  | 'light'
  | 'eat'
  | 'open'
  | 'drain'
  | 'give'
  | 'help'
  | 'switch'
  | 'turn'
  | 'climb';

/** What a machine does while it runs. It runs off its own cell when it is switched on, or does as it is told through a wire if
 *  there is one on it. See power.ts. */
export interface Gear {
  on: boolean; // its own switch
  runs: boolean; // whether it does what it does, now
  cell: number; // seconds it has left by itself
  lifts?: number; // kilos
  blows?: number; // how hard, along its front
  kicks?: number; // metres a second, up
  loud?: number; // metres it is heard
  heats?: number; // as big a fire
  reels?: number; // metres of rope a second
  rises?: number; // metres it goes up, with all that is on it
  low?: number; // and how high it is when it is down
  ready?: number; // when it can kick again
}

/** What closes a switch. */
export type Sense = 'hand' | 'weight' | 'noise' | 'heat' | 'wet' | 'near';

/** Gives power to whatever is wired to it: a battery always, a switch while it is closed. */
export interface Source {
  live: boolean;
  charge: number; // seconds of one machine
  sense?: Sense; // a switch
  until?: number; // it stays closed a moment longer
}

export interface Item {
  kind: Look;
  in: Entity | null;
  slot: number;
  thrown: { by: Entity; t: number } | null;
  last: Entity | null;
  owner: Entity | null;
} // last: who touched it, so they can be blamed. owner: who put it where it is

export interface Acting {
  id: ActionId;
  target: Entity;
  point: P2 | null;
  t: number;
}

/** What someone is like, 0 to 1. Everyone has these, guards too. All of them show in what they do. */
export interface Temper {
  brave: number; // goes towards trouble, not away from it
  nosy: number; // has to see what that was, and what this does
  tidy: number; // cannot leave a mess
  kind: number; // sees to whoever is in trouble
  care: number; // looks where they are going
  haste: number; // runs, and hits back
  greed: number; // food, and what is not theirs
  obey: number; // how well they take orders
}

export interface Walker {
  walk: number;
  run: number;
  lift: number; // lift: how far the body floats above its feet, so it can step over things
  yaw: number;
  want: { x: number; z: number; hurry: number; careful: boolean; jump: boolean; face: P2 | null };
  phase: number;
  side: number; // steps taken
  lean: P2;
  drift: number;
  state: 'up' | 'down' | 'rising';
  t: number;
  from: Quaternion;
  falls: number;
  grounded: boolean;
  air: number;
  jumped: number;
  slip: number;
  accel: P2;
  q: Quaternion;
  bob: number;
  tip: P2;
  gaze: Vector3 | null;
  gazeUntil: number; // the hop in each step, and what has their attention
  load: Entity[];
  carry: number;
  towing: Entity | null; // what they have hold of but cannot pick up
  climb?: number; // the rope they are on, by id
  let?: number; // the last heavy thing they let go of, by id
  grip: P3; // and where, as it sees it
  pull: P3; // the speed something they hold or are tied to gives them each second
  bears: number; // kilos of it they are holding up
  tripped: number;
  acting: Acting | null; // carry: how many things at once
  temper: Temper;
  mood: Map<number, number>; // mood: how cross they are with whom, by id
  poise: number; // how well they keep their balance
  named?: number; // the id of whoever they last called alone. The next order is theirs
  legs: {
    x: number;
    z: number;
    next: number;
    still: number;
    path: P2[];
    close: number;
    since: number;
    round: number;
    wait: boolean; // there is deep water in the way, and they will not go in
    lost: number; // how often they looked for a way up or down and found none
    moan: number;
    scout?: number; // when whoever knows their way about looks for one again
    shut?: (P2 & { until: number })[]; // where there was no getting through
  };
  strength: number;
  whole: number;
  out: number; // out: seconds left of being knocked out
  hitAt: number;
  might: number; // how hard they hit for their weight
}

/** Where a rope is tied. Things by id, for they may be far away. Without one it is a point on the ground, or a tree. */
export interface End {
  id: number | null;
  p: P3;
  piece?: string;
}

/** The end that is not tied is wherever the rope itself is: on the ground, in a hand, in the back of a van. */
export interface Rope {
  a: End | null;
  b: End | null;
  give?: number; // how stiff it is, if it stretches
  wire?: boolean; // power goes through it
  long: number;
  whole: number; // how long all of it is
  strain: number; // newtons
  line: Vector3[] | null; // where it runs: its ends, and the edge it lies over
}

export interface Van {
  seats: number; // how many of the places in it are seats. The first one drives
  charge: number;
  near: boolean;
  bursting: boolean;
  throttle: number;
  input: { go: number; turn: number; up: boolean };
  wheels?: Wheel[]; // if it does not float
}

/** One wheel on the ground, or off it. */
export interface Wheel {
  spin: number; // radians a second, forwards
  angle: number; // how far round it is
  steer: number;
  drop: number; // metres it hangs below where it is fixed
  slip: number; // metres a second it moves over the ground instead of with it
  weight: number; // newtons on it
}

/** What things sound like they are made of. There is a set of recordings for each. */
export type Material = 'wood' | 'metal' | 'stone' | 'earth' | 'cloth' | 'water';

/** And what a foot sounds like it is on. */
export type Ground = 'dirt' | 'gravel' | 'floor';

/** What made a noise. The first of `of` is heard whole, the rest by how heavy it was. */
export interface Made {
  id: number;
  of: (Material | Ground)[];
  mass: number;
}

export interface Matter {
  sound: Material;
  catches: number;
  lasts: number;
  size: number;
  slow: number;
  dense?: number; // weight for its size, next to water
  machine?: boolean; // water shorts it, and too much heat ruins it
  tough?: number; // blows it takes to break, for a metre of it
  heft?: number; // kilos to a cubic metre, for what comes in any size
  edible?: boolean;
  splits?: boolean; // into two when it lands hard
  holds?: boolean; // breaks open, and something falls out
} // catches: heat it takes. lasts: seconds it burns. size: how big a fire it makes. slow: seconds to warm through

export interface Stuff extends Matter {
  heat: number;
  burning: boolean;
  left: number;
  wet: number;
  oiled?: number; // fuel on it: it catches sooner, whatever it is made of
  by: Entity | null;
  blown?: P2; // the wind on it, metres a second
}

/** Something lying about on the floor. */
export interface Wet {
  what: Fluid;
  amount: number; // litres
  by: Entity | null; // who spilled it
}

/** What something has in it. */
export interface Liquid {
  what: Fluid;
  amount: number;
  capacity: number;
  dry: number; // what it weighs without
  hole?: number; // litres a second it loses at the bottom
}

interface Seen {
  e: Entity;
  x: number;
  z: number;
}

/** What someone is after in the end: a thing, a fire, a noise, a mess, or part of a building. */
export type What = Entity | 'fire' | 'noise' | 'wet' | 'piece';

/** Something a person could do next. 'shove' is not an action on a thing, it is what fists are for. */
export interface Wish {
  key: string; // what it is for, so they can tell whether they are still doing the same thing
  id: ActionId | 'shove' | null; // null: just go there. A shove without a target is at the point
  target: Entity | null;
  point: P2 | null;
  score: number;
  say: string;
  run?: boolean;
  about?: What | null; // what it is for
  carry?: Entity; // with the others who have hold of it
  told?: boolean; // not their own idea
}

export interface Agent {
  next: number; // when they think again
  seen: Map<number, Seen>; // where they last saw things, which may no longer be true
  task: Wish | null;
  options: Wish[]; // the best few, for showing
  avoid: Map<string, number>; // what just failed, and until when to leave it alone
  freeze: number; // startled, standing still until then
  scared: number; // had a fright, and is not over it until then
  lost: number; // does not know how, until then
  after: Map<string, number>; // what they have shown they want, and until when that is no news
  even: number; // just hit someone who had it coming
  home: P2;
  dir: P2;
  sight: number; // metres
  bond: Map<number, number>; // how much they like whom, by id. 0 a stranger, 1 a friend
  boss: Entity | null; // who they go along with
  order: Order | null;
  errand?: { to: P2; after: number }; // where they are going, whatever happens, and from when
  heard: { p: P2; t: number; loud: number } | null; // what they have not looked into yet
}

/** What is being pointed at: a thing, a piece of something that stands there, or only a place. */
export interface Aim {
  target: Entity | null;
  piece: string | null;
  point: P2;
  level?: P2; // where the line of sight is as high as their feet, if it goes on down from there
}

/** One thing to do: take that, put what they have there, or whatever else there is to do with it. See chains.ts. */
export interface Step extends Aim {
  kind?: Look; // to take: another of these does as well
  out?: Entity; // and what it is taken out of
  put?: boolean; // to put what they have there
  lay?: Rest | null; // how something heavy would lie there
}

/** Something for a crew to do, by as many as it needs. See jobs.ts. */
export interface Job extends Aim {
  why: 'sent' | 'copy'; // told to, or because the one they follow does
  what: 'sent' | 'lift' | 'fight'; // sent: the target decides
  since: number; // when it began, or was last seen to matter
  by?: number; // who said so
  no: Set<number>; // who gave up on it, by id
  steps?: Step[]; // this, then that. The first is the target itself
  ring?: boolean; // and round again, until they are called
  at?: number; // which step they are on, if they do it together
  over?: Entity; // something heavy that is where it should be
}

/** How something heavy will lie. */
export interface Rest extends P2 {
  y: number; // of what it lies on
  yaw: number; // of its long side
  over: boolean; // over a gap
  from: P2; // where they line it up first
}

/** What someone is at. The target decides how. Only a point: go there and stay. */
export interface Order extends Aim {
  job?: Job; // from the list of their crew. Without: theirs alone
  since: number;
  stuck: number; // seconds without knowing how
  had: boolean; // they have had hold of it
  far?: number; // how close they have got something heavy
  goal?: P2; // to where
  at?: number; // which step of the job they are on
  put?: boolean; // and it is to put what they have there
}

/** How a guard is. */
export type Alert = 'idle' | 'look' | 'hunt' | 'dizzy';

/** What a guard has besides what everyone has. */
export interface Mind {
  state: Alert;
  until: number;
  goal: P2 | null; // what they are having a look at
  foe: Entity | null;
  alarm: number; // 0 calm, 1 certain
  seenAt: number;
  last: P2; // where the foe was last seen
  heard: number;
}

export interface Entity {
  id: number;
  name: string;
  look: Look;
  color?: string;
  dead?: boolean;
  body?: Body;
  walker?: Walker;
  side?: string; // whose they are. Those of nobody's are after nobody, and nobody is after them
  item?: Item;
  gear?: Gear;
  source?: Source;
  sail?: number; // square metres of cloth
  gas?: number; // seconds of it, under pressure
  jet?: boolean; // it is getting out
  glued?: number; // litres of glue on it
  van?: Van;
  bed?: { slots: [number, number, number][]; items: (Entity | null)[]; hold: number }; // hold: the knock it takes to throw the load off
  cart?: { hitches: P3[]; spin: number };
  grips?: Entity[]; // everybody who has hold of it
  rope?: Rope;
  pail?: { rim: number; height: number };
  liquid?: Liquid;
  wet?: Wet;
  home?: P2; // where it belongs
  stuff?: Stuff; // what it is made of, and how hot that is
  at?: Vector3; // where it is, if it has no body
  piece?: Box[]; // something that stands there and is on fire
  trunk?: { h: number; t: number }; // a tree on its way down
  mind?: Mind;
  agent?: Agent;
  telling?: Telling; // while they tell others what to do
  jobs?: Job[]; // what there is to do for those who go along with them
  reserved?: { by: Entity; until: number };
}

export type With<K extends keyof Entity> = Entity & Required<Pick<Entity, K>>;

export interface Events {
  sound: Made & { p: P2; r: number }; // r: metres it carries
  step: { who: Entity; rough: number; side: number };
  trip: { who: Entity };
  fell: { who: Entity };
  rose: { who: Entity };
  jumped: { who: Entity };
  landed: { who: Entity; hard: number };
  lit: { who: Entity };
  out: { who: Entity };
  ash: { who: Entity };
  switched: { who: Entity | null; item: Entity };
  shocked: { who: Entity };
  boom: { at: Vector3; hot: boolean };
  startled: { who: Entity; hard: number };
  pleased: { who: Entity };
  kicked: { who: Entity };
  shaken: { x: number; y: number; z: number };
  acted: { who: Entity; id: ActionId; target: Entity; outcome: 'started' | 'done' | 'interrupted' };
  splashed: { who: Entity; hard: number };
  balked: { who: Entity }; // will not go into the water
  spilled: { from: Entity; at: Vector3; amount: number; what: Fluid };
  leaks: { item: Entity };
  stolen: { item: Entity; by: Entity; from: Entity };
  cross: { who: Entity; with: Entity };
  hurt: { who: Entity; by: Entity | null; amount: number };
  died: { who: Entity };
  taken: { item: Entity; by: Entity };
  broke: { item: Entity };
  gave: { p: P3; look: Look }; // part of something that stood
  snapped: { rope: Entity };
  hoisted: { item: Entity }; // enough hands on it: it is off the ground
  swung: { who: Entity };
  alarmed: { who: Entity };
  frightened: { who: Entity; by: Entity };
  wants: { who: Entity; what: What }; // has set off after something of their own accord
  crash: { who: Entity; hard: number };
  lost: { item: Entity };
  judged: { goal: Goal };
  won: { who: Entity; to: Entity }; // they would come along if asked
  joined: { who: Entity; to: Entity };
  called: { who: Entity };
  sent: { who: Entity; by: Entity };
  baffled: { who: Entity };
  failed: { by: Entity; step: Step; why: string }; // something that was told could not be done
}

/** Name and data together, so checking the name tells the compiler what the data is. */
export type EventArgs = { [K in keyof Events]: [name: K, data: Events[K]] }[keyof Events];

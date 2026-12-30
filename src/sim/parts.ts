// What things are made of. An entity is a bag of these parts; a rule looks for parts, never for a kind of thing.
import type { Telling } from './talk';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Vector3, Quaternion } from 'three';
import type { Box } from './land';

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

export type ItemKind =
  'wood' | 'fuel' | 'food' | 'crate' | 'bucket' | 'mop' | 'rope' | 'beam' | 'slab' | 'tank' | Toy | Remains | 'living';

/** Left over from the buildings and the machines. */
export type Toy = 'drum' | 'tarp' | 'lifter' | 'lamp' | 'siren' | 'winch' | 'wheel';

/** What is left of a brute and of a guard. */
export type Remains = 'carcass' | 'hull';

/** Which model it is drawn with, and which line of MATTER it follows. */
export type Look =
  | Exclude<ItemKind, 'living'>
  | MonsterKind
  | 'person'
  | 'goblin'
  | 'maker'
  | 'van'
  | 'bike'
  | 'hauler'
  | 'cart'
  | 'blaze'
  | 'trunk'
  | 'wet'
  | 'zone';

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
  | 'absorb'
  | 'transfer'
  | 'scoop'
  | 'douse'
  | 'light'
  | 'eat'
  | 'refuel'
  | 'stoke'
  | 'open'
  | 'give'
  | 'switch'
  | 'climb'
  | 'mount'
  | 'dismount'
  | 'agree';

/** What something does while it is switched on. */
export interface Gear {
  on: boolean;
  lifts?: number; // kilos
  shines?: number; // metres
  loud?: number; // metres it is heard
  reels?: number; // metres of rope a second
}

export interface Item {
  kind: ItemKind;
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

/** What someone is like. Everyone has these, monsters too. */
export interface Temper {
  work: number;
  tidy: number;
  care: number;
  haste: number;
  obey: number; // how well they take orders
  grab: number; // how much they want what is not theirs
  shy: number; // how much they keep away from strangers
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
  chill: number; // how much the cold gets to them
  shelter?: { is: boolean; next: number }; // whether anything keeps the wind off, and when to look again
  named?: number; // the id of whoever they last called alone. The next order is theirs
  legs: {
    x: number;
    z: number;
    next: number;
    still: number;
    path: P2[];
    pathAt: number;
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
  hurtBy: Entity | null;
  hurtAt: number; // and when
  might: number; // how hard they hit for their weight
  mortal?: boolean; // people are only knocked out, but not whoever is at the head of his place
}

/** Where a rope is tied. Things by id, for they may be far away. Without one it is a point on the ground, or a tree. */
export interface End {
  id: number | null;
  p: P3;
  tree?: string;
}

/** The end that is not tied is wherever the rope itself is: on the ground, in a hand, in the back of a van. */
export interface Rope {
  a: End | null;
  b: End | null;
  long: number;
  strain: number; // newtons
  line: Vector3[] | null; // where it runs: its ends, and the edge it lies over
}

export interface Van {
  seats: number; // how many of the places in it are seats. The first one drives
  fuel: number;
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
  off?: boolean; // there is none on that hub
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
  kindling?: boolean; // can be lit by hand, and is meant to burn
  edible?: boolean;
  fuels?: boolean; // runs a vehicle, and goes off when it has burned
  holds?: boolean; // breaks open, and something falls out
} // catches: heat it takes. lasts: seconds it burns. size: how big a fire it makes. slow: seconds to warm through

export interface Stuff extends Matter {
  heat: number;
  burning: boolean;
  left: number;
  done: number;
  wet: number;
  by: Entity | null;
} // done: seconds spent cooking

export interface Wet {
  amount: number;
  by: Entity | null;
  pool?: string; // the region the seed poured it for
} // litres, and who spilled it

interface Seen {
  e: Entity;
  x: number;
  z: number;
}

/** What can be had, carried and gone without. */
export type Goods = 'wood' | 'fuel' | 'food' | 'crate' | 'rope' | 'beam' | 'slab';

/** What someone is after in the end: a thing, some of a kind, a fire there may not be yet, a tree, or a place that stands out. */
export type What = Entity | Goods | 'fire' | 'tree' | 'tower';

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
  aside?: { p: P2; until: number }; // they got stuck, and try it from over there
  trek: Trek | null; // out for whoever they live with
  drives?: number; // what they are out with, by id, while nobody sees them
  after: Map<string, number>; // what they have shown they want, and until when that is no news
  even: number; // just hit someone who had it coming
  home: P2;
  side: string; // who they belong with, by id: a camp, or whoever they live with. '' if nobody
  knows: number[]; // what they have seen or been told, by fact id. Their side has it once they are home (news.ts)
  dir: P2;
  sight: number; // metres
  bond: Map<number, number>; // how much they like whom, by id. 0 a stranger, 1 a friend
  boss: Entity | null; // who they go along with
  order: Order | null;
  want: Want | null;
  trip: Trip | null;
  shut: Map<number, { at: P3; until: number }>; // ways they have seen to be blocked, and where
  asked?: number; // when they last looked over to where what they ask for is
  tell: number; // when they stopped to show where they are off to
  turn?: { t: number; to: P2 }; // and when they look up from what is in the way, to where they wanted to be
  likes: ItemKind | null;
  fears: Fear | null;
}

/** Out to fetch something, or to bring some to another camp and come back with something of theirs. */
export interface Trek {
  kind: Goods;
  to: P2;
  via: P2[]; // the points on the way there
  town: string | null; // where it goes. Null: to look for some
  toll?: boolean; // to take it from there, without asking
  moves?: boolean; // to stay there
  back: boolean; // on the way home
  after?: { id: number; t: number }; // what they are trying to get at, and since when
  since: number;
}

/** How someone wants the world to be, however long it takes. Never how to get there: that is worked out again and again. */
export interface Want {
  /** reach: to be there. keep: that it stays theirs. bring: to bring something back to it, whoever has it now. */
  what: 'reach' | 'keep' | 'bring';
  p: P2;
  about: What;
  since: number;
  rest: number; // they have run out of ideas, and leave it be until then
  roams?: boolean; // once there, it is on to the next
}

/** The way they mean to take, for now. */
export interface Trip {
  to: P2;
  legs: { pts: P2[]; way: number }[]; // way: which one of those there are, or -1 across the wild
  close: number; // how much of this leg was left at best
  since: number; // and when that was
  seen: number; // when they last went on with it
}

export type Fear = 'fire' | 'dark' | 'noise';

/** What is being pointed at: a thing, a tree, or only a place. */
export interface Aim {
  target: Entity | null;
  tree: string | null;
  point: P2;
  level?: P2; // where the line of sight is as high as their feet, if it goes on down from there
}

/** One thing to take, or where to put what they have. See chains.ts. */
export interface Step extends Aim {
  kind?: ItemKind; // to take: another of these does as well
  lay?: Rest | null; // how something heavy would lie there
}

/** Something for a crew to do, by as many as it needs. See jobs.ts. */
export interface Job extends Aim {
  why: 'sent' | 'copy' | 'habit'; // told to, because the one they follow does, or by themselves
  what: 'sent' | 'lift' | 'gather' | 'fight' | 'feed' | 'watch' | 'cook'; // sent: the target decides
  since: number; // when it began, or was last seen to matter
  by?: number; // who said so
  kind?: ItemKind; // what to gather
  put?: Set<number>; // which of it has been brought already, by id
  slots?: Map<number, number>; // where each thing they unload goes, by id
  into?: Entity; // and what it is loaded into
  no: Set<number>; // who gave up on it, by id
  steps?: Step[]; // this, there, that, there. The first is the target itself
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

export type MonsterKind = 'guard' | 'brute' | 'mimic';

export type MonsterState = 'idle' | 'look' | 'hunt' | 'roar' | 'charge' | 'dizzy' | 'crate';

/** What a monster has besides what everyone has. */
export interface Mind {
  kind: MonsterKind;
  state: MonsterState;
  until: number;
  goal: P2 | null; // what they are having a look at
  foe: Entity | null;
  alarm: number; // 0 calm, 1 certain
  seenAt: number;
  last: P2; // where the foe was last seen
  next: number;
  dir: P2;
  visitor: boolean; // came out at night, gone in the morning
  kept: number; // seconds a mimic has been carried about
  heard: number;
  self: Agent | null; // who a mimic is, while it is a crate
}

export interface Entity {
  id: number;
  name: string;
  look: Look;
  color?: string;
  dead?: boolean;
  touched?: boolean; // somebody or something moved it, so it is no longer as the seed made it
  body?: Body;
  walker?: Walker;
  item?: Item;
  kilos?: number; // of fuel left in it
  store?: number; // and how many it has room for, if it is open
  gear?: Gear; // what it does when it is switched on
  sail?: number; // square metres of cloth
  tyre?: true; // a wheel that is on nothing
  van?: Van;
  bed?: { slots: [number, number, number][]; items: (Entity | null)[]; hold: number }; // hold: the knock it takes to throw the load off
  cart?: { hitches: P3[]; spin: number };
  grips?: Entity[]; // everybody who has hold of it
  rope?: Rope;
  pail?: { rim: number; height: number };
  liquid?: { amount: number; capacity: number; dry: number };
  tool?: { rate: number; radius: number };
  wet?: Wet;
  was?: number; // whose body it is, by id
  goods?: boolean; // wanted at a marking
  home?: P2; // where it belongs
  zone?: { half: number; wanted: boolean; have: number; total: number; settled: number };
  stuff?: Stuff; // what it is made of, and how hot that is
  at?: Vector3; // where it is, if it has no body
  tree?: Box[]; // a standing tree that is on fire
  maker?: { holds: number; due: number; next: number }; // what makes little ones: how many it has left, how many are on their way out, and when
  trunk?: { h: number; t: number }; // a tree on its way down
  mind?: Mind;
  agent?: Agent;
  telling?: Telling; // while they tell others what to do
  jobs?: Job[]; // what there is to do for those who go along with them
  reserved?: { by: Entity; until: number };
}

export type With<K extends keyof Entity> = Entity & Required<Pick<Entity, K>>;

export interface Events {
  town: {
    what: 'found' | 'nothing' | 'sent' | 'brought' | 'came' | 'left' | 'over' | 'toll' | 'took';
    town: string;
    kind?: Goods;
  }; // how a camp gets on // somebody comes to live in a spot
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
  cooked: { item: Entity };
  fitted: { who: Entity; by: Entity | null; at: Vector3 }; // a wheel went on
  switched: { who: Entity; item: Entity };
  fuelled: { who: Entity; by: Entity | null }; // a vehicle or a machine got some, and who had it last
  boom: { at: Vector3 };
  startled: { who: Entity; hard: number };
  pleased: { who: Entity };
  kicked: { who: Entity };
  shaken: { x: number; y: number; z: number };
  acted: { who: Entity; id: ActionId; target: Entity; outcome: 'started' | 'done' | 'interrupted' };
  splashed: { who: Entity; hard: number };
  balked: { who: Entity }; // will not go into the water
  spilled: { from: Entity; at: Vector3; amount: number };
  stolen: { item: Entity; by: Entity; from: Entity };
  order: { zone: Entity };
  cross: { who: Entity; with: Entity; why: string; over?: Look }; // over: what they show for it
  hurt: { who: Entity; by: Entity | null; amount: number };
  died: { who: Entity };
  taken: { item: Entity; by: Entity };
  broke: { item: Entity };
  tied: { who: Entity; to: Entity | null };
  snapped: { rope: Entity };
  gaveWay: { p: P3; by: Entity | null }; // a bridge
  hoisted: { item: Entity }; // enough hands on it: it is off the ground
  asks: { who: Entity }; // for something, of you
  agreed: { who: Entity; by: Entity; yes: boolean }; // you will do what they ask, or no longer
  settled: { side: string; how: 'done' | 'broken' | 'over' }; // what became of what a side asked for
  swung: { who: Entity };
  woke: { who: Entity };
  alarmed: { who: Entity };
  frightened: { who: Entity; by: Entity };
  wants: { who: Entity; what: What }; // has set off after something of their own accord
  crash: { who: Entity; hard: number };
  lost: { item: Entity };
  found: { name: string };
  say: { text: string };
  won: { who: Entity; to: Entity }; // they would come along if asked
  joined: { who: Entity; to: Entity };
  parted: { who: Entity; from: Entity; why: string };
  called: { who: Entity; all: boolean };
  sent: { who: Entity; by: Entity };
  baffled: { who: Entity };
  blocked: { who: Entity; at: P3 }; // sees that this way does not go on
  arrived: { who: Entity }; // where they wanted to be all along
  gaveUp: { who: Entity }; // on what they want, for a while
  perished: Record<string, never>;
}

/** Name and data together, so checking the name tells the compiler what the data is. */
export type EventArgs = { [K in keyof Events]: [name: K, data: Events[K]] }[keyof Events];

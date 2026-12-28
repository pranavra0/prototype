// What things are made of. An entity is a bag of these parts; a rule looks for parts, never for a kind of thing.
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Vector3, Quaternion } from 'three';
import type { Box } from './land';

export type P2 = { x: number; z: number };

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
}

export type ItemKind = 'wood' | 'fuel' | 'food' | 'crate' | 'bucket' | 'mop';

/** Which model it is drawn with, and which line of MATTER it follows. */
export type Look = ItemKind | MonsterKind | 'person' | 'van' | 'cart' | 'blaze' | 'trunk' | 'wet' | 'zone';

export type ActionId =
  | 'pickup'
  | 'putdown'
  | 'load'
  | 'enter'
  | 'tow'
  | 'release'
  | 'upright'
  | 'topple'
  | 'absorb'
  | 'transfer'
  | 'scoop'
  | 'douse'
  | 'light'
  | 'eat'
  | 'refuel'
  | 'open';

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
  towing: Entity | null;
  acting: Acting | null; // carry: how many things at once
  temper: Temper;
  mood: Map<number, number>; // mood: how cross they are with whom, by id
  legs: { x: number; z: number; next: number; still: number; path: P2[]; pathAt: number };
  strength: number;
  whole: number;
  out: number; // out: seconds left of being knocked out
  hitAt: number;
  hurtBy: Entity | null;
}

export interface Van {
  driver: Entity | null;
  fuel: number;
  charge: number;
  near: boolean;
  bursting: boolean;
  throttle: number;
  input: { go: number; turn: number; up: boolean };
}

export interface Matter {
  catches: number;
  lasts: number;
  size: number;
  slow: number;
  machine?: boolean; // water shorts it, and too much heat ruins it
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
} // litres, and who spilled it

interface Seen {
  e: Entity;
  x: number;
  z: number;
}

/** Something a person could do next. 'shove' is not an action on a thing, it is what fists are for. */
export interface Wish {
  key: string; // what it is for, so they can tell whether they are still doing the same thing
  id: ActionId | 'shove' | null; // null: just go there
  target: Entity | null;
  point: P2 | null;
  score: number;
  say: string;
  run?: boolean;
}

export interface Agent {
  next: number; // when they think again
  seen: Map<number, Seen>; // where they last saw things, which may no longer be true
  task: Wish | null;
  options: Wish[]; // the best few, for showing
  avoid: Map<string, number>; // what just failed, and until when to leave it alone
  freeze: number; // startled, standing still until then
  even: number; // just hit someone who had it coming
  home: P2;
  dir: P2;
}

export type MonsterKind = 'guard' | 'brute' | 'goblin' | 'mimic';

export type MonsterState = 'round' | 'look' | 'hunt' | 'idle' | 'roar' | 'charge' | 'dizzy' | 'flee' | 'crate';

export interface Mind {
  kind: MonsterKind;
  home: P2;
  state: MonsterState;
  until: number;
  goal: P2 | null;
  foe: Entity | null;
  prey: Entity | null;
  alarm: number; // 0 calm, 1 certain
  seenAt: number;
  last: P2; // where the foe was last seen
  next: number;
  dir: P2;
  visitor: boolean; // came out at night, gone in the morning
  kept: number; // seconds a mimic has been carried about
  heard: number;
}

export interface Entity {
  id: number;
  name: string;
  look: Look;
  color?: string;
  dead?: boolean;
  asleep?: boolean; // too far away to matter
  body?: Body;
  walker?: Walker;
  item?: Item;
  van?: Van;
  bed?: { slots: [number, number, number][]; items: (Entity | null)[]; hold: number }; // hold: the knock it takes to throw the load off
  cart?: { by: Entity | null; hitches: P3[]; hitch: P3; spin: number };
  pail?: { rim: number; height: number };
  liquid?: { amount: number; capacity: number; dry: number };
  tool?: { rate: number; radius: number };
  wet?: Wet;
  goods?: boolean; // wanted at a marking
  home?: P2; // where it belongs
  zone?: { half: number; wanted: boolean; have: number; total: number; settled: number };
  stuff?: Stuff; // what it is made of, and how hot that is
  at?: Vector3; // where it is, if it has no body
  tree?: Box[]; // a standing tree that is on fire
  trunk?: { h: number; t: number }; // a tree on its way down
  mind?: Mind;
  agent?: Agent;
  reserved?: { by: Entity; until: number };
  inside?: Entity | null; // the van someone is sitting in
}

export type With<K extends keyof Entity> = Entity & Required<Pick<Entity, K>>;

export interface Events {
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
  boom: { at: Vector3 };
  startled: { who: Entity; hard: number };
  pleased: { who: Entity };
  kicked: { who: Entity };
  shaken: { x: number; y: number; z: number };
  acted: { who: Entity; id: ActionId; target: Entity; outcome: 'started' | 'done' | 'interrupted' };
  spilled: { from: Entity; at: Vector3; amount: number };
  stolen: { item: Entity; by: Entity; from: Entity };
  order: { zone: Entity };
  cross: { who: Entity; with: Entity; why: string };
  hurt: { who: Entity; by: Entity | null; amount: number };
  died: { who: Entity };
  taken: { item: Entity; by: Entity };
  broke: { item: Entity };
  swung: { who: Entity };
  woke: { who: Entity };
  alarmed: { who: Entity };
  crash: { who: Entity; hard: number };
  lost: { item: Entity };
  found: { name: string };
  say: { text: string };
  passedOut: Record<string, never>;
}

/** Name and data together, so checking the name tells the compiler what the data is. */
export type EventArgs = { [K in keyof Events]: [name: K, data: Events[K]] }[keyof Events];

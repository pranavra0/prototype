// What things are made of. An entity is a bag of these parts; a rule looks for parts, never for a kind of thing.
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Quaternion, Vector3 } from 'three';
import type { Telling } from './talk';

/** on: how high, if it is not on the ground there. lay: how something would lie there. */
export type P2 = { x: number; z: number; on?: number; lay?: Pose };

export interface Pose {
  pos: Vector3;
  q: Quaternion;
}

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
  round?: 'x' | 'y'; // about which of its axes
}

/** Which model it is drawn with, and which line of MATTER it follows. */
export type Look = 'load' | 'log' | 'drum' | 'wheel' | 'rope' | 'brazier' | 'spear' | 'person';

export type ActionId =
  'pickup' | 'putdown' | 'set' | 'light' | 'bind' | 'tie' | 'peg' | 'round' | 'untie' | 'give' | 'throw' | 'climb';

export interface Item {
  kind: Look;
  in: Entity | null; // whoever has it on their back
  thrown: { by: Entity; t: number } | null;
}

export interface Acting {
  id: ActionId;
  target: Entity;
  point: P2 | null;
  t: number;
}

/** What someone is like, 0 to 1. All of them show in what they do. */
export interface Temper {
  brave: number; // goes into deep water
  care: number; // looks where they are going
  haste: number; // runs
  obey: number; // how well they take orders
}

export interface Walker {
  walk: number;
  run: number;
  lift: number; // lift: how far the body floats above its feet, so it can step over things
  yaw: number;
  want: { x: number; z: number; hurry: number; careful: boolean; jump: boolean; face: P2 | null; haul: number }; // haul: 1 pulls in the line in their hands, -1 pays it out
  phase: number;
  side: number; // steps taken
  lean: P2;
  state: 'up' | 'down' | 'rising';
  t: number;
  from: Quaternion;
  grounded: boolean;
  rides: Entity | null; // what they stand on, if it has wheels
  air: number;
  jumped: number;
  accel: P2;
  q: Quaternion;
  bob: number;
  tip: P2;
  gaze: Vector3 | null;
  gazeUntil: number; // the hop in each step, and what has their attention
  load: Entity[]; // what they have, with all that is tied to it. The last of it is what they took
  climb?: number; // the rope they are on, by id
  let?: number; // the last thing they let go of, by id
  climbed: number; // metres they have pulled themselves up since they last stood
  pull: P3; // the speed a rope gives them each second
  tripped: number;
  acting: Acting | null;
  temper: Temper;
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
    shut?: (P2 & { until: number })[]; // where there was no getting through
  };
  strength: number;
  whole: number;
  hitAt: number;
  called: number; // when they last called for somebody
}

/** Where a rope is tied. Things by id, for they may be far away. Without one it is a point on the ground, or a tree. */
export interface End {
  id: number | null;
  p: P3;
}

/** The end that is not tied is wherever the rope itself is: on the ground, or in a hand. */
export interface Rope {
  a: End | null;
  b: End | null;
  round?: End[]; // what it runs round on the way from one to the other, and slides on
  long: number;
  whole: number; // how long all of it is
  strain: number; // newtons
  line: Vector3[] | null; // where it runs: its ends, and every corner in between
}

/** Two things that are one now. Both have it. See lashing.ts. */
export interface Tie {
  a: Entity;
  b: Entity;
  at: [Vector3, Vector3]; // the same place, as each of them sees it
  joint: RAPIER.ImpulseJoint;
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

interface Seen {
  e: Entity;
  x: number;
  z: number;
}

/** Something a person could do next. */
export interface Wish {
  key: string; // what it is for, so they can tell whether they are still doing the same thing
  id: ActionId | null; // null: just go there
  target: Entity | null;
  point: P2 | null;
  score: number;
  run?: boolean;
}

export interface Agent {
  next: number; // when they think again
  seen: Map<number, Seen>; // where they last saw things, which may no longer be true
  task: Wish | null;
  avoid: Map<string, number>; // what just failed, and until when to leave it alone
  freeze: number; // startled, standing still until then
  lost: number; // does not know how, until then
  sight: number; // metres
  boss: Entity; // who they go along with
  order: Order | null;
}

/** What is being pointed at: a thing, or only a place. */
export interface Aim {
  target: Entity | null;
  point: P2; // of a thing, the spot on it
  level?: P2; // where the line of sight is as high as their feet, if it goes on down from there
}

/** One thing to do: take that, put what they have there, or whatever else there is to do with it. See chains.ts. */
export interface Step extends Aim {
  kind?: Look; // to take: another of these does as well
  put?: boolean; // to put what they have there
  id?: ActionId; // the other thing there is to do with it, as when you hold the key
}

/** Something for a crew to do, by as many as it needs. See jobs.ts. */
export interface Job extends Aim {
  since: number; // when it began
  by?: number; // who said so
  no: Set<number>; // who gave up on it, by id
  steps?: Step[]; // this, then that. The first is the target itself
  ring?: boolean; // and round again, until they are called
  at?: number; // which step they are on, if they do it together
}

/** What someone is at. The target decides how. Only a point: go there and stay. */
export interface Order extends Aim {
  job?: Job; // from the list of their crew. Without: theirs alone
  since: number;
  stuck: number; // seconds without knowing how
  had: boolean; // they have had hold of it
  at?: number; // which step of the job they are on
  put?: boolean; // and it is to put what they have there
  id?: ActionId; // and this is how
}

export interface Entity {
  id: number;
  name: string;
  look: Look;
  color?: string;
  dead?: boolean;
  body: Body;
  walker?: Walker;
  item?: Item;
  ties?: Tie[]; // what it is one with
  rope?: Rope;
  stuck?: { joint: RAPIER.ImpulseJoint; into: Entity | null }; // thrown into that, or the ground. See sharp.ts
  fire?: { on: boolean; heat: number; left: number }; // it burns, or would. left: seconds
  axle?: boolean; // it turns on whatever it is tied to
  seed?: string; // where it lay when the land was made, if it did. See scatter.ts
  agent?: Agent;
  telling?: Telling; // while they tell others what to do
  jobs?: Job[]; // what there is to do for those who go along with them
  reserved?: { by: Entity; until: number };
}

export type With<K extends keyof Entity> = Entity & Required<Pick<Entity, K>>;

export interface Events {
  sound: Made & { p: P2; r: number }; // r: metres it carries
  step: { who: Entity; rough: number; side: number };
  skid: { who: Entity };
  trip: { who: Entity };
  fell: { who: Entity };
  rose: { who: Entity };
  jumped: { who: Entity };
  landed: { who: Entity; hard: number };
  startled: { who: Entity; hard: number };
  pleased: { who: Entity };
  kicked: { who: Entity };
  acted: { who: Entity; id: ActionId; target: Entity; outcome: 'started' | 'done' | 'interrupted' };
  splashed: { who: Entity; hard: number };
  balked: { who: Entity }; // will not go into the water
  hurt: { who: Entity; amount: number };
  taken: { item: Entity; by: Entity };
  tied: { at: Vector3 }; // two things are one now
  parted: { at: Vector3 }; // and that was too much for the knot
  stuck: { who: Entity }; // point first, in something
  snapped: { rope: Entity };
  lit: { who: Entity };
  out: { who: Entity }; // of a fire
  ash: { at: Vector3 }; // nothing is left of it
  swung: { who: Entity };
  crash: { who: Entity; hard: number };
  called: { who: Entity };
  sent: { who: Entity; by: Entity };
  baffled: { who: Entity };
  failed: { by: Entity; step: Step; why: string }; // something that was told could not be done
  reached: { light: number }; // the load is at the light
}

/** Name and data together, so checking the name tells the compiler what the data is. */
export type EventArgs = { [K in keyof Events]: [name: K, data: Events[K]] }[keyof Events];

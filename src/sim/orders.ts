// Call and send. Whoever gives an order only says who and where. What to do there is up to the target, and how is up to them.
import type { Aim, Entity, Job, P2, P3 } from './parts';
import { RULES } from './rules';
import { type World, at, flat, seat, driver } from './world';
import { join, trusts } from './bonds';
import { drop, inHands } from './hands';
import { interrupt } from './actions';
import { canLift } from './hands';
import { close, on, party, post } from './jobs';

/** Shout for one of them, or for everybody. It is a noise like any other. Gives back who came. */
export function call(w: World, who: Entity, one: Entity | null = null) {
  w.noise(at(who), one ? 12 : 22, who);
  w.emit('called', { who, all: !one });
  who.walker!.named = one?.id;
  if (!one) who.jobs = undefined;
  const came: Entity[] = [];
  for (const e of one ? [one] : w.with('agent')) {
    if (!e.agent || e === who || flat(at(e), at(who)) > RULES.heard || e.walker!.out > 0) continue;
    e.walker!.gaze = at(who).clone();
    e.walker!.gazeUntil = w.t + 1.5;
    if (!trusts(e, who)) continue;
    if (e.item?.in?.bed && !seat(e)) drop(w, e);
    interrupt(w, e);
    dismiss(w, who, e);
    join(w, e, who);
    came.push(e);
  }
  return came;
}

/** That one is called off it. If nobody is left, it is over. */
function dismiss(w: World, boss: Entity, e: Entity) {
  const job = e.agent!.order?.job;
  if (!job) return;
  job.no.add(e.id);
  if (job.why !== 'sent') return;
  job.full = true;
  if (on(w, boss, job).length < 2) close(boss, job);
}

/** Points at something, and as many go as it needs, or everyone. If some give up, others take over. Gives back who went. */
export function point(w: World, boss: Entity, aim: Aim, all = false): Entity[] {
  const go = party(w, boss, aim, all);
  if (!go.length) return go;
  const job = post(boss, { ...aim, why: 'sent', what: 'sent', since: w.t, no: new Set() });
  job.since = w.t;
  if (all) job.all = true;
  for (const e of go) send(w, boss, e, aim, job);
  return go;
}

/** Tells one person. job: if others may help. */
export function send(w: World, boss: Entity, e: Entity, aim: Aim, job?: Job) {
  const A = e.agent!,
    { obey } = e.walker!.temper;
  boss.walker!.named = undefined;
  interrupt(w, e);
  A.order = { target: aim.target, tree: aim.tree, point: aim.point, since: w.t, stuck: 0, had: false, job };
  A.task = null;
  A.next = 0;
  A.freeze = w.t + 0.1 + (1 - obey) * 0.9; // the less they care for orders, the longer they look at you first
  e.walker!.gaze = at(boss).clone();
  e.walker!.gazeUntil = A.freeze;
  w.emit('sent', { who: e, by: boss });
}

/** What someone would do there, in a word or two. */
export function job(e: Entity, { target: t, tree }: Aim) {
  const v = seat(e);
  if (v && t !== v && !tree) return t ? `drive to the ${t.name}` : 'drive there';
  if (tree) return 'knock it down';
  if (!t) return 'stay there';
  if (t.stuff?.burning && !(t.stuff.kindling && t.item)) return 'put it out';
  if (t.stuff?.burning) return 'feed the fire';
  if (t.walker) return inHands(e)?.item ? `give it to ${t.name}` : `hit ${t.name}`;
  if (inHands(e)?.rope && !(t.item && canLift(e, t))) return `tie rope to the ${t.name}`;
  if (t.van && !inHands(e)?.item)
    return driver(t) || t.grips?.length ? `help with the ${t.name}` : `get in the ${t.name}`;
  if (t.bed) return inHands(e)?.item ? `load the ${t.name}` : 'bring the cart';
  return t.item ? (canLift(e, t) ? `fetch the ${t.name}` : `help with the ${t.name}`) : 'stay there';
}

/** What the line of sight runs into: the ground, or anything else that never moves. */
const wall = (w: World, who: Entity, from: P3, dir: P3, range: number) =>
  w.phys.castRay(
    w.ray(from, dir),
    range,
    true,
    undefined,
    undefined,
    undefined,
    who.body!.rb,
    c => c.parent()?.isFixed() ?? true,
  );

/** How far along the line of sight something is, and how far its edge is off it for that distance. */
function offLine(e: Entity, from: P3, dir: P3) {
  const { pos, half } = e.body!,
    d = { x: pos.x - from.x, y: pos.y - from.y, z: pos.z - from.z },
    along = d.x * dir.x + d.y * dir.y + d.z * dir.z,
    size = Math.max(half.x, half.y),
    off = Math.max(0, Math.hypot(d.x - dir.x * along, d.y - dir.y * along, d.z - dir.z * along) - size) / along;
  return { along, off };
}

/** The one someone looks straight at, near enough to hear them. Nobody, if it is only close. */
export function lookedAt(w: World, who: Entity, from: P3, dir: P3): Entity | null {
  const far = wall(w, who, from, dir, 45)?.timeOfImpact ?? 45;
  let best: Entity | null = null,
    near = far + 1.5;
  for (const e of w.with('agent')) {
    if (e === who || e.item?.in === who || !e.body || flat(at(e), at(who)) > RULES.heard) continue;
    const { along, off } = offLine(e, from, dir);
    if (along < 1 || along > near || off > 0.02) continue; // about a degree
    near = along;
    best = e;
  }
  return best;
}

/** Whatever is nearest the line of sight, else a tree on it, else the ground it meets. */
export function aimAt(w: World, who: Entity, from: P3, dir: P3, range = 45): Aim | null {
  const hit = wall(w, who, from, dir, range),
    far = hit ? hit.timeOfImpact : range;
  let target: Entity | null = null,
    best = 0.09; // about five degrees
  for (const e of w.entities.values()) {
    if (e === who || !e.body || e.item?.in || e.trunk || e.agent?.boss === who) continue;
    const { along, off } = offLine(e, from, dir);
    if (along < 1 || along > far + 1.5) continue;
    if (off < best) {
      best = off;
      target = e;
    }
  }
  if (target) return { target, tree: null, point: { x: target.body!.pos.x, z: target.body!.pos.z } };
  if (!hit) return null;
  const p = { x: from.x + dir.x * far, z: from.z + dir.z * far },
    trunk = w.land.boxesNear(p, 1.6).find(b => b.tree);
  return trunk
    ? { target: null, tree: trunk.tree!, point: { x: trunk.x, z: trunk.z } }
    : { target: null, tree: null, point: p };
}

/** Where things are brought: the nearest fire, or whoever asked. */
export function campFor(w: World, e: Entity): P2 {
  const boss = e.agent!.boss,
    p = boss ? at(boss) : at(e);
  const near = w.camps.filter(c => flat(c.p, p) < 40).sort((a, b) => flat(a.p, p) - flat(b.p, p))[0];
  return near?.p ?? { x: p.x, z: p.z };
}

/** How long this one will stand where they were put. */
export const patience = (e: Entity) => RULES.patience * (1 + e.walker!.temper.obey * 5);

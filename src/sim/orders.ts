// Call and send. Whoever gives an order only says who and where. What to do there is up to the target, and how is up to them.
import { Quaternion, Vector3 } from 'three';
import type { Aim, Entity, Job, P2, P3 } from './parts';
import { RULES } from './rules';
import { type World, at, flat, seat, driver } from './world';
import { join, trusts, warmTo } from './bonds';
import { pleads } from './missions';
import { drop, inHands } from './hands';
import { ACTIONS, interrupt, useOn } from './actions';
import { canLift } from './hands';
import { close, on } from './jobs';
import { fits, foe } from './chains';
import { restAt } from './carrying';

/** Shout for one of them, or for everybody. It is a noise like any other. Gives back who came. */
export function call(w: World, who: Entity, one: Entity | null = null) {
  w.noise(at(who), one ? 12 : 22, who);
  w.emit('called', { who });
  who.walker!.named = one?.id;
  if (!one) who.jobs = undefined;
  const came: Entity[] = [];
  for (const e of one ? [one] : w.with('agent')) {
    if (!e.agent || e === who || flat(at(e), at(who)) > RULES.heard || e.walker!.out > 0) continue;
    e.walker!.gaze = at(who).clone();
    e.walker!.gazeUntil = w.t + 1.5;
    e.agent.asked = undefined; // and look over there again, if they ask for something
    if (who === w.me && e.mission?.kind === 'take' && pleads(w, e)) warmTo(w, e, who, RULES.trust); // that is what they wanted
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
  if (on(w, boss, job).length < 2) close(boss, job);
}

/** Where something heavy would go if you pointed there. */
export const restFor = (w: World, t: Entity, aim: Aim) =>
  aim.target ? null : restAt(w, t, aim.level ? [aim.level, aim.point] : [aim.point]);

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

/** What someone would do there with that, in a word or two. What it is done to is marked on screen. */
export function job(w: World, e: Entity, { target: t, tree, point: at_ }: Aim, held: Entity | null = null) {
  if (held?.item && !tree) {
    if (t && foe(e, t)) return 'throw at';
    const id = t && useOn(w, e, held, t);
    if (!t && held.pail && w.land.depth(at_.x, at_.z) > 0.3) return 'fill it';
    return id ? ACTIONS[id].label : 'put it there';
  }
  const v = seat(e);
  if (v && t !== v && !tree) return 'drive';
  if (tree) return 'knock down';
  if (!t) return 'stay';
  if (t.stuff?.burning && !(t.stuff.kindling && t.item)) return 'put out';
  if (t.stuff?.burning) return 'feed';
  if (t.walker) return inHands(e)?.item ? 'give' : 'hit';
  if (inHands(e)?.rope && !(t.item && canLift(e, t))) return 'tie';
  if (t.van && !inHands(e)?.item) return driver(t) || t.grips?.length ? 'help' : 'get in';
  if (t.bed) return inHands(e)?.item ? 'load' : 'bring';
  return t.item ? (canLift(e, t) ? 'fetch' : 'haul') : 'stay';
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

const back = new Quaternion(),
  o = new Vector3(),
  d = new Vector3(),
  p = new Vector3();
/** How far along the line of sight it meets something. Missed: how far off it is, for that distance. */
function meets(e: Entity, from: P3, dir: P3) {
  const { pos, half, q } = e.body!,
    h = [half.x, half.y, half.z];
  back.set(q.x, q.y, q.z, q.w).invert();
  o.set(from.x - pos.x, from.y - pos.y, from.z - pos.z).applyQuaternion(back);
  d.set(dir.x, dir.y, dir.z).applyQuaternion(back);
  const middle = -o.dot(d);
  let near = -Infinity,
    far = Infinity;
  for (let i = 0; i < 3; i++) {
    const v = d.getComponent(i) || 1e-9,
      a = (-h[i] - o.getComponent(i)) / v,
      b = (h[i] - o.getComponent(i)) / v;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  if (near <= far) return { along: near, off: 0 };
  p.copy(d).multiplyScalar(middle).add(o);
  const miss = Math.hypot(...h.map((x, i) => Math.max(0, Math.abs(p.getComponent(i)) - x)));
  return { along: middle, off: miss / Math.max(middle, 0.1) };
}

/** Whatever the line of sight meets first, or passes closest to, else a tree on it, else the ground it meets. */
export function aimAt(w: World, who: Entity, from: P3, dir: P3, range = 45): Aim | null {
  const hit = wall(w, who, from, dir, range),
    far = hit ? hit.timeOfImpact : range,
    said = who.telling?.steps ?? [];
  let target: Entity | null = null,
    best = 0.09, // about five degrees
    near = Infinity;
  for (const e of w.entities.values()) {
    if (e === who || !e.body || e.item?.in || e.trunk) continue;
    const m = meets(e, from, dir),
      fit = !!fits(w, e, said),
      { along } = m,
      off = said.length && !fit ? m.off * 3 : m.off; // what makes sense is easier to hit
    if (along < 1 || along > far + 1.5) continue;
    if (e.agent?.boss === who) {
      // One of yours: to talk to, or to be given something
      if (!who.telling || (said.length && !fit)) continue;
    }
    if (off < best || (!off && !best && along < near)) {
      best = off;
      near = along;
      target = e;
    }
  }
  if (target) return { target, tree: null, point: { x: target.body!.pos.x, z: target.body!.pos.z } };
  if (!hit) return null;
  const p = { x: from.x + dir.x * far, z: from.z + dir.z * far },
    trunk = w.land.boxesNear(p, 1.6).find(b => b.tree),
    { pos, half } = who.body!,
    feet = pos.y - half.y - who.walker!.lift,
    k = (feet - from.y) / dir.y, // how far along it is as high as that
    level = from.y + dir.y * far < feet - 0.5 && k > 0 ? { x: from.x + dir.x * k, z: from.z + dir.z * k } : undefined;
  return trunk
    ? { target: null, tree: trunk.tree!, point: { x: trunk.x, z: trunk.z } }
    : { target: null, tree: null, point: p, level };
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

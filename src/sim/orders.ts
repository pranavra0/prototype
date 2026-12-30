// Call and send. Whoever gives an order only says who and where. What to do there is up to the target, and how is up to them.
import { Quaternion, Vector3 } from 'three';
import type { Aim, Entity, Job, P2, P3, Step } from './parts';
import { RULES } from './rules';
import { type World, at, flat } from './world';
import { burden, canLift, might } from './hands';
import { core } from './lashing';
import { ACTIONS, interrupt, useOn } from './actions';
import { close, on } from './jobs';
import { takes } from './chains';
import { restAt } from './carrying';

/** Shout for one of them, or for everybody. They leave whatever they were told, and come. Gives back who did. */
export function call(w: World, who: Entity, one: Entity | null = null) {
  w.noise(at(who), one ? 9 : 12, who);
  w.emit('called', { who });
  who.walker!.named = one?.id;
  if (!one) who.jobs = undefined;
  const came: Entity[] = [];
  for (const e of one ? [one] : w.with('agent')) {
    if (!e.agent || flat(at(e), at(who)) > RULES.heard) continue;
    e.walker!.gaze = at(who).clone();
    e.walker!.gazeUntil = w.t + 1.5;
    interrupt(w, e);
    dismiss(w, who, e);
    Object.assign(e.agent, { order: null, task: null, next: 0 });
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
  A.order = { target: aim.target, point: aim.point, since: w.t, stuck: 0, had: false, job };
  A.task = null;
  A.next = 0;
  A.freeze = w.t + 0.1 + (1 - obey) * 0.9; // the less they care for orders, the longer they look at you first
  e.walker!.gaze = at(boss).clone();
  e.walker!.gazeUntil = A.freeze;
  w.emit('sent', { who: e, by: boss });
}

/** How much of what it takes to move that they are good for between them. From 1 on they carry it. */
export const share = (who: Entity[], t: Entity) => who.reduce((n, e) => n + might(e), 0) / burden(t);

/** What they would do there, in a word or two. held: what they have by then. */
export function job(w: World, who: Entity[], s: Step, held: Entity | null) {
  const { target: t } = s,
    [e] = who;
  if (s.id) return ACTIONS[s.id].label;
  if (s.put && held) {
    const id = t && canLift(e, held) && useOn(w, e, held, t);
    return id ? ACTIONS[id].label : 'put it there';
  }
  if (!t || !takes(t)) return 'go there';
  if (t.walker) return 'take';
  return !t.ties?.length && who.some(o => canLift(o, t)) ? 'fetch' : share(who, t) < 1 ? 'drag' : 'carry';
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
    who.body.rb,
    c => c.parent()?.isFixed() ?? true,
  );

/** How far along the line of sight something is, and how far its edge is off it for that distance. */
function offLine(e: Entity, from: P3, dir: P3) {
  const { pos, half } = e.body,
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
    if (e === who || e.item?.in === who || flat(at(e), at(who)) > RULES.heard) continue;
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
  const { pos, half, q } = e.body,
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

/** Whatever the line of sight meets first, or passes closest to, else the ground it meets. meant: whether it is for one of theirs. */
export function aimAt(w: World, who: Entity, from: P3, dir: P3, meant: (e: Entity) => boolean, range = 45): Aim | null {
  const hit = wall(w, who, from, dir, range),
    far = hit ? hit.timeOfImpact : range,
    { telling } = who;
  let target: Entity | null = null,
    best = telling ? 0.015 : 0.09, // about five degrees, or one with a pointer
    near = Infinity;
  for (const e of w.entities.values()) {
    if (e === who || e.item?.in || flat(at(e), from) > range + 4) continue;
    const { along, off } = meets(e, from, dir);
    if (along < 1 || along > far + 1.5) continue;
    if (e.agent?.boss === who && off < best && !meant(e)) continue;
    if (off < best || (!off && !best && along < near)) {
      best = off;
      near = along;
      target = e;
    }
  }
  if (target) {
    const p = new Vector3()
      .copy(dir as Vector3)
      .multiplyScalar(near)
      .add(from as Vector3);
    return { target: core(target), point: { x: p.x, z: p.z, on: p.y } };
  }
  if (!hit) return null;
  const { pos, half } = who.body,
    feet = pos.y - half.y - who.walker!.lift,
    k = (feet - from.y) / dir.y, // how far along it is as high as that
    level = from.y + dir.y * far < feet - 0.5 && k > 0 ? { x: from.x + dir.x * k, z: from.z + dir.z * k } : undefined;
  return { target: null, point: { x: from.x + dir.x * far, z: from.z + dir.z * far }, level };
}

/** Where things are brought if nobody said: to whoever asked. */
export const fromBoss = (e: Entity): P2 => {
  const { x, z } = at(e.agent!.boss);
  return { x, z };
};

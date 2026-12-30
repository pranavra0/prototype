// Call and send. Whoever gives an order only says who and where. What to do there is up to the target, and how is up to them.
import { Quaternion, Vector3 } from 'three';
import type { Aim, Entity, Job, P2, P3, Step } from './parts';
import { RULES } from './rules';
import { type World, at, driver, flat, riders, seat } from './world';
import { join, trusts } from './bonds';
import { burden, canLift, drop, leave, might } from './hands';
import { tell } from './talk';
import { ACTIONS, interrupt, useOn } from './actions';
import { close, on } from './jobs';
import { after, boards, foe, operated } from './chains';
import { pieceAt } from './structures';
import { restAt } from './carrying';

/** Shout for one of them, or for everybody. It is a noise like any other. One alone comes on foot: out of whatever they sit in,
 *  where the rest wait. Everybody comes as they are. Gives back who came. */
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
    if (!trusts(e, who)) continue;
    if (e.item?.in?.bed && !seat(e)) drop(w, e);
    interrupt(w, e);
    dismiss(w, who, e);
    join(w, e, who);
    const v = seat(e);
    if (one && v && v !== seat(who)) {
      const rest = driver(v) === e ? riders(v).filter(o => o !== e && o?.agent?.boss === who) : [];
      leave(w, e);
      tell(w, who, rest as Entity[], [{ target: v, piece: null, point: { x: at(v).x, z: at(v).z } }]);
      who.walker!.named = e.id;
    }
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
  A.order = { target: aim.target, piece: aim.piece, point: aim.point, since: w.t, stuck: 0, had: false, job };
  A.task = null;
  A.next = 0;
  A.freeze = w.t + 0.1 + (1 - obey) * 0.9; // the less they care for orders, the longer they look at you first
  e.walker!.gaze = at(boss).clone();
  e.walker!.gazeUntil = A.freeze;
  w.emit('sent', { who: e, by: boss });
}

/** How much of what it takes to move that they are good for between them. From 1 on they carry it. */
export const share = (who: Entity[], t: Entity) => who.reduce((n, e) => n + might(e), 0) / burden(t);

/** What they would do there, in a word or two. held, ride: what they have and what they sit in by then. */
export function job(w: World, who: Entity[], s: Step, held: Entity | null, ride: Entity | null = null) {
  const { target: t, piece, point } = s,
    [e] = who;
  if (s.put && held) {
    if (t && foe(e, t)) return 'throw at';
    if (!t && held.pail && w.land.depth(point.x, point.z) > 0.3) return 'fill it';
    const id = t && canLift(e, held) && useOn(w, e, held, t);
    return id ? ACTIONS[id].label : 'put it there';
  }
  if (piece) return w.with('piece').some(e => e.piece[0].id === piece) ? 'put out' : 'knock down';
  const v = seat(e);
  if (!t)
    return (v ? who.includes(driver(v)!) : ride)
      ? 'drive'
      : !held && w.pools.near(point, 1.6).some(c => c.wet.amount > 0.05)
        ? 'mop up'
        : 'go there';
  if (s.kind) return who.some(o => canLift(o, t)) ? 'fetch' : share(who, t) < 1 ? 'drag' : 'carry';
  if (operated(w, t)) return 'switch';
  if (t.stuff?.burning) return 'put out';
  if (t.walker) return t.walker.out > 0 ? 'help up' : 'hit';
  if (t.van) return boards(t) ? 'get in' : 'help';
  return t.bed ? 'bring' : 'go there';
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
    c => w.land.seen(c) && (c.parent()?.isFixed() ?? true),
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

/** The one someone looks straight at, near enough to hear them. Nobody, if it is only close. At a vehicle: whoever sits in it and
 *  goes along with them, as near as can be to the line of sight. */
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
  const v = best
    ? seat(best)
    : w.near(at(who), RULES.heard).find(e => {
        const m = e.van && e !== seat(who) ? meets(e, from, dir) : null;
        return m && !m.off && m.along > 1 && m.along < far;
      });
  if (!v) return best;
  const aside = (e: Entity) =>
    new Vector3()
      .copy(at(e))
      .sub(from as Vector3)
      .normalize()
      .distanceTo(dir as Vector3);
  return (
    riders(v)
      .filter((e): e is Entity => e?.agent?.boss === who)
      .sort((a, b) => aside(a) - aside(b))[0] ?? best
  );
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

/** Whatever the line of sight meets first, or passes closest to, else a piece on it, else the ground it meets. */
export function aimAt(w: World, who: Entity, from: P3, dir: P3, range = 45): Aim | null {
  const hit = wall(w, who, from, dir, range),
    far = hit ? hit.timeOfImpact : range,
    { telling } = who,
    held = telling ? after(w, telling.steps).held : null;
  let target: Entity | null = null,
    best = telling ? 0.015 : 0.09, // about five degrees, or one with a pointer
    near = Infinity;
  for (const e of w.entities.values()) {
    if (e === who || !e.body || e.trunk) continue;
    const picks = !!telling && !telling.new && e.agent?.boss === who; // to talk to, wherever they sit
    if (e.item?.in && !(picks && seat(e)) && (e.walker || !e.item.in.bed || held)) continue; // hands full: into the back, not out of it
    const { along, off } = meets(e, from, dir);
    if (along < 1 || along > far + 1.5) continue;
    if (e.agent?.boss === who) {
      // One of yours: to talk to, or to be given something
      if (!picks && !(telling && held && useOn(w, who, held, e))) continue;
    }
    if (off < best || (!off && !best && along < near)) {
      best = off;
      near = along;
      target = e;
    }
  }
  if (target) return { target, piece: null, point: { x: target.body!.pos.x, z: target.body!.pos.z } };
  if (!hit) return null;
  const p = { x: from.x + dir.x * far, z: from.z + dir.z * far },
    b = pieceAt(w, { x: p.x, y: from.y + dir.y * far, z: p.z }, 0.15),
    floor = !!b && !b.tip && b.h < 0.6 && dir.y < 0 && from.y + dir.y * far > b.y + b.h / 2 - 0.1, // to walk on, not to knock down
    { pos, half } = who.body!,
    feet = pos.y - half.y - who.walker!.lift,
    k = (feet - from.y) / dir.y, // how far along it is as high as that
    level = from.y + dir.y * far < feet - 0.5 && k > 0 ? { x: from.x + dir.x * k, z: from.z + dir.z * k } : undefined;
  if (floor) return { target: null, piece: null, point: { ...p, on: b.y + b.h / 2 }, level };
  return b
    ? { target: null, piece: b.id, point: b.look === 'tree' ? { x: b.x, z: b.z } : p }
    : { target: null, piece: null, point: p, level };
}

/** Where things are brought if nobody said: to whoever asked. */
export const fromBoss = (e: Entity): P2 => {
  const { x, z } = at(e.agent!.boss ?? e);
  return { x, z };
};

/** How long this one will stand where they were put. */
export const patience = (e: Entity) => RULES.patience * (1 + e.walker!.temper.obey * 5);

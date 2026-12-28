// Call and send. Whoever gives an order only says who and where. What to do there is up to the target, and how is up to them.
import type { Entity, P2, P3 } from './parts';
import { RULES } from './rules';
import { type World, at, flat, carriedBy, seat, driver } from './world';
import { crew, join, trusts } from './bonds';
import { drop, inHands } from './hands';
import { interrupt } from './actions';
import { canLift } from './hands';

/** What is being pointed at: a thing, a tree, or only a place. */
export interface Aim {
  target: Entity | null;
  tree: string | null;
  point: P2;
}

const HEARD = 24;

/** Shout for one of them, or for everybody. It is a noise like any other. Gives back who came. */
export function call(w: World, who: Entity, one: Entity | null = null) {
  w.noise(at(who), one ? 12 : 22, who);
  w.emit('called', { who, all: !one });
  const came: Entity[] = [];
  for (const e of one ? [one] : w.with('agent')) {
    if (!e.agent || e === who || flat(at(e), at(who)) > HEARD || e.walker!.out > 0) continue;
    e.walker!.gaze = at(who).clone();
    e.walker!.gazeUntil = w.t + 1.5;
    if (!trusts(e, who)) continue;
    if (e.item?.in?.bed && !seat(e)) drop(w, e);
    interrupt(w, e);
    join(w, e, who);
    came.push(e);
  }
  return came;
}

/** The nearest one with nothing to do who could manage it. */
export function ready(w: World, boss: Entity, aim: Aim): Entity | null {
  const free = crew(w, boss).filter(
      e =>
        !e.agent.order &&
        e.walker!.state === 'up' &&
        !carriedBy(e) &&
        (!seat(e) || driver(seat(e)) === e) &&
        e !== aim.target &&
        flat(at(e), at(boss)) < HEARD,
    ),
    able = free.filter(e => !aim.target?.item || !!aim.target.walker || canLift(e, aim.target)),
    near = (l: Entity[]) => l.sort((a, b) => flat(at(a), aim.point) - flat(at(b), aim.point))[0] ?? null;
  return near(able) ?? near(free);
}

export function send(w: World, boss: Entity, e: Entity, aim: Aim) {
  const A = e.agent!,
    { obey } = e.walker!.temper;
  interrupt(w, e);
  A.order = { ...aim, since: w.t, stuck: 0, had: false };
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

/** Whatever is nearest the line of sight, else a tree on it, else the ground it meets. */
export function aimAt(w: World, who: Entity, from: P3, dir: P3, range = 45): Aim | null {
  const hit = w.phys.castRay(
      w.ray(from, dir),
      range,
      true,
      undefined,
      undefined,
      undefined,
      who.body!.rb,
      c => c.parent()?.isFixed() ?? true,
    ),
    far = hit ? hit.timeOfImpact : range;
  let target: Entity | null = null,
    best = 0.09; // about five degrees
  for (const e of w.entities.values()) {
    if (e === who || !e.body || e.item?.in || e.trunk || e.agent?.boss === who) continue;
    const d = { x: e.body.pos.x - from.x, y: e.body.pos.y - from.y, z: e.body.pos.z - from.z },
      along = d.x * dir.x + d.y * dir.y + d.z * dir.z;
    if (along < 1 || along > far + 1.5) continue;
    const size = Math.max(e.body.half.x, e.body.half.y),
      off = Math.max(0, Math.hypot(d.x - dir.x * along, d.y - dir.y * along, d.z - dir.z * along) - size) / along;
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

// The world a piece at a time. Near you everything is real. Further off it is only written down, and what nobody has touched
// is not even that: it is made again from the seed. So what this costs depends on what is near, not on how much there is.
import { seeded } from '../math';
import type { Entity, P2, P3 } from './parts';
import { stand } from './decks';
import { CHUNK, regionOf } from './land';
import { RULES } from './rules';
import { type World, at, flat, seat, riders } from './world';
import { leave } from './hands';
import { forEachRec, move, read, type Rec, untouched, write } from './records';
import { catchUp, file, sinceDawn, unfile } from './life';
import { light } from './fire';
import { wood } from './make';
import { lying, living, standing } from './residents';
import { shatter } from './harm';
import { openTowns, townOf } from './towns';
import { part } from './bonds';

/** What is known about a region nobody is in. */
export interface Note {
  recs: Rec[];
  water: [number, number, number][] | null; // where and how many litres, if anyone has been at it
}

/** How far a region is, from its nearest edge. */
function away(p: P2, cx: number, cz: number) {
  const dx = Math.max(cx * CHUNK - p.x, 0, p.x - (cx + 1) * CHUNK),
    dz = Math.max(cz * CHUNK - p.z, 0, p.z - (cz + 1) * CHUNK);
  return Math.hypot(dx, dz);
}

/** Makes something real where it is now, after what it has been through. */
export function real(w: World, r: Rec) {
  if (!catchUp(w, r)) {
    if (w.seeded(r.id)) w.gone.add(r.id);
    return;
  }
  const fire = r.plan?.fire;
  delete r.plan;
  const to = r.agent ? clear(w, r.at) : null,
    e = read(w, r);
  if (to && e.walker) settleAt(w, e, to);
  if (w.van?.id === e.id) w.van = e;
  if (fire) campfire(w, e);
}

/** Whoever has been sitting by a fire is found by a fire. */
function campfire(w: World, e: Entity) {
  const p = e.body!.pos;
  if (w.burning().some(f => flat(at(f), p) < 4)) return;
  if (townOf(w, e.agent) && !e.agent!.trek) {
    const own = w.near(p, 9).find(o => o.stuff?.kindling && o.item && !o.item.in && !o.grips?.length); // one of theirs, or none
    if (own) light(w, own);
    return;
  }
  let at_: P2 | null = null;
  for (let k = 0; !at_ && k < 12; k++) {
    const q = { x: p.x + Math.sin(k * 0.52) * 1.9, z: p.z + Math.cos(k * 0.52) * 1.9 },
      on = stand(w.land, q, p.y);
    if (on !== null && Math.abs(on - p.y) < 1.6) at_ = { ...q, on };
  }
  if (!at_) return;
  const log = wood(w, at_);
  log.item!.last = e;
  light(w, log);
}

/** Not inside a wall, in the water or on a cliff, and on the floor they were on if it is still there. */
function clear(w: World, [x, y, z]: Rec['at']): P3 {
  for (const high of y > w.land.y(x, z) + 1.5 ? [y, undefined] : [undefined])
    for (let k = 0; k < 60; k++) {
      const q = { x: x + Math.sin(k * 2.4) * k * 0.4, z: z + Math.cos(k * 2.4) * k * 0.4 },
        on = stand(w.land, q, high);
      if (on !== null) return { ...q, y: on };
    }
  return { x, y: w.land.y(x, z), z };
}

const settleAt = (w: World, e: Entity, p: P3) =>
  move(w, e, { x: p.x, y: p.y + e.body!.half.y + e.walker!.lift + 0.05, z: p.z });

/** Everything written down there, and everything the seed puts there that has not gone elsewhere. */
function enter(w: World, cx: number, cz: number) {
  const key = cx + ',' + cz,
    n = w.notes.get(key);
  openTowns(w, cx, cz);
  w.live.add(key);
  for (const r of [...(n?.recs ?? [])]) {
    unfile(w, r);
    if (r.agent && !onTheWay(w, r)) file(w, r);
    else real(w, r);
  }
  if (n?.water) {
    for (const [x, z, litres] of n.water) w.water.add({ x, z }, litres, null, key);
    w.water.stir(key);
    w.dirtyWater.add(key);
    const left = w.notes.get(key); // someone may still be on their way here
    if (left?.recs.length) left.water = null;
    else w.notes.delete(key);
  }
  if (!w.land.wild) return;
  const wet = !!n?.water || w.water.from(key).length > 0;
  seeded(w.land.hash(cx, cz, 900) * 2 ** 32, () => w.sow(cx, cz, () => lying(w, cx, cz, wet)));
  standing(w, cx, cz);
  for (const e of living(w, cx, cz)) {
    if (!e.agent) continue;
    const r = write(w, e);
    sinceDawn(w, r);
    settleAt(w, e, clear(w, r.at));
    e.walker!.strength = Math.min(e.walker!.whole, r.walker!.strength); // what is written down is rounded
    if (r.plan?.fire) campfire(w, e);
  }
}

/** Brings them up to now. Are they anywhere near yet? */
function onTheWay(w: World, r: Rec) {
  catchUp(w, r);
  return w.live.has(regionOf(r.at[0]) + ',' + regionOf(r.at[2]));
}

/** Written down, and out of the way. If nobody has touched it, it is soon forgotten. */
function putAway(w: World, e: Entity) {
  if (e.mind?.visitor) {
    w.forget(e);
    return;
  }
  for (const r of riders(e)) if (r) leave(w, r); // they get by on their own
  if (e.agent?.boss) part(w, e, 'lost you');
  const same = untouched(w, e),
    r = write(w, e);
  w.forget(e);
  file(w, r, !same);
  if (same) w.fading.push({ rec: r, until: w.t + RULES.forget });
  else forEachRec(r, o => w.seeded(o.id) && w.gone.add(o.id));
}

function fade(w: World) {
  while (w.fading.length && w.fading[0].until <= w.t) {
    const { rec } = w.fading.shift()!;
    if (w.written.get(rec.id) === rec) unfile(w, rec);
  }
}

/** A few times a second: what you have left behind is written down, and what you come near is made. */
export function regions(w: World, most = 1) {
  const p = at(w.me),
    gone = (q: P2) => {
      const cx = regionOf(q.x),
        cz = regionOf(q.z);
      return away(p, cx, cz) > RULES.far || !w.land.chunks.has(cx + ',' + cz);
    };
  fade(w);
  for (const e of [...w.entities.values()]) {
    if (e.dead || e === w.me || e === seat(w.me) || e.item?.in || e.wet || e.zone || !gone(at(e))) continue;
    if (e.tree) {
      // it burns down while nobody is near
      w.land.gone.add(e.tree[0].tree!);
      w.burningTrees.delete(e.tree[0].tree!);
      w.forget(e);
    } else if (e.trunk) for (const l of shatter(w, e)) putAway(w, l);
    else putAway(w, e);
  }
  for (const key of [...w.live]) {
    const [cx, cz] = key.split(',').map(Number);
    if (w.land.chunks.has(key) && away(p, cx, cz) <= RULES.far) continue;
    w.live.delete(key);
    const water = w.water.leave(key);
    if (water) w.dirtyWater.add(key);
    if (water) (w.notes.get(key) ?? w.notes.set(key, { recs: [], water }).get(key)!).water = water;
  }
  w.water.dry(q => !gone(q));
  for (const m of [w.treeHeat, w.shaken]) for (const k of m.keys()) if (gone(treeAt(k))) m.delete(k);
  const here = { x: regionOf(p.x), z: regionOf(p.z) },
    n = Math.ceil(RULES.near / CHUNK);
  for (let r = 0; r <= n; r++)
    for (let i = -r; i <= r; i++)
      for (let k = -r; k <= r; k++) {
        const cx = here.x + i,
          cz = here.z + k;
        if (Math.max(Math.abs(i), Math.abs(k)) !== r || w.live.has(cx + ',' + cz) || away(p, cx, cz) > RULES.near)
          continue;
        if (!w.land.solid(cx, cz)) continue;
        if (most-- <= 0) return;
        enter(w, cx, cz);
      }
}

const treeAt = (key: string): P2 => {
  const [x, z] = key.split(',').map(Number);
  return { x: x / 10, z: z / 10 };
};

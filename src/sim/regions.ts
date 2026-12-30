// The world a piece at a time. Near you everything is real. Further off it is only written down, and what nobody has touched
// is not even that: it is made again from the seed. So what this costs depends on what is near, not on how much there is.
import { seeded } from '../math';
import type { Entity, P2, P3 } from './parts';
import { stand } from './decks';
import { CHUNK, regionOf } from './land';
import { RULES } from './rules';
import { type World, at, seat, riders } from './world';
import { leave } from './hands';
import { forEachRec, move, read, type Rec, untouched, write } from './records';
import { lying, living, standing } from './residents';
import { shatter } from './harm';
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

const keyOf = (r: Rec) => regionOf(r.at[0]) + ',' + regionOf(r.at[2]);

/** Puts a record where it belongs. */
export function file(w: World, r: Rec) {
  const key = keyOf(r);
  let n = w.notes.get(key);
  if (!n) w.notes.set(key, (n = { recs: [], water: null }));
  n.recs.push(r);
  w.filed.add(r.id);
  w.dirty.add(r.id);
  forEachRec(r, o => w.written.set(o.id, o));
}

function unfile(w: World, r: Rec) {
  const key = keyOf(r),
    n = w.notes.get(key)!;
  n.recs.splice(n.recs.indexOf(r), 1);
  w.filed.delete(r.id);
  w.dirty.add(r.id);
  forEachRec(r, o => w.written.delete(o.id));
  if (!n.recs.length && !n.water) w.notes.delete(key);
}

/** Somewhere near there to stand: not inside a wall, in the water or on a cliff, and on the floor it is on if that is still there. */
export function openAt(w: World, [x, y, z]: Rec['at']): P3 {
  for (const high of y > w.land.y(x, z) + 1.5 ? [y, undefined] : [undefined])
    for (let k = 0; k < 60; k++) {
      const q = { x: x + Math.sin(k * 2.4) * k * 0.4, z: z + Math.cos(k * 2.4) * k * 0.4 },
        on = stand(w.land, q, high);
      if (on !== null) return { ...q, y: on };
    }
  return { x, y: w.land.y(x, z), z };
}

/** Everything written down there, and everything the seed puts there that has not gone elsewhere. */
function enter(w: World, cx: number, cz: number) {
  const key = cx + ',' + cz,
    n = w.notes.get(key);
  w.live.add(key);
  for (const r of [...(n?.recs ?? [])]) {
    unfile(w, r);
    const e = read(w, r);
    if (w.van?.id === e.id) w.van = e;
  }
  if (n?.water) {
    for (const [x, z, litres] of n.water) w.water.add({ x, z }, litres, null, key);
    w.water.stir(key);
    w.dirtyWater.add(key);
    w.notes.delete(key);
  }
  if (w.land.plain) return;
  const wet = !!n?.water || w.water.from(key).length > 0;
  seeded(w.land.hash(cx, cz, 900) * 2 ** 32, () => w.sow(cx, cz, () => lying(w, cx, cz, wet)));
  standing(w, cx, cz);
  for (const e of living(w, cx, cz)) {
    const { x, y, z } = at(e),
      p = openAt(w, [x, y, z]);
    if (e.walker) move(w, e, { x: p.x, y: p.y + e.body!.half.y + e.walker.lift + 0.05, z: p.z });
  }
}

/** Written down, and out of the way. If nobody has touched it, it is soon forgotten. */
function putAway(w: World, e: Entity) {
  for (const r of riders(e)) if (r) leave(w, r); // they get by on their own
  if (e.agent?.boss) part(w, e);
  const same = untouched(w, e),
    r = write(w, e);
  w.forget(e);
  file(w, r);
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
    if (e.dead || e === w.me || e === seat(w.me) || e.item?.in || e.wet || !gone(at(e))) continue;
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

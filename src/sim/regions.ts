// The world a piece at a time. Near you everything is real. Further off it is only written down, and what nobody has touched
// is not even that: it is made again from the seed. So what this costs depends on what is near, not on how much there is.
import { seeded } from '../math';
import type { Entity, P2 } from './parts';
import { CHUNK, regionOf } from './land';
import { RULES } from './rules';
import { type World, at } from './world';
import { read, type Rec, untouched, write } from './records';
import { residents } from './residents';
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

const keyAt = (p: P2) => regionOf(p.x) + ',' + regionOf(p.z);

function note(w: World, key: string) {
  let n = w.notes.get(key);
  if (!n) w.notes.set(key, (n = { recs: [], water: null }));
  return n;
}

/** Everything written down there, and everything the seed puts there that has not gone elsewhere. */
function enter(w: World, cx: number, cz: number) {
  const key = cx + ',' + cz,
    n = w.notes.get(key);
  w.live.add(key);
  w.notes.delete(key);
  for (const r of n?.recs ?? []) {
    forEachRec(r, o => w.written.delete(o.id));
    const e = read(w, r);
    if (w.van?.id === e.id) w.van = e;
  }
  if (n?.water) for (const [x, z, litres] of n.water) w.water.add({ x, z }, litres, null, key);
  if (w.land.plain) return;
  const wet = !!n?.water || w.water.from(key).length > 0;
  seeded(w.land.hash(cx, cz, 900) * 2 ** 32, () => w.sow(cx, cz, () => residents(w, cx, cz, wet)));
}

const forEachRec = (r: Rec, f: (r: Rec) => void) => {
  f(r);
  for (const i of [...(r.load ?? []), ...(r.bed ?? [])]) if (i) forEachRec(i, f);
};

/** Written down, and out of the way. If nobody has touched it, it is soon forgotten. */
function putAway(w: World, e: Entity) {
  if (e.mind?.visitor) {
    w.forget(e);
    return;
  }
  if (e.agent?.boss) part(w, e, 'lost you');
  const same = untouched(w, e),
    r = write(w, e),
    key = keyAt(e.body!.pos);
  note(w, key).recs.push(r);
  forEachRec(r, o => w.written.add(o.id));
  if (same) w.fading.push({ key, rec: r, until: w.t + RULES.forget });
  else forEachRec(r, o => w.seeded(o.id) && w.gone.add(o.id));
  w.forget(e);
}

function fade(w: World) {
  while (w.fading.length && w.fading[0].until <= w.t) {
    const { key, rec } = w.fading.shift()!,
      n = w.notes.get(key),
      i = n ? n.recs.indexOf(rec) : -1;
    if (!n || i < 0) continue;
    n.recs.splice(i, 1);
    w.written.delete(rec.id);
    if (!n.recs.length && !n.water) w.notes.delete(key);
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
    if (e.dead || e === w.me || e === w.me.inside || e.item?.in || e.inside || e.wet || e.zone || !gone(at(e)))
      continue;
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
    if (water) note(w, key).water = water;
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

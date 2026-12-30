// What has to be kept for a world to be there tomorrow: the seed, the time, you, and whatever is no longer as the seed made it.
import { Vector3 } from 'three';
import { sit } from './hands';
import type { VehicleKind } from './rules';
import type { Entity, P2 } from './parts';
import { regionOf } from './land';
import { at, type World } from './world';
import { read, type Rec, untouched, write } from './records';
import { file } from './life';
import { regions } from './regions';
import type { Fact } from './news';
import type { Side } from './sides';
import { severed } from './valley';
import { packed, unpacked } from './worn';

/** Goes up when the seed starts making something else, or records change shape. Older worlds start over. */
export const VERSION = 12;

/** Kept as one row. Everything near you is in it, so it is written every time. */
export interface Head {
  version: number;
  seed: number;
  t: number;
  clock: number;
  days: number;
  next: number;
  me: Rec;
  van: { id: number; look: VehicleKind; at: [number, number, number] } | null;
  found: string[];
  trees: string[];
  gone: number[];
  near: Rec[];
  hearth: P2;
  sides: Side[];
  agreed: string[];
  fallen: World['fallen'];
  facts: Fact[];
  nextFact: number;
  crossings: World['crossings'];
  worn: [string, number, string][];
  pools: Record<string, [number, number, number][]>;
}

export interface Save {
  head: Head;
  rows: [id: number, rec: Rec | null][]; // what changed further off since last time. null: no longer there
  water: [region: string, pools: [number, number, number][] | null][];
}

/** A save as it comes back. */
export interface Kept {
  head: Head;
  recs: Rec[];
  water: [string, [number, number, number][]][];
}

const three = (p: { x: number; y: number; z: number }): [number, number, number] => [p.x, p.y, p.z];

/** Everything that is new since the last save. */
export function save(w: World): Save {
  const near: Rec[] = [],
    gone = new Set(w.gone);
  for (const e of w.entities.values()) {
    if (e === w.me || !e.body || e.item?.in || e.mind?.visitor || untouched(w, e)) continue;
    if (e.trunk)
      for (const k of [-1, 0, 1])
        near.push({
          id: w.next++,
          look: 'wood',
          name: 'wood',
          t: w.t,
          at: [e.body.pos.x + k, e.body.pos.y, e.body.pos.z],
        });
    else {
      near.push(write(w, e));
      for (const i of [e, ...(e.walker?.load ?? []), ...(e.bed?.items ?? [])]) if (i && w.seeded(i.id)) gone.add(i.id);
    }
  }
  for (const i of w.me.walker!.load) if (w.seeded(i.id)) gone.add(i.id);
  const pools: Head['pools'] = {};
  for (const [key, l] of w.water.changedPools()) pools[key] = l;
  const rows: Save['rows'] = [...w.dirty].map(id => {
      const r = w.filed.has(id) ? w.written.get(id)! : null;
      return [id, r && !(w.seeded(id) && !w.gone.has(id)) ? r : null]; // not what will soon be forgotten
    }),
    water: Save['water'] = [...w.dirtyWater].map(key => [key, w.notes.get(key)?.water ?? null]);
  w.dirty.clear();
  w.dirtyWater.clear();
  return {
    head: {
      version: VERSION,
      seed: w.land.seed,
      t: w.t,
      clock: w.clock,
      days: w.days,
      next: w.next,
      me: write(w, w.me),
      van: w.van && { id: w.van.id, look: w.van.look as VehicleKind, at: three(at(w.van)) },
      found: [...w.found],
      trees: [...w.land.gone],
      gone: [...gone],
      hearth: { ...w.hearth },
      sides: structuredClone([...w.sides.values()]),
      agreed: [...w.agreed],
      fallen: structuredClone(w.fallen),
      facts: structuredClone([...w.facts.values()]),
      nextFact: w.nextFact,
      crossings: structuredClone(w.crossings),
      worn: packed(w),
      near,
      pools,
    },
    rows,
    water,
  };
}

/** Puts everything back where it was. The world has to be new, with only its seed. */
export function restore(w: World, { head, recs, water }: Kept) {
  Object.assign(w, {
    t: head.t,
    clock: head.clock,
    days: head.days,
    next: head.next,
    dueAt: Math.floor(head.t),
    nextVisitor: head.t + 12,
  });
  w.found = new Set(head.found);
  w.gone = new Set(head.gone);
  w.hearth = head.hearth;
  w.sides = new Map(head.sides.map(t => [t.id, t]));
  w.agreed = new Set(head.agreed);
  w.fallen = head.fallen;
  w.facts = new Map(head.facts.map(f => [f.id, f]));
  w.nextFact = head.nextFact;
  w.crossings = head.crossings;
  w.worn = unpacked(head.worn);
  w.land.gone = new Set(head.trees);
  if (w.land.gone.has('bridge')) severed(w.land);
  if (head.van)
    w.van = {
      id: head.van.id,
      name: head.van.look,
      look: head.van.look,
      dead: true,
      at: new Vector3(...head.van.at),
    } as Entity;
  w.rebase({ x: head.me.at[0], z: head.me.at[2] });
  w.land.keep({ x: head.me.at[0], z: head.me.at[2] }, true);
  const { inside, seat: n, ...me } = head.me;
  w.me = read(w, me);
  for (const r of recs) file(w, r);
  for (const [key, l] of [...water, ...Object.entries(head.pools)]) {
    const n = w.notes.get(key);
    if (n) n.water = l;
    else w.notes.set(key, { recs: [], water: l });
  }
  regions(w, 999);
  for (const r of head.near)
    if (w.live.has(regionOf(r.at[0]) + ',' + regionOf(r.at[2]))) {
      const e = read(w, r); // just as they were
      if (w.van?.id === e.id) w.van = e;
    } else file(w, r);
  const van = inside !== undefined ? w.entities.get(inside) : null;
  if (van?.van) sit(van, w.me, n);
  // Rows of what is real again have to go, or there would be two of it next time.
  w.dirty = new Set([...recs, ...head.near].map(r => r.id).filter(id => !w.filed.has(id)));
}

// What lies or hangs where there was no way, and now there is one. Everybody who sees it thinks again.
import { Vector3 } from 'three';
import type { Entity, P3 } from './parts';
import type { Way } from './trails';
import { KINDS, slab } from './make';
import { RULES } from './rules';
import { severed } from './valley';
import { at, flat, local, speed, type World } from './world';

const DEEP = 0.9, // metres of water most people will not go into
  FORD = 0.8; // and what is left of it over something on the bottom, that they will

/** Over a gap, or high enough in deep water to walk on. */
function spans(w: World, e: Entity) {
  const { half } = e.body!;
  if (half.x < 1 || e.grips?.length || e.item?.in || speed(e) > 0.3) return false;
  const up = new Vector3(0, 1, 0).applyQuaternion(e.body!.q);
  if (Math.abs(up.y) < 0.85) return false;
  const top = at(e).y + half.y,
    under = (k: number) => {
      const p = local(e, k * half.x, 0, 0);
      return (
        top - half.y * 2 - w.land.y(p.x, p.z) > 0.9 ||
        (w.land.depth(p.x, p.z) > DEEP && w.land.level(p.x, p.z) < top + FORD)
      );
    };
  return under(0) || (under(0.5) && under(-0.5));
}

/** Tied to something high, and long enough to get up by. */
function hangs(w: World, e: Entity) {
  const { a, b, long } = e.rope!;
  if (!a || b || e.item?.in) return false;
  const top = a.id === null ? a.p.y : at(w.entities.get(a.id) ?? e).y;
  return long > 2 && top - w.land.y(at(e).x, at(e).z) > 2.5;
}

/** Once a second. */
export function crossings(w: World) {
  const { x, z } = at(w.me);
  for (const c of [...w.crossings]) {
    const e = w.entities.get(c.id);
    if (e ? (e.rope ? hangs(w, e) : spans(w, e)) && flat(at(e), c) < 2 : w.written.has(c.id)) continue;
    w.crossings.splice(w.crossings.indexOf(c), 1);
  }
  for (const e of w.near({ x, z }, RULES.far)) {
    if (!e.item || e.walker || w.crossings.some(c => c.id === e.id) || !(e.rope ? hangs(w, e) : spans(w, e))) continue;
    if (!e.touched && !e.item.last && w.seeded(e.id)) continue; // it has always been like that
    w.crossings.push({ id: e.id, x: at(e).x, z: at(e).z });
    for (const o of w.with('agent')) {
      if (flat(at(o), at(e)) > 40) continue;
      const A = o.agent;
      for (const [way, s] of A.shut) if (flat(s.at, at(e)) < 14) A.shut.delete(way);
      if (A.want) A.want.rest = Math.min(A.want.rest, w.t + 2);
      Object.assign(o.walker!.legs, { lost: 0, round: 0, since: 0 });
      A.trip = null;
      A.aside = undefined;
    }
  }
}

/** Something went off there. If that was on a bridge, or right under it, part of it comes down. */
export function blast(w: World, p: P3, r: number, by: Entity | null) {
  const b = w.land.boxesOver(p, r).find(b => b.falls && flat(b, p) < r + b.d / 2 && Math.abs(b.y - p.y) < r + b.h / 2);
  if (!b || !w.land.uproot(b.falls!)) return;
  severed(w.land);
  for (const s of [-1, 1]) slab(w, { x: b.x + Math.cos(b.yaw) * s, z: b.z - Math.sin(b.yaw) * s }, b.y - 0.5); // it lies in the river
  w.emit('gaveWay', { p: { x: b.x, y: b.y, z: b.z }, by });
  w.emit('shaken', { x: b.x, y: b.y, z: b.z });
}

/** Whether a way can be gone all along: nothing is missing from it, or something wide enough to walk on lies there. */
export const passable = (w: World, { gap }: Way) =>
  !gap ||
  w.crossings
    .filter(c => flat(c, gap) < 1.6)
    .reduce((n, { id }) => {
      const e = w.entities.get(id),
        look = e?.look ?? w.written.get(id)?.look;
      return n + (KINDS[look as 'beam']?.half[2] ?? 0) * 2;
    }, 0) > 0.7;

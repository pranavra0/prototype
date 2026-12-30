// Heat. Anything can be near a fire, so anything can get hot, and what is made of the right stuff catches. What is shut and hot
// for long enough bursts. The wind takes the heat along.
import { Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { Entity, P3, Stuff, With } from './parts';
import { made, MATTER } from './matter';
import { type World, at, flat, speed, seat, tilt } from './world';
import { catchesAt, light, putOut, burning } from './fire';
import { hurt, open, boom, puncture } from './harm';
import { nearestOn } from './links';
import { RULES, VESSEL } from './rules';
import { splash, type Patch } from './pools';
import { gapTo, give } from './structures';

/** Heat that reaches something d metres away from a fire of this size. */
export const reach = (size: number) => 1.1 + size * 1.3;

const flux = (size: number, d: number) => size * 2.2 * clamp(1 - Math.max(0, d) / reach(size), 0, 1) ** 2;

const thick = (e: Entity) => (e.van ? 1.1 : e.body ? Math.min(e.body.half.x, e.body.half.z) : 0.3);

function gap(a: Entity, b: Entity) {
  const d = radiantGap(a, b);
  return d > 0 && touching(a, b) ? 0 : d;
}

/** Check the current poses, including carried bodies with disabled colliders. */
function touching(a: Entity, b: Entity) {
  const x = a.body,
    y = b.body;
  if (!x || !y || seat(a) || seat(b)) return false;
  const skin = RULES.heatContact,
    reach = x.half.length() + y.half.length() + skin;
  return (
    x.pos.distanceToSquared(y.pos) <= reach * reach &&
    x.col.shape.contactShape({ x: 0, y: 0, z: 0 }, x.q, y.col.shape, y.pos.clone().sub(x.pos), y.q, skin) !== null
  );
}

/** Where the heat of a fire goes: along with the wind. */
function plume(f: Entity): Vector3 {
  const p = at(f),
    { x, z } = f.stuff!.blown ?? { x: 0, z: 0 },
    k = Math.min(0.13, 2.2 / (Math.hypot(x, z) || 1));
  return x || z ? p.clone().add(new Vector3(x * k, 0, z * k)) : p;
}

/** Approximate how far heat has to travel. The van is measured to its box. */
function radiantGap(f: Entity, b: Entity) {
  const p = f.rope?.line ? nearestOn(f.rope.line, at(b)) : plume(f); // all along it
  if (b.van) {
    const q = p.clone().sub(b.body!.pos).applyQuaternion(b.body!.q.clone().invert()),
      h = b.body!.half;
    return (
      Math.hypot(Math.max(0, Math.abs(q.x) - h.x), Math.max(0, Math.abs(q.y) - h.y), Math.max(0, Math.abs(q.z) - h.z)) -
      thick(f)
    );
  }
  if (f.piece) return toPiece(f, at(b)) - thick(b);
  return p.distanceTo(b.rope?.line ? nearestOn(b.rope.line, p) : at(b)) - thick(f) - thick(b);
}

function toPiece(f: Entity, p: P3) {
  const by = plume(f).sub(at(f)),
    q = { x: p.x - by.x, y: p.y, z: p.z - by.z };
  return Math.min(...f.piece!.map(b => gapTo(b, q)));
}

/** Everything that gives heat now. */
const fires = (w: World): Entity[] => [...burning(w), ...w.with('gear').filter(e => e.gear.heats && e.gear.runs)];
const sizeOf = (f: Entity) => (f.stuff!.burning ? f.stuff!.size : (f.gear?.heats ?? 0));

/** Ten times a second: fires warm what is near, hot things catch, burning things burn down. */
export function heat(w: World, dt: number) {
  w.warmth += dt;
  if (w.warmth < 0.1) return;
  const h = w.warmth,
    all = fires(w);
  w.warmth = 0;
  for (const e of w.with('stuff')) if (!damp(w, e, h)) warm(w, e, all, h);
  for (const f of all) if (rnd(0, 1) < h) w.pools.take(at(f), 0.8, 'water', 0.02 * sizeOf(f)); // boils off what is lying close
  if (all.length) warmPieces(w, all, h);
  for (const e of all) if (!e.dead && e.stuff!.burning) burn(w, e as With<'stuff'>, h);
}

/** Nothing between it and the sky. */
const outside = (w: World, e: Entity) =>
  !seat(e) &&
  !w.phys.castRay(w.ray(at(e), { x: 0, y: 1, z: 0 }), 12, true, w.R.QueryFilterFlags.ONLY_FIXED) &&
  !(e.item?.in?.walker?.load ?? []).some(i => i.sail);

/** Standing in water, or out in the rain. True if that, or already burning, means there is nothing more to warm. */
function damp(w: World, e: With<'stuff'>, h: number) {
  const s = e.stuff,
    p = at(e),
    foot = p.y - (e.body?.half.y ?? 0) - (e.walker?.lift ?? 0);
  const deep = !e.piece && !!e.body && w.land.level(p.x, p.z) > p.y - e.body.half.y,
    dry = e.item?.in || e.piece || e.wet || foot > w.land.y(p.x, p.z) + 0.3,
    floor = deep ? 1 : dry ? 0 : w.pools.at(p);
  s.wet = Math.max(e.walker && !s.machine && !deep ? Math.min(floor, 0.3) : floor, s.wet - h * 0.012); // a puddle only gets to their feet
  if (w.sky.rain && rnd(0, 1) < h && outside(w, e)) s.wet = Math.min(1, s.wet + 0.12);
  if (s.burning) {
    if (floor > 0.4) w.pools.take(p, 0.5, 'water', 0.05 * s.size);
    if ((floor > 0.4 || (s.wet > 0.6 && !e.wet)) && rnd(0, 1) < h * 4) putOut(w, e);
    return true;
  }
  if (!s.machine || !e.mind || s.wet <= 0.4 || e.mind.state === 'dizzy') return false;
  e.mind.state = 'dizzy';
  e.mind.until = w.t + 4;
  s.wet = 0; // machines and water
  hurt(w, e, 0.12, null);
  w.emit('startled', { who: e, hard: 2 });
  return !!e.dead;
}

/** Heat from every fire near enough, and what it does to this. */
function warm(w: World, e: With<'stuff'>, all: Entity[], h: number) {
  const s = e.stuff;
  let got = 0,
    most = 0,
    from: Entity | null = null;
  for (const f of all) {
    if (f === e || flat(at(f), at(e)) > 9) continue;
    const k = flux(sizeOf(f), gap(f, e));
    got += k;
    if (k <= most) continue;
    most = k;
    from = f;
  }
  if (!got && s.heat < 0.001) return;
  s.wet = Math.max(0, s.wet - got * h * 0.12); // wet things have to dry first
  s.heat += (got * (1 - s.wet) - s.heat) * Math.min(1, h / s.slow);
  if (s.heat > catchesAt(e)) {
    s.by = from?.item?.last ?? from?.stuff!.by ?? null;
    light(w, e);
  }
  if (s.machine && s.heat > 1.6) hurt(w, e, h * 0.05, null);
  if (s.heat > VESSEL.bursts && (e.gas || (e.liquid && !e.pail))) burst(w, e);
}

/** What was in it is all over the place, and so is what was near. */
export function burst(w: World, e: Entity) {
  const p = at(e).clone(),
    by = e.stuff!.by ?? e.item?.last ?? null,
    l = e.liquid;
  if (e.gas) {
    const power = 0.5 + (0.5 * e.gas) / VESSEL.gas;
    w.remove(e);
    return boom(w, p, power, true, by);
  }
  if (!l || l.amount < 0.5) return;
  const { what } = l,
    n = l.amount;
  puncture(w, e);
  l.amount = 0;
  e.stuff!.heat = 0;
  const hot = what === 'fuel';
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4,
      r = 0.5 + i * 0.22;
    splash(w, new Vector3(p.x + Math.sin(a) * r, p.y, p.z + Math.cos(a) * r), what, n / 18, by, 0.5);
  }
  boom(w, p, hot ? clamp(0.5 + n / 40, 0.5, 1.2) : 0.5, hot, by, e.van ? e : undefined);
}

/** What stands there is part of the place until it catches. Then it is a thing like any other. */
function warmPieces(w: World, all: Entity[], h: number) {
  const seen = new Set<string>();
  for (const f of all)
    for (const b of w.land.boxesNear(at(f), 7)) {
      const m = MATTER[b.look];
      if (m.catches > 9 || seen.has(b.id)) continue;
      seen.add(b.id);
      if (w.with('piece').some(e => e.piece[0].id === b.id)) continue;
      let got = 0;
      for (const o of all) {
        const d = o.piece
          ? Math.hypot(at(o).x - b.x, at(o).y - b.y, at(o).z - b.z) - 1.2
          : gapTo(b, plume(o)) - thick(o);
        got += flux(sizeOf(o), d);
      }
      const was = w.hot.get(b.id) ?? 0,
        now = was + (got * (w.sky.rain ? 0.6 : 1) - was) * Math.min(1, h / m.slow);
      if (now < 0.001 && !was) continue;
      w.hot.set(b.id, now);
      if (now <= m.catches) continue;
      const piece = w.land.pieces(b.id),
        { x, y, z } = piece.at(-1)!,
        e = w.add(b.look, 'blaze', { at: new Vector3(x, y, z), piece, stuff: made(m) });
      e.stuff!.by = f.item?.last ?? f.stuff!.by;
      light(w, e);
    }
}

/** Metres a fire is heard from. */
export const crackle = (s: Stuff) => 4 + s.size * 7;

/** Cloth lies over it, so it gets no air. */
const smothered = (w: World, f: Entity) =>
  w.anyNear(at(f), 1.8, e => {
    if (!e.sail || e.item!.in || e.stuff!.burning || e === f || tilt(e) > 0.7) return false;
    const p = at(f).clone().sub(e.body!.pos),
      { half } = e.body!;
    return p.y < 0.25 && p.y > -1.2 && Math.abs(p.x) < half.x && Math.abs(p.z) < half.z;
  });

function burn(w: World, e: With<'stuff'>, h: number) {
  const s = e.stuff,
    gale = Math.hypot(s.blown?.x ?? 0, s.blown?.z ?? 0);
  s.left -= h * (1 + gale * 0.05);
  if (s.size < 1.7 && rnd(0, 1) < h * 1.5 && smothered(w, e)) return putOut(w, e);
  if (rnd(0, 1) < h * 0.5) w.noise(at(e), crackle(s), null); // it crackles, and that carries
  if (e.walker) {
    hurt(w, e, h * 0.045, s.by);
    if (e.dead) return;
    if ((e.walker.state !== 'up' && e.walker.t > 0.4) || (e.walker.want.careful && rnd(0, 1) < h * 1.2))
      return putOut(w, e); // rolling on the ground, or patting it out
  }
  if (e.van && speed(e) > 9) s.left -= h * 2; // the wind of driving
  if (s.left > 0) return;
  if (e.wet) return w.pools.lose(e as Patch);
  if (e.van) burst(w, e);
  if (e.walker || e.van || s.catches > 9) return putOut(w, e);
  if (e.piece) return give(w, e.piece[0].id, { x: rnd(-1, 1), z: rnd(-1, 1) }, true);
  if (s.holds) return open(w, e, null);
  w.emit('ash', { who: e });
  if (!e.trunk) w.remove(e); // a trunk breaks up by itself
}

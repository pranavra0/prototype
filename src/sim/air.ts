// Moving air: the wind, fans, what a vehicle floats on, and what comes out of a bottle. It pushes whatever is light or has a lot of
// sail, leans on people, fans a fire and carries it along, and blows out a small one.
import { Vector3 } from 'three';
import { clamp, rnd } from '../math';
import type { Entity, P3 } from './parts';
import { knock } from './harm';
import { putOut } from './fire';
import { GEAR } from './rules';
import { type World, at, facing, seat } from './world';

/** Something that blows from there, that way. All round if it has no way. */
export interface Draught {
  from: Vector3;
  way: Vector3 | null;
  far: number;
  fast: number; // metres a second, close by
  by: Entity;
}

/** What blew during the last step. Put there by whatever does. */
const draughts = new WeakMap<World, Draught[]>();
export const blow = (w: World, d: Draught) => void (draughts.get(w) ?? draughts.set(w, []).get(w)!).push(d);

/** How fast the air is there, and which way. */
export function airAt(w: World, p: P3, not?: Entity): Vector3 {
  const v = new Vector3(w.sky.gale.x, 0, w.sky.gale.z);
  for (const { from, way, far, fast, by } of draughts.get(w) ?? []) {
    if (by === not) continue;
    const to = new Vector3(p.x - from.x, p.y - from.y, p.z - from.z),
      d = to.length() || 0.01;
    if (d > far) continue;
    to.divideScalar(d);
    const on = way ? to.dot(way) : 1;
    if (way && on < GEAR.wide) continue;
    const k = fast * (1 - d / far) * (way ? Math.min(1, (on - GEAR.wide) / 0.25) : 1);
    v.addScaledVector(way ? to.lerp(way, 0.6) : to, k);
  }
  return v;
}

/** Air on everything. Once a step. */
export function airing(w: World, dt: number) {
  const list = draughts.get(w) ?? [],
    windy = !!(w.sky.gale.x || w.sky.gale.z);
  if (!list.length && !windy) return;
  const near = windy ? w.with('body') : new Set(list.flatMap(d => w.near(d.from, d.far)));
  for (const e of near) {
    if (e.gear?.rises || e.rope?.b) continue;
    const by = e.item?.in,
      b = (by ?? e).body!;
    if (by && !e.sail) continue; // a sail pulls at whoever or whatever has it
    if (by?.item?.in) continue;
    const v = airAt(w, at(e), e),
      fast = v.length();
    if (fast < 0.5) continue;
    const rel = v.clone().sub(b.vel),
      { half } = e.body!,
      open = e.sail ? e.sail * 1.6 : 4 * Math.sqrt(half.x * half.z) * half.y, // what there is for it to push at
      sheltered = !list.length && under(w, e);
    if (sheltered) continue;
    const f = clamp(rel.length() * open * (e.sail ? 5 : rel.length()), 0, b.mass * 45) * dt;
    b.rb.applyImpulse(rel.normalize().multiplyScalar(f), true);
    const who = by?.walker ? by : e.walker ? e : null;
    if (who?.walker!.state === 'up' && !seat(who)) knock(who, { x: rel.x, z: rel.z }, (f / b.mass) * 0.5);
  }
  for (const f of w.burning()) {
    const v = airAt(w, at(f)),
      s = f.stuff;
    s.blown = { x: v.x, z: v.z };
    if (v.length() > 9 && s.size < 1 && !f.gear && rnd(0, 1) < dt * 0.8) putOut(w, f);
  }
  draughts.set(w, []);
}

/** Behind something, seen from where the wind comes from. */
function under(w: World, e: Entity) {
  const { x, z } = w.sky.gale,
    m = Math.hypot(x, z) || 1;
  return !!w.phys.castRay(
    w.ray(e.body!.pos, { x: -x / m, y: 0.1, z: -z / m }),
    6,
    true,
    w.R.QueryFilterFlags.EXCLUDE_DYNAMIC,
  );
}

/** Along the front of something. */
export const front = (e: Entity): Vector3 =>
  e.item?.in?.walker
    ? new Vector3(facing(e.item.in).x, 0, facing(e.item.in).z)
    : new Vector3(0, 0, 1).applyQuaternion(e.body!.q);

/** Cloth spread out flat holds on to the air, so whoever hangs from it comes down slowly. */
export function sails(w: World, dt: number) {
  for (const e of w.with('sail')) {
    const by = e.item!.in;
    if (by && (!by.walker || by.item?.in || by.walker.grounded)) continue;
    const b = (by ?? e).body!;
    if (b.sub > 0.2) continue;
    const n = new Vector3(0, 1, 0);
    if (!by) n.applyQuaternion(b.q);
    const v = b.rb.linvel(),
      into = v.x * n.x + v.y * n.y + v.z * n.z,
      f = Math.min(GEAR.air * e.sail * into * into, (Math.abs(into) * b.mass * 0.4) / dt) * -Math.sign(into) * dt;
    b.rb.applyImpulse({ x: n.x * f, y: n.y * f, z: n.z * f }, true);
  }
}

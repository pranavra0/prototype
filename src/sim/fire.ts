// Fire. What is made of the right stuff catches from whatever burns against it, burns for so long and is gone. So are
// the knots it gets to. Water puts it out.
import type { Vector3 } from 'three';
import { rnd } from '../math';
import { hurt } from './harm';
import { between, knotAt, part, within } from './lashing';
import { nearestOn } from './links';
import type { Entity } from './parts';
import { FIRE } from './rules';
import { at, type World } from './world';

const wet = (w: World, e: Entity) => w.land.level(at(e).x, at(e).z) > at(e).y;

/** Metres between two things. A rope is wherever it runs. */
function gap(a: Entity, b: Entity) {
  const to = (p: Vector3, e: Entity) => within(e, p).distanceTo(p);
  if (a.rope?.line) return to(nearestOn(a.rope.line, at(b)), b);
  return b.rope?.line ? to(nearestOn(b.rope.line, at(a)), a) : between(a, b).gap;
}

export function light(w: World, e: Entity) {
  if (!e.fire || e.fire.on || wet(w, e)) return;
  e.fire.on = true;
  w.emit('lit', { who: e });
}

export function fires(w: World, dt: number) {
  for (const e of [...w.with('fire')]) {
    const f = e.fire;
    if (e.dead) continue;
    if (!f.on) {
      f.heat = Math.max(0, f.heat - dt);
      continue;
    }
    if (wet(w, e)) {
      f.on = false;
      w.emit('out', { who: e });
      continue;
    }
    for (const o of w.near(at(e), 6)) {
      for (const t of o.ties?.filter(t => t.a === o && within(e, knotAt(t)).distanceTo(knotAt(t)) < FIRE.reach) ?? [])
        if (rnd(0, FIRE.knots) < dt) part(w, t); // and so do knots
      if (o === e || !(o.fire || o.walker) || o.fire?.on || gap(e, o) > FIRE.reach) continue;
      if (o.fire && (o.fire.heat += dt * 2) > FIRE.catches) light(w, o);
      if (o.walker && e.item!.in !== o && w.t % FIRE.every < dt) hurt(w, o, FIRE.hurts); // whoever carries it holds it by the cold end
    }
    if ((f.left -= dt) > 0) continue;
    w.emit('ash', { at: at(e) });
    w.remove(e);
  }
}

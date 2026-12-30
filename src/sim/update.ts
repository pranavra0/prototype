// One step of the world, and the order the rules run in.
import { Vector3 } from 'three';
import { acting } from './actions';
import { carried } from './carried';
import { climbing } from './climbing';
import { fires } from './fire';
import { floating, soaking } from './floating';
import { impacts } from './harm';
import { journey } from './journey';
import { lashings } from './lashing';
import { ropes } from './links';
import { people } from './people';
import { axles } from './riding';
import { RULES } from './rules';
import { scatter } from './scatter';
import { feelings } from './senses';
import { sharp } from './sharp';
import { sliding } from './sliding';
import { thinking } from './steering';
import { walking } from './walking';
import type { World } from './world';

const STILL = new Vector3();

function read(w: World) {
  for (const e of w.entities.values()) {
    const b = e.body;
    if (e.item?.in || e.rope?.b) continue; // moved by whoever has them
    b.pos0.copy(b.pos);
    b.q0.copy(b.q);
    if (b.rb.isSleeping()) {
      b.jolt.set(0, 0, 0);
      continue;
    }
    b.pos.copy(b.rb.translation() as any);
    b.q.copy(b.rb.rotation() as any);
    b.vel.copy(b.rb.linvel() as any);
    b.jolt.subVectors(b.vel, b.out);
    const y = w.land.y(b.pos.x, b.pos.z); // the ground is a thin skin: put back anything that got through it
    if (b.pos.y < y - 0.1) {
      b.pos.y = y + b.half.y + (e.walker?.lift ?? 0) + 0.05;
      w.put(e);
      b.rb.setLinvel({ x: b.vel.x * 0.5, y: 0, z: b.vel.z * 0.5 }, true);
      b.vel.y = 0;
      b.jolt.set(0, 0, 0);
    }
  }
  w.survey();
}

/** Everyone gets their strength back in time. */
function living(w: World, dt: number) {
  for (const { walker: s } of w.with('walker')) s.strength = Math.min(s.whole, s.strength + s.whole * RULES.mends * dt);
}

/** One fixed step of everything except the physics engine, which the caller runs straight after. */
export function update(w: World, dt: number, control?: () => void) {
  w.t += dt;
  w.noises = w.noises.filter(n => w.t - n.t < 0.5);
  read(w);
  scatter(w);
  thinking(w);
  people(w);
  control?.();
  acting(w, dt);
  sharp(w);
  impacts(w);
  floating(w, dt);
  walking(w, dt);
  climbing(w, dt);
  ropes(w, dt);
  lashings(w);
  sliding(w, dt);
  axles(w, dt);
  fires(w, dt);
  soaking(w, dt);
  feelings(w);
  living(w, dt);
  journey(w);
  carried(w);
  for (const e of w.entities.values())
    if (!e.item?.in && !e.rope?.b) {
      const v = e.body.rb.isSleeping() ? STILL : e.body.rb.linvel();
      e.body.out.set(v.x, v.y - RULES.gravity * dt, v.z);
    }
}

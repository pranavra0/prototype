// One step of the world, and the order the rules run in.
import { RULES } from './rules';
import { type World, at, flat } from './world';
import { part } from './bonds';
import { judge } from './goals';
import { gripping, ropes } from './links';
import { heat } from './heat';
import { carried, riding } from './carried';
import { impacts } from './harm';
import { standing } from './structures';
import { walking } from './walking';
import { feelings } from './senses';
import { people } from './people';
import { gears } from './gear';
import { power } from './power';
import { airing, sails } from './air';
import { sticking } from './glue';
import { climbing } from './climbing';
import { thinking } from './steering';
import { acting } from './actions';
import { rolling } from './wheels';
import { sliding, spilling } from './vessels';
import { driving } from './driving';
import { floating, soaking } from './floating';

function read(w: World) {
  for (const e of w.with('body')) {
    const b = e.body;
    if (e.item?.in || e.rope?.b) continue; // moved by whoever has them
    b.pos0.copy(b.pos);
    b.q0.copy(b.q);
    b.pos.copy(b.rb.translation() as any);
    b.q.copy(b.rb.rotation() as any);
    b.vel.copy(b.rb.linvel() as any);
    b.jolt.subVectors(b.vel, b.out);
    if (e.gear?.rises) b.jolt.set(0, 0, 0);
    const y = w.land.y(b.pos.x, b.pos.z); // the ground is a thin skin: put back anything that got through it
    if (b.pos.y < y - 0.1 && !e.gear?.rises) {
      b.pos.y = y + b.half.y + (e.walker?.lift ?? 0) + 0.05;
      w.put(e);
      b.rb.setLinvel({ x: b.vel.x * 0.5, y: 0, z: b.vel.z * 0.5 }, true);
      b.vel.y = 0;
      b.jolt.set(0, 0, 0);
    }
  }
  w.survey();
}

/** Everyone gets their strength back in time, and loses whoever they followed if they are too far. */
function living(w: World, dt: number) {
  for (const e of w.with('walker')) {
    const s = e.walker;
    if (s.out <= 0) s.strength = Math.min(s.whole, s.strength + s.whole * RULES.mends * dt);
    const boss = e.agent?.boss;
    if (boss && (boss.dead || flat(at(e), at(boss)) > RULES.parted)) part(w, e);
  }
}

/** One fixed step of everything except the physics engine, which the caller runs straight after. */
export function update(w: World, dt: number, control?: () => void) {
  w.t += dt;
  w.noises = w.noises.filter(n => w.t - n.t < 0.5);
  read(w);
  thinking(w);
  people(w, dt);
  control?.();
  acting(w, dt);
  impacts(w);
  standing(w);
  floating(w, dt);
  walking(w, dt);
  climbing(w, dt);
  power(w, dt);
  gears(w, dt);
  sails(w, dt);
  driving(w, dt);
  airing(w, dt);
  gripping(w, dt);
  ropes(w, dt);
  sticking(w, dt);
  rolling(w, dt);
  spilling(w, dt);
  sliding(w);
  w.pools.flow(dt);
  heat(w, dt);
  soaking(w, dt);
  feelings(w);
  living(w, dt);
  judge(w);
  carried(w);
  riding(w);
  for (const e of w.with('body'))
    if (!e.item?.in && !e.dead && !e.rope?.b) {
      const v = e.body.rb.linvel();
      e.body.out.set(v.x, v.y - RULES.gravity * dt, v.z);
    }
}

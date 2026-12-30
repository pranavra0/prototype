// One step of the world: the clock, what is awake, and the order the rules run in.
import { RULES } from './rules';
import type { Entity } from './parts';
import { type World, at, flat, seat } from './world';
import { camps, firedBy, fireNear } from './fire';
import { part, trusts, warmTo } from './bonds';
import { gripping, ropes } from './links';
import { heat } from './heat';
import { sheltered, sitting, wake } from './camping';
import { carried, riding } from './carried';
import { impacts } from './harm';
import { walking } from './walking';
import { feelings } from './senses';
import { crates, visitors } from './monsters';
import { people } from './people';
import { fuelling } from './fuelling';
import { hubs } from './hubs';
import { gears } from './gear';
import { climbing } from './climbing';
import { making } from './maker';
import { regions } from './regions';
import { thinking } from './steering';
import { farLife, SOAKED, weather } from './life';
import { answers } from './answers';
import { news } from './news';
import { sideLife } from './sides';
import { crossings } from './crossings';
import { treading } from './worn';
import { acting } from './actions';
import { rolling, spilling, orders } from './systems';
import { driving } from './driving';
import { floating, soaking } from './floating';

function read(w: World) {
  for (const e of w.with('body')) {
    const b = e.body;
    if (e.item?.in || e.rope?.b) continue; // moved by whoever has them
    b.pos0.copy(b.pos);
    b.q0.copy(b.q);
    b.pos.copy(b.rb.translation() as any);
    b.pos.x += w.base.x;
    b.pos.z += w.base.z;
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

/** A little at a time, so it never stalls. */
function awake(w: World) {
  const p = at(w.me),
    every = (n: number) => Math.floor(w.t * n) !== Math.floor((w.t - 1 / 120) * n);
  w.land.keep(p);
  if (every(4)) camps(w);
  farLife(w);
  thinking(w);
  if (every(15)) regions(w);
  if (every(2)) {
    news(w);
    sideLife(w);
    answers(w);
  }
  if (every(6)) treading(w);
  if (every(1)) crossings(w);
  if (!every(4)) return;
  for (const s of w.land.sites(p, 0))
    if (!w.found.has(s.id) && w.land.boxesOver(p, 6).length) {
      w.found.add(s.id);
      w.emit('found', { name: s.form });
    }
}

/** What the weather does to someone this step. Gives back the fire they sit by. */
function outdoors(w: World, e: Entity, dt: number) {
  const fire = seat(e) ? undefined : fireNear(w, at(e), 4.5, e),
    cold = !fire && e.walker!.chill > 0 && (w.night || e.stuff!.wet > SOAKED);
  const rest = e === w.me ? RULES.yours : RULES.rest;
  weather(e.walker!, dt, !!fire, w.night, e.stuff!.wet, cold && sheltered(w, e), rest);
  return fire;
}

function living(w: World, dt: number) {
  const s = w.me.walker!,
    before = w.clock;
  if (!w.still) w.clock += dt / RULES.day;
  if (w.clock >= 1) {
    w.clock -= 1;
    w.days++;
  }
  if (before < RULES.night && w.clock >= RULES.night) w.emit('say', { text: 'Night' });
  if (w.blackout > 0) {
    w.blackout -= dt;
    if (w.blackout <= 0) wake(w);
    return;
  }
  for (const e of w.with('agent')) {
    const o = e.walker!;
    if (o.out > 0) continue;
    const fire = outdoors(w, e, dt);
    if (fire) {
      const by = firedBy(fire);
      if (by && !trusts(e, by) && o.state === 'up') warmTo(w, e, by, dt * RULES.warmth);
    }
    const { boss } = e.agent;
    if (boss && (boss.dead || flat(at(e), at(boss)) > RULES.parted)) part(w, e, 'lost you');
  }
  sitting(w, s.strength > 0 ? outdoors(w, w.me, dt) : undefined, dt);
  if (s.strength <= 0 || s.out > 0) {
    s.strength = s.out = 0; // others are only knocked out. You die
    w.blackout = 2.5;
    w.emit('perished', {});
  }
}

/** One fixed step of everything except the physics engine, which the caller runs straight after. */
export function update(w: World, dt: number, control?: () => void) {
  w.t += dt;
  w.rebase(at(w.me));
  w.noises = w.noises.filter(n => w.t - n.t < 0.5);
  read(w);
  awake(w);
  crates(w, dt);
  fuelling(w);
  hubs(w);
  making(w);
  if (!w.nav) visitors(w);
  people(w, dt);
  control?.();
  if (w.blackout > 0) Object.assign(w.me.walker!.want, { x: 0, z: 0, hurry: 0, careful: true, jump: false });
  acting(w, dt);
  impacts(w);
  floating(w, dt);
  walking(w, dt);
  climbing(w, dt);
  driving(w, dt);
  gears(w, dt);
  gripping(w, dt);
  ropes(w, dt);
  rolling(w, dt);
  spilling(w, dt);
  w.water.flow(dt);
  orders(w, dt);
  heat(w, dt);
  soaking(w, dt);
  feelings(w);
  living(w, dt);
  carried(w);
  riding(w);
  for (const e of w.with('body'))
    if (!e.item?.in && !e.dead && !e.rope?.b) {
      const v = e.body.rb.linvel();
      e.body.out.set(v.x, v.y - RULES.gravity * dt, v.z);
    }
}

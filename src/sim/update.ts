// One step of the world: the clock, what is awake, and the order the rules run in.
import { RULES } from './rules';
import { rnd } from '../math';
import type { Entity } from './parts';
import { type World, at, flat, seat } from './world';
import { camps, firedBy, fireNear } from './fire';
import { crew, part, trusts, warmTo } from './bonds';
import { gripping, ropes } from './links';
import { heat } from './heat';
import { drop, letGo, leave } from './hands';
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
import { turnover } from './moving';
import { farLife, weather } from './life';
import { townLife } from './towns';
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
function wake(w: World) {
  const p = at(w.me),
    every = (n: number) => Math.floor(w.t * n) !== Math.floor((w.t - 1 / 120) * n);
  w.land.keep(p);
  if (every(4)) camps(w);
  farLife(w);
  thinking(w);
  if (every(15)) regions(w);
  if (every(0.5)) turnover(w);
  if (every(2)) townLife(w);
  if (every(6)) treading(w);
  if (every(1)) crossings(w);
  if (!every(4)) return;
  for (const s of w.land.sites(p, 0))
    if (!w.found.has(s.id) && w.land.boxesOver(p, 6).length) {
      w.found.add(s.id);
      w.emit('found', { name: s.form });
    }
}

/** Somewhere to stand, a short way off. */
function nearby(w: World, p: { x: number; z: number }) {
  for (let k = 0; k < 60; k++) {
    const a = rnd(0, 6.28),
      d = rnd(10, 22 + k),
      q = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d };
    if (w.nav ? w.nav.clearance(q) > 0.8 : w.land.chunkAt(q) && w.land.firm(q) && w.land.bare(q)) return q;
  }
  return { x: p.x, z: p.z };
}

/** What the weather does to someone this step. Gives back the fire they sit by. */
function outdoors(w: World, e: Entity, dt: number) {
  const seated = !!seat(e),
    fire = seated ? undefined : fireNear(w, at(e), 4.5, e);
  weather(e.walker!, dt, !!fire, w.night, e.stuff!.wet, seated);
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
    if (w.blackout <= 0) {
      // it goes wrong, and then it goes on: morning, not far off, without your things or your company
      leave(w, w.me);
      letGo(w.me);
      for (const i of [...s.load]) drop(w, i);
      if (w.me.item!.in) drop(w, w.me);
      const b = w.me.body!,
        { x, z } = nearby(w, b.pos);
      b.pos.set(x, w.land.y(x, z) + 0.8, z);
      w.put(w.me);
      b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      b.vel.set(0, 0, 0);
      b.out.set(0, 0, 0);
      for (const e of crew(w, w.me)) {
        part(w, e, 'you were gone');
        e.agent!.home = nearby(w, b.pos); // off they went. They still know you
      }
      s.strength = 0.5;
      if (w.clock > RULES.dusk) {
        w.clock = 0.02;
        w.days++;
      }
      for (const e of w.with('mind')) {
        e.mind.alarm = 0;
        e.mind.foe = null;
        if (e.walker) e.mind.state = 'idle';
      }
    }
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
  if (s.strength > 0) outdoors(w, w.me, dt);
  if (s.strength <= 0 || s.out > 0) {
    s.strength = s.out = 0; // you pass out in your own way
    w.blackout = 2.5;
    w.emit('passedOut', {});
  }
}

/** One fixed step of everything except the physics engine, which the caller runs straight after. */
export function update(w: World, dt: number, control?: () => void) {
  w.t += dt;
  w.rebase(at(w.me));
  w.noises = w.noises.filter(n => w.t - n.t < 0.5);
  read(w);
  wake(w);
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

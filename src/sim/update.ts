// One step of the world: the clock, what is awake, and the order the rules run in.
import { RULES } from './rules';
import { rnd } from '../math';
import { type World, at, flat } from './world';
import { camps, firedBy, fireNear } from './fire';
import { crew, part, trusts, warmTo } from './bonds';
import { wanderers } from './residents';
import { heat } from './heat';
import { drop, letGo, leave } from './hands';
import { carried, cargo } from './carried';
import { impacts } from './harm';
import { walking } from './walking';
import { feelings } from './senses';
import { minds, visitors } from './monsters';
import { people } from './people';
import { placesNear } from './places';
import { fill } from './residents';
import { acting } from './actions';
import { rolling, spilling, orders } from './systems';
import { driving } from './driving';

function read(w: World) {
  for (const e of w.with('body')) {
    const b = e.body;
    if (e.inside || e.item?.in) continue; // moved by whoever has them
    b.pos0.copy(b.pos);
    b.q0.copy(b.q);
    b.pos.copy(b.rb.translation() as any);
    b.q.copy(b.rb.rotation() as any);
    b.vel.copy(b.rb.linvel() as any);
    b.jolt.subVectors(b.vel, b.out);
    const y = w.land.y(b.pos.x, b.pos.z); // the ground is a thin skin: put back anything that got through it
    if (b.pos.y < y - 0.1) {
      b.pos.y = y + b.half.y + (e.walker?.lift ?? 0) + 0.05;
      b.rb.setTranslation(b.pos, true);
      b.rb.setLinvel({ x: b.vel.x * 0.5, y: 0, z: b.vel.z * 0.5 }, true);
      b.vel.y = 0;
      b.jolt.set(0, 0, 0);
    }
  }
  w.survey();
}

/** Far things stand still until someone comes back. Near places fill up the first time. */
function wake(w: World) {
  const p = at(w.me);
  if (!w.land.chunkAt(p) || Math.floor(w.t * 15) !== Math.floor((w.t - 1 / 120) * 15)) w.land.keep(p, 1); // a little at a time, so it never stalls
  if (Math.floor(w.t * 4) !== Math.floor((w.t - 1 / 120) * 4)) camps(w);
  if (Math.floor(w.t * 4) === Math.floor((w.t - 1 / 120) * 4)) return;
  for (const e of w.entities.values()) {
    if (!e.body || e === w.me || e.item?.in) continue;
    const d = flat(e.body.pos, p),
      away = d > (e.asleep ? 100 : 115) || !w.land.chunkAt(e.body.pos);
    if (away !== !!e.asleep) {
      e.asleep = away;
      w.changed();
      e.body.rb.setEnabled(!away);
      e.body.jolt.set(0, 0, 0);
      for (const c of e.bed?.items ?? []) if (c) c.asleep = away;
      for (const c of e.walker?.load ?? []) c.asleep = away;
    }
  }
  wanderers(w);
  for (const q of placesNear(w.land, p.x, p.z, 95)) {
    if (!w.spawned.has(q.id) && w.land.chunkAt(q)) {
      w.spawned.add(q.id);
      fill(w, q);
    }
    if (q.big && !w.found.has(q.id) && flat(q, p) < 17) {
      w.found.add(q.id);
      w.emit('found', { name: q.kind });
    }
  }
}

/** Somewhere to stand, a short way off. */
function nearby(w: World, p: { x: number; z: number }) {
  for (let k = 0; k < 20; k++) {
    const a = rnd(0, 6.28),
      d = rnd(10, 22),
      q = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d };
    if (
      w.nav
        ? w.nav.clearance(q) > 0.8
        : w.land.chunkAt(q) && w.land.surface(q.x, q.z).kind !== 2 && !w.land.boxesNear(q, 3).length
    )
      return q;
  }
  return { x: p.x, z: p.z };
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
  const p = at(w.me),
    warm = fireNear(w, p, 4.5, w.me) && !w.me.inside;
  if (w.blackout > 0) {
    w.blackout -= dt;
    if (w.blackout <= 0) {
      // it goes wrong, and then it goes on: morning, not far off, without your things or your company
      leave(w, w.me);
      if (s.towing) letGo(s.towing);
      for (const i of [...s.load]) drop(w, i);
      if (w.me.item!.in) drop(w, w.me);
      const b = w.me.body!,
        { x, z } = nearby(w, b.pos);
      b.pos.set(x, w.land.y(x, z) + 0.8, z);
      b.rb.setTranslation(b.pos, true);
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
        if (e.walker) e.mind.state = e.mind.kind === 'guard' ? 'round' : 'idle';
      }
    }
    return;
  }
  for (const e of w.with('agent')) {
    const o = e.walker!;
    if (o.out > 0) continue;
    const fire = fireNear(w, at(e), 4.5, e);
    if (fire) {
      o.strength = Math.min(o.whole, o.strength + dt * 0.02);
      const by = firedBy(fire);
      if (by && !trusts(e, by) && o.state === 'up') warmTo(w, e, by, dt * RULES.warmth);
    } else if (w.night && o.chill) {
      o.strength -= dt * RULES.cold * 0.55 * o.chill;
      if (o.strength <= 0) {
        o.strength = 0.01;
        o.out = 25;
      }
    } else o.strength = Math.min(o.whole, o.strength + dt * 0.004);
    const { boss } = e.agent;
    if (boss && (boss.dead || flat(at(e), at(boss)) > RULES.parted)) part(w, e, 'lost you');
  }
  if (warm) s.strength = Math.min(1, s.strength + dt * 0.02);
  else if (w.night) s.strength -= dt * RULES.cold * (w.me.inside ? 0.5 : 1);
  else s.strength = Math.min(1, s.strength + dt * 0.004);
  if (s.strength <= 0) {
    s.strength = 0;
    w.blackout = 2.5;
    w.emit('passedOut', {});
  }
}

/** One fixed step of everything except the physics engine, which the caller runs straight after. */
export function update(w: World, dt: number, control?: () => void) {
  w.t += dt;
  w.noises = w.noises.filter(n => w.t - n.t < 0.5);
  read(w);
  wake(w);
  minds(w, dt);
  if (!w.nav) visitors(w);
  people(w, dt);
  control?.();
  if (w.blackout > 0) Object.assign(w.me.walker!.want, { x: 0, z: 0, hurry: 0, careful: true, jump: false });
  acting(w, dt);
  impacts(w);
  walking(w, dt);
  driving(w, dt);
  rolling(w, dt);
  spilling(w, dt);
  w.water.flow(dt);
  orders(w, dt);
  heat(w, dt);
  feelings(w);
  living(w, dt);
  carried(w);
  cargo(w);
  for (const e of w.with('body'))
    if (!e.item?.in && !e.inside && !e.dead) {
      const v = e.body.rb.linvel();
      e.body.out.set(v.x, v.y - RULES.gravity * dt, v.z);
    }
}

// Monsters. Each has one plain habit. They walk, slip, carry and get hurt by the same rules as the player.
//   guard   walks a round, looks into noises, chases what it sees. Leaves its post for a while, not for good
//   brute   ignores you until something is loud, then charges at the sound and flattens whatever is in between
//   goblin  steals loose things and cargo and runs home. Keeps away from fire
//   mimic   is a crate. Wakes when opened, hit, or late at night
import { Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { MonsterState, Mind, Entity, With } from './parts';
import { stuff } from './matter';
import { type World, at, flat, speed } from './world';
import { fireNear } from './fire';
import { walker, brute, goblin } from './make';
import { take, drop } from './hands';
import { push, knock, hurt, fell } from './harm';
import { sees, hears } from './senses';
import { go, around } from './steering';

const become = (m: Mind, w: World, state: MonsterState, secs: number) => {
  m.state = state;
  m.until = w.t + secs;
  m.next = 0;
};

function strike(w: World, me: Entity, o: Entity, dmg: number, shove: number) {
  const s = me.walker!,
    d = flat(me.body!.pos, at(o)) || 1,
    dir = { x: (at(o).x - me.body!.pos.x) / d, z: (at(o).z - me.body!.pos.z) / d };
  if (w.t - s.hitAt < 1.1) return;
  s.hitAt = w.t;
  w.emit('swung', { who: me });
  if (o.inside) {
    push(o.inside, dir, 1.2, 0.5);
    return;
  }
  push(o, dir, shove, 1);
  knock(o, dir, shove * 0.16);
  hurt(w, o, dmg, me);
}

const within = (me: Entity, o: Entity) =>
  flat(me.body!.pos, at(o)) < me.body!.half.x + (o.inside ? 2 : o.body!.half.x) + 0.7 &&
  Math.abs(me.body!.pos.y - at(o).y) < 1.8;

function guarding(w: World, me: With<'mind'>, dt: number) {
  const m = me.mind,
    p = me.body!.pos,
    i = me.walker!.want;
  if (m.state === 'dizzy') {
    if (w.t > m.until) become(m, w, 'round', 0);
    return;
  }
  let best = 0,
    foe: Entity | null = null;
  for (const o of w.with('walker'))
    if (o.name !== 'guard') {
      const s = sees(w, me, o);
      if (s > best) {
        best = s;
        foe = o;
      }
    }
  if (foe) {
    m.foe = foe;
    m.last = { x: at(foe).x, z: at(foe).z };
    m.seenAt = w.t;
  }
  const was = m.alarm;
  m.alarm = clamp(
    m.alarm +
      (best ? best * (1.1 + me.walker!.temper.haste * 0.8 + (foe ? (me.walker!.mood.get(foe.id) ?? 0) : 0)) : -0.25) *
        dt,
    0,
    1,
  );
  if (m.alarm >= 1 && m.state !== 'hunt') {
    become(m, w, 'hunt', 99);
    w.noise(p, 16, me);
    w.emit('alarmed', { who: me });
  } else if (was < 0.3 && m.alarm >= 0.3 && m.state === 'round') {
    m.goal = m.last;
    become(m, w, 'look', 7);
  }
  if (m.state === 'hunt') {
    if (!m.foe || m.foe.dead || w.t - m.seenAt > 5 || flat(p, m.home) > 60) {
      m.foe = null;
      m.alarm = 0.25;
      m.goal = m.last;
      become(m, w, 'look', 6);
      return;
    }
    if (within(me, m.foe)) {
      i.face = at(m.foe);
      strike(w, me, m.foe, 0.22, 4.5);
    } else go(w, me, m.last, 1);
    return;
  }
  const n = hears(w, me);
  if (n && n.by?.look !== 'guard') {
    m.goal = n.p;
    become(m, w, 'look', 8);
  }
  if (m.state === 'look') {
    if (!m.goal || go(w, me, m.goal, 0.25)) {
      i.face = {
        x: p.x + Math.sin(me.walker!.yaw + Math.sin(w.t * 1.7) * 1.2),
        z: p.z + Math.cos(me.walker!.yaw + Math.sin(w.t * 1.7) * 1.2),
      };
    }
    if (w.t > m.until) {
      m.goal = null;
      become(m, w, 'round', 0);
    }
    return;
  }
  if (!m.goal || go(w, me, m.goal, 0)) {
    if (!m.goal || w.t > m.until) {
      m.goal = around(m.home, 15);
      m.until = w.t + rnd(1, 3) + flat(p, m.goal) / 1.6;
    }
  }
}

function charging(w: World, me: With<'mind'>) {
  const m = me.mind,
    b = me.body!,
    p = b.pos,
    i = me.walker!.want;
  if (m.state === 'dizzy') {
    if (w.t > m.until) become(m, w, 'idle', 0);
    return;
  }
  if (m.state === 'roar') {
    i.face = m.last;
    if (w.t > m.until) {
      const d = flat(p, m.last) || 1;
      m.dir = { x: (m.last.x - p.x) / d, z: (m.last.z - p.z) / d };
      become(m, w, 'charge', clamp(d / 7 + 0.6, 1, 3));
    }
    return;
  }
  if (m.state === 'charge') {
    i.x = m.dir.x;
    i.z = m.dir.z;
    i.hurry = 1;
    if (speed(me) > 3)
      for (const o of w.with('body')) {
        if (o === me || o.inside || o.item?.in || (o.walker && w.t - o.walker.hitAt < -1)) continue;
        const dx = o.body.pos.x - p.x,
          dz = o.body.pos.z - p.z,
          d = Math.hypot(dx, dz);
        if (
          d > 1.15 + (o.van ? 1.4 : o.body.half.x) ||
          Math.abs(o.body.pos.y - p.y) > 1.7 ||
          dx * m.dir.x + dz * m.dir.z < 0
        )
          continue;
        if (o.van) {
          push(o, m.dir, 4, 2);
          for (const c of o.bed!.items)
            if (c && rnd(0, 1) < 0.5) {
              drop(w, c, c.body!.pos.clone().setY(c.body!.pos.y + 0.5), new Vector3(m.dir.x * 5, 4, m.dir.z * 5));
            }
          w.emit('crash', { who: o, hard: 7 });
          become(m, w, 'dizzy', 2.5);
          break;
        }
        if (o.walker?.state === 'down') continue;
        push(o, m.dir, 6, 3.5);
        if (o.walker) {
          knock(o, m.dir, 1.5);
          hurt(w, o, 0.38, me);
        } else w.emit('crash', { who: o, hard: 6 });
      }
    const wall =
      b.jolt.length() > 5 &&
      w.phys.castRay(new w.R.Ray(p, { x: m.dir.x, y: 0, z: m.dir.z }), 1.6, true, w.R.QueryFilterFlags.ONLY_FIXED);
    if (wall) {
      const t = w.land.boxesNear({ x: p.x + m.dir.x, z: p.z + m.dir.z }, 1.5).find(c => c.tree);
      if (t) fell(w, t.tree!, m.dir, false);
      hurt(w, me, 0.35, null);
      w.noise(p, 20, me);
      w.emit('crash', { who: me, hard: 8 });
      if (!me.dead) become(m, w, 'dizzy', 4);
    } else if (w.t > m.until) become(m, w, 'dizzy', 1.5);
    return;
  }
  const n = hears(w, me),
    foe = w
      .with('walker')
      .find(
        o => o.name !== 'brute' && sees(w, me, o) + (me.walker!.mood.get(o.id) ?? 0) * 0.4 > 0.45 && sees(w, me, o),
      );
  if ((n && 1 - flat(n.p, p) / n.r > 0.12 && flat(n.p, p) < 38) || foe) {
    m.last = foe ? { x: at(foe).x, z: at(foe).z } : n!.p;
    become(m, w, 'roar', 0.95);
    w.noise(p, 24, me);
    w.emit('alarmed', { who: me });
    return;
  }
  if (!m.goal || go(w, me, m.goal, 0)) {
    if (w.t > m.until) {
      m.goal = around(m.home, 7);
      m.until = w.t + rnd(3, 8);
    }
  }
}

function thieving(w: World, me: With<'mind'>) {
  const m = me.mind,
    p = me.body!.pos,
    s = me.walker!,
    got = s.load[0];
  const fire = fireNear(w, p, 5.5, me);
  if (got) {
    if (go(w, me, m.home, 1) || flat(p, m.home) < 1.5) {
      drop(w, got);
      w.emit('pleased', { who: me });
      become(m, w, 'idle', rnd(3, 6));
    }
    return;
  }
  if (fire && m.state !== 'flee') {
    const d = flat(p, at(fire)) || 1;
    m.goal = { x: p.x + ((p.x - at(fire).x) / d) * 9, z: p.z + ((p.z - at(fire).z) / d) * 9 };
    become(m, w, 'flee', 2.5);
  }
  const who =
    m.state === 'flee'
      ? undefined
      : w
          .with('walker')
          .find(
            o =>
              (o === w.me || o.agent) &&
              !o.inside &&
              flat(p, at(o)) < 2.2 + s.temper.care * 2 + (s.mood.get(o.id) ?? 0) * 2.5 &&
              !o.walker.load.length &&
              sees(w, me, o),
          );
  if (who) {
    const d = flat(p, at(who)) || 1;
    m.goal = { x: p.x + ((p.x - at(who).x) / d) * 12, z: p.z + ((p.z - at(who).z) / d) * 12 };
    become(m, w, 'flee', 2);
    w.emit('alarmed', { who: me });
  }
  if (m.state === 'flee') {
    if (w.t > m.until || !m.goal) become(m, w, 'idle', 1);
    else go(w, me, m.goal, 1);
    return;
  }
  if (w.t < m.until) return;
  if (
    !m.prey ||
    m.prey.dead ||
    m.prey.walker ||
    (m.prey.item!.in && !m.prey.item!.in.bed) ||
    fireNear(w, at(m.prey), 5, m.prey)
  ) {
    const reach = m.visitor ? 90 : w.night ? 60 : 32;
    m.prey = null;
    let best = reach;
    for (const o of w.with('item')) {
      if (
        o.walker ||
        (o.item.in && !o.item.in.bed) ||
        flat(o.body!.pos, m.home) < 5 ||
        flat(o.body!.pos, m.home) > reach ||
        fireNear(w, o.body!.pos, 5, o)
      )
        continue;
      const d = flat(o.body!.pos, p);
      if (d < best && Math.abs(o.body!.pos.y - w.land.y(o.body!.pos.x, o.body!.pos.z)) < 2) {
        best = d;
        m.prey = o;
      }
    }
    if (!m.prey) {
      m.goal = around(m.home, 5);
      become(m, w, 'idle', rnd(2, 5));
    }
  }
  if (!m.prey) {
    if (m.goal) go(w, me, m.goal, 0);
    return;
  }
  const v = m.prey.item!.in,
    q = v ? v.body!.pos : at(m.prey),
    d = flat(p, q);
  if (d < (v ? 2.9 : 0.8)) {
    if (v && speed(v) > 3) return;
    {
      const from = m.prey.item!.owner;
      take(w, me, m.prey);
      if (from) w.emit('stolen', { item: m.prey, by: me, from });
    }
    m.prey = null;
  } else go(w, me, q, d > 12 ? 0.8 : 0.35);
}

function pretending(w: World, me: With<'mind'>, dt: number) {
  const m = me.mind,
    b = me.body!,
    it = me.item;
  if (it) {
    // still a crate
    const p = b.pos,
      near =
        w
          .with('walker')
          .filter(o => o === w.me || o.agent)
          .sort((a, b) => flat(at(a), p) - flat(at(b), p))[0] ?? w.me,
      d = flat(p, at(near));
    if (it.in) m.kept += dt;
    else if (d < 25 && w.t > m.next) {
      m.next = w.t + rnd(3, 7);
      b.rb.applyImpulse({ x: 0, y: b.mass * 0.9, z: 0 }, true);
      b.rb.applyTorqueImpulse({ x: 0, y: rnd(-0.5, 0.5) * b.mass * 0.35, z: 0 }, true);
    } // the giveaway
    if (w.night && m.kept > 20 && d < 9 && rnd(0, 1) < dt * 0.12) {
      m.alarm = 1;
      m.foe = near;
    }
    if (m.alarm < 1) return;
    if (it.in) drop(w, me, p.clone().setY(p.y + 0.5), new Vector3(rnd(-1, 1), 5, rnd(-1, 1)));
    delete me.item;
    me.name = me.look = 'mimic';
    me.stuff = { ...stuff('mimic')!, heat: me.stuff!.heat };
    me.walker = walker({
      walk: 2,
      run: 5.2,
      lift: 0.12,
      strength: 0.7,
      yaw: Math.atan2(at(near).x - p.x, at(near).z - p.z),
      state: 'rising',
      from: b.q.clone(),
    });
    b.rb.setEnabledRotations(false, false, false, true);
    b.col.setFriction(0);
    m.seenAt = w.t;
    m.alarm = 0;
    m.kept = 0;
    w.noise(p, 14, me);
    w.emit('woke', { who: me });
    return;
  }
  const foe =
    m.foe && !m.foe.dead
      ? m.foe
      : (w
          .with('walker')
          .filter(o => o === w.me || o.agent)
          .sort((a, b) => flat(at(a), me.body!.pos) - flat(at(b), me.body!.pos))[0] ?? w.me);
  if (sees(w, me, foe)) {
    m.seenAt = w.t;
    m.last = { x: at(foe).x, z: at(foe).z };
  }
  if (w.t - m.seenAt > 6) {
    // lost interest: a crate again
    if (speed(me) > 0.3) return;
    delete me.walker;
    me.name = me.look = 'crate';
    me.stuff = stuff('crate');
    me.item = { kind: 'crate', in: null, slot: 0, thrown: null, last: null, owner: null };
    b.rb.setEnabledRotations(true, true, true, true);
    b.col.setFriction(0.7);
    m.foe = null;
    return;
  }
  if (within(me, foe)) {
    me.walker!.want.face = at(foe);
    strike(w, me, foe, 0.16, 3.4);
  } else {
    go(w, me, m.last, 1);
    me.walker!.want.jump = Math.sin(w.t * 5 + me.id) > 0.7;
  }
}

export function minds(w: World, dt: number) {
  for (const me of w.with('mind')) {
    const i = me.walker?.want;
    if (me.item?.in && me.item.in.asleep) continue;
    if (i) {
      i.x = i.z = i.hurry = 0;
      i.face = null;
      i.jump = false;
      i.careful = false;
      if (me.walker!.state !== 'up') continue;
    }
    if (me.stuff?.burning && i) {
      // on fire: run about, and take it with you
      const m = me.mind;
      if (w.t > m.next) {
        m.next = w.t + rnd(0.3, 0.8);
        const a = Math.atan2(m.dir.x, m.dir.z) + rnd(-1.6, 1.6);
        m.dir = { x: Math.sin(a), z: Math.cos(a) };
      }
      i.x = m.dir.x;
      i.z = m.dir.z;
      i.hurry = 1;
      for (const l of [...me.walker!.load]) drop(w, l);
      if (m.kind === 'brute' && m.state !== 'charge') become(m, w, 'charge', 3);
      if (m.kind !== 'brute') continue;
    }
    if (me.mind.kind === 'guard') guarding(w, me, dt);
    else if (me.mind.kind === 'brute') charging(w, me);
    else if (me.mind.kind === 'goblin') thieving(w, me);
    else pretending(w, me, dt);
  }
}

/** At night things come out that were not there before, and wander towards wherever it was last loud. */
export function visitors(w: World) {
  const all = w.with('mind').filter(e => e.mind.visitor),
    p = at(w.me);
  if (!w.night) {
    for (const e of all)
      if (flat(at(e), p) > 45) {
        for (const i of [...(e.walker?.load ?? [])]) drop(w, i);
        w.remove(e);
      }
    w.nextVisitor = w.t + 12;
    return;
  }
  if (w.t < w.nextVisitor || all.length >= 3) return;
  w.nextVisitor = w.t + rnd(22, 40);
  for (let k = 0; k < 12; k++) {
    const a = rnd(0, 6.28),
      d = rnd(42, 60),
      q = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d };
    if (!w.land.chunkAt(q) || w.land.surface(q.x, q.z).kind === 2) continue;
    const e = rnd(0, 1) < 0.65 || (w.days === 1 && all.some(o => o.name === 'brute')) ? goblin(w, q) : brute(w, q);
    e.mind!.visitor = true;
    if (e.name === 'brute') e.mind!.home = { x: p.x + rnd(-14, 14), z: p.z + rnd(-14, 14) };
    return;
  }
}

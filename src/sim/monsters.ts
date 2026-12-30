// What makes each monster itself. They think, follow and take orders like anyone else, in people.ts. Here is only what comes on top:
//   guard   looks into noises and hunts what it sees. Leaves its post for a while, not for good
//   brute   ignores you until something is loud, then charges at the sound and flattens whatever is in between
//   mimic   is a crate. Wakes when opened, hit, or late at night
import { Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { MonsterState, Mind, Entity, With } from './parts';
import { stuff } from './matter';
import { type World, at, flat, speed, cargo } from './world';
import { agent, item, walker, brute } from './make';
import { drop, letGo } from './hands';
import { push, knock, hurt, fell } from './harm';
import { sees, hears } from './senses';
import { against } from './bonds';
import { RULES } from './rules';
import { hit } from './sounds';

type Monster = With<'mind' | 'agent' | 'walker' | 'body'>;

const become = (m: Mind, w: World, state: MonsterState, secs = 0) => {
  m.state = state;
  m.until = w.t + secs;
  m.next = 0;
};

/** What they notice, and what it does to them. True while their body is not theirs to command. */
export function habit(w: World, me: Monster, dt: number): boolean {
  const m = me.mind;
  if (m.state === 'dizzy') {
    if (w.t > m.until) become(m, w, 'idle');
    return true;
  }
  if (m.kind === 'brute') return charging(w, me);
  if (m.kind === 'mimic') return pretending(w, me);
  watching(w, me, dt);
  return false;
}

/** The one they are after, and where they last saw them. */
function spot(w: World, m: Mind, foe: Entity) {
  m.foe = foe;
  m.last = { x: at(foe).x, z: at(foe).z };
  m.seenAt = w.t;
}

function watching(w: World, me: Monster, dt: number) {
  const m = me.mind,
    A = me.agent,
    p = me.body.pos;
  let best = 0,
    foe: Entity | null = null;
  for (const o of w.with('walker'))
    if (against(me, o)) {
      const s = sees(w, me, o);
      if (s > best) {
        best = s;
        foe = o;
      }
    }
  if (foe) spot(w, m, foe);
  const was = m.alarm;
  m.alarm = clamp(
    m.alarm +
      (best ? best * (1.1 + me.walker.temper.haste * 0.8 + (foe ? (me.walker.mood.get(foe.id) ?? 0) : 0)) : -0.25) * dt,
    0,
    1,
  );
  if (m.state === 'hunt') {
    const post = A.boss ? at(A.boss) : A.side && !A.trek ? A.home : p; // those who are out, or belong to nobody, have none
    if (m.foe && !m.foe.dead && against(me, m.foe) && w.t - m.seenAt <= 5 && flat(p, post) <= 60) return;
    m.foe = null;
    m.alarm = 0.25;
    m.goal = m.last;
    become(m, w, 'look', 6);
    return;
  }
  if (m.alarm >= 1) {
    become(m, w, 'hunt', 99);
    A.next = 0;
    w.noise(p, 16, me);
    w.emit('alarmed', { who: me });
    return;
  }
  const n = hears(w, me);
  if (n && (!n.by || against(me, n.by))) {
    m.goal = n.p;
    become(m, w, 'look', 8);
  } else if (was < 0.3 && m.alarm >= 0.3 && m.state === 'idle') {
    m.goal = m.last;
    become(m, w, 'look', 7);
  } else if (m.state === 'look' && w.t > m.until) become(m, w, 'idle');
}

function charging(w: World, me: Monster): boolean {
  const m = me.mind,
    b = me.body,
    p = b.pos,
    i = me.walker.want;
  if (me.stuff?.burning) {
    // on fire: runs about, and takes it with it
    if (w.t > m.next) {
      const a = Math.atan2(m.dir.x, m.dir.z) + rnd(-1.6, 1.6);
      m.dir = { x: Math.sin(a), z: Math.cos(a) };
      if (m.state !== 'charge') become(m, w, 'charge', 3);
      m.next = w.t + rnd(0.3, 0.8);
    }
    for (const l of [...me.walker.load]) drop(w, l);
  }
  if (m.state === 'roar') {
    i.face = m.last;
    if (w.t > m.until) {
      const d = flat(p, m.last) || 1;
      m.dir = { x: (m.last.x - p.x) / d, z: (m.last.z - p.z) / d };
      become(m, w, 'charge', clamp(d / 7 + 0.6, 1, 3));
    }
    return true;
  }
  if (m.state === 'charge') {
    i.x = m.dir.x;
    i.z = m.dir.z;
    i.hurry = 1;
    if (speed(me) > 3)
      for (const o of w.with('body')) {
        if (o === me || o.item?.in || (o.walker && w.t - o.walker.hitAt < -1)) continue;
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
          for (const c of cargo(o))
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
      w.phys.castRay(w.ray(p, { x: m.dir.x, y: 0, z: m.dir.z }), 1.6, true, w.R.QueryFilterFlags.ONLY_FIXED);
    if (wall) {
      const t = w.land.boxesNear({ x: p.x + m.dir.x, z: p.z + m.dir.z }, 1.5).find(c => c.tree);
      if (t) fell(w, t.tree!, m.dir, false);
      hurt(w, me, 0.35, null);
      w.noise(p, 20, me, hit(w, me));
      w.emit('crash', { who: me, hard: 8 });
      if (!me.dead) become(m, w, 'dizzy', 4);
    } else if (w.t > m.until) become(m, w, 'dizzy', 1.5);
    return true;
  }
  const n = hears(w, me),
    foe = w.with('walker').find(o => {
      if (!against(me, o)) return false;
      const s = sees(w, me, o);
      return s > 0 && s + (me.walker.mood.get(o.id) ?? 0) * 0.4 > 0.45;
    }),
    loud = n && (n.by ? against(me, n.by) : !me.agent.boss) && 1 - flat(n.p, p) / n.r > 0.12 && flat(n.p, p) < 38;
  if (!loud && !foe) return false;
  if (foe) spot(w, m, foe);
  else m.last = n!.p;
  letGo(me);
  become(m, w, 'roar', 0.95);
  w.noise(p, 24, me);
  w.emit('alarmed', { who: me });
  return true;
}

/** Whoever is nearest that it has something against. */
const prey = (w: World, me: Entity) =>
  w
    .with('walker')
    .filter(o => (o === w.me || o.agent) && !o.mind && against(me, o))
    .sort((a, b) => flat(at(a), me.body!.pos) - flat(at(b), me.body!.pos))[0] as Entity | undefined;

/** Up and about. Not for long, unless it has found company. */
function pretending(w: World, me: Monster): boolean {
  const m = me.mind,
    b = me.body;
  if (m.foe && (m.foe.dead || !against(me, m.foe))) m.foe = null;
  const foe = m.foe ?? (me.agent.boss ? null : prey(w, me));
  if (foe && sees(w, me, foe)) spot(w, m, foe);
  m.state = m.foe && w.t - m.seenAt < 6 ? 'hunt' : 'idle';
  if (m.state === 'hunt') {
    me.walker.want.jump = Math.sin(w.t * 5 + me.id) > 0.7;
    return false;
  }
  if (me.agent.boss || w.t - m.seenAt < 6) return false;
  if (speed(me) > 0.3) return true;
  for (const i of [...me.walker.load]) drop(w, i);
  letGo(me);
  m.self = me.agent;
  m.state = 'crate';
  const e: Entity = me;
  delete e.walker;
  delete e.agent;
  w.changed();
  e.name = e.look = 'crate';
  e.stuff = stuff('crate');
  e.item = item('crate');
  b.rb.setEnabledRotations(true, true, true, true);
  b.col.setFriction(0.7);
  m.foe = null;
  return true;
}

/** Still a crate, as far as anyone can tell. */
export function crates(w: World, dt: number) {
  for (const me of w.with('mind')) {
    if (me.walker) continue;
    const m = me.mind,
      b = me.body!,
      p = b.pos,
      it = me.item!,
      near = prey(w, me),
      d = near ? flat(p, at(near)) : 1e9;
    if (it.in) m.kept += dt;
    else if (d < 25 && w.t > m.next) {
      m.next = w.t + rnd(3, 7);
      b.rb.applyImpulse({ x: 0, y: b.mass * 0.9, z: 0 }, true);
      b.rb.applyTorqueImpulse({ x: 0, y: rnd(-0.5, 0.5) * b.mass * 0.35, z: 0 }, true);
    } // the giveaway
    if (w.night && m.kept > 20 && d < 9 && rnd(0, 1) < dt * 0.12) {
      m.alarm = 1;
      m.foe = near ?? null;
    }
    if (m.alarm >= 1) wake(w, me, m.foe ?? near ?? null);
  }
}

function wake(w: World, me: With<'mind'>, foe: Entity | null) {
  const m = me.mind,
    b = me.body!,
    p = b.pos,
    to = foe ? at(foe) : p;
  if (me.item!.in) drop(w, me, p.clone().setY(p.y + 0.5), new Vector3(rnd(-1, 1), 5, rnd(-1, 1)));
  me.item!.kind = 'living';
  me.name = me.look = 'mimic';
  me.stuff = { ...stuff('mimic')!, heat: me.stuff!.heat };
  me.walker = walker({
    walk: 2,
    run: 5.2,
    lift: 0.12,
    strength: 0.7,
    might: 4, // it bites
    chill: 0,
    yaw: Math.atan2(to.x - p.x, to.z - p.z),
    state: 'rising',
    from: b.q.clone(),
  });
  Object.assign(me.walker.temper, { work: 0, tidy: 0 });
  me.agent = m.self ??= agent(p, { likes: 'food' });
  w.changed();
  b.rb.setEnabledRotations(false, false, false, true);
  b.col.setFriction(0);
  become(m, w, 'idle');
  m.foe = foe && against(me, foe) ? foe : null;
  m.last = { x: to.x, z: to.z };
  m.seenAt = w.t;
  m.alarm = 0;
  m.kept = 0;
  w.noise(p, 14, me, hit(w, me));
  w.emit('woke', { who: me });
}

/** At night, a big fire or a great noise brings something big to see what it was. A small fire does not. */
export function visitors(w: World) {
  const all = w.with('mind').filter(e => e.mind.visitor && !e.agent?.boss),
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
  if (w.t < w.nextVisitor || all.length >= 2) return;
  const bright = w.camps.find(c => c.size >= RULES.bright)?.p,
    lure = bright ?? (w.t - w.din.t < 20 ? w.din.p : null);
  if (!lure) return;
  w.nextVisitor = w.t + rnd(35, 70);
  for (let k = 0; k < 12; k++) {
    const a = rnd(0, 6.28),
      d = rnd(42, 60),
      q = { x: lure.x + Math.sin(a) * d, z: lure.z + Math.cos(a) * d };
    if (!w.land.chunkAt(q) || !w.land.firm(q)) continue;
    const e = brute(w, q);
    e.mind!.visitor = true;
    e.agent!.home = { x: lure.x + rnd(-14, 14), z: lure.z + rnd(-14, 14) };
    return;
  }
}

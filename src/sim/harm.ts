// Pushes, knocks, injuries, and things breaking.
import { Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { P2, Entity } from './parts';
import { facing, flat, type World, seat } from './world';
import { light } from './fire';
import { body, thing, wood, fuel, food, crate, remains } from './make';
import { drop } from './hands';
import { blame } from './grudges';
import { RULES } from './rules';
import { hit } from './sounds';

export function push(e: Entity, d: P2, v: number, up = 0) {
  const b = e.body!;
  if (e.item?.in || e.rope?.b) return; // whoever has them takes it
  e.touched = true;
  b.rb.applyImpulse({ x: d.x * v * b.mass, y: up * b.mass, z: d.z * v * b.mass }, true);
}

export function knock(e: Entity, d: P2, by: number) {
  const s = e.walker!;
  s.lean.x += d.x * by;
  s.lean.z += d.z * by;
}

export function hurt(w: World, e: Entity, amount: number, by: Entity | null) {
  const s = e.walker;
  if (!s || amount <= 0 || seat(e)) return;
  s.strength -= amount;
  if (by) Object.assign(s, { hurtBy: by, hurtAt: w.t });
  w.emit('hurt', { who: e, by, amount });
  if (s.strength <= 0 && e.agent && !e.mind && !s.mortal) {
    s.strength = 0;
    if (s.state === 'up' && s.out <= 0) {
      knock(e, { x: rnd(-1, 1), z: rnd(-1, 1) }, 3);
    }
    s.out = 14;
    return;
  } // people are only knocked out
  if (s.strength <= 0 && e !== w.me) {
    // monsters stay down, and leave something behind
    for (const i of [...s.load]) drop(w, i);
    const p = e.body!.pos.clone();
    w.emit('died', { who: e });
    w.remove(e);
    if (e.mind?.kind === 'mimic') return open(w, crate(w, p, p.y - 0.3), by);
    const guard = e.mind?.kind === 'guard',
      beside = { x: p.x + 1.1, z: p.z };
    if (guard) fuel(w, beside, p.y - 0.3);
    else food(w, beside, p.y - 0.2);
    remains(w, guard ? 'hull' : 'carcass', p, p.y - 0.3, e.id);
  }
}

/** A crate gives up what is in it. A mimic does not like it. */
export function open(w: World, e: Entity, by: Entity | null) {
  if (e.dead) return;
  if (e.mind) {
    e.mind.alarm = 1;
    e.mind.foe = by;
    return;
  }
  const p = e.body!.pos.clone(),
    h = (n: number) => w.land.hash(e.id, n, 77);
  const hot = e.stuff!.burning ? 0.7 : 0;
  w.noise(p, 9, by, hit(w, e));
  w.emit('broke', { item: e });
  w.remove(e);
  for (let i = 0; i < 1 + Math.floor(h(1) * 2.4); i++) {
    const r = h(5 + i);
    thing(
      w,
      r < 0.4 ? 'food' : r < 0.7 ? 'wood' : 'fuel',
      { x: p.x + (h(i + 10) - 0.5) * 0.6, z: p.z + (h(i + 20) - 0.5) * 0.6 },
      p.y - 0.1 + i * 0.3,
    ).stuff!.heat = hot;
  }
}

/** A tree goes over. It is a heavy loose thing until it lands, whoever is under it. */
export function fell(w: World, key: string, d: P2, alight: boolean) {
  const t = w.land.uproot(key);
  if (!t) {
    w.burningTrees.delete(key);
    w.land.gone.add(key);
    return;
  } // it burned down while nobody was near

  const burning = w.burningTrees.has(key),
    h = t[0].h - 1,
    m = Math.hypot(d.x, d.z) || 1,
    y = t[0].y - t[0].h / 2 + 0.5;
  w.burningTrees.delete(key);
  for (const e of w.with('tree')) if (e.tree[0].tree === key) w.remove(e);
  const e = w.add('tree', 'trunk', {
    body: body(w, { x: t[0].x, y: y + h / 2 + 0.15, z: t[0].z }, new Vector3(0.2, h / 2, 0.2), 130),
    trunk: { h, t: w.t },
  });
  e.body!.rb.setAngvel({ x: (d.z / m) * 1.3, y: 0, z: (-d.x / m) * 1.3 }, true);
  w.noise(e.body!.pos, 14, null, hit(w, e));
  if (alight || burning) light(w, e);
}

function falling(w: World) {
  for (const e of w.with('trunk')) {
    const b = e.body!,
      up = new Vector3(0, 1, 0).applyQuaternion(b.q),
      t = w.t - e.trunk.t;
    if (t < 0.4 || !((Math.abs(up.y) < 0.35 && b.jolt.length() > 1.5) || t > 5)) continue;
    w.noise(b.pos, 26, null, hit(w, e));
    w.emit('crash', { who: e, hard: 10 });
    shatter(w, e);
  }
}

/** A trunk comes apart into logs. */
export function shatter(w: World, e: Entity) {
  const b = e.body!,
    up = new Vector3(0, 1, 0).applyQuaternion(b.q);
  w.remove(e);
  return [-0.33, 0, 0.33].map(k => {
    const p = b.pos.clone().addScaledVector(up, k * e.trunk!.h),
      l = wood(w, p, Math.max(p.y - 0.2, w.land.y(p.x, p.z)));
    l.body!.rb.setLinvel({ x: rnd(-1, 1), y: 1.5, z: rnd(-1, 1) }, true);
    if (e.stuff!.burning) light(w, l);
    return l;
  });
}

/** Things that land hard break, and hurt whoever they land on. */
export function impacts(w: World) {
  falling(w);
  for (const e of w.with('item')) {
    if (e.item.in || !e.body || (e.walker && !e.item.thrown)) continue;
    const b = e.body,
      hard = b.jolt.length(),
      was = b.out.length(),
      t = e.item.thrown;
    if (hard < 2.2) {
      if (t && w.t - t.t > 3 && !e.walker) e.item.thrown = null;
      continue;
    }
    const loud = hard * Math.max(1, b.mass / 16) ** RULES.thud;
    if (loud > 3) w.noise(b.pos, clamp(loud * 1.7, 4, 18), t?.by ?? null, hit(w, e));
    if (hard > 3) w.emit('crash', { who: e, hard });
    if (was > 3)
      for (const o of w.near(b.pos, b.half.x + 2))
        if (
          o !== e &&
          o.walker &&
          !seat(o) &&
          !o.item?.in &&
          !(t && o === t.by && w.t - t.t < 0.4) &&
          o.walker.let !== e.id && // they put it down themselves
          Math.hypot(o.body!.pos.x - b.pos.x, o.body!.pos.z - b.pos.z) < o.body!.half.x + b.half.x + 0.3 &&
          Math.abs(o.body!.pos.y - b.pos.y) < o.body!.half.y + b.half.y + 0.4
        ) {
          const m = b.mass * was,
            d = { x: b.out.x / was, z: b.out.z / was };
          knock(o, d, (m / o.body!.mass) * 1.4);
          if (!t && e.item.last) Object.assign(o.walker, { hurtBy: e.item.last, hurtAt: w.t }); // no blow, but their doing
          hurt(w, o, m / 330, t?.by ?? null);
          if (!t && m > 40) blame(w, o, e, 'dropping');
        }
    if (e.walker) continue; // people pick themselves up, in people.ts
    if ((e.stuff?.holds && !e.goods && hard > 6) || (e.mind && hard > 4)) open(w, e, t?.by ?? null);
    if (t) e.item.thrown = null;
  }
}

/** Left button: throw the top of the stack, or shove if there is nothing to throw. */
export function shove(w: World, who: Entity, dir: P2 = facing(who)) {
  const s = who.walker!,
    b = who.body!;
  if (who.item?.in || s.state !== 'up' || s.acting || w.t - s.hitAt < 0.45) return;
  s.hitAt = w.t;
  s.yaw = Math.atan2(dir.x, dir.z);
  w.emit('swung', { who });
  const top = s.load.at(-1);
  if (top) {
    // How far depends on who throws and what it weighs. The living jump as you let go, so they fly higher.
    const v = 11 / (1 + (top.body!.mass / 26) * (60 / b.mass) * (top.walker ? 0.5 : 1)),
      up = top.walker ? 7.5 : 3.2;
    drop(
      w,
      top,
      new Vector3(
        b.pos.x + dir.x * 0.75,
        b.pos.y + (top.walker ? b.half.y + top.body!.half.y + 0.2 : 0.55),
        b.pos.z + dir.z * 0.75,
      ),
      new Vector3(b.vel.x + dir.x * v, up, b.vel.z + dir.z * v),
    );
    top.item!.thrown = { by: who, t: w.t };
    top.item!.last = who;
    if (top.walker) {
      top.walker.yaw = s.yaw;
      top.walker.t = 0;
      top.walker.jumped = w.t;
    }
    s.lean.x -= dir.x * top.body!.mass * 0.008;
    s.lean.z -= dir.z * top.body!.mass * 0.008;
    return;
  }
  const reach = b.half.x + 0.95,
    m = { x: b.pos.x + dir.x * reach * 0.6, z: b.pos.z + dir.z * reach * 0.6 },
    weight = Math.min(180, b.mass) * s.might; // no blow has more than so much behind it
  for (const e of w.with('body'))
    if (
      e !== who &&
      !e.van &&
      !seat(e) &&
      !e.item?.in &&
      e !== s.towing &&
      flat(e.body.pos, m) < reach * 0.6 + e.body.half.x &&
      Math.abs(e.body.pos.y - b.pos.y) < 1.2
    ) {
      if (e.mind && !e.walker) {
        open(w, e, who);
        continue;
      }
      push(e, dir, 4 * Math.min(1.6, (b.mass * s.might) / e.body.mass), 1.2);
      if (e.item) e.item.last = who;
      if (e.walker) {
        knock(e, dir, (0.75 * weight) / e.body.mass);
        hurt(w, e, (0.13 * weight) / 60, who);
      }
    }
  for (const c of w.land.boxesNear(m, 0.8))
    if (c.tree && c.w < 1) {
      // three good knocks bring a tree down
      const n = (w.shaken.get(c.tree) ?? 0) + 1;
      w.noise(b.pos, 8, who, { id: who.id, of: ['wood'], mass: 130 });
      w.shaken.set(c.tree, n);
      w.emit('shaken', { x: c.x, y: c.y + c.h / 2, z: c.z });
      if (n > 2) fell(w, c.tree, dir, false);
      break;
    }
}

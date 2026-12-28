// Footing. Everyone who walks obeys this: the player, people, goblins, robots and brutes.
// There is one quantity to manage, lean: how far off balance you are. Bad ground, loads, slopes, sudden turns and knocks add to it.
// Being careful, or stepping into the way you are falling, takes it off. Past 1 you go over, and so does everything you carry.
import { Vector3 } from 'three';
import { rnd, clamp, damp, angleDiff } from '../math';
import type { Entity, With } from './parts';
import { RULES } from './rules';
import { type World, flat, yawQ, leanQ, loadOf } from './world';
import { grudge } from './grudges';
import { drop, letGo } from './hands';
import { push, hurt } from './harm';
import { ACTIONS } from './actions';

export const g = RULES.gravity;

/** Steps are quick and separate: stamp, pop up, slam down. */
const STAMP = 0.3; // share of a step spent with the weight on the floor

export const gait = (phase: number) => {
  const u = phase - Math.floor(phase),
    s = (u - STAMP) / (1 - STAMP);
  const up = s <= 0 ? 0 : s < 0.3 ? 1 - (1 - s / 0.3) ** 2 : 1 - ((s - 0.3) / 0.7) ** 2.6; // quick to rise, hangs for a moment, drops hard
  return { up, stamp: s < 0 ? Math.sin((Math.PI * u) / STAMP) : 0 };
};

/** What one step of the clock needs to know about someone on their feet. */
interface Stride {
  load: number; // felt weight, for someone of ordinary size
  n: Vector3; // which way the ground faces
  rest: number;
  d: number; // how far off the ground the body should be, and is
  grip: number;
  rough: number;
  wet: number;
  was: boolean; // on the ground a moment ago
  vx: number;
  vy: number;
  vz: number;
}

export function walking(w: World, dt: number) {
  for (const e of w.with('walker')) {
    if (e.inside || e.item?.in) continue;
    e.walker.t += dt;
    const step = footing(w, e);
    if (e.walker.state !== 'up') e.walker.bob = 0;
    if (e.walker.state === 'down') {
      lie(e, dt);
      continue;
    }
    stand(w, e, step, dt);
    if (e.dead) continue;
    if (e.walker.state === 'rising') {
      rise(w, e, step);
      continue;
    }
    pushOff(w, e, step, dt);
    if (e.walker.grounded) feet(w, e, step, dt);
    knocks(w, e, step);
    if (e.dead) continue;
    balance(w, e, step, dt);
  }
}

/** Something that could be stood on from there. */
const under = (o: Entity, p: Vector3) => !o.item?.in && !o.inside && flat(o.body!.pos, p) < o.body!.half.length() + 0.4;

/** What is under the feet, and whether they are on it. */
function footing(w: World, e: With<'walker'>): Stride {
  const s = e.walker,
    b = e.body!,
    rest = b.half.y + s.lift;
  const land = w.land.surface(b.pos.x, b.pos.z),
    alone = w.land.bare(b.pos) && !w.anyNear(b.pos, 3.5, o => o !== e && under(o, b.pos)); // then there is no need to feel for it
  const hit = alone
    ? null
    : w.phys.castRayAndGetNormal(
        new w.R.Ray(b.pos, { x: 0, y: -1, z: 0 }),
        rest + 0.7,
        true,
        undefined,
        undefined,
        undefined,
        b.rb,
      );
  const d = alone ? b.pos.y - land.y : hit ? hit.timeOfImpact : 99;
  const onLand = Math.abs(b.pos.y - d - land.y) < 0.12; // or on top of something
  const n = onLand
    ? land.n
    : hit && hit.normal.y > 0.5
      ? new Vector3(hit.normal.x, hit.normal.y, hit.normal.z)
      : new Vector3(0, 1, 0);
  const wet = onLand ? w.water.at(b.pos) : 0;
  const grip = (onLand ? land.grip : 0.85) * (1 - wet * 0.55) * (s.want.careful ? RULES.carefulGrip : 1);
  const was = s.grounded,
    sticky = was && w.t - s.jumped > 0.3 ? 0.32 : 0.06; // so going downhill is not a string of small falls
  s.grounded = s.state !== 'down' && d < rest + sticky && w.t - s.jumped > 0.12;
  const v = b.rb.linvel(); // including any shove since the last step
  return {
    load: (loadOf(e) * 60) / b.mass,
    n,
    rest,
    d,
    grip,
    rough: onLand ? land.rough : 0,
    wet,
    was,
    vx: v.x,
    vy: v.y,
    vz: v.z,
  };
}

/** On the floor until they have stopped moving, or have come round. */
function lie(e: With<'walker'>, dt: number) {
  const s = e.walker,
    b = e.body!;
  s.accel.x = s.accel.z = s.slip = 0;
  s.out = Math.max(0, s.out - dt);
  if (s.out > 0) {
    s.strength = Math.max(s.strength, 0.35 * s.whole);
    s.t = 0.5;
    return;
  }
  if (s.t <= 1.1 || (b.vel.length() >= 1.6 && s.t <= 4)) return;
  s.state = 'rising';
  s.t = 0;
  s.from.copy(b.q);
  b.rb.setEnabledRotations(false, false, false, true);
  b.col.setFriction(0);
  const f = new Vector3(0, 0, 1).applyQuaternion(b.q);
  if (Math.hypot(f.x, f.z) > 0.3) s.yaw = Math.atan2(f.x, f.z);
}

/** Legs hold the body up, and soak up landings. */
function stand(w: World, e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    b = e.body!,
    { n } = step;
  if (!s.grounded) {
    s.air += dt;
    if (step.vy < 1) step.vy -= 14 * dt;
    return;
  }
  if (!step.was && s.air > 0.15) {
    const hard = -step.vy;
    w.emit('landed', { who: e, hard });
    if (hard > 6) {
      s.lean.x += step.vx * hard * 0.016;
      s.lean.z += step.vz * hard * 0.016;
      w.noise(b.pos, hard, e);
    }
    if (hard > 12) hurt(w, e, (hard - 12) * 0.06, null);
    if (e.dead) return;
  }
  s.air = 0;
  const follow = -(n.x * step.vx + n.z * step.vz) / n.y;
  step.vy += clamp((step.rest - step.d) * 700 - (step.vy - follow) * 48, -90, 160) * dt + g * dt;
}

function rise(w: World, e: With<'walker'>, step: Stride) {
  const s = e.walker,
    b = e.body!,
    k = Math.min(1, s.t / 0.55);
  b.rb.setRotation(s.from.clone().slerp(yawQ(s.yaw), k * k * (3 - 2 * k)), true);
  b.rb.setLinvel({ x: step.vx * 0.9, y: step.vy, z: step.vz * 0.9 }, true);
  if (k < 1) return;
  s.state = 'up';
  s.t = 0;
  s.lean.x = s.lean.z = 0;
  w.emit('rose', { who: e });
}

/** Slower uphill, faster downhill, never harder than the ground can take. */
function pushOff(w: World, e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    b = e.body!,
    i = s.want,
    { n, load } = step;
  const m = Math.hypot(i.x, i.z),
    grade = m > 0.05 && s.grounded ? -(i.x * n.x + i.z * n.z) / (n.y * m) : 0;
  const pace = i.careful ? (RULES.careful / RULES.walk) * s.walk : s.walk + (s.run - s.walk) * i.hurry;
  const busy = s.acting ? (ACTIONS[s.acting.id].freedom ?? 0.25) : 1;
  const top = ((pace * clamp(1 - grade * 0.8, 0.3, 1.3)) / (1 + load / 160)) * (s.towing ? 0.8 : 1) * busy;
  const rate = 13 / (1 + load / 28),
    legs = (s.grounded ? 24 : 6) / (1 + load / 60);
  const ax = clamp((i.x * top - step.vx) * rate, -legs, legs),
    az = clamp((i.z * top - step.vz) * rate, -legs, legs);
  // The slope pulls too. What the feet ask of the ground is the difference, and the ground only gives so much.
  const sx = s.grounded ? g * n.x * n.y : 0,
    sz = s.grounded ? g * n.z * n.y : 0;
  let px = ax - sx,
    pz = az - sz;
  const need = Math.hypot(px, pz),
    have = s.grounded ? step.grip * g * n.y * n.y : 6;
  s.slip = Math.max(0, need - have);
  if (need > have) {
    px *= have / need;
    pz *= have / need;
  }
  s.accel.x = px + sx;
  s.accel.z = pz + sz;
  step.vx += s.accel.x * dt;
  step.vz += s.accel.z * dt;
  if (i.jump && s.air < 0.1 && w.t - s.jumped > 0.4) {
    s.jumped = w.t;
    s.grounded = false;
    step.vy = RULES.jump / (1 + load / 110);
    w.emit('jumped', { who: e });
  }
  b.rb.setLinvel({ x: step.vx, y: step.vy, z: step.vz }, true);
  const face = i.face ? { x: i.face.x - b.pos.x, z: i.face.z - b.pos.z } : m > 0.1 ? i : null;
  if (face) {
    const quick = 15 / (1 + load / 35);
    s.yaw += clamp(angleDiff(s.yaw, Math.atan2(face.x, face.z)) * quick, -quick, quick) * dt;
  }
}

/** One foot after the other, and what the ground does to each. */
function feet(w: World, e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    { load, n, vx, vz } = step,
    v = Math.hypot(vx, vz),
    L = s.lean,
    heavy = 1 + load / 32;
  if (v > 0.4) {
    const before = Math.floor(s.phase);
    s.phase += ((3 + v * 0.62) / (1 + load / 90)) * dt * (0.26 / s.lift) ** 0.5;
    if (Math.floor(s.phase) !== before) footfall(w, e, step, v, heavy);
  } else {
    // a step once started is finished, and then they stand still
    const whole = Math.floor(s.phase);
    s.phase = s.phase - whole > STAMP + 1e-6 ? Math.min(whole + 1, s.phase + 5 * dt) : whole;
  }
  s.bob = (gait(s.phase).up * (0.075 + 0.007 * v) * (s.want.careful ? 0.35 : 1) * (s.lift / 0.26)) / (1 + load / 45);
  if (s.slip > 0.5) {
    const k = Math.min(1, s.slip / 12) * 2.4 * dt * heavy ** 0.5;
    L.x += n.x * k + vx * 0.05 * k;
    L.z += n.z * k + vz * 0.05 * k;
  }
  const side = load * 0.012 * dt; // a load wants to go downhill, and to keep going
  L.x += n.x * side * 4 - s.accel.x * side * 0.16;
  L.z += n.z * side * 4 - s.accel.z * side * 0.16;
}

function footfall(w: World, e: With<'walker'>, step: Stride, v: number, heavy: number) {
  const s = e.walker,
    b = e.body!,
    L = s.lean,
    { rough, wet, vx, vz } = step,
    x = vx / v,
    z = vz / v,
    careful = s.want.careful;
  s.side = -s.side;
  w.emit('step', { who: e, rough, side: s.side });
  if (e === w.me) w.noise(b.pos, careful ? 1.5 : 3 + v * 1.4 + rough * 2, e);
  if (v > 1.7) kick(w, e, vx, vz, v);
  if (wet > 0.25 && v > 2) {
    // the feet run away from under the body
    const k = wet * clamp((v - 1.9) / 3, 0, 1) * 0.85 * (0.6 + s.temper.haste * 0.6) * heavy ** 0.4;
    L.x -= x * k + rnd(-0.1, 0.1);
    L.z -= z * k + rnd(-0.1, 0.1);
    s.phase += 0.12;
  }
  s.drift += rnd(-0.9, 0.9); // loose ground carries you off to one side for a few steps
  const slide = RULES.loose * rough * clamp((v - 0.9) / 3.6, 0, 1.3) * (careful ? 0.3 : 1) * heavy,
    a = s.yaw + s.drift;
  L.x += Math.sin(a) * slide;
  L.z += Math.cos(a) * slide;
  if (
    v > 3.3 &&
    s.lift < 0.4 && // long legs step over stones
    w.land.stonesNear({ x: b.pos.x + vx * 0.06, z: b.pos.z + vz * 0.06 }, 0.3).length
  ) {
    const t = ((RULES.trip * v) / 5) * Math.min(1.6, heavy);
    L.x += x * t;
    L.z += z * t;
    w.emit('trip', { who: e });
  }
}

/** Feet kick what is in the way. */
function kick(w: World, e: With<'walker'>, vx: number, vz: number, v: number) {
  const b = e.body!,
    L = e.walker.lean,
    toe = { x: b.pos.x + vx * 0.1, z: b.pos.z + vz * 0.1 };
  for (const o of w.near(toe, b.half.x + 1.6)) {
    const c = o.body!;
    if (
      !o.item ||
      o.item.in ||
      o.walker ||
      c.mass >= 14 ||
      Math.abs(c.pos.y - b.pos.y) >= 1.1 ||
      flat(c.pos, toe) >= b.half.x + c.half.z + 0.2
    )
      continue;
    push(o, { x: vx / v, z: vz / v }, v * 0.7, v * 0.45);
    c.rb.setAngvel({ x: vz * 1.6, y: rnd(-2, 2), z: -vx * 1.6 }, true);
    o.item.last = e;
    w.emit('kicked', { who: e });
    if (v > 3.6) {
      L.x += (vx / v) * 0.3;
      L.z += (vz / v) * 0.3;
    }
  }
}

/** Whatever hit the body since the last step tips it. Worse with your arms full. */
function knocks(w: World, e: With<'walker'>, step: Stride) {
  const { jolt } = e.body!,
    L = e.walker.lean,
    hard = jolt.length();
  if (hard > 1.2) {
    const k = (hard - 0.8) * 0.13 * (1 + step.load / 32) ** 0.6;
    L.x += (jolt.x / hard) * k;
    L.z += (jolt.z / hard) * k;
  }
  if (hard > 7) hurt(w, e, (hard - 7) * 0.05, null);
}

/** Getting the lean back under control, or not. */
function balance(w: World, e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    i = s.want,
    L = s.lean,
    l = Math.hypot(L.x, L.z),
    m = Math.hypot(i.x, i.z);
  if (l > 0.001) {
    const into = m > 0.1 && l > 0.08 ? (i.x * L.x + i.z * L.z) / (l * m) : 0; // walking the way you are falling
    const effort = RULES.recover * (i.careful ? RULES.carefulRecover : 1) * clamp(1 + into * RULES.catching, 0.35, 3);
    const keep = Math.exp((-effort / (s.grounded ? (1 + step.load / 32) ** 0.75 : 4)) * dt);
    L.x *= keep;
    L.z *= keep;
  }
  if (l > 1) {
    fall(w, e, L.x / l, L.z / l);
    return;
  }
  if (!s.grounded) s.bob = damp(s.bob, 0, 30, dt);
  // Waddle with each hop, tip into every start and back from every stop, and flap about when close to falling.
  const way = s.side * gait(s.phase).up * 0.055,
    flap = Math.max(0, l - 0.25) * 0.3;
  s.tip.x = damp(s.tip.x, L.x * 0.75 + s.accel.x * 0.011 + step.vx * 0.022, 22, dt);
  s.tip.z = damp(s.tip.z, L.z * 0.75 + s.accel.z * 0.011 + step.vz * 0.022, 22, dt);
  const x = s.tip.x + Math.cos(s.yaw) * way + Math.sin(w.t * 17 + e.id) * flap;
  const z = s.tip.z - Math.sin(s.yaw) * way + Math.cos(w.t * 14 + e.id) * flap;
  s.q.copy(leanQ(x, z)).multiply(yawQ(s.yaw));
  const turned = yawQ(s.yaw);
  if (Math.abs(turned.y - e.body!.q.y) + Math.abs(turned.w - e.body!.q.w) > 1e-6) e.body!.rb.setRotation(turned, true);
}

export function fall(w: World, e: With<'walker'>, x: number, z: number) {
  const s = e.walker,
    b = e.body!;
  s.state = 'down';
  s.t = 0;
  s.falls++;
  s.grounded = false;
  b.rb.setEnabledRotations(true, true, true, true);
  b.rb.setRotation(s.q, true);
  b.col.setFriction(0.6);
  b.rb.setLinvel({ x: b.vel.x + x * 0.8, y: Math.max(b.vel.y, 0) + 1.6, z: b.vel.z + z * 0.8 }, true);
  b.rb.setAngvel({ x: z * 6, y: rnd(-1.5, 1.5), z: -x * 6 }, true);
  s.acting = null;
  if (s.towing) letGo(s.towing);
  s.load
    .slice()
    .forEach((i, n) =>
      drop(
        w,
        i,
        undefined,
        new Vector3(
          b.vel.x * 0.8 + x * (1.4 + n * 0.8) + rnd(-0.6, 0.6),
          2 + n * 0.5,
          b.vel.z * 0.8 + z * (1.4 + n * 0.8) + rnd(-0.6, 0.6),
        ),
      ),
    );
  w.noise(b.pos, 10, e);
  w.emit('fell', { who: e });
  const wet = w.water.get(b.pos);
  if (wet?.wet.by && wet.wet.by !== e) grudge(w, e, wet.wet.by, 0.6, 'the wet floor');
}

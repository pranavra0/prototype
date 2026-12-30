// Footing. Everyone who walks obeys this: you, and those with you.
// Legs manage any ground, and arms what is too steep for them. But holding on to a slope, stopping and turning all take from what
// the legs and the ground can give, and a load leaves less of it. Whoever asks for more at speed is carried on, and off balance.
// The careful hold on to any slope. Nothing of it is chance. Lean is how far off balance they are. Past 1 they go over, and so does everything they carry.
import type RAPIER from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import { rnd, clamp, damp, lerp, angleDiff } from '../math';
import { decksNear, STEP, topAt } from './decks';
import type { Body, Entity, P2, With } from './parts';
import { HAUL, RULES } from './rules';
import { type World, flat, yawQ, leanQ, loadOf, weak } from './world';
import { drop } from './hands';
import { push, hurt } from './harm';
import { whole } from './lashing';
import { ride, rolls } from './riding';
import { buoyancy, dense, plunge } from './floating';
import { hit, tread } from './sounds';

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
  firm: boolean; // on top of something, and not on the ground
  sub: number; // share of them under water
  held: number; // share of their weight it holds up
  run: P2; // how fast it goes past
  on: P2; // the speed of what they stand on or swim in
  was: boolean; // on the ground a moment ago
  vx: number;
  vy: number;
  vz: number;
}

export function walking(w: World, dt: number) {
  for (const e of w.with('walker')) {
    if (e.item?.in) continue;
    e.walker.t += dt;
    const step = footing(w, e, dt);
    if (e.walker.state !== 'up') e.walker.bob = 0;
    if (e.walker.state === 'down') {
      lie(e);
      continue;
    }
    stand(w, e, step, dt);
    if (e.walker.state === 'rising') {
      rise(w, e, step);
      continue;
    }
    pushOff(w, e, step, dt);
    scramble(w, e, step, dt);
    if (e.walker.grounded) feet(w, e, step, dt);
    knocks(w, e);
    balance(w, e, step, dt);
  }
}

/** Something that could be stood on from there. */
const under = (o: Entity, p: Vector3) => !o.item?.in && flat(o.body.pos, p) < o.body.half.length() + 0.4;

/** What the edge of a foot is on, when there is nothing under the middle. */
function edge(w: World, b: Body, reach: number) {
  const thin = 0.02,
    foot = new w.R.Cuboid(b.half.x * 0.9, thin, b.half.z * 0.9),
    down = { x: 0, y: -1, z: 0 },
    hit = w.phys.castShape(b.pos, b.q, down, foot, 0, reach - thin, true, undefined, undefined, undefined, b.rb);
  if (!hit?.time_of_impact) return null; // or already inside something
  return { timeOfImpact: hit.time_of_impact + thin, normal: { x: 0, y: 1, z: 0 }, collider: hit.collider };
}

/** What is under the feet, and whether they are on it. */
function footing(w: World, e: With<'walker'>, dt: number): Stride {
  const s = e.walker,
    b = e.body,
    rest = b.half.y + s.lift;
  const land = w.land.surface(b.pos.x, b.pos.z),
    alone = !w.anyNear(b.pos, 3.5, o => o !== e && under(o, b.pos)); // then there is no need to feel for it
  const was = s.grounded,
    sticky = was && w.t - s.jumped > 0.3 ? 0.32 : 0.06; // so going downhill is not a string of small falls
  let hit: Pick<RAPIER.RayColliderIntersection, 'timeOfImpact' | 'normal' | 'collider'> | null = alone
    ? null
    : w.phys.castRayAndGetNormal(
        w.ray(b.pos, { x: 0, y: -1, z: 0 }),
        rest + 0.7,
        true,
        undefined,
        undefined,
        undefined,
        b.rb,
      );
  if (!alone && s.state !== 'down' && !(hit && hit.timeOfImpact < rest + sticky))
    hit = edge(w, b, rest + sticky) ?? hit;
  const own = !!e.ties?.length && !!hit && whole(e).some(o => o.body.rb.handle === hit!.collider.parent()?.handle), // no use pushing against that
    d = own ? 99 : alone ? b.pos.y - land.y : hit ? hit.timeOfImpact : 99;
  const onLand = Math.abs(b.pos.y - d - land.y) < 0.12; // or on top of something
  const n = onLand
    ? land.n
    : hit && hit.normal.y > 0.5
      ? new Vector3(hit.normal.x, hit.normal.y, hit.normal.z)
      : new Vector3(0, 1, 0);
  const level = w.land.level(b.pos.x, b.pos.z),
    dipped = (o: Entity, high: number) => clamp((level - o.body.pos.y + o.body.half.y) / high, 0, 1),
    sub = clamp((level - b.pos.y + rest) / (b.half.y * 2 + s.lift), 0, 1),
    had = b.sub;
  let held = 0,
    on: P2 = { x: 0, z: 0 },
    run = on;
  b.sub = sub;
  if (sub) {
    held = b.mass * (sub / dense(e) + (sub > 0.5 && s.strength > 0 ? RULES.paddle : 0));
    for (const i of s.load) held += buoyancy(i) * dipped(i, i.body.half.y * 2); // what they have may help
    held /= b.mass + s.load.reduce((k, i) => k + i.body.mass, 0);
    run = w.land.current(b.pos.x, b.pos.z);
    plunge(w, e, had);
  }
  const grip = (onLand ? land.grip : 0.85) * (sub ? 0.7 : 1);
  s.grounded = s.state !== 'down' && d < rest + sticky && w.t - s.jumped > 0.12 && held < 0.98;
  const o = s.grounded && hit && !onLand && loose(w, e, hit.collider.parent()?.handle),
    way = o && !e.ties?.length ? rolls(o) : null;
  if (!s.grounded) on = run;
  else if (o) on = bearing(e, o, d);
  s.rides = way && o ? o : null;
  if (o && way) on = ride(e, o, way, on, dt);
  const v = b.rb.linvel(); // including any shove since the last step
  return {
    load: (loadOf(e) * 60) / b.mass,
    n,
    rest,
    d,
    grip,
    rough: onLand ? land.rough : 0,
    firm: !onLand,
    sub,
    held,
    run,
    on,
    was,
    vx: v.x,
    vy: v.y,
    vz: v.z,
  };
}

const loose = (w: World, e: Entity, handle?: number) =>
  w.near(e.body.pos, 6).find(o => o !== e && !o.walker && o.body.rb.handle === handle);

/** Standing on something loose: it carries them along, and has to carry them. */
function bearing(e: With<'walker'>, o: Entity, d: number): P2 {
  const b = e.body,
    at = { x: b.pos.x, y: b.pos.y - d, z: b.pos.z },
    { x, z } = o.body.rb.velocityAtPoint(at);
  o.body.rb.applyImpulseAtPoint({ x: 0, y: (-(b.mass + loadOf(e)) * g) / 120, z: 0 }, at, true);
  return rolling(e, o) ?? { x, z };
}

/** On top of something that rolls they step ahead of its middle to get it going, as fast as they would walk, and behind to slow
 *  it. Their weight does the rest. */
function rolling(e: With<'walker'>, o: Entity): P2 | null {
  const { round, rb, pos, q } = o.body,
    axis = new Vector3(+(round === 'x'), +(round === 'y'), 0).applyQuaternion(q);
  if (!round || o.ties?.length || Math.abs(axis.y) > 0.5) return null;
  const way = new Vector3(-axis.z, 0, axis.x).normalize(),
    { want: i, walk, run } = e.walker,
    v = rb.linvel(),
    go = (i.x * way.x + i.z * way.z) * lerp(walk, run, i.hurry),
    ahead = clamp((go - v.x * way.x - v.z * way.z) * RULES.treads, -0.15, 0.15),
    step = (pos.clone().sub(e.body.pos).dot(way) + ahead) * 8 - go;
  return { x: v.x + way.x * step, z: v.z + way.z * step };
}

/** On the floor until they have stopped moving. */
function lie(e: With<'walker'>) {
  const s = e.walker,
    b = e.body;
  s.accel.x = s.accel.z = 0;
  if (s.t <= 1.1 || (b.vel.length() >= 1.6 && s.t <= 4)) return;
  b.col.setFriction(0);
  s.state = e.ties?.length ? 'up' : 'rising';
  s.t = 0;
  if (e.ties?.length) return;
  s.from.copy(b.q);
  b.rb.setEnabledRotations(false, false, false, true);
  const f = new Vector3(0, 0, 1).applyQuaternion(b.q);
  if (Math.hypot(f.x, f.z) > 0.3) s.yaw = Math.atan2(f.x, f.z);
}

/** Legs hold the body up, and soak up landings. */
function stand(w: World, e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    b = e.body,
    { n } = step;
  if (!s.grounded) {
    if (step.sub) {
      s.air = 0;
      step.vy = (step.vy + g * step.held * dt) * Math.exp(-3 * step.sub * dt);
      return;
    }
    s.air += dt;
    if (step.vy < 1 && !e.ties?.length && s.pull.y <= 0) step.vy -= 14 * dt; // unless they hang from something
    return;
  }
  if (!step.was && s.air > 0.15) {
    const hard = -step.vy;
    w.emit('landed', { who: e, hard });
    if (hard > 6) {
      const far = Math.max(0, hard - 11 / (1 + step.load / RULES.topples)) * 0.05; // from high up, or less with a load
      s.lean.x += step.vx * far;
      s.lean.z += step.vz * far;
      w.noise(b.pos, hard, e, tread(w, e, step.sub > 0, step.firm));
    }
    if (hard > 12) hurt(w, e, (hard - 12) * 0.06);
  }
  s.air = 0;
  const follow = -(n.x * step.vx + n.z * step.vz) / n.y;
  step.vy +=
    clamp(
      (step.rest - step.d) * 700 - (step.vy - follow) * 48,
      s.pull.y > 1 ? 0 : -90,
      e.ties?.length ? g * 0.6 : 160,
    ) *
      dt +
    g * dt;
}

function rise(w: World, e: With<'walker'>, step: Stride) {
  const s = e.walker,
    b = e.body,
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
    b = e.body,
    i = s.want,
    { n, load } = step;
  const m = Math.hypot(i.x, i.z),
    grade = m > 0.05 && s.grounded ? -(i.x * n.x + i.z * n.z) / (n.y * m) : 0;
  const pace = i.careful ? (RULES.careful / RULES.walk) * s.walk : s.walk + (s.run - s.walk) * i.hurry;
  const busy = s.acting ? 0.25 : 1;
  const legsOnly = pace * clamp(1 - grade * 0.8, 0.3, 1.3),
    swim = RULES.swim * (1 + i.hurry * 0.3) * (s.walk / RULES.walk);
  const top =
    (lerp(legsOnly, Math.min(legsOnly, swim), Math.min(1, step.sub * 1.15)) / (1 + load / RULES.heavy)) *
    (weak(e) ? RULES.limp : 1) *
    busy;
  const slow = 1 + load / RULES.swings,
    rate = s.grounded ? 13 : 13 / slow, // feet try to stop as short with a load as without
    brace = s.grounded && s.load.at(-1)?.rope && i.x * s.pull.x + i.z * s.pull.z <= 0 ? 1 : 0, // they lean against the line they hold, unless they go along with it
    dug = brace && i.haul > 0,
    legs = dug ? HAUL.feet : s.grounded ? 24 : (e.ties?.length && !step.sub ? 0 : step.sub ? RULES.stroke : 6) / slow;
  const goes = s.rides ? 0 : top; // their feet stay where they are
  const ax = clamp((i.x * goes + step.on.x - step.vx) * rate - s.pull.x * brace, -legs, legs),
    az = clamp((i.z * goes + step.on.z - step.vz) * rate - s.pull.z * brace, -legs, legs);
  // The slope pulls too. What the feet ask of the ground is the difference, and the legs and the ground only give so much.
  // So does the water, more the deeper they are in it, and it takes weight off their feet.
  const past = { x: step.run.x - step.vx, z: step.run.z - step.vz },
    sweep = s.grounded ? RULES.sweep * step.sub * Math.hypot(past.x, past.z) * (60 / b.mass) ** 0.33 : 0,
    weight = clamp(1 - step.held, 0, 1);
  const sx = s.grounded ? g * n.x * n.y * weight + past.x * sweep : 0,
    sz = s.grounded ? g * n.z * n.y * weight + past.z * sweep : 0;
  let px = ax - sx,
    pz = az - sz;
  const need = Math.hypot(px, pz),
    have = dug
      ? HAUL.feet
      : s.grounded
        ? Math.max(
            (i.careful ? RULES.legs : Math.min(step.grip * g * n.y * n.y, RULES.legs / (1 + load / RULES.bears))) *
              weight,
            step.sub * RULES.stroke,
          )
        : step.sub
          ? RULES.stroke
          : 6;
  if (need > have) {
    if (s.grounded && !dug) skid(w, e, step, px * (1 - have / need), pz * (1 - have / need), dt);
    px *= have / need;
    pz *= have / need;
  }
  s.accel.x = px + sx;
  s.accel.z = pz + sz;
  step.vx += s.accel.x * dt;
  step.vz += s.accel.z * dt;
  if (i.jump && s.air < 0.1 && step.sub < 0.6 && w.t - s.jumped > 0.4) {
    s.jumped = w.t;
    s.grounded = false;
    step.vy = RULES.jump / (1 + load / 300);
    w.emit('jumped', { who: e });
  }
  b.rb.setLinvel({ x: step.vx, y: step.vy, z: step.vz }, true);
  const face = i.face ? { x: i.face.x - b.pos.x, z: i.face.z - b.pos.z } : m > 0.1 ? i : null;
  if (face && !e.ties?.length) {
    const quick = 15 / slow;
    s.yaw += clamp(angleDiff(s.yaw, Math.atan2(face.x, face.z)) * quick, -quick, quick) * dt;
  }
}

/** What the feet asked for and did not get. If it was to stop or to turn, the rest of them goes on without the feet. */
function skid(w: World, e: With<'walker'>, step: Stride, x: number, z: number, dt: number) {
  const { load, on } = step,
    vx = step.vx - on.x,
    vz = step.vz - on.z,
    v = Math.hypot(vx, vz),
    faster = Math.max(0, x * vx + z * vz) / (v * v || 1), // they only fail to speed up: no harm in that
    k = v * RULES.skid * (1 + load / RULES.topples) * dt,
    lx = (x - vx * faster) * k,
    lz = (z - vz * faster) * k;
  e.walker.lean.x -= lx;
  e.walker.lean.z -= lz;
  if (Math.hypot(lx, lz) > 0.006) w.emit('skid', { who: e });
}

/** Up what is too steep to walk: the ground wherever they walk at it, and things if they jump or swim at them. And down it, if they
 *  are careful. */
function scramble(w: World, e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    b = e.body,
    { x, z } = s.want,
    m = Math.hypot(x, z),
    far = b.half.x + 0.3,
    feet = b.pos.y - b.half.y - s.lift,
    p = { x: b.pos.x + (x / (m || 1)) * far, z: b.pos.z + (z / (m || 1)) * far };
  if (m < 0.1 || e.ties?.length || s.climb !== undefined) return;
  const ground = w.land.y(p.x, p.z),
    top = s.grounded ? null : topAt(decksNear(w, p, 1.5), p.x, p.z, feet + RULES.mantle - STEP),
    steep = (Math.max(ground, top ?? -Infinity) - feet) / far;
  const wall = w.land.y(b.pos.x * 2 - p.x, b.pos.z * 2 - p.z) > feet + 0.2, // behind them, to hold on to
    down = s.want.careful && wall && steep < -0.45 && step.sub < 0.5 && !(s.grounded && step.firm);
  if (!down && steep < (s.grounded ? 0.45 : 0.1)) {
    if (s.grounded) s.climbed = 0;
    return;
  }
  const arms = RULES.scramble / (1 + step.load / RULES.heavy) / (1 + s.climbed / RULES.tires),
    go = Math.min((s.walk * (1 + s.want.hurry * 0.5)) / (1 + step.load / RULES.heavy), arms / Math.abs(steep));
  step.vy = down ? go * steep : Math.max(step.vy, go * steep);
  step.vx = (x / m) * go;
  step.vz = (z / m) * go;
  if (steep > 1.2) s.climbed += Math.max(0, step.vy) * dt;
  s.air = 0;
  b.rb.setLinvel({ x: step.vx, y: step.vy, z: step.vz }, true);
}

/** One foot after the other, and what the ground does to each. */
function feet(w: World, e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    { load, vx, vz } = step,
    v = Math.hypot(vx, vz);
  if (v > 0.4) {
    const before = Math.floor(s.phase);
    s.phase += ((3 + v * 0.62) / (1 + load / 90)) * dt * (0.26 / s.lift) ** 0.5;
    if (Math.floor(s.phase) !== before) footfall(w, e, step, v);
  } else {
    // a step once started is finished, and then they stand still
    const whole = Math.floor(s.phase);
    s.phase = s.phase - whole > STAMP + 1e-6 ? Math.min(whole + 1, s.phase + 5 * dt) : whole;
  }
  s.bob = (gait(s.phase).up * (0.075 + 0.007 * v) * (s.want.careful ? 0.35 : 1) * (s.lift / 0.26)) / (1 + load / 45);
}

function footfall(w: World, e: With<'walker'>, step: Stride, v: number) {
  const s = e.walker,
    b = e.body,
    light = clamp(1.4 * (1 - step.held), 0, 1), // hardly touching the bottom
    rough = step.rough * light,
    careful = s.want.careful;
  s.side = -s.side;
  w.emit('step', { who: e, rough, side: s.side });
  const made = tread(w, e, step.sub > 0, step.firm),
    far = careful ? 1.5 : 3 + v * 1.4 + rough * 2;
  if (e === w.me) w.noise(b.pos, far, e, made);
  else w.sound(b.pos, far * (b.mass / 60) ** 0.3, made); // you hear them, but nobody else looks up at every step
  if (v > 1.7) kick(w, e, step.vx, step.vz, v);
}

/** Feet kick what is in the way. */
function kick(w: World, e: With<'walker'>, vx: number, vz: number, v: number) {
  const b = e.body,
    toe = { x: b.pos.x + vx * 0.1, z: b.pos.z + vz * 0.1 };
  for (const o of w.near(toe, b.half.x + 1.6)) {
    const c = o.body;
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
    w.emit('kicked', { who: e });
  }
}

/** Whatever hit the body hard since the last step tips it. */
function knocks(w: World, e: With<'walker'>) {
  const { jolt } = e.body,
    L = e.walker.lean,
    hard = jolt.length();
  if (hard > RULES.blow) {
    const k = (hard - RULES.blow) * 0.2;
    L.x += (jolt.x / hard) * k;
    L.z += (jolt.z / hard) * k;
  }
  if (hard > 7) hurt(w, e, (hard - 7) * 0.05);
}

/** Getting the lean back under control, or not. */
function balance(w: World, e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    i = s.want,
    L = s.lean,
    l = Math.hypot(L.x, L.z),
    m = Math.hypot(i.x, i.z);
  if (l > 0.001) {
    const keep = Math.exp((-RULES.recover * s.poise * dt) / (s.grounded || step.sub > 0.5 ? 1 : 4));
    L.x *= keep;
    L.z *= keep;
  }
  if (e.ties?.length) return strapped(e, step, dt);
  if (l > 1) {
    fall(w, e, L.x / l, L.z / l);
    return;
  }
  if (!s.grounded) s.bob = damp(s.bob, 0, 30, dt);
  const lying = s.grounded ? 0 : step.sub * 0.5; // swimming
  if (lying) s.phase += dt * m;
  // Waddle with each hop, tip into every start and back from every stop, and flap about when close to falling.
  const way = s.side * gait(s.phase).up * 0.055,
    flap = Math.max(0, l - 0.25) * 0.3;
  s.tip.x = damp(s.tip.x, L.x * 0.75 + s.accel.x * 0.011 + step.vx * 0.022 + i.x * lying, 22, dt);
  s.tip.z = damp(s.tip.z, L.z * 0.75 + s.accel.z * 0.011 + step.vz * 0.022 + i.z * lying, 22, dt);
  const x = s.tip.x + Math.cos(s.yaw) * way + Math.sin(w.t * 17 + e.id) * flap;
  const z = s.tip.z - Math.sin(s.yaw) * way + Math.cos(w.t * 14 + e.id) * flap;
  s.q.copy(leanQ(x, z)).multiply(yawQ(s.yaw));
  const turned = yawQ(s.yaw);
  if (Math.abs(turned.y - e.body.q.y) + Math.abs(turned.w - e.body.q.w) > 1e-6) e.body.rb.setRotation(turned, true);
}

/** Tied to something: it holds them, and they hold it, upright and facing where they want to go, as well as they can. */
function strapped(e: With<'walker'>, step: Stride, dt: number) {
  const s = e.walker,
    { rb, q } = e.body,
    { x, y, z } = rb.angvel(),
    i = s.want,
    ahead = new Vector3(0, 0, 1).applyQuaternion(q),
    tip = new Vector3(0, 1, 0)
      .applyQuaternion(q)
      .cross(new Vector3(0, 1, 0))
      .multiplyScalar(90),
    turn = i.x || i.z ? clamp(angleDiff(s.yaw, Math.atan2(i.x, i.z)) * 4, -3, 3) : 0;
  s.yaw = Math.atan2(ahead.x, ahead.z);
  s.q.copy(q);
  s.lean.x = clamp(s.lean.x, -0.7, 0.7);
  s.lean.z = clamp(s.lean.z, -0.7, 0.7);
  if (!s.grounded && step.sub < 0.3) return;
  rb.setAngvel({ x: x + (tip.x - x * 16) * dt, y: y + (turn - y) * 12 * dt, z: z + (tip.z - z * 16) * dt }, true);
}

export function fall(w: World, e: With<'walker'>, x: number, z: number) {
  const s = e.walker,
    b = e.body;
  s.state = 'down';
  s.t = 0;
  s.grounded = false;
  b.rb.setEnabledRotations(true, true, true, true);
  b.rb.setRotation(s.q, true);
  b.col.setFriction(0.75);
  b.rb.setLinvel({ x: b.vel.x + x * 0.8, y: Math.max(b.vel.y, 0) + 1.6, z: b.vel.z + z * 0.8 }, true);
  b.rb.setAngvel({ x: z * 6, y: rnd(-1.5, 1.5), z: -x * 6 }, true);
  s.acting = null;
  const top = s.load.at(-1);
  if (top) drop(w, top, top.body, new Vector3(b.vel.x * 0.8 + x * 2, 2, b.vel.z * 0.8 + z * 2));
  w.noise(b.pos, 10, e, hit(w, e));
  w.emit('fell', { who: e });
}

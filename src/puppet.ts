// How anyone on legs moves on screen: a solid block with two eyes and no limbs. It stamps, tips and stops dead.
// Weight comes from stiffness: springs only answer to knocks, and are over quickly.
// All of it is for show. The simulation decides where they are, how they lean and when they fall; this overacts it.
import { mat as mark, THREE } from './engine';
import { angleDiff, clamp, damp } from './math';
import { gait } from './sim/walking';
import { feeling, type Feeling } from './sim/showing';
import type { Entity } from './sim/parts';
import { at, leanQ, yawQ, type World, seat, weak } from './sim/world';
import { part, type Model } from './blocks';

/** Wobbles past its target and settles. stiff: how fast. loose: 0 no overshoot, 1 rings for ages. */
class Spring {
  v = 0;
  constructor(
    public x: number,
    private stiff: number,
    private loose: number,
  ) {}
  to(goal: number, dt: number) {
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.v += ((goal - this.x) * this.stiff - this.v * 2 * Math.sqrt(this.stiff) * (1 - this.loose)) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
/** How each kind overacts. zest: bounce. eye: size. lazy: how slowly it looks about. */
const MANNER: Record<string, { color: string; white: string; zest: number; eye: number; lazy: number }> = {
  person: { color: '#6079bd', white: '#ffffff', zest: 1, eye: 1, lazy: 1 },
  goblin: { color: '#6f9a3c', white: '#ffffff', zest: 1.7, eye: 1.25, lazy: 0.45 },
  guard: { color: '#4b5058', white: '#ffffff', zest: 0.45, eye: 1, lazy: 1.8 },
  brute: { color: '#a8433a', white: '#ffffff', zest: 0.9, eye: 0.6, lazy: 1.6 },
  mimic: { color: '#c79a62', white: '#ffffff', zest: 1.6, eye: 1.1, lazy: 0.5 },
};
export const colorOf = (e: Entity) => e.color ?? MANNER[e.look]?.color ?? '#ffffff';

/** One held pose for each feeling, at its ordinary strength. Angles in radians. pitch: forwards. away: from what it is about.
 *  shiver: metres. Nothing else moves, so that it reads from a distance. */
const POSES: Record<
  Feeling['what'],
  { tall: number; wide: number; pitch: number; roll: number; away: number; shiver: number; lid: number }
> = {
  cold: { tall: 0.8, wide: 0.92, pitch: 0.2, roll: 0, away: 0, shiver: 0.014, lid: 0.55 },
  scared: { tall: 0.86, wide: 0.88, pitch: 0, roll: 0, away: 0.32, shiver: 0.008, lid: 1.9 },
  cross: { tall: 1.1, wide: 1.16, pitch: 0.18, roll: 0, away: 0, shiver: 0, lid: 0.5 },
  stuck: { tall: 1, wide: 1, pitch: -0.05, roll: 0.26, away: 0, shiver: 0, lid: 1.25 },
  strain: { tall: 0.84, wide: 1.1, pitch: 0, roll: 0, away: 0.3, shiver: 0.012, lid: 0.45 },
  weak: { tall: 0.84, wide: 0.96, pitch: 0.3, roll: 0.09, away: 0, shiver: 0, lid: 0.4 },
  rest: { tall: 0.72, wide: 1.12, pitch: -0.04, roll: 0, away: 0, shiver: 0, lid: 0.3 },
  idle: { tall: 0.93, wide: 1.03, pitch: -0.09, roll: 0.07, away: 0, shiver: 0, lid: 0.75 },
};
export function creature(e: Entity): Model {
  const M = MANNER[e.look],
    root = new THREE.Group(),
    body = new THREE.Group(),
    h = e.body!.half,
    lift = e.walker!.lift,
    high = h.y * 2 + lift,
    foot = -h.y - lift,
    wide0 = h.x;
  root.add(body);
  part(body, e.color ?? M.color, [0, high / 2, 0], [h.x * 2, high, h.z * 2]); // stands on its origin, so it squashes from the feet
  const ew = wide0 * 0.72 * Math.min(1.1, M.eye),
    eh = Math.min(0.13, h.y * 0.34) * M.eye * (wide0 > 0.6 ? 1.7 : 1),
    ey0 = high - Math.max(0.2, h.y * 0.5),
    ex0 = wide0 * 0.45;
  const eyes = [-1, 1].map(s => {
    const g = new THREE.Group();
    g.position.set(s * ex0, ey0, h.z + 0.005);
    body.add(g);
    const back = part(g, '#120c0e', [0, 0, 0], [ew, eh, 0.03]),
      pupil = part(g, M.white, [0, 0, 0.02], [ew * 0.3, eh * 0.46, 0.02]);
    back.castShadow = pupil.castShadow = false;
    return { g, back, pupil };
  });
  const teeth =
    e.look === 'mimic'
      ? [-2, -1, 0, 1, 2].map(i => part(body, '#ffffff', [i * 0.13, high * 0.4, h.z + 0.02], [0.07, 0.12, 0.04]))
      : [];
  const tall = new Spring(1, 1100, 0.45),
    twist = new Spring(0, 700, 0.45),
    lx = new Spring(0, 900, 0.35),
    lz = new Spring(0, 900, 0.35),
    lids = [new Spring(1, 500, 0.4), new Spring(1, 500, 0.4)],
    ex = new Spring(0, 260, 0.35),
    ey = new Spring(0, 260, 0.35),
    pitch = new Spring(0, 320, 0.25),
    roll = new Spring(0, 320, 0.25),
    wide = new Spring(1, 320, 0.25);
  let hop = 0,
    hopV = 0,
    blinkAt = 1 + Math.random() * 3,
    alarm = 0,
    dizzy = 0,
    glance = 0,
    glanceY = 0,
    glanceAt = 0,
    swing = 0,
    shock: 'alarmed' | 'lit' | null = null; // what they will do once it has sunk in
  const jump = (v: number) => {
    if (hop <= 0) hopV = v;
  };
  const react = (what: 'alarmed' | 'lit') => {
    if (what === 'alarmed') {
      tall.x = 0.7;
      tall.v += 9;
    }
    jump(what === 'lit' ? 4.5 : 3);
    alarm = what === 'lit' ? 2 : 1;
  };
  return {
    root,
    kick(what, hard) {
      if (what === 'landed') tall.v -= clamp(hard, 1.5, 9) * 1.5;
      else if (what === 'jumped' || what === 'hoisted') {
        tall.x = 0.72;
        tall.v += 9;
      } else if (what === 'fell') {
        tall.v -= 5;
        alarm = 0;
        dizzy = 2.6;
      } else if (what === 'rose') {
        tall.x = 0.75;
        tall.v += 8;
        twist.v += 16;
      } else if (what === 'hurt') {
        if (hard > 0.03) {
          tall.v -= 5;
          twist.v += (Math.random() - 0.5) * 22;
          alarm = 0.6;
        }
      } else if (what === 'trip' || what === 'kicked') {
        tall.v += 3;
        alarm = 0.4;
        twist.v += (Math.random() - 0.5) * 10;
      } else if (what === 'taken') {
        tall.v += 3 + 3 * hard;
        alarm = Math.max(alarm, 0.25);
      } else if (what === 'swung') {
        swing = 1;
        tall.v -= 3.5;
      } else if (what === 'pleased') {
        tall.v += 5;
        jump(2.8);
        twist.v += 11;
      } else if (what === 'agreed') {
        tall.v -= 7; // you will not after all
        alarm = 0;
      } else if (what === 'startled') {
        jump(2.2 + hard * 0.7);
        alarm = 0.8;
      } else if (what === 'woke') react('alarmed');
      else if (what === 'alarmed' || what === 'frightened') shock = 'alarmed';
      else if (what === 'lit') shock = 'lit';
      tall.v = clamp(tall.v, -9, 9);
      twist.v = clamp(twist.v, -16, 16);
    },
    tick(e, dt, w: World) {
      const s = e.walker,
        m = e.mind,
        b = e.body!;
      if (!s) return;
      const up = s.state === 'up',
        v = Math.hypot(b.vel.x, b.vel.z),
        k = M.zest * (0.75 + s.temper.haste * 0.6 - s.temper.care * 0.2),
        floor = up && s.grounded,
        step = gait(s.phase),
        air = up && !s.grounded && !seat(e) && b.sub < 0.2,
        load = s.load.length,
        l = Math.hypot(s.lean.x, s.lean.z),
        hot = !!e.stuff?.burning,
        stopped = up && (e.agent?.freeze ?? 0) > w.t, // dead still, before whatever comes next
        mood = feeling(w, e),
        pose = mood && POSES[mood.what],
        how = mood?.how ?? 0;
      if (shock && !stopped) {
        react(shock);
        shock = null;
      }
      hopV -= 36 * dt;
      hop += hopV * dt;
      if (hop <= 0) {
        if (hopV < -1) tall.v += hopV * 1.6;
        hop = 0;
        hopV = 0;
      }
      const low = s.want.careful && up && !seat(e);
      let goal = low ? 0.76 : m?.state === 'roar' ? 0.74 + Math.sin(w.t * 45) * 0.04 : 1;
      if (air) goal = 1 + clamp(Math.abs(b.vel.y) * 0.013, 0, 0.11);
      if (pose && !air && !hot) goal *= 1 + (pose.tall - 1) * how;
      if (hot && !stopped) goal += Math.sin(w.t * 38) * 0.07;
      if (s.acting?.id === 'absorb') goal += Math.sin(s.acting.t * 16) * 0.05;
      if (s.acting?.id === 'transfer') goal += Math.sin(s.acting.t * 18) * 0.07;
      const y =
          clamp(tall.to(goal - load * 0.012, dt), 0.55, 1.35) *
          (floor ? 1 - step.stamp * 0.1 * k * Math.min(1, v / 1.5) * (1 + load * 0.15) : 1),
        fat = 1 / Math.sqrt(y),
        broad = wide.to(pose ? 1 + (pose.wide - 1) * how : 1, dt);
      body.scale.set(fat * broad, y, fat);
      swing = Math.max(0, swing - dt * 5);
      const lunge = Math.sin(swing * Math.PI) * 0.38;
      const ride = seat(e);
      if (ride) {
        // sat in the van: thrown about by it
        const q = ride.body!;
        body.position.set(0, foot + 0.12 + hop * 0.4 + Math.abs(Math.sin(w.t * 9)) * 0.02 * Math.min(1, v / 6), 0);
        const o = new THREE.Vector3(q.jolt.x, 0, q.jolt.z);
        lx.v -= o.x * 0.4;
        lz.v -= o.z * 0.4;
        const turn = ride.van!.input.turn;
        root.quaternion
          .copy(q.q)
          .multiply(
            leanQ(clamp(lx.to(turn * 0.2, dt), -0.4, 0.4), clamp(lz.to(ride.van!.throttle * -0.1, dt), -0.4, 0.4)),
          );
      } else if (up) {
        const tw = twist.to(0, dt);
        body.position.set(0, foot, lunge);
        root.quaternion
          .copy(leanQ(lx.to(s.tip.x * 0.5 * k, dt), lz.to(s.tip.z * 0.5 * k, dt)))
          .multiply(s.q)
          .multiply(yawQ(clamp(tw, -0.9, 0.9)));
        if (m?.state === 'dizzy') root.quaternion.multiply(leanQ(Math.sin(w.t * 7) * 0.2, Math.cos(w.t * 7) * 0.2));
        root.position.y += s.bob * (0.7 + 0.45 * k) + hop;
      } else {
        body.position.set(0, -high / 2, 0);
        hop = 0;
      }

      // The pose leans from the feet, on top of whatever balance does.
      let forward = pose ? pose.pitch * how : 0,
        side = pose ? pose.roll * how * (e.id % 2 ? 1 : -1) : 0;
      if (pose?.away && mood?.at) {
        const x = mood.at.x - b.pos.x,
          z = mood.at.z - b.pos.z,
          d = Math.hypot(x, z) || 1,
          [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
        forward -= ((x * sin + z * cos) / d) * pose.away * how;
        side += ((x * cos - z * sin) / d) * pose.away * how;
      }
      if (!up || air) forward = side = 0;
      body.rotation.set(pitch.to(forward, dt), 0, roll.to(side, dt));
      if (pose?.shiver && up && !stopped) body.position.x += Math.sin(w.t * 70 + e.id) * pose.shiver * how;

      // Eyes. Big when alarmed, squeezed when on the floor, crossed for a bit after getting up.
      alarm = Math.max(0, alarm - dt);
      dizzy = Math.max(m?.state === 'dizzy' ? 1 : 0, dizzy - dt);
      if (w.t > glanceAt && !stopped) {
        glanceAt = w.t + (0.7 + Math.random() * 2) * M.lazy;
        glance = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 2;
        glanceY = (Math.random() - 0.5) * 1.2;
      }
      if (w.t > blinkAt) blinkAt = w.t + (Math.random() < 0.2 ? 0.25 : 1.5 + Math.random() * 3.5);
      let gx = v > 1 && !seat(e) ? glance * 0.35 : glance,
        gy = air ? clamp(b.vel.y * 0.15, -1, 1) : low ? -0.4 : glanceY * 0.5;
      const o = w.t > s.gazeUntil && mood?.at ? mood.at : s.gaze,
        p = at(e);
      if (o && !air && !hot) {
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        gx = clamp(angleDiff(s.yaw, Math.atan2(o.x - p.x, o.z - p.z)) * 1.2, -1, 1);
        gy = clamp(((o.y - p.y - 0.25) / Math.max(0.6, d)) * 1.6, -1, 1);
      }
      const px = ex.to(gx, dt),
        py = ey.to(gy, dt),
        shut = blinkAt - w.t < 0.1 && !stopped,
        worry = alarm > 0 || stopped || b.sub > 0.95 || l > 0.3 || air || hot,
        lid = !up
          ? 0.18
          : shut
            ? 0.08
            : worry
              ? 1.9
              : m?.state === 'charge' || m?.state === 'hunt'
                ? 0.55
                : pose
                  ? pose.lid
                  : low
                    ? 0.7
                    : 1;
      const tired = weak(e) ? 0.55 : 1,
        small = damp(eyes[0].pupil.scale.x, ew * (worry ? 0.2 : 0.3), 20, dt);
      const color =
        m?.kind === 'guard'
          ? m.state === 'hunt'
            ? '#ff3b2f'
            : m.state === 'look' || m.alarm > 0.3
              ? '#ffc933'
              : '#ffffff'
          : null;
      eyes.forEach(({ g, pupil }, i) => {
        const a = w.t * 9 + i * Math.PI,
          z = up ? Math.min(1, dizzy) * 0.8 : 0;
        g.scale.y = Math.max(0.05, lids[i].to(i && dizzy > 0 && lid === 1 ? 0.6 : lid * (worry ? 1 : tired), dt));
        pupil.scale.set(small, eh * 0.46, 0.02);
        pupil.position.x = (px * (1 - z) + Math.cos(a) * z) * ew * 0.33;
        pupil.position.y = (py * (1 - z) + Math.sin(a) * z) * eh * 0.26;
        g.position.x = (i ? ex0 : -ex0) + px * wide0 * 0.12;
        g.position.y = ey0 + py * 0.03;
        if (color) pupil.material = mark(color);
      });
      teeth.forEach((t, i) => {
        t.scale.y = 0.12 + Math.abs(Math.sin(w.t * 13 + i)) * 0.07 * Math.min(1, v);
      });
    },
  };
}

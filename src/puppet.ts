// How anyone on legs moves on screen: a solid block with two eyes and no limbs. It stamps, tips and stops dead.
// Weight comes from stiffness: springs only answer to knocks, and are over quickly.
// All of it is for show. The simulation decides where they are, how they lean and when they fall; this overacts it.
import { mat as mark, THREE } from './engine';
import { angleDiff, clamp, damp } from './math';
import { gait } from './sim/walking';
import type { Entity } from './sim/parts';
import { at, leanQ, yawQ, type World, seat } from './sim/world';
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
    ey = new Spring(0, 260, 0.35);
  let hop = 0,
    hopV = 0,
    blinkAt = 1 + Math.random() * 3,
    alarm = 0,
    dizzy = 0,
    glance = 0,
    glanceY = 0,
    glanceAt = 0,
    swing = 0;
  const jump = (v: number) => {
    if (hop <= 0) hopV = v;
  };
  return {
    root,
    kick(what, hard) {
      if (what === 'landed') tall.v -= clamp(hard, 1.5, 9) * 1.5;
      else if (what === 'jumped') {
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
      } else if (what === 'startled') {
        jump(2.2 + hard * 0.7);
        alarm = 0.8;
      } else if (what === 'alarmed' || what === 'woke') {
        tall.x = 0.7;
        tall.v += 9;
        jump(3);
        alarm = 1;
      } else if (what === 'lit') {
        jump(4.5);
        alarm = 2;
      }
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
        hot = !!e.stuff?.burning;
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
      if (hot) goal += Math.sin(w.t * 38) * 0.07;
      if (s.acting?.id === 'absorb') goal += Math.sin(s.acting.t * 16) * 0.05;
      if (s.acting?.id === 'transfer') goal += Math.sin(s.acting.t * 18) * 0.07;
      const cross = e.agent && e.agent.task?.id === 'shove';
      if (cross) goal += Math.sin(w.t * 24) * 0.02;
      const y =
          clamp(tall.to(goal - load * 0.012, dt), 0.55, 1.35) *
          (floor ? 1 - step.stamp * 0.1 * k * Math.min(1, v / 1.5) * (1 + load * 0.15) : 1),
        fat = 1 / Math.sqrt(y);
      body.scale.set(fat, y, fat);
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

      // Eyes. Big when alarmed, squeezed when on the floor, crossed for a bit after getting up.
      alarm = Math.max(0, alarm - dt);
      dizzy = Math.max(m?.state === 'dizzy' ? 1 : 0, dizzy - dt);
      if (w.t > glanceAt) {
        glanceAt = w.t + (0.7 + Math.random() * 2) * M.lazy;
        glance = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 2;
        glanceY = (Math.random() - 0.5) * 1.2;
      }
      if (w.t > blinkAt) blinkAt = w.t + (Math.random() < 0.2 ? 0.25 : 1.5 + Math.random() * 3.5);
      let gx = v > 1 && !seat(e) ? glance * 0.35 : glance,
        gy = air ? clamp(b.vel.y * 0.15, -1, 1) : low ? -0.4 : glanceY * 0.5;
      const o = s.gaze,
        p = at(e);
      if (o && !air && !hot) {
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        gx = clamp(angleDiff(s.yaw, Math.atan2(o.x - p.x, o.z - p.z)) * 1.2, -1, 1);
        gy = clamp(((o.y - p.y - 0.25) / Math.max(0.6, d)) * 1.6, -1, 1);
      }
      const px = ex.to(gx, dt),
        py = ey.to(gy, dt),
        shut = blinkAt - w.t < 0.1,
        worry = alarm > 0 || b.sub > 0.95 || l > 0.3 || air || hot,
        lid = !up
          ? 0.18
          : shut
            ? 0.08
            : worry
              ? 1.9
              : m?.state === 'charge' || m?.state === 'hunt' || cross
                ? 0.55
                : low
                  ? 0.7
                  : 1;
      const tired = s.strength < 0.3 ? 0.55 : 1,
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

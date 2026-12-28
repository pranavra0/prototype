// Rules for wheels, open containers and floor markings. Each reads and writes parts and knows nothing about the others.
import { Vector3 } from 'three';
import { clamp, approach } from '../math';
import type { Entity } from './parts';
import { RULES } from './rules';
import { type World, local, tilt } from './world';
import { letGo } from './hands';
import { splash } from './water';

/** Wheels: roll forwards with a little drag, resist going sideways. Left on a slope, they go. */
export function rolling(w: World, dt: number) {
  for (const e of w.with('cart')) {
    const b = e.body!,
      c = e.cart,
      v = b.rb.linvel(),
      f = new Vector3(0, 0, 1).applyQuaternion(b.q),
      side = new Vector3(1, 0, 0).applyQuaternion(b.q),
      up = new Vector3(0, 1, 0).applyQuaternion(b.q).y;
    const s = w.land.surface(b.pos.x, b.pos.z),
      grounded = b.pos.y - s.y < b.half.y + 0.35 && up > 0.5;
    b.col.setFriction(up > 0.5 ? 0.02 : 0.6);
    b.col.setFrictionCombineRule(up > 0.5 ? w.R.CoefficientCombineRule.Min : w.R.CoefficientCombineRule.Average); // wheels do not care what the floor is made of
    const grip = s.grip * (1 - 0.8 * w.water.at(b.pos)),
      load = e.bed!.items.reduce((n, i) => n + (i?.body!.mass ?? 0), 0);
    b.mass = 34 + load;
    b.rb.setAdditionalMass(load, true);
    if (c.by) {
      // the handle: a stiff spring between whoever pulls and the hitch. Both ends feel it
      const who = c.by,
        h = local(e, c.hitch.x, c.hitch.y, c.hitch.z),
        wb = who.body!,
        dx = wb.pos.x - h.x,
        dz = wb.pos.z - h.z,
        d = Math.hypot(dx, dz) || 1e-3;
      if (who.dead || who.inside || who.walker!.state !== 'up' || d > 2.2) letGo(e);
      else {
        const nx = dx / d,
          nz = dz / d,
          hv = b.rb.velocityAtPoint(w.inner(h)),
          wv = wb.rb.linvel(),
          away = (wv.x - hv.x) * nx + (wv.z - hv.z) * nz,
          k = clamp((d - 0.7) * 1600 + away * 160, -500, 900) * dt;
        b.rb.applyImpulseAtPoint({ x: nx * k, y: 0, z: nz * k }, w.inner(h), true);
        wb.rb.applyImpulse({ x: -nx * k, y: 0, z: -nz * k }, true);
      }
    }
    if (!grounded) continue;
    const along = v.x * f.x + v.y * f.y + v.z * f.z,
      slip = v.x * side.x + v.z * side.z,
      stop = clamp(slip, -grip * 22 * dt, grip * 22 * dt),
      drag = (approach(along, 0, (c.by ? 0.05 : 0.12) * RULES.gravity * dt) - along) * b.mass;
    b.rb.applyImpulse({ x: -side.x * stop * b.mass + f.x * drag, y: 0, z: -side.z * stop * b.mass + f.z * drag }, true);
    const a = b.rb.angvel();
    b.rb.setAngvel({ x: a.x, y: a.y * Math.exp(-dt * 3), z: a.z }, true);
    c.spin += (along * dt) / 0.17;
  }
}

/** An open container holds only what its angle allows. The rest runs out over the low side of the rim, wherever that is and whoever has it. */
export function spilling(w: World, dt: number) {
  for (const e of w.with('liquid')) {
    const l = e.liquid,
      b = e.body!;
    b.mass = l.dry + l.amount;
    if (!e.item?.in) b.rb.setAdditionalMass(l.amount, true);
    if (!e.pail) continue;
    const a = tilt(e),
      holds = a > 1.35 ? 0 : clamp(1 - (e.pail.rim * Math.tan(a)) / e.pail.height, 0, 1),
      over = l.amount / l.capacity - holds;
    if (over <= 0 || l.amount <= 0) continue;
    const out = Math.min(l.amount, (over * 5 + 0.15) * l.capacity * dt),
      up = new Vector3(0, 1, 0).applyQuaternion(b.q),
      m = Math.hypot(up.x, up.z) || 1,
      lip = b.pos
        .clone()
        .addScaledVector(up, e.pail.height / 2)
        .add(new Vector3(up.x / m, 0, up.z / m).multiplyScalar(e.pail.rim));
    l.amount -= out;
    splash(w, lip, out, e.item?.last ?? null, 0.35);
    w.emit('spilled', { from: e, at: lip, amount: out });
  }
}

/** One floor marking at a time wants the goods. When it has them all, the other one does. */
export function orders(w: World, dt: number) {
  const zones = w.with('zone');
  if (!zones.length) return;
  const goods = w.with('item').filter(e => e.goods);
  for (const z of zones) {
    z.zone.total = goods.length;
    z.zone.have = goods.filter(g => delivered(z, g)).length;
  }
  const now = zones.find(z => z.zone.wanted);
  if (!now) return;
  now.zone.settled = goods.length && now.zone.have === goods.length ? now.zone.settled + dt : 0;
  if (now.zone.settled < 3) return;
  const next = zones[(zones.indexOf(now) + 1) % zones.length];
  now.zone.wanted = false;
  now.zone.settled = 0;
  next.zone.wanted = true;
  w.emit('order', { zone: next });
}

export const inZone = (z: Entity, p: { x: number; z: number }, margin = 0) =>
  Math.abs(p.x - z.at!.x) < z.zone!.half + margin && Math.abs(p.z - z.at!.z) < z.zone!.half + margin;

export const delivered = (z: Entity, g: Entity) => !g.item!.in && inZone(z, g.body!.pos, 0.15);

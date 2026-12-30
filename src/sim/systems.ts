// Rules for wheels and open containers. Each reads and writes parts and knows nothing about the others.
import { Vector3 } from 'three';
import { clamp, approach } from '../math';
import type { With } from './parts';
import { RULES, TYRES } from './rules';
import { traction } from './wheels';
import { type World, tilt } from './world';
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
    const { grip } = traction(w, b.pos, TYRES.small),
      load = e.bed!.items.reduce((n, i) => n + (i?.body!.mass ?? 0), 0);
    b.mass = 34 + load;
    b.rb.setAdditionalMass(load, true);
    if (!grounded) continue;
    const along = v.x * f.x + v.y * f.y + v.z * f.z,
      slip = v.x * side.x + v.z * side.z,
      stop = clamp(slip, -grip * 22 * dt, grip * 22 * dt),
      drag = (approach(along, 0, (e.grips?.length ? 0.05 : 0.12) * RULES.gravity * dt) - along) * b.mass;
    b.rb.applyImpulse({ x: -side.x * stop * b.mass + f.x * drag, y: 0, z: -side.z * stop * b.mass + f.z * drag }, true);
    const a = b.rb.angvel();
    b.rb.setAngvel({ x: a.x, y: a.y * Math.exp(-dt * 3), z: a.z }, true);
    c.spin += (along * dt) / 0.17;
  }
}

/** What is open and has its rim under water fills. Whoever has it, or nobody. */
function filling(w: World, e: With<'liquid'>, dt: number) {
  if (e.kilos || !e.pail) return false; // or there is fuel in it
  const l = e.liquid,
    { pos, q } = e.body!,
    level = w.land.level(pos.x, pos.z),
    up = new Vector3(0, 1, 0).applyQuaternion(q);
  const low = pos.y + (up.y * e.pail.height) / 2 - e.pail.rim * Math.hypot(up.x, up.z); // the lowest point of the rim
  if (level <= low || w.land.y(pos.x, pos.z) >= level) return false;
  const rate = RULES.pours * Math.min(1, (level - low) * 8);
  l.amount = Math.min(l.capacity, l.amount + rate * dt);
  if (e.item && !e.item.in) e.touched = true;
  return true;
}

/** An open container holds only what its angle allows. The rest runs out over the low side of the rim, wherever that is and whoever has it. */
export function spilling(w: World, dt: number) {
  for (const e of w.with('liquid')) {
    const l = e.liquid,
      b = e.body!,
      under = filling(w, e, dt);
    b.mass = l.dry + l.amount + (e.kilos ?? 0);
    if (!e.item?.in) b.rb.setAdditionalMass(b.mass - l.dry, true);
    if (!e.pail || under) continue;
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

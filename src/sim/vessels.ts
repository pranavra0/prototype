// What holds something: open ones spill over the rim, shut ones leak where they have a hole. And how things slide on what lies
// on the floor.
import { Vector3 } from 'three';
import { clamp } from '../math';
import type { With } from './parts';
import { RULES, VESSEL } from './rules';
import { type World, tilt } from './world';
import { splash, stick } from './pools';

/** What is open and has its rim under water fills. Whoever has it, or nobody. */
function filling(w: World, e: With<'liquid'>, dt: number) {
  const l = e.liquid;
  if (!e.pail || (l.what !== 'water' && l.amount > 0.1)) return false;
  const { pos, q } = e.body!,
    level = w.land.level(pos.x, pos.z),
    up = new Vector3(0, 1, 0).applyQuaternion(q);
  const low = pos.y + (up.y * e.pail.height) / 2 - e.pail.rim * Math.hypot(up.x, up.z); // the lowest point of the rim
  if (level <= low || w.land.y(pos.x, pos.z) >= level) return false;
  l.what = 'water';
  l.amount = Math.min(l.capacity, l.amount + RULES.pours * Math.min(1, (level - low) * 8) * dt);
  return true;
}

/** An open one holds only what its angle allows. The rest runs out over the low side of the rim, wherever that is and whoever has it. */
export function spilling(w: World, dt: number) {
  for (const e of w.with('liquid')) {
    const l = e.liquid,
      b = e.body!,
      under = filling(w, e, dt);
    if (!e.van) {
      b.mass = l.dry + l.amount;
      if (!e.item?.in) b.rb.setAdditionalMass(l.amount, true);
    }
    if (l.hole && l.amount > 0) {
      const out = Math.min(l.amount, l.hole * dt),
        low = b.pos.clone().setY(b.pos.y - b.half.y);
      l.amount -= out;
      splash(w, low, l.what, out, e.item?.last ?? null, 0.25);
    }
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
    splash(w, lip, l.what, out, e.item?.last ?? null, 0.35);
    w.emit('spilled', { from: e, at: lip, amount: out, what: l.what });
  }
}

/** Opens the tap, or shuts it. A hole stays a hole. */
export const tapped = (e: With<'liquid'>) => e.liquid.hole === VESSEL.tap;

/** Loose things have as much grip as what they lie on lets them. */
export function sliding(w: World) {
  const { Min, Average } = w.R.CoefficientCombineRule;
  for (const e of w.with('item')) {
    if (e.walker || e.item.in || !e.body || e.rope?.b) continue;
    const { pos, half, col } = e.body,
      low = pos.y - Math.min(half.x, half.y, half.z) < w.land.y(pos.x, pos.z) + 0.15,
      slick = low ? w.pools.slick(pos) : 0,
      grip = slick > 0.05 ? 0.6 * (1 - slick) : 0.6;
    if (slick < -0.1) stick(w, e, 0.004);
    if (Math.abs(col.friction() - grip) < 0.02) continue;
    col.setFriction(grip);
    col.setFrictionCombineRule(slick > 0.05 ? Min : Average);
  }
}

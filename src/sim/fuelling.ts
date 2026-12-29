// Fuel is so many kilos of it, in whatever it is in. What lies at the hole of a vehicle or a machine runs into it, however it
// got there, and what does not fit in stays where it is.
import { Vector3 } from 'three';
import type { Entity } from './parts';
import { mouth } from './maker';
import { MAKER, RULES } from './rules';
import { flat, local, tilt, type World } from './world';

/** Where a vehicle takes it in: low in the middle of its back. */
export const intake = (v: Entity) =>
  v.store ? local(v, 0, v.body!.half.y + 0.15, 0) : local(v, 0, -v.body!.half.y * 0.5, -v.body!.half.z - 0.2);

/** An open drum that stands there takes it too, if there is no water in it. */
export const stores = (e: Entity) =>
  !!e.store && !e.item!.in && tilt(e) < 0.4 && e.liquid!.amount < 0.5 && (e.kilos ?? 0) < e.store - 0.1;

/** It weighs what is left in it. */
export function weigh(e: Entity) {
  if (e.store) {
    // and then it goes off like any other, see systems.ts for the weight
    Object.assign(e.stuff!, { fuels: !!e.kilos, catches: e.kilos ? 0.9 : 99 });
    return;
  }
  const b = e.body!;
  b.mass = Math.max(0.5, e.kilos!);
  b.col.setMass(b.mass);
}

const from = (f: Entity, p: Vector3) => {
  const { pos, q, half } = f.body!,
    o = p.clone().sub(pos).applyQuaternion(q.clone().invert());
  return Math.hypot(
    Math.max(0, Math.abs(o.x) - half.x),
    Math.max(0, Math.abs(o.y) - half.y),
    Math.max(0, Math.abs(o.z) - half.z),
  );
};

/** Ten times a second. Where two could have it, the older one does. */
export function fuelling(w: World) {
  if (Math.floor(w.t * 10) === Math.floor((w.t - 1 / 120) * 10)) return;
  const takers = [...w.with('van'), ...w.with('maker'), ...w.with('store').filter(stores)].sort((a, b) => a.id - b.id);
  for (const e of takers) {
    const { van: v, maker: m } = e,
      p = m ? mouth(e) : intake(e),
      room = () => (m ? (m.holds - m.due) * MAKER.each : v ? (1 - v.fuel) * RULES.full : e.store! - (e.kilos ?? 0));
    if (room() < (m ? MAKER.each : 0.05)) continue;
    for (const f of w.near(p, 2.5)) {
      if (f === e || (f.store && !v && !m) || !f.kilos || !f.item || f.item.in || f.grips?.length || f.stuff!.burning)
        continue;
      const { half, pos } = f.body!;
      if (m ? flat(pos, p) > MAKER.wide + half.x || Math.abs(pos.y - p.y) > 1.2 : from(f, p) > RULES.intake) continue;
      const most = Math.min(f.kilos, room()),
        takes = m ? Math.floor(most / MAKER.each + 1e-6) * MAKER.each : most;
      if (takes <= 0.01) continue;
      if (m) {
        m.due += Math.round(takes / MAKER.each);
        m.next = w.t + 1.2;
      } else if (v) v.fuel = Math.min(1, v.fuel + takes / RULES.full);
      else {
        e.kilos = (e.kilos ?? 0) + takes;
        weigh(e);
      }
      e.touched = f.touched = true;
      f.kilos -= takes;
      w.noise(p, m ? 20 : 10, null, { id: e.id, of: ['metal'], mass: 60 });
      w.emit('fuelled', { who: e, by: f.item.last });
      if (f.kilos < 0.05 && !f.store) w.remove(f);
      else weigh(f);
    }
  }
}

// Following in someone's footsteps. Where they walked there is a way, so that is how to come after them over anything narrow.
import type { Entity, P2, P3 } from './parts';
import { decksNear, STEP, under } from './decks';
import { RULES } from './rules';
import { route } from './route';
import { go, hopUp, wade } from './steering';
import { at, flat, type World } from './world';

const steps = new WeakMap<Entity, P3[]>(); // the last of them, oldest first. Not kept

/** Whoever has people with them leaves footsteps. */
export function footsteps(w: World) {
  const bosses = new Set<Entity>();
  for (const e of w.with('agent')) if (e.agent.boss) bosses.add(e.agent.boss);
  for (const b of bosses) {
    if (!b.walker?.grounded) continue;
    let l = steps.get(b);
    if (!l) steps.set(b, (l = []));
    const p = at(b),
      last = l.at(-1);
    if (last && flat(last, p) < 0.8) continue;
    if (last && flat(last, p) > 6) l.length = 0; // they did not walk there
    l.push({ x: p.x, y: p.y - b.body!.half.y - b.walker.lift, z: p.z });
    if (l.length > RULES.footsteps) l.shift();
  }
}

/** Whether someone could walk straight there without a drop or getting wet. */
function plain(w: World, me: Entity, to: P2, high: number) {
  const p = at(me),
    d = Math.min(flat(p, to), 12),
    decks = decksNear(w, p, d + 1);
  let y = p.y - me.body!.half.y - me.walker!.lift;
  for (let k = 0.5; k < d; k += 0.5) {
    const s = k / flat(p, to),
      on = under(w.land, decks, p.x + (to.x - p.x) * s, p.z + (to.z - p.z) * s, y);
    if (on.y < y - STEP * 1.4 || on.deep > me.body!.half.y) return false;
    y = on.y;
  }
  return d < 12 - 1e-6 ? Math.abs(y - high) < STEP * 0.8 : true;
}

/** One behind the other over anything narrow, the way whoever they follow went. False if they can go straight to `to`. */
export function after(w: World, me: Entity, boss: Entity, to: P2, hurry: number): boolean {
  const l = steps.get(boss);
  if (!l || l.length < 2 || me.body!.sub > 0.5 || !decksNear(w, at(me), 6).length) return false;
  if (plain(w, me, to, l.at(-1)!.y)) {
    me.walker!.legs.round = 0; // no need for any way round they had in mind
    return false;
  }
  const p = at(me),
    feet = p.y - me.body!.half.y - me.walker!.lift;
  const off = (q: P3) => flat(q, p) + (me.walker!.grounded ? Math.abs(q.y - feet) * 3 : 0); // not up a wall to them
  let near = 0;
  l.forEach((q, i) => {
    if (off(q) <= off(l[near])) near = i;
  });
  if (flat(l[near], p) > 12) return false;
  if (me.walker!.grounded && Math.abs(l[near].y - feet) > STEP) {
    // under it or beside it: round to where they were last on the ground
    const from = l.filter(q => q.y - w.land.y(q.x, q.z) < STEP * 0.3).sort((a, b) => flat(a, p) - flat(b, p))[0];
    if (!from) return false;
    const { legs } = me.walker!;
    if (w.t >= legs.round) {
      legs.path = route(w.land, p, from, { ...wade(me), bold: false }, decksNear(w, p, 30), feet);
      legs.round = w.t + 8;
    }
    go(w, me, from, hurry, 0.3);
    return true;
  }
  if (flat(l[near], p) > 1.2) {
    go(w, me, l[near], hurry, 0.3); // to where theirs begin
    return true;
  }
  const q = l[Math.min(l.length - 1, near + 2)],
    d = flat(q, at(me)) || 1,
    dir = { x: (q.x - at(me).x) / d, z: (q.z - at(me).z) / d },
    i = me.walker!.want,
    behind = w.near(at(me), 1).some(o => {
      if (o === me || !o.walker || o.item?.in) return false;
      const x = at(o).x - at(me).x,
        z = at(o).z - at(me).z,
        far = Math.hypot(x, z) || 1;
      return far < me.body!.half.x + o.body!.half.x + 0.3 && (x * dir.x + z * dir.z) / far > 0.5;
    }),
    pace = d < 0.3 || behind ? 0 : 1;
  i.x = dir.x * pace;
  i.z = dir.z * pace;
  i.hurry = hurry;
  if (!behind) hopUp(w, me, dir);
  return true;
}

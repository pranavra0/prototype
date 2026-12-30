// A night out: what keeps the wind off, the last fire you sat by, resting next to it, and waking up there when it went wrong.
import { crew, part } from './bonds';
import { drop, leave, letGo } from './hands';
import type { Entity, P3, Walker } from './parts';
import { openAt, regions } from './regions';
import { RULES } from './rules';
import { at, footing, seat, speed, type World } from './world';

const UP = { x: 0, y: 1, z: 0 },
  AROUND = Array.from({ length: 8 }, (_, i) => ({
    x: Math.sin((i * Math.PI) / 4),
    y: 0,
    z: Math.cos((i * Math.PI) / 4),
  })),
  WIDE = 0.7; // metres from the middle of something to its edge, for it to keep any wind off

/** How wet someone has to be to feel it, and how cold that is, next to a night outside. */
export const SOAKED = 0.35;
const chilled = (wet: number) => (wet > SOAKED ? wet * RULES.damp : 0);

/** What some time by a fire, in the cold or neither does to someone. The same for everybody, you included. */
export function weather(
  s: Pick<Walker, 'strength' | 'whole' | 'chill' | 'out'>,
  secs: number,
  fire: boolean,
  night: boolean,
  wet: number,
  sheltered: boolean, // out of the wind: half as cold
  rest: number, // share that daylight brings back
) {
  if (fire) s.strength = Math.min(s.whole, s.strength + secs * 0.02);
  else if ((night || wet > SOAKED) && s.chill) {
    s.strength -= secs * RULES.cold * ((night ? 1 : 0) + chilled(wet)) * (sheltered ? 0.5 : 1) * s.chill;
    if (s.strength <= 0) {
      s.strength = 0.01;
      s.out = 25;
    }
  } else s.strength = Math.max(s.strength, Math.min(s.whole * rest, s.strength + secs * 0.004));
}

/** In a vehicle, under something, or with something solid on two sides. Whatever it is, and whoever put it there. */
function outOfWind(w: World, e: Entity) {
  if (seat(e)) return true;
  const { over, beside } = RULES.wind,
    { pos, half } = e.body!,
    small = new Set(
      w
        .near(pos, over + 6)
        .filter(o => o.walker || o.item?.in || Math.max(o.body!.half.x, o.body!.half.y, o.body!.half.z) < WIDE)
        .map(o => o.body!.rb.handle),
    ),
    hit = (from: P3, dir: P3, far: number) =>
      !!w.phys.castRay(
        w.ray(from, dir),
        far,
        true,
        undefined,
        undefined,
        undefined,
        e.body!.rb,
        c => !small.has(c.parent()?.handle ?? -1),
      );
  if (hit({ x: pos.x, y: pos.y + half.y, z: pos.z }, UP, over)) return true;
  const there = AROUND.map(d => hit(pos, d, beside));
  // One wall fills nearly half of what is round them. Two sides are more than that
  return there.some((a, i) => a && [3, 4, 5].some(k => there[(i + k) % 8]));
}

/** The same, looked at twice a second. */
export function sheltered(w: World, e: Entity) {
  const s = e.walker!;
  if (!s.shelter || w.t >= s.shelter.next) s.shelter = { is: outOfWind(w, e), next: w.t + 0.5 };
  return s.shelter.is;
}

/** Anything about that nobody could rest through. */
function uneasy(w: World) {
  const me = w.me,
    p = at(me),
    { hush } = RULES,
    ours = new Set([me, ...crew(w, me)]);
  if (w.noises.some(n => n.r >= 15 && !(n.by && ours.has(n.by)) && Math.hypot(n.p.x - p.x, n.p.z - p.z) < hush))
    return true;
  return w.anyNear(p, hush, e => {
    if (!e.walker || ours.has(e)) return !!e.stuff?.burning && ours.has(e);
    if (e.mind) return true;
    const key = e.agent?.task?.key ?? '';
    return (
      /^(rob|fight|hunt|get)/.test(key) ||
      [...e.walker.mood].some(([id, k]) => k > 0.3 && [...ours].some(o => o.id === id))
    );
  });
}

/** Keeps count of how long you have been sitting by a fire, and how long in peace. fire: the one you sit by. */
export function sitting(w: World, fire: Entity | undefined, dt: number) {
  const { me } = w,
    s = me.walker!,
    still = !!fire && s.state === 'up' && !s.want.x && !s.want.z && !s.acting && !me.item!.in && speed(me) < 0.4;
  w.sat = still ? w.sat + dt : 0;
  if (w.sat > RULES.hearth && s.grounded) w.hearth = footing(w, me);
  const dark = w.clock > RULES.dusk && w.clock < RULES.dawn;
  if (!still || !dark) w.calm = 0;
  else if (Math.floor(w.t * 4) !== Math.floor((w.t - dt) * 4)) w.calm = uneasy(w) ? 0 : w.calm + 0.25;
}

/** The night goes by faster. How often a step is taken is up to whoever takes them. */
export const resting = (w: World) => w.calm >= RULES.settled && w.blackout <= 0;

/** You are dead, and wake where you last sat by a fire, without your things or your company. The valley goes on as it was. */
export function wake(w: World) {
  const { me } = w,
    s = me.walker!,
    b = me.body!;
  leave(w, me);
  letGo(me);
  for (const i of [...s.load]) drop(w, i);
  if (me.item!.in) drop(w, me);
  for (const e of crew(w, me)) {
    part(w, e);
    e.agent!.home = footing(w, e);
  }
  const { x, z, on } = w.hearth;
  w.land.keep({ x, z }, true);
  const p = openAt(w, [x, on ?? 0, z]);
  b.pos.set(p.x, p.y + b.half.y + s.lift + 0.05, p.z);
  w.rebase(p);
  w.put(me);
  b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  b.vel.set(0, 0, 0);
  b.out.set(0, 0, 0);
  if (me.stuff!.burning) me.stuff!.burning = false;
  me.stuff!.wet = 0;
  s.strength = RULES.woken * s.whole;
  s.out = 0;
  w.changed();
  w.survey();
  regions(w, 99);
  if (w.clock > RULES.dusk) {
    w.clock = 0.02;
    w.days++;
  }
  for (const e of w.with('mind')) {
    e.mind.alarm = 0;
    e.mind.foe = null;
    e.mind.state = 'idle';
  }
}

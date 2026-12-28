// Life far from you, in rough strokes. Someone who is only written down still has a plan: where they are going, what for and
// until when. When it ends they make another, out of the same temper, strength, cold and wants as anybody near you.
import { rnd, seeded } from '../math';
import type { P2, Walker } from './parts';
import { regionOf } from './land';
import { MATTER } from './matter';
import { RULES } from './rules';
import { flat, type World } from './world';
import { forEachRec, type Rec } from './records';
import { KINDS } from './make';
import { real } from './regions';

export interface Plan {
  say: string;
  from: P2;
  to: P2;
  start: number;
  until: number;
  fire?: boolean; // they have one going
  thing?: number; // what they went to get, by id
}

type Alive = Rec & { walker: NonNullable<Rec['walker']>; agent: NonNullable<Rec['agent']> };

const STROLL = 0.7; // share of their pace, over a long way

const alive = (r: Rec): r is Alive => !!r.agent && !!r.walker && !r.tied;

/** How wet someone has to be to feel it, and how cold that is, next to a night outside. */
export const SOAKED = 0.35;
const chilled = (wet: number) => (wet > SOAKED ? wet * RULES.damp : 0);

/** What some time by a fire, in the cold or neither does to someone. The same for everybody, you included, near or far. */
export function weather(
  s: Pick<Walker, 'strength' | 'whole' | 'chill' | 'out'>,
  secs: number,
  fire: boolean,
  night: boolean,
  wet = 0, // far away they have long dried
  seated = false, // in a vehicle: half the cold of the night, and no fire to sit by
) {
  if (fire && !seated) s.strength = Math.min(s.whole, s.strength + secs * 0.02);
  else if ((night || wet > SOAKED) && s.chill) {
    s.strength -= secs * RULES.cold * ((night ? (seated ? 0.5 : 1) : 0) + chilled(wet)) * s.chill;
    if (s.strength <= 0) {
      s.strength = 0.01;
      s.out = 25;
    }
  } else s.strength = Math.max(s.strength, Math.min(s.whole * RULES.rest, s.strength + secs * 0.004));
}

const clockAt = (w: World, t: number) => (((w.clock - (w.still ? 0 : (w.t - t) / RULES.day)) % 1) + 1) % 1,
  nightAt = (w: World, t: number) => clockAt(w, t) > RULES.night && clockAt(w, t) < RULES.dawn;

export const spotOf = (r: Rec): P2 => ({ x: r.at[0], z: r.at[2] });

const keyOf = (p: P2) => regionOf(p.x) + ',' + regionOf(p.z);

/** Puts a record where it belongs, and sees to it that whoever it is about goes on living. */
export function file(w: World, r: Rec, waiting = true) {
  if (waiting && alive(r) && !r.plan) plan(w, r);
  const key = keyOf(r.plan?.to ?? spotOf(r));
  let n = w.notes.get(key);
  if (!n) w.notes.set(key, (n = { recs: [], water: null }));
  n.recs.push(r);
  w.filed.add(r.id);
  w.dirty.add(r.id);
  forEachRec(r, o => w.written.set(o.id, o));
  if (waiting && alive(r)) wait(w, r);
}

export function unfile(w: World, r: Rec) {
  const key = keyOf(r.plan?.to ?? spotOf(r)),
    n = w.notes.get(key),
    i = n ? n.recs.indexOf(r) : -1;
  if (!n || i < 0) return false;
  n.recs.splice(i, 1);
  w.filed.delete(r.id);
  w.dirty.add(r.id);
  forEachRec(r, o => w.written.delete(o.id));
  if (!n.recs.length && !n.water) w.notes.delete(key);
  return true;
}

/** They come up again when their plan ends, or when it brings them within sight. */
function wait(w: World, r: Alive) {
  const s = Math.max(w.dueAt, Math.ceil(Math.min(r.plan!.until, sight(w, r)))),
    l = w.due.get(s);
  if (l) l.push(r);
  else w.due.set(s, [r]);
}

/** Whoever has come to the end of a plan. Only a few at a time: anyone late catches up without noticing. */
export function farLife(w: World) {
  let most = RULES.lives;
  while (w.dueAt <= w.t) {
    const l = w.due.get(w.dueAt);
    while (l?.length) {
      if (most-- <= 0) return;
      const r = l.pop()! as Alive;
      const news = w.dirty.has(r.id),
        day = Math.floor(r.t / RULES.day);
      if (w.written.get(r.id) !== r || !unfile(w, r)) continue; // real by now, or gone
      live(w, r, w.t);
      if (w.live.has(keyOf(whereAt(r, w.t)))) {
        r.agent.home = { ...r.plan!.to };
        real(w, r);
      } else {
        file(w, r);
        if (!news && Math.floor(r.t / RULES.day) === day) w.dirty.delete(r.id); // saved once a day. The rest they can live again
      }
    }
    w.due.delete(w.dueAt++);
  }
}

/** Where their plan has got them by then. */
function whereAt(r: Alive, t: number): P2 {
  const { from, to, start } = r.plan!,
    k = Math.min(1, ((t - start) * r.walker.walk * STROLL) / (flat(from, to) || 1));
  return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
}

/** When they come near you, if that is where they are going. */
function sight(w: World, r: Alive) {
  const { from, to, start } = r.plan!;
  if (!w.live.has(keyOf(to))) return Infinity;
  const secs = flat(from, to) / (r.walker.walk * STROLL);
  for (let k = 0; k <= 20; k++)
    if (w.live.has(keyOf(whereAt(r, start + (secs * k) / 20)))) return start + (secs * k) / 20;
  return start + secs;
}

/** Everything that happened to someone up to now. */
export function live(w: World, r: Alive, now: number) {
  if (!r.plan) plan(w, r);
  for (let n = 0; r.plan!.until <= now; n++) {
    if (n > 60)
      r.plan!.until = now + 1; // away for ages: one day is much like another
    else {
      done(w, r);
      plan(w, r);
    }
  }
}

/** Back on paper, or into the world if it has ended up near you. */
const put = (w: World, r: Rec) => (w.live.has(keyOf(spotOf(r))) ? real(w, r) : file(w, r));

function done(w: World, r: Alive) {
  const p = r.plan!,
    secs = p.until - r.t;
  weather(r.walker, secs, !!p.fire, nightAt(w, (p.until + r.t) / 2), 0, r.inside !== undefined);
  if (r.walker.out > 0) {
    r.walker.out = 0;
    r.walker.strength = 0.35 * r.walker.whole;
  }
  for (const m of r.walker.mood) m[1] = Math.max(0, m[1] - secs * RULES.forgive);
  r.walker.mood = r.walker.mood.filter(m => m[1] > 0);
  r.t = p.until;
  r.at = [p.to.x, 0, p.to.z]; // the ground is found when it is needed
  const load = r.load;
  if (load) {
    // what they carried is put down there
    delete r.load;
    for (const i of load) {
      i.at = [p.to.x + rnd(-1, 1), 0, p.to.z + rnd(-1, 1)];
      put(w, i);
    }
  }
  if (p.thing === undefined) return;
  const t = w.written.get(p.thing);
  if (!t || !unfile(w, t)) return; // somebody else had it
  if (w.seeded(t.id)) w.gone.add(t.id);
  if (p.say === 'eat') r.walker.strength = Math.min(r.walker.whole, r.walker.strength + 0.25);
  else {
    t.touched = true;
    t.at = [r.agent.home.x + rnd(-2.6, 2.6), 0, r.agent.home.z + rnd(-2.6, 2.6)];
    put(w, t);
  }
}

/** The same wants as in wants.ts, as far as they can be told from a distance. */
function plan(w: World, r: Alive) {
  const t = r.t,
    { walker: s, agent: a } = r,
    { work, grab, haste } = s.temper,
    here = spotOf(r),
    met = !w.seeded(r.id) || !!r.touched || a.bond.length > 0;
  seeded(w.land.hash(r.id, Math.round(t * 10), 910) * 2 ** 32, () => {
    const night = nightAt(w, t),
      about = scatter; // the ground is looked at once someone is there to see it: clear() in regions.ts
    let best = { say: '', to: () => here, secs: 0, more: {} as Partial<Plan> },
      score = 0;
    const want = (say: string, value: number, to: () => P2, secs: number, more: Partial<Plan> = {}) => {
      if (value <= score) return;
      score = value;
      best = { say, to, secs, more };
    };
    want('look around', 0.15, () => about(a.home, 12), rnd(15, 50));
    const light = (o: Rec) => (KINDS[o.look as 'wood']?.mass ?? 1e9) <= 60 * (r.size ?? 0.77) ** 3 * RULES.lift;
    const useful = (ok: (r: Rec) => boolean) =>
      w.notes
        .get(keyOf(a.home))
        ?.recs.find(
          o => !o.walker && !o.bed && !o.rope && !o.burning && light(o) && ok(o) && flat(spotOf(o), a.home) < 34,
        );
    const strength = s.strength / s.whole;
    if (strength < RULES.hungry) {
      const food = useful(o => !!MATTER[o.look]?.edible);
      if (food) want('eat', 1.9 * (1 - strength) + 0.25, () => spotOf(food), 5, { thing: food.id });
    }
    if (night && s.chill) {
      const secs = Math.max(5, (RULES.dawn - clockAt(w, t)) * RULES.day),
        log = a.fears === 'fire' ? undefined : useful(o => !!MATTER[o.look]?.kindling),
        fire = a.fears !== 'fire' && (!!log || rnd(0, 1) < work * 0.8); // or they knocked down a tree
      want('camp', 0.55 + (1 - strength), () => about(a.home, 3), secs, { fire });
    } else {
      const thing = useful(o => MATTER[o.look] !== undefined && o.look !== 'mop' && flat(spotOf(o), a.home) > 5);
      if (thing) want('gather', 0.42 * work + grab * 0.8, () => spotOf(thing), rnd(5, 20), { thing: thing.id });
      else if (rnd(0, 1) < 0.5) want('gather', 0.42 * work + grab * 0.8, () => about(a.home, 30), rnd(5, 20));
      // Nothing keeps them. Those you have never met stay near home, so that they are there when you come.
      if (met && !r.mind && rnd(0, 1) < haste * RULES.restless)
        want('move on', 1, () => firm(w, here, 150), rnd(20, 60));
    }
    const to = best.to();
    if (best.say === 'move on') a.home = { ...to };
    r.plan = {
      say: best.say,
      from: here,
      to,
      start: t,
      until: t + flat(here, to) / (s.walk * STROLL) + best.secs,
      ...best.more,
    };
  });
}

/** Anywhere within reach. */
function scatter(p: P2, far: number): P2 {
  const a = rnd(0, 6.283),
    d = far * Math.sqrt(rnd(0.05, 1));
  return { x: Math.round((p.x + Math.sin(a) * d) * 100) / 100, z: Math.round((p.z + Math.cos(a) * d) * 100) / 100 };
}

/** Somewhere to stand within reach. */
function firm(w: World, p: P2, far: number): P2 {
  for (let i = 0; i < 4; i++) {
    const q = scatter(p, far);
    if (w.land.firm(q)) return q;
  }
  return { ...p };
}

/** Brings a record up to this moment, just before it is made real. False if there is nothing left of it. */
export function catchUp(w: World, r: Rec): boolean {
  const secs = Math.max(0, w.t - r.t);
  for (const l of [r.load, r.bed])
    l?.forEach((i, n) => {
      if (i && !catchUp(w, i)) l[n] = null!;
    });
  if (r.load) r.load = r.load.filter(i => i);
  if (r.wet) r.wet = Math.max(0, r.wet - secs * 0.012);
  if (r.burning) {
    const m = MATTER[r.look]!;
    r.left = (r.left ?? m.lasts) - secs;
    if (r.left <= 0) {
      if (!r.walker && r.fuel === undefined) return false; // burned to nothing
      delete r.burning;
      delete r.left;
    }
  }
  if (alive(r)) {
    live(w, r, w.t);
    const p = r.plan!,
      q = whereAt(r, w.t),
      there = flat(q, p.to) < 0.1;
    weather(r.walker, w.t - r.t, !!p.fire && there, nightAt(w, w.t), 0, r.inside !== undefined);
    r.at = [q.x, 0, q.z];
    if (!there) delete p.fire;
  }
  r.t = w.t;
  return true;
}

/** What someone the seed has just made has been up to since dawn. */
export function sinceDawn(w: World, r: Rec) {
  r.t = Math.max(0, w.t - (w.still ? 0 : w.clock * RULES.day));
  return catchUp(w, r);
}

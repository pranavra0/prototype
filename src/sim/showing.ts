// What can be seen of someone's mind: what they are after, and how they feel about it.
// It only looks, but for the moment they need before a big reaction.
import { Vector3 } from 'three';
import { clamp } from '../math';
import type { Entity, P3, What, Wish } from './parts';
import { type World, at, driver, flat, seat, weak } from './world';
import { RULES } from './rules';
import { fireNear } from './fire';
import { resting } from './camping';
import { SOAKED } from './life';
import { aloft } from './carrying';
import type { Me } from './planning';

const angry = (t: Wish) => /^(get|toss|fight|hunt)/.test(t.key),
  afraid = (t: Wish) => /^(flee|fight)/.test(t.key);

/** Something that is meant to burn is a fire once it does, whichever log it is. */
const seenAs = (what: What): What =>
  typeof what !== 'string' && what.stuff?.burning && what.stuff.kindling && what.item && !what.walker ? 'fire' : what;

/** What someone is after in the end, if it is anything to make a model of. */
export function errand(e: Entity): What | null {
  const what = (seat(e) ? e.agent?.order?.target : e.agent?.task?.about) ?? null;
  return !what || (typeof what !== 'string' && what.dead) ? null : seenAs(what);
}

/** The same, or else what they are short of, or have set their heart on. */
export function purpose(w: World, e: Entity): What | null {
  const now = errand(e),
    v = seat(e);
  if (now) return now;
  if (v && driver(v) === e && v.van!.fuel < RULES.low) return 'fuel';
  const want = e.agent?.want;
  if (!want || e.mind) return null;
  if (want.thing !== undefined) return w.entities.get(want.thing) ?? null;
  return want.what === 'reach' ? 'tower' : null;
}

/** They stand still first, looking at it: the careful longer than the rash. Not in deep water. */
function stopDead(w: World, e: Entity, p: P3) {
  const A = e.agent,
    s = e.walker;
  if (!A || !s || e.body!.sub > 0.5) return;
  A.freeze = Math.max(A.freeze, w.t + RULES.beat * clamp(1 + s.temper.care - s.temper.haste, 0.5, 2));
  s.gaze = new Vector3(p.x, p.y, p.z);
  s.gazeUntil = A.freeze;
}

/** What gives someone a fright, or sets them off, stops them first. */
export function shocks(w: World) {
  w.listeners.push((...[name, d]) => {
    if (name === 'alarmed' && d.who.mind?.kind === 'guard') stopDead(w, d.who, at(d.who.mind.foe ?? d.who));
    if (name === 'frightened') stopDead(w, d.who, at(d.by));
    if (name === 'lit' && d.who.walker) stopDead(w, d.who, at(d.who));
  });
}

/** They have made up their mind. If it is news, it shows. */
export function setOff(w: World, me: Me, now: Wish | null) {
  const A = me.agent;
  for (const [name, until] of A.after) if (until < w.t) A.after.delete(name);
  if (!now?.about || now.key === 'keep away') return;
  const what = seenAs(now.about),
    thing = typeof what === 'string' ? null : what;
  if (thing && afraid(now)) {
    if (w.t > A.scared) w.emit('frightened', { who: me, by: thing });
    A.scared = w.t + RULES.nerves;
    return;
  }
  if (now.told) return;
  const name = thing ? String(thing.id) : String(what),
    old = A.after.has(name);
  A.after.set(name, w.t + RULES.news);
  if (old) return;
  if (thing && angry(now)) stopDead(w, me, at(thing));
  if (now.key === 'long' && A.want) {
    const { p } = A.want;
    A.tell = w.t;
    A.freeze = w.t + RULES.tell;
    me.walker.gaze = new Vector3(p.x, w.land.y(p.x, p.z) + 10, p.z);
    me.walker.gazeUntil = A.freeze;
  }
  const to = thing ? at(thing) : (now.point ?? (now.target && at(now.target)));
  if (thing?.walker || !to || flat(to, me.body.pos) > 3) w.emit('wants', { who: me, what });
}

/** Off to somewhere far: they stare at it, hop twice, look round at you if you are there, and go. */
export function telling(w: World, me: Me) {
  const k = w.t - me.agent.tell;
  if (k > RULES.tell) return;
  for (const hop of [0.5, 0.85]) if (k >= hop && k - 1 / 120 < hop) w.emit('pleased', { who: me });
  if (k > 1.15 && flat(at(w.me), me.body.pos) < 14) me.walker.gaze = at(w.me).clone();
}

export type Mood = 'cold' | 'scared' | 'cross' | 'stuck' | 'idle' | 'strain' | 'weak' | 'rest';
export interface Feeling {
  what: Mood;
  how: number; // 1 is ordinary. It depends on who they are
  at: P3 | null; // what it is about
}

/** How someone stands, whatever they are doing. The worst of it wins. */
export function feeling(w: World, e: Entity): Feeling | null {
  const s = e.walker!,
    A = e.agent,
    t = A?.task ?? null,
    p = at(e),
    { care, haste, shy, work } = s.temper;
  if (s.state !== 'up') return null;
  // They pull, and it does not come
  if (s.towing && !s.towing.cart && !aloft(s.towing) && (s.want.x || s.want.z))
    return { what: 'strain', how: 0.8 + haste * 0.4, at: at(s.towing) };
  const about = t?.about && typeof t.about !== 'string' && !t.about.dead ? t.about : null;
  if (A && t && (t.key === 'keep away' || t.key === 'hang back' || (w.t < A.scared && !angry(t))))
    return { what: 'scared', how: 0.8 + care * 0.4 + Math.max(0, shy) * 0.2, at: about ? at(about) : null };
  if (t && angry(t) && about) return { what: 'cross', how: 0.8 + haste * 0.4, at: at(about) };
  let most = 0.4,
    foe: Entity | null = null; // not doing anything about it, for now
  for (const [id, k] of s.mood) {
    const o = k > most ? w.entities.get(id) : null;
    if (!o?.body || flat(at(o), p) > 14) continue;
    most = k;
    foe = o;
  }
  if (foe && A) return { what: 'cross', how: 0.6 + haste * 0.4, at: at(foe) };
  const still = !s.want.x && !s.want.z;
  if (A && (w.t < A.lost || (still && s.legs.wait && t?.point))) return { what: 'stuck', how: 1, at: null };
  if (still && !s.acting && resting(w) && fireNear(w, p, 4.5, e)) return { what: 'rest', how: 1, at: null };
  if (weak(e) && !e.mind) return { what: 'weak', how: clamp(1.5 - (s.strength / s.whole) * 1.5, 1, 1.4), at: null };
  if (s.chill && ((w.night && !w.still) || e.stuff!.wet > SOAKED) && (seat(e) || !fireNear(w, p, 4.5, e)))
    return { what: 'cold', how: s.shelter?.is ? 0.6 : clamp(1.4 - (s.strength / s.whole) * 0.6, 0.8, 1.3), at: null };
  if (A && still && !s.acting && !s.load.length && !s.towing && !errand(e) && t?.key !== 'watch')
    return { what: 'idle', how: clamp(1.4 - work * 0.5, 0.7, 1.3), at: null };
  return null;
}

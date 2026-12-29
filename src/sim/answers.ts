// Whether what a camp asks for is done, or can no longer be, and where it is. See asks.ts.
import { type Ask, atHome, type How, works, yours } from './asks';
import { passable } from './crossings';
import { end, robbed } from './prizes';
import type { Entity, Goods, P2 } from './parts';
import { exists, whereIs } from './residents';
import { ASKS, RULES, TOWNS } from './rules';
import { witness } from './senses';
import { lacks, lots, type Side, someone } from './sides';
import { between } from './ways';
import { at, driver, flat, speed, type World } from './world';

/** Twice a second. */
export function answers(w: World) {
  for (const s of w.sides.values()) {
    if (robbed(w, s)) end(w, s, 'broken');
    if (!s.ask) continue;
    if (s.ask.kind !== 'take' && !atHome(w, s, s.ask.from)) {
      const next = s.folk.find(id => atHome(w, s, id)); // somebody else speaks for them
      if (next !== undefined) s.ask.from = next;
    }
    const how = answer(w, s, s.ask);
    if (how) end(w, s, how);
  }
  w.fallen = w.fallen.filter(f => w.t - f.t < (ASKS.forever + 1) * RULES.day);
}

const still = (e: Entity) => !e.item?.in && !e.grips?.length && speed(e) < 0.4,
  /** Any of theirs who could see that, whoever they are with. */
  seen = (w: World, s: Side, o: Entity) =>
    w.near(at(o), ASKS.heard).some(e => e.agent?.side === s.id && e !== o && witness(w, e, o));

function answer(w: World, s: Side, a: Ask): How | null {
  const { home } = s;
  if (a.kind === 'rid') {
    if (s.knows.includes(a.who)) return 'done';
    if (exists(w, a.who)) return null;
    if (w.near(home, ASKS.body).some(e => e.was === a.who)) return 'done';
    const f = w.fallen.find(f => f.id === a.who);
    return f && w.t - f.t < ASKS.forever * RULES.day ? null : 'broken';
  }
  if (a.kind === 'bring') {
    if (a.id !== undefined) {
      const e = w.entities.get(a.id),
        size = e ? Math.max(e.body!.half.x, e.body!.half.z) : 0;
      if (!exists(w, a.id)) return 'broken';
      return e && still(e) && flat(at(e), home) < ASKS.fire + size ? 'done' : null;
    }
    // They fetch some themselves as well: that does not count for you
    return w.near(home, ASKS.fire).some(e => e.look === a.thing && still(e) && yours(w, e.item?.last)) ? 'done' : null;
  }
  if (a.kind === 'take') {
    const to = w.sides.get(a.to),
      p = whereIs(w, a.who);
    if (!to || !p) return 'broken';
    return someone(w, a.who)?.side !== s.id ? 'over' : flat(p, to.home) < ASKS.there ? 'done' : null;
  }
  if (a.what === 'way') {
    // One of theirs is standing where nothing was
    const over = w.near(a.at, 1.6).some(e => e.agent?.side === s.id && e.walker!.grounded && !e.item?.in);
    return over ? 'done' : null;
  }
  if (a.what === 'fire') {
    const f = w.camps.find(c => flat(c.p, home) < 9);
    return f && yours(w, f.by) ? 'done' : null;
  }
  const e = w.entities.get(a.id!);
  if (!exists(w, a.id!)) return 'broken';
  return e && driver(e) && works(w, a.id!) && speed(e) > 1 && seen(w, s, e) ? 'done' : null;
}

/** Far away nobody is there to see it. By the next quarter of a day it has been noticed, or they have managed without you. */
export function sorted(w: World, s: Side, a: Ask): How | null {
  if (a.kind === 'bring' && a.id === undefined)
    return lacks(s, lots(w, s.home)).includes(a.thing as Goods) ? null : 'over';
  if (a.kind !== 'mend') return null;
  if (a.what === 'way') return w.land.web.ways.some(y => y.gap && passable(w, y)) ? 'done' : null; // somebody has been over it
  return a.what === 'fire' && s.lit ? 'over' : null;
}

// ---------- where, and how far ----------

/** Where that is about, or null if it could be anywhere. */
export function about(w: World, s: Side, a: Ask): P2 | null {
  if (a.kind === 'rid') return whereIs(w, a.who) ?? w.near(at(w.me), 60).find(e => e.was === a.who)?.body!.pos ?? null;
  if (a.kind === 'take') return w.sides.get(a.to)?.home ?? null;
  if (a.kind === 'mend') return (a.id !== undefined && whereIs(w, a.id)) || a.at;
  if (a.id !== undefined) return whereIs(w, a.id);
  return (
    [...w.sides.values()]
      .filter(o => o !== s && o.makes === a.thing)
      .sort((p, q) => flat(p.home, s.home) - flat(q.home, s.home))[0]?.home ?? null
  );
}

/** Nights out it takes to get there and back on foot. */
export function moons(w: World, s: Side, a: Ask) {
  const to = about(w, s, a),
    from = whereIs(w, a.from) ?? s.home,
    way = to && ([...w.sides.values()].some(o => flat(o.home, to) < 1) ? between(w, s, { home: to }) : null),
    long = !to ? 0 : way && flat(from, s.home) < 20 ? way.length * TOWNS.stage : flat(from, to) * 1.3,
    light = (1 - RULES.dawn + RULES.night) * RULES.day * RULES.walk;
  return Math.min(3, Math.floor((long * 2) / light));
}

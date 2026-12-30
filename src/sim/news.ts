// What has happened, and who knows of it. A fact is made once. Whoever saw it carries it about, tells it to those they stand with
// and brings it home. Only there does it count: a side's mood changes once for each. Stop them on the way and nobody hears of it.
import { clamp } from '../math';
import { isKept } from './asks';
import { spotOf } from './life';
import type { Agent, Entity, Look, P2 } from './parts';
import type { Rec } from './records';
import { ASKS, NEWS, RULES, TOWNS } from './rules';
import { witness } from './senses';
import type { Side } from './sides';
import { at, flat, type World } from './world';

/** Something that happened, once, where somebody could have seen it. */
export interface Fact {
  id: number;
  t: number;
  what: 'killed' | 'hurt' | 'took' | 'gave' | 'broke';
  by: string | null; // a side, or 'you'. Null: they saw what came of it, not who did it
  to: string; // the side it was done to, or ''
  doer?: number; // and who it was, by id
  about?: number; // an entity
  look?: Look; // and what it was, for when it is gone
  p: P2;
}

/** Those who know things: somebody here, or only written down. */
type Knows = Pick<Agent, 'knows' | 'side'>;

/** The side somebody is on. Whoever goes along with you is on yours. */
export const sideName = (w: World, e: Entity | null | undefined) =>
  !e ? null : e === w.me || e.agent?.boss === w.me ? 'you' : e.agent?.side || null;

export function fact(w: World, f: Omit<Fact, 'id' | 't'>) {
  const id = w.nextFact++;
  w.facts.set(id, { ...f, id, t: w.t, p: { x: f.p.x, z: f.p.z } });
  return id;
}

function carry(a: Knows, id: number) {
  if (a.knows.includes(id)) return;
  a.knows.push(id);
  if (a.knows.length > NEWS.carry) a.knows.shift();
}

/** It is made, and whoever sees the one who did it has it. The one it was done to knows anyway. */
function happen(w: World, what: Fact['what'], by: Entity | null | undefined, to: string | null, about: Entity) {
  const lord = by?.agent?.trek?.toll ? w.sides.get(by.agent.side)?.lord : null, // it was not their idea
    id = fact(w, {
      what,
      by: sideName(w, by),
      to: to ?? '',
      doer: lord ?? by?.id,
      about: about.id,
      look: about.look,
      p: at(about),
    });
  for (const o of w.near(at(about), ASKS.heard))
    if (o.agent && (o === about || o === by || witness(w, o, by ?? about))) carry(o.agent, id);
}

/** Whose pile that is lying on. */
const pileAt = (w: World, p: P2) => [...w.sides.values()].find(s => flat(p, s.home) < TOWNS.yard);

/** Facts are made of what is sent about anyway. */
export function noticing(w: World) {
  w.listeners.push((...[name, d]) => {
    if (name === 'hurt' && d.by && d.amount > NEWS.minor && sideName(w, d.by) !== sideName(w, d.who))
      happen(w, 'hurt', d.by, sideName(w, d.who), d.who);
    if (name === 'died') {
      const { hurtBy, hurtAt } = d.who.walker!;
      happen(w, 'killed', w.t - hurtAt < NEWS.lately ? hurtBy : null, sideName(w, d.who), d.who);
    }
    if (name === 'stolen') happen(w, 'took', d.by, sideName(w, d.from), d.item);
    if (name === 'taken' && !d.item.walker && !isKept(w, d.item.id)) {
      const s = pileAt(w, at(d.item)),
        own = d.item.item!.owner,
        { agent } = d.by;
      if (!s || agent?.side === s.id || (agent?.trek && !agent.trek.toll)) return; // those who bring something may take something
      if (own && sideName(w, own) === sideName(w, d.by)) return; // it was theirs
      happen(w, 'took', d.by, s.id, d.item);
    }
    if (name === 'gaveWay') {
      const { by, p } = d,
        base = { what: 'broke' as const, to: 'his', look: 'slab' as const, p },
        seen = by && fact(w, { ...base, by: sideName(w, by), doer: by.id }),
        heard = fact(w, { ...base, by: null });
      for (const o of w.near(p, NEWS.loud))
        if (o.agent) carry(o.agent, seen && (o === by || witness(w, o, by)) ? seen : heard);
    }
  });
}

/** Two sides that have nothing against each other. Whoever is on none has nothing against anybody. */
const friendly = (w: World, a: string, b: string) => {
  if (a === b || !a || !b) return true;
  const [s, o] = [w.sides.get(a), w.sides.get(b)];
  return !!s && !!o && (s.mood[b] ?? 0) >= 0 && (o.mood[a] ?? 0) >= 0;
};

/** Twice a second, for those near you. */
export function news(w: World) {
  bodies(w);
  for (const [key, m] of w.meets) if (w.t - m.seen > 1.2) w.meets.delete(key);
  for (const e of w.with('agent')) {
    const a = e.agent,
      s = w.sides.get(a.side);
    if (e.walker!.out > 0) continue;
    if (s) {
      if (atFire(s, a.home, at(e))) hearth(w, s, a);
      turning(w, s, e);
    }
    for (const o of w.near(at(e), NEWS.near)) {
      if (o.id <= e.id || !o.agent || o.walker!.out > 0 || !friendly(w, a.side, o.agent.side)) continue;
      const key = e.id + ':' + o.id,
        m = w.meets.get(key) ?? { since: w.t, seen: w.t };
      m.seen = w.t;
      w.meets.set(key, m);
      if (w.t - m.since >= NEWS.tell) tell(a, o.agent);
    }
  }
}

function tell(a: Knows, b: Knows) {
  for (const id of [...a.knows]) carry(b, id);
  for (const id of [...b.knows]) carry(a, id);
}

/** Whoever comes across a body knows that much, and not who it was. */
function bodies(w: World) {
  for (const e of w.with('was'))
    for (const o of w.near(at(e), ASKS.heard))
      if (o.agent && w.sides.has(o.agent.side) && !heardOf(w, o.agent.knows, e.was!) && witness(w, o, e))
        carry(o.agent, found(w, e.was!, at(e)));
}

const found = (w: World, was: number, p: P2) =>
  [...w.facts.values()].find(f => f.about === was && f.what === 'killed' && f.by === null)?.id ??
  fact(w, { what: 'killed', by: null, to: '', about: was, p });

/** The same far away, for somebody on their way past. They tell whoever they meet there, too. */
export function passing(w: World, r: Rec, here: Rec[]) {
  if (!w.facts.size && !w.fallen.length) return; // nothing has happened yet
  const a = r.agent!,
    p = spotOf(r),
    close = (o: Rec) => flat(spotOf(o), p) < ASKS.heard;
  for (const o of here) {
    const b = o !== r && o.agent;
    if (b && (a.knows.length || b.knows.length) && close(o) && friendly(w, a.side, b.side)) tell(a, b);
    if (o.was !== undefined && close(o) && !heardOf(w, a.knows, o.was)) carry(a, found(w, o.was, spotOf(o)));
  }
  if (!a.side) for (const s of w.sides.values()) if (flat(s.home, p) < ASKS.heard) visit(w, s, a);
}

// ---------- at home ----------

/** By their own fire, or where they are posted. */
export const atFire = (s: Side, home: P2, p: P2) => Math.min(flat(p, s.home), flat(p, home)) < TOWNS.yard;

/** Somebody is home. What they know is known there now, and they hear what the others do. */
export function hearth(w: World, s: Side, a: Knows) {
  for (const id of a.knows) learn(w, s, id);
  for (const id of s.knows.slice(-NEWS.carry)) carry(a, id);
}

/** Somebody from elsewhere is there, and they get on. */
export function visit(w: World, s: Side, a: Knows) {
  if (friendly(w, s.id, a.side)) hearth(w, s, a);
}

/** From now on a side knows that, and feels about it as it does. */
export function learn(w: World, s: Side, id: number) {
  const f = w.facts.get(id);
  if (!f || s.knows.includes(id)) return;
  s.knows.push(id);
  if (f.to === s.id && f.by && f.by !== s.id) s.mood[f.by] = clamp((s.mood[f.by] ?? 0) + NEWS.mood[f.what], -1, 1);
}

/** What is long past is forgotten, unless somebody's place is still empty for it. */
export function forget(w: World) {
  const lords = new Set([...w.sides.values()].map(s => s.lord));
  for (const [id, f] of w.facts)
    if (w.t - f.t > NEWS.days * RULES.day && !(f.what === 'killed' && lords.has(f.about!))) w.facts.delete(id);
}

const heardOf = (w: World, knows: number[], who: number) =>
  knows.some(id => {
    const f = w.facts.get(id);
    return f?.what === 'killed' && f.about === who;
  });
export const knowsDeath = (w: World, s: Side, who: number) => heardOf(w, s.knows, who);

/** The worst that a side knows another one did to it. */
export function worst(w: World, s: Side, who: string, ok: (f: Fact) => boolean = () => true) {
  return s.knows
    .flatMap(id => w.facts.get(id) ?? [])
    .filter(f => f.by === who && f.to === s.id && NEWS.mood[f.what] < 0 && ok(f))
    .sort((a, b) => NEWS.mood[a.what] - NEWS.mood[b.what])[0] as Fact | undefined;
}

/** Whoever comes near a side that cannot stand them finds out, and what it is about. */
function turning(w: World, s: Side, e: Entity) {
  if (e.agent!.boss) return;
  for (const [who, k] of Object.entries(s.mood)) {
    if (k > ASKS.grudge) continue;
    for (const o of w.near(at(e), NEWS.sees)) {
      const { mood } = e.walker!;
      if (!o.walker || sideName(w, o) !== who || (mood.get(o.id) ?? 0) >= NEWS.cross || !witness(w, e, o)) continue;
      mood.set(o.id, NEWS.cross);
      w.emit('cross', { who: e, with: o, why: 'what they did', over: worst(w, s, who)?.look });
    }
  }
}

// What a camp gives for what it asks: a real thing that lies there, or one of them. It is theirs until then, and whoever walks off
// with it had better not be seen.
import type { Ask, How } from './asks';
import { join, part, trusts, warmTo } from './bonds';
import type { Entity, Goods } from './parts';
import { fact, learn } from './news';
import { exists, findable, whereIs } from './residents';
import { ASKS, GEAR, RULES } from './rules';
import { witness } from './senses';
import { countOf, type Lot, lots, type Side, someone } from './sides';
import { at, driver, flat, type World } from './world';

/** Little trouble for little things. */
const small = (a: Ask) => (a.kind === 'bring' && a.id === undefined) || (a.kind === 'mend' && a.what === 'fire');

/** And something to drive, for what nobody else would do. */
const hard = (a: Ask) => a.kind === 'rid' || (a.kind === 'mend' && a.what === 'way');

/** Something they have and can do without, by id. */
export function offer(w: World, s: Side, a: Ask): number | null {
  const l = lots(w, s.home).filter(o => o.kind !== 'wood' && !(a.kind === 'bring' && a.thing === o.kind)),
    kinds = [...new Set(l.map(o => o.kind))].filter(k => countOf(l, k as Goods) >= ASKS.goods),
    much = kinds.sort(
      (p, q) => +(q === s.makes) - +(p === s.makes) || countOf(l, q as Goods) - countOf(l, p as Goods),
    )[0],
    goods = () => l.find(o => o.kind === much)?.id,
    ride = () => findable(w, s.home, [0, ASKS.prize], (k, p) => !!p && k !== 'tank' && k !== 'maker')[0]?.id,
    // Whatever is out of the ordinary
    toy = () =>
      findable(w, s.home, [0, ASKS.prize], k => k in GEAR.found)[0]?.id ??
      lots(w, s.home, ASKS.prize).find((o: Lot) => o.kind in GEAR.found)?.id,
    one = () => (s.folk.length > ASKS.spare ? s.folk.findLast(id => id !== a.from) : undefined);
  for (const f of small(a) ? [goods, one, toy] : hard(a) ? [ride, toy, one, goods] : [toy, one, goods, ride]) {
    const id = f();
    if (id !== undefined && id !== s.gave && id !== w.van?.id) return id;
  }
  return null;
}

/** Who is making off with it: whoever has it in hand, drives it, or has it in the back of what they drive. */
function taker(e: Entity): Entity | null {
  const on = e.item?.in;
  if (on) return on.walker ? on : (driver(on) ?? null);
  return driver(e) ?? e.grips?.[0] ?? null;
}

/** Somebody has their prize, and one of them sees it. If nobody does, all they know is that it is gone. */
export function robbed(w: World, s: Side) {
  if (s.gave !== null) {
    const p = whereIs(w, s.gave),
      e = w.entities.get(s.gave);
    if (e?.item) e.item.owner ??= w.me; // nobody had been there yet when it was given
    if (!p || flat(p, s.home) > ASKS.prize + 4 || (e && taker(e))) s.gave = null; // it has been fetched
  }
  const id = s.ask?.prize,
    e = id ? w.entities.get(id) : undefined,
    by = e && !e.agent && taker(e);
  const own = id ? someone(w, id) : null;
  if (id && ((!e && !exists(w, id)) || (own && !s.folk.includes(id)))) s.ask!.prize = null;
  if (!e || !by) return false;
  if (by.agent?.side === s.id && !by.agent.boss) return false;
  const saw = w
    .near(at(e), ASKS.heard)
    .filter(o => o.agent?.side === s.id && !o.agent.boss && o !== by && o.walker!.out <= 0 && witness(w, o, by));
  for (const from of saw) w.emit('stolen', { item: e, by: by.agent?.boss ?? by, from });
  if (!saw.length && flat(at(e), s.home) > ASKS.prize + 4) s.ask!.prize = null;
  return saw.length > 0;
}

/** It is done, or it never will be. Whatever they promised is yours, whoever did it. */
export function end(w: World, s: Side, how: How) {
  const a = s.ask!;
  if (how === 'done') {
    if (!a.prize || !exists(w, a.prize)) a.prize = offer(w, s, a);
    for (const id of new Set([...s.folk, a.from])) thank(w, id, id === a.from ? RULES.trust : 0.2);
    if (a.kind === 'rid') for (const k of Object.keys(s.mood)) if (s.mood[k] < 0) s.mood[k] += ASKS.relief;
    if (a.kind === 'take') moved(w, s, a.who, a.to);
    learn(w, s, fact(w, { what: 'gave', by: 'you', to: s.id, doer: w.me.id, p: s.home }));
    if (a.prize) give(w, s, a.prize);
  }
  s.ask = null;
  w.emit('settled', { side: s.id, how });
  w.agreed.delete(s.id);
}

function thank(w: World, id: number, k: number) {
  const e = w.entities.get(id),
    a = w.written.get(id)?.agent,
    b = a?.bond.find(([o]) => o === w.me.id);
  if (e) {
    warmTo(w, e, w.me, k);
    w.emit('pleased', { who: e });
  } else if (b) b[1] = Math.min(1, b[1] + k);
  else a?.bond.push([w.me.id, k]);
}

function give(w: World, s: Side, id: number) {
  const e = w.entities.get(id),
    r = w.written.get(id);
  if (e?.agent || r?.agent) {
    // One of them. They come along, now or when you ask
    thank(w, id, RULES.trust);
    if (e?.agent && trusts(e, w.me) && flat(at(e), at(w.me)) < RULES.heard) join(w, e, w.me);
    return;
  }
  s.gave = id;
  if (e?.item) e.item.owner = w.me;
  else if (r) r.owner = w.me.id;
}

/** They live there now. */
function moved(w: World, s: Side, id: number, to: string) {
  const o = w.sides.get(to)!,
    e = w.entities.get(id),
    a = e?.agent ?? w.written.get(id)?.agent;
  if (!a) return;
  s.folk = s.folk.filter(i => i !== id);
  o.folk.push(id);
  a.side = to;
  a.home = { ...o.home };
  if (a.want?.what === 'keep') a.want.p = { ...o.home };
  else a.want = { what: 'keep', p: { ...o.home }, about: 'tower', since: w.t, rest: 0 };
  if (e) part(w, e, 'home');
}

/** You say you will, or that you will not after all. It is only a reminder. */
export function agree(w: World, who: Entity, s: Side) {
  const yes = !w.agreed.has(s.id),
    a = s.ask!;
  if (yes) w.agreed.add(s.id);
  else w.agreed.delete(s.id);
  w.emit('agreed', { who, by: w.me, yes });
  if (a.kind !== 'take') return;
  if (yes) {
    if (!trusts(who, w.me)) warmTo(w, who, w.me, RULES.trust);
    if (trusts(who, w.me)) join(w, who, w.me);
  }
}

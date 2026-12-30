// Him, and whoever comes after him. What makes him himself, who holds what, what a holder takes from others, and what becomes of
// his place when he falls. He follows the same rules as anybody else.
import { rnd } from '../math';
import { freeFolk, LIGHT, setOut } from './carriers';
import { file } from './life';
import { pick, stranger } from './make';
import { knowsDeath } from './news';
import type { Agent, Entity, P2, Walker } from './parts';
import { type Rec, write } from './records';
import { dwellersOf, exists, whereIs } from './residents';
import { ASKS, HIM, TOWNS } from './rules';
import { countOf, fresh, lacks, leaves, lots, shell, type Side, someone } from './sides';
import { between } from './ways';
import { at, flat, type World } from './world';

/** Big, greedy, rash, and there is always something he cannot stand. The rest is up to the seed. */
export function him(w: World, p: P2, home: P2 = p) {
  const e = stranger(w, p, home, rnd(...HIM.size)),
    s = e.walker!;
  e.color = pick(HIM.colors);
  e.agent!.fears = pick(['fire', 'dark', 'noise']);
  s.strength = s.whole = HIM.whole;
  Object.assign(s.temper, { grab: rnd(HIM.toll + 0.1, 1.1), shy: 0, haste: rnd(0.75, 1), care: rnd(0, 0.15) });
  s.mortal = true;
  return e;
}

/** His side, and everybody on it. From the start they are written down, wherever you are. */
export function hisSide(w: World) {
  const { valley } = w.land;
  if (!valley) return;
  const lair = valley.sites.find(s => s.id === 'his')!,
    den = lair.dens.find(d => d.who === 'him')!,
    s = shell(w, { ...valley.his, x: den.spot.x, z: den.spot.z });
  for (const e of valley.sites
    .flatMap(o => (o.id === 'his' || o.id === 'bridge' ? o.dens : []))
    .flatMap(d => dwellersOf(w, d))) {
    e.touched = true;
    for (const o of [e, ...e.walker!.load]) w.gone.add(o.id); // the seed is not to make them a second time
    s.folk.push(e.id);
    if (e.walker!.mortal) s.lord = e.id;
    const r = write(w, e);
    w.forget(e);
    file(w, r);
  }
  for (const [kind, n] of HIM.stock)
    for (let i = 0; i < n; i++) {
      const a = rnd(0, 6.283),
        d = rnd(2.4, 4.6);
      file(w, fresh(w, kind, { x: s.home.x + Math.sin(a) * d, z: s.home.z + Math.cos(a) * d }));
    }
  s.feeds = false;
}

const legs = (w: World, id: number): Pick<Walker, 'temper' | 'mortal'> | undefined =>
  w.entities.get(id)?.walker ?? w.written.get(id)?.walker;

/** Somebody greedy is at the head of them. */
export const greedy = (w: World, s: Side) =>
  s.lord !== null && exists(w, s.lord) && (legs(w, s.lord)?.temper.grab ?? 0) > HIM.toll;

// ---------- holding ----------

/** Whoever is there has it. Null: it is free to take. */
export function holder(w: World, p: P2): string | null {
  if (flat(at(w.me), p) < HIM.holds) return 'you';
  let best: string | null = null,
    most = 0;
  for (const s of w.sides.values()) {
    const n = s.folk.filter(id => {
      const q = whereIs(w, id);
      return q && flat(q, p) < HIM.holds;
    }).length;
    if (n > most) ((most = n), (best = s.id));
  }
  return best;
}

/** What is worth having: the bridge, and every machine. */
const worthIt = (w: World): P2[] => {
  const { valley } = w.land;
  return valley ? [...valley.bridge, ...valley.sites.flatMap(s => s.placed.filter(p => p.what === 'maker'))] : [];
};

/** Once a day: those who hold something and are greedy send for what they lack, to whoever has the most of it. */
export function tolls(w: World, s: Side) {
  if (!greedy(w, s) || !worthIt(w).some(p => holder(w, p) === s.id)) return;
  const l = lots(w, s.home),
    short = LIGHT.filter(k => lacks(s, l).includes(k) || (s.needs.includes(k) && countOf(l, k) < TOWNS.much)), // and some to spare
    free = freeFolk(w, s).filter(id => id !== s.lord);
  for (let i = 0; i < HIM.each && short.length && free.length; i++) {
    const kind = short[i % short.length],
      [best] = [...w.sides.values()]
        .filter(o => o !== s)
        .map(o => ({ o, n: countOf(lots(w, o.home), kind), way: between(w, s, o) }))
        .filter(({ n, way }) => n > 0 && way && way.length * TOWNS.stage < TOWNS.apart)
        .sort((a, b) => b.n - a.n);
    if (!best) continue;
    setOut(w, free.shift()!, {
      ...{ kind, to: { ...best.o.home }, via: best.way!, town: best.o.id, toll: true, back: false, since: w.t },
    });
    w.emit('town', { what: 'toll', town: best.o.id, kind });
  }
}

// ---------- when he is gone ----------

/** They know he is dead: there is nothing to stay for. */
export function scatter(w: World, s: Side) {
  if (s.lord === null || exists(w, s.lord) || !knowsDeath(w, s, s.lord)) return;
  for (const id of s.folk.splice(0)) leaves(w, s, id);
  s.ask = null;
}

/** Those who have heard, and can spare some, send them to live there. */
export function claim(w: World, s: Side) {
  const h = w.sides.get('his');
  if (!h || h === s || h.lord === null || exists(w, h.lord) || h.folk.length || s.folk.length <= ASKS.crowd) return;
  if (!knowsDeath(w, s, h.lord) || holder(w, h.home) || s.folk.some(id => someone(w, id)?.trek?.moves)) return;
  const way = between(w, s, h);
  if (!way) return;
  for (const id of freeFolk(w, s).slice(-HIM.settlers))
    setOut(w, id, {
      ...{
        kind: 'wood',
        to: { ...h.home },
        via: way.map(p => ({ ...p })),
        town: h.id,
        moves: true,
        back: false,
        since: w.t,
      },
    });
}

/** Somebody has come to stay. False: others were first. The first of them is at the head, and it may well go to it. */
export function movesIn(w: World, who: Entity | Rec): boolean {
  const h = w.sides.get('his'),
    a = who.agent as Pick<Agent, 'side' | 'home' | 'want' | 'trek'> | undefined,
    own = a && w.sides.get(a.side);
  if (!h || !a || !own) return false;
  const theirs = h.sign.shape === own.sign.shape && h.sign.color === own.sign.color;
  if (h.folk.length ? !theirs : !!holder(w, h.home) && holder(w, h.home) !== own.id) return false;
  if (!h.folk.length) {
    const s = who.walker! as Pick<Walker, 'temper' | 'mortal'>;
    s.temper.grab = Math.max(s.temper.grab, rnd(...HIM.next));
    if (s.temper.grab > HIM.toll) s.mortal = true;
    Object.assign(h, { sign: { ...own.sign }, lord: who.id, mood: { ...own.mood }, knows: [...own.knows], ask: null });
    Object.assign(h, { bad: 0, good: 0 });
    for (const s of w.sides.values()) delete s.mood[h.id]; // nobody has anything against these yet
    w.emit('town', { what: 'took', town: own.id });
  }
  own.folk = own.folk.filter(id => id !== who.id);
  h.folk.push(who.id);
  a.side = h.id;
  a.home = { ...h.home };
  a.want = { what: 'keep', p: { ...h.home }, about: 'tower', since: w.t, rest: 0 };
  a.trek = null;
  return true;
}

// What a camp wants from anybody who will do it: a table of why they would ask for something. Whether that is done is in answers.ts.
// Nobody keeps track of how far along it is: that is a question about the world, asked again and again.
import { rnd, seeded } from '../math';
import { bareHub, dwelling, exists, findable, sideAt, whereIs } from './residents';
import { file, unfile } from './life';
import type { Entity, Look, P2 } from './parts';
import { passable } from './crossings';
import { greedy } from './him';
import { knowsDeath, worst } from './news';
import { end, offer } from './prizes';
import { sorted } from './answers';
import { ASKS, TOWNS } from './rules';
import { countOf, DAILY, lacks, lots, someone, type Side } from './sides';
import type { Way } from './trails';
import { between } from './ways';
import { flat, type World } from './world';

/** from: who asks. prize: what they give. Both by id. */
export type Ask = { from: number; prize: number | null } & Wanted;
type Wanted =
  | { kind: 'rid'; who: number }
  | { kind: 'bring'; thing: Look; id?: number }
  | { kind: 'take'; who: number; to: string }
  | { kind: 'mend'; what: 'way' | 'fire' | 'machine'; at: P2; id?: number };
export type How = 'done' | 'broken' | 'over'; // over: it sorted itself out

/** Something one side would rather nobody else took. Those who live there leave it alone as well. */
export const isKept = (w: World, id: number) => {
  for (const s of w.sides.values()) if (s.ask?.prize === id || s.gave === id) return true;
  return false;
};

export const askOf = (w: World, e: Entity) => {
  const s = e.agent && w.sides.get(e.agent.side);
  return s?.ask?.from === e.id ? { side: s, ask: s.ask } : null;
};

export const yours = (w: World, e: Entity | null | undefined) => !!e && (e === w.me || e.agent?.boss === w.me);

/** The way that has a piece missing, if it is any use to them. */
const brokenWay = (w: World, s: Side): Way | undefined =>
  w.land.web.ways.find(
    y =>
      y.gap &&
      !y.his &&
      w.land.web.ways.some(o => {
        const [near, far] = flat(w.land.web.spots[o.a], s.home) < 6 ? [o.a, o.b] : [o.b, o.a];
        return flat(w.land.web.spots[near], s.home) < 6 && (far === y.a || far === y.b);
      }),
  );

/** Whether something with an engine would go if somebody got in. */
export function works(w: World, id: number) {
  const e = w.entities.get(id),
    r = w.written.get(id);
  if (e) return !!e.van && e.van.fuel > 0.01 && !e.van.wheels?.some(o => o.off);
  return !!r && (r.fuel ?? 0) > 0.01 && !r.bare?.length;
}

// ---------- why ----------

/** Somebody else asks for that one already, or would give it away. */
const wanted = (w: World, id: number) =>
  isKept(w, id) || [...w.sides.values()].some(s => s.ask && 'id' in s.ask && s.ask.id === id);

interface Reason {
  value: number;
  ask: Wanted;
}
/** Each looks at a side and gives what comes of it, if anything does. */
const REASONS: ((w: World, s: Side) => Reason | null)[] = [
  // It lacks something it needs. What is heavy lies somewhere: that one there
  (w, s) => {
    const l = lots(w, s.home),
      short = lacks(s, l),
      heavy = short.map(k => (k === 'fuel' ? 'tank' : k)).find(k => ['beam', 'slab', 'tank'].includes(k)),
      it = heavy && findable(w, s.home, ASKS.reach, k => k === heavy).find(o => !wanted(w, o.id)),
      k = short.find(k => k === s.none) ?? short.find(k => k !== 'beam' && k !== 'slab');
    if (it) return { value: ASKS.want.heavy, ask: { kind: 'bring', thing: it.kind, id: it.id } };
    return k
      ? {
          value: (DAILY.includes(k) ? ASKS.want.bring : ASKS.want.scarce) + s.bad * 0.1,
          ask: { kind: 'bring', thing: k },
        }
      : null;
  },
  // It cannot stand somebody: whoever is left of them
  (w, s) => {
    const [who, k] = Object.entries(s.mood)
        .filter(([o]) => o !== 'you')
        .sort((a, b) => a[1] - b[1])[0] ?? ['', 0], // that they have to do themselves
      there = (id: number) => exists(w, id) && !knowsDeath(w, s, id);
    if (k > ASKS.grudge) return null;
    const one = worst(w, s, who, f => f.doer !== undefined && there(f.doer))?.doer ?? living(w, who).find(there);
    return one === undefined ? null : { value: -k, ask: { kind: 'rid', who: one } };
  },
  // The way its goods could go is broken
  (w, s) => {
    const y = brokenWay(w, s);
    return y && !passable(w, y)
      ? { value: ASKS.want.way, ask: { kind: 'mend', what: 'way', at: { ...y.gap! } } }
      : null;
  },
  // They sit in the cold
  (w, s) =>
    !s.lit && !countOf(lots(w, s.home), 'wood')
      ? { value: ASKS.want.fire, ask: { kind: 'mend', what: 'fire', at: { ...s.home } } }
      : null,
  // There is something not far off that would go, but for a wheel
  (w, s) => {
    const it = findable(w, s.home, ASKS.reach, (_, p) => !!p && bareHub(w, p) >= 0).find(
      o => !wanted(w, o.id) && !works(w, o.id) && ![...w.sides.values()].some(t => flat(t.home, o.p) < ASKS.prize + 5),
    );
    return it
      ? { value: ASKS.want.machine, ask: { kind: 'mend', what: 'machine', at: { x: it.p.x, z: it.p.z }, id: it.id } }
      : null;
  },
  // One of them would rather live somewhere else
  (w, s) => {
    const others = [...w.sides.values()].filter(
        o => o !== s && !greedy(w, o) && o.folk.length && o.folk.length < TOWNS.full && between(w, s, o),
      ),
      to = others[Math.floor(rnd(0, others.length))],
      who = s.folk.filter(id => atHome(w, s, id)).at(-1);
    if (!to || who === undefined || s.folk.length <= TOWNS.stay + 1) return null;
    return { value: ASKS.want.take, ask: { kind: 'take', who, to: to.id } };
  },
];

/** Those who are left of a lot, whoever is at the head of them first. */
const living = (w: World, side: string) =>
  w.sides.has(side)
    ? [w.sides.get(side)!.lord ?? [], w.sides.get(side)!.folk].flat()
    : (w.land.valley?.sites ?? []).flatMap(s => s.dens.filter(d => sideAt(s, d) === side).flatMap(d => dwelling(w, d)));

export const atHome = (w: World, s: Side, id: number) => {
  const a = someone(w, id),
    p = a && !a.trek && !('boss' in a && a.boss) && whereIs(w, id);
  return !!p && flat(p, s.home) < 40;
};

/** Once each quarter of a day: whoever has nothing to ask thinks of something. */
export function asking(w: World, s: Side) {
  if (s.ask) {
    if (!s.ask.prize || !exists(w, s.ask.prize)) s.ask.prize = offer(w, s, s.ask);
    const how = sorted(w, s, s.ask);
    if (how) end(w, s, how);
    return;
  }
  seeded(w.land.hash(s.tick, s.home.x, 920) * 2 ** 32, () => {
    const same = (a: Wanted) => [...w.sides.values()].filter(o => o.ask?.kind === a.kind).length * ASKS.same,
      [best] = REASONS.flatMap(f => f(w, s) ?? [])
        .map(r => ({ ...r, value: r.value - same(r.ask) + rnd(-ASKS.chance, ASKS.chance) }))
        .sort((a, b) => b.value - a.value);
    if (best) ask(w, s, best.ask);
  });
}

function ask(w: World, s: Side, what: Wanted) {
  const from = what.kind === 'take' ? what.who : s.folk.find(id => atHome(w, s, id));
  if (from === undefined) return;
  s.ask = { ...what, from, prize: null };
  s.ask.prize = offer(w, s, s.ask);
}

/** What was on their minds before you came. first: one of the nearest camp is stuck near where you start, and wants to get home. */
export function asksAtFirst(w: World) {
  const { valley } = w.land,
    all = [...w.sides.values()]
      .filter(s => s.id !== 'his')
      .sort((a, b) => Math.hypot(a.home.x, a.home.z) - Math.hypot(b.home.x, b.home.z));
  if (!valley) return;
  const dens = valley.sites.flatMap(s =>
      s.dens.filter(d => d.who === 'beast' || d.id.endsWith('/door')).map(d => ({ p: d.spot, side: sideAt(s, d) })),
    ),
    sore = all.slice(1).flatMap(s => dens.map(d => ({ s, d, far: flat(s.home, d.p) })));
  for (const { s, d } of sore.sort((a, b) => a.far - b.far)) {
    const those = all.filter(o => Object.keys(o.mood).length);
    if (those.length >= ASKS.sore || those.includes(s) || those.filter(o => d.side in o.mood).length > 1) continue;
    s.mood[d.side] = ASKS.begin;
  }
  const [first] = all,
    who = first?.folk.at(-1);
  if (who !== undefined && strand(w, first, who)) ask(w, first, { kind: 'take', who, to: first.id });
  for (const s of all.slice(1)) asking(w, s);
}

/** Out here on their own, where you will see them. Home is a long way off, and they would rather not go alone. */
function strand(w: World, s: Side, who: number) {
  const r = w.written.get(who),
    a = Math.atan2(s.home.x, s.home.z);
  for (let k = 0; r && k < 24; k++) {
    const b = a + (k % 2 ? 1 : -1) * k * 0.13,
      d = ASKS.start[0] + ((k * 3) % (ASKS.start[1] - ASKS.start[0])),
      p = { x: Math.sin(b) * d, z: Math.cos(b) * d };
    if (!w.land.firm(p) || !w.land.bare(p)) continue;
    unfile(w, r);
    delete r.plan;
    r.at = [p.x, 0, p.z];
    r.walker!.temper.shy = 0;
    Object.assign(r.agent!, { home: p, fears: null });
    r.agent!.want!.p = p;
    file(w, r);
    return true;
  }
  return false;
}

// Something heavy that somebody wants home. It was there before they wanted it, and nobody looks whether it can be brought.
import type { Entity, Goods, P2, P3 } from './parts';
import { trusts, warmTo } from './bonds';
import { aloft } from './carrying';
import { driver, at, flat, speed, type World } from './world';
import { regionOf } from './land';
import { KINDS } from './make';
import { lies, WANDERERS } from './residents';
import { RULES, TOWNS, VEHICLES } from './rules';
import { placedIn, sitesNear } from './sites';
import type { Rec } from './records';
import { countOf, lacks, lots, type Town } from './towns';

export interface Load extends P3 {
  id: number;
  kind: string;
  on?: number;
}

/** What there is for them to want, in order of how much they do. mass: what whoever goes for it weighs. */
export function loadFor(w: World, t: Town, mass: number): Load | null {
  const [least, most] = TOWNS.reach,
    { land } = w,
    here = lots(w, t.p, 5),
    short = lacks(t, lots(w, t.p)),
    all: (Load & { how: number })[] = [],
    add = (p: P2 & { y: number }, kind: string, heavy: number, id: number, how: number) => {
      const d = flat(p, t.p);
      if (d < least || d > most || heavy * TOWNS.hopeless <= mass * RULES.lift || w.gone.has(id)) return;
      all.push({
        x: p.x,
        y: p.y,
        z: p.z,
        on: p.on,
        kind,
        id,
        how: how - d / most + land.hash(Math.round(p.x), Math.round(p.z), 640),
      });
    };
  const others = [...w.towns.values()].some(o => o !== t && flat(o.p, t.p) < TOWNS.apart),
    r = regionOf(most) + 1,
    [i, k] = [regionOf(t.p.x), regionOf(t.p.z)];
  for (let a = i - r; a <= i + r; a++)
    for (let b = k - r; b <= k + r; b++)
      placedIn(land, a, b).forEach((p, n) => {
        if (!p || p.what === 'maker') return;
        const id = w.numbers(a, b, 31, WANDERERS + n);
        if (p.what === 'tank') t.feeds && add(p, 'tank', KINDS.tank.mass, id, short.includes('fuel') ? 3 : 1);
        else if (!w.near(t.p, 5).some(e => e.look === p.what))
          add(p, p.what, VEHICLES[p.what].mass * (p.what === 'bike' ? RULES.dragged : 1), id, 1.4);
      });
  // Of what lies about, only the best is looked up: its number depends on everything else in its region
  const some: { l: Load; how: number }[] = [];
  for (const s of sitesNear(land, t.p, most))
    for (const l of s.done ? s.loose : []) {
      const d = flat(l, t.p),
        kind = l.kind as Goods;
      if (d < least || d > most || (kind !== 'beam' && kind !== 'slab') || countOf(here, kind)) continue;
      if (KINDS[kind].mass * TOWNS.hopeless <= mass * RULES.lift || (kind === 'slab' && !others)) continue;
      some.push({
        l: { id: 0, kind, x: l.x, z: l.z, y: l.y ?? land.shape(l.x, l.z), on: l.y },
        how:
          (kind === 'beam' && short.includes('wood') ? 3 : 0.8) -
          d / most +
          land.hash(Math.round(l.x), Math.round(l.z), 640),
      });
    }
  const [one] = some.sort((a, b) => b.how - a.how);
  if (one) {
    const { l } = one,
      it = lies(w, regionOf(l.x), regionOf(l.z)).find(o => o.kind === l.kind && flat(o, l) < 0.01);
    if (it && !w.gone.has(it.id)) all.push({ ...l, id: it.id, how: one.how });
  }
  return all.sort((a, b) => b.how - a.how)[0] ?? null;
}

/** About one camp in three has somebody after something like that. */
export const yearning = (w: World, p: P2) => w.land.hash(Math.round(p.x), Math.round(p.z), 641) <= TOWNS.load;

/** Who it is, if there is something. They start out beside it. */
export function yearn(w: World, t: Town, folk: Rec[]): Rec | null {
  if (!yearning(w, t.p)) return null;
  const mass = (r: Rec) => 60 * (r.size ?? 1) ** 3,
    strong = [...folk].sort((a, b) => mass(b) - mass(a));
  let who = strong[0],
    l: Load | null = null;
  for (const r of strong) if (!l && r.agent && (l = loadFor(w, t, mass(r)))) who = r; // the strongest for whom it is still too much
  if (!l) return null;
  const a = w.land.hash(l.id, 2, 642) * 6.283,
    p = { x: l.x + Math.sin(a) * 2.6, z: l.z + Math.cos(a) * 2.6 };
  who.at = [p.x, l.on ?? 0, p.z];
  who.agent!.want = {
    ...who.agent!.want!,
    what: 'bring',
    p: { x: l.x, z: l.z, on: l.on },
    thing: l.id,
    kind: l.kind,
    about: 'tower',
    since: w.t,
    rest: 0,
  };
  return who;
}

/** Whoever has a hand in it, or drives it, or has it on a rope. */
export function helpers(w: World, t: Entity): Entity[] {
  const out = [...(t.grips ?? [])],
    by = driver(t);
  if (by) out.push(by);
  for (const e of w.with('rope')) {
    const ends = [e.rope.a?.id, e.rope.b?.id];
    if (!ends.includes(t.id)) continue;
    const o = w.entities.get(ends.find(id => id !== t.id) ?? -1);
    if (e.item?.in?.walker) out.push(e.item.in);
    if (o?.walker) out.push(o);
    const at = o && driver(o);
    if (at) out.push(at);
  }
  return [...new Set(out)];
}

/** Something of that kind has come to rest by their fire. */
export function delivered(w: World, home: P2, kind: string): Entity | null {
  const there = (e: Entity) =>
    !e.item?.in && speed(e) < 0.4 && !aloft(e) && (home.on === undefined || Math.abs(at(e).y - home.on) < 2.5);
  return (
    w
      .near(home, 5 + 4)
      .find(e => e.look === kind && there(e) && flat(at(e), home) < 5 + (e.van ? e.body!.half.z : 0)) ?? null
  );
}

/** It is there: they are glad of it, and of whoever helped. */
export function thanks(w: World, e: Entity) {
  const { by = [] } = e.agent!.want!;
  w.emit('pleased', { who: e });
  w.emit('brought', { who: e, by });
  for (const id of by) {
    const o = w.entities.get(id);
    if (o && o !== e && !trusts(e, o)) warmTo(w, e, o, 0.6);
  }
}

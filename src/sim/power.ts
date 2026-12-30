// Power. It goes from whatever gives it, through wires, to whatever they are tied to, and through water to everyone who stands in
// it. A battery always gives it, a switch while it is closed. What closes a switch depends on what it minds, see Sense.
import type { Entity, With } from './parts';
import { hurt, knock } from './harm';
import { rnd } from '../math';
import { FLUIDS } from './matter';
import { GEAR } from './rules';
import { loadOf, type World, at, flat, seat } from './world';

/** Whether there is a wire on it: then it is part of something, and does as that does. */
export const wired = (w: World, e: Entity) =>
  w.with('rope').some(({ rope: r }) => !!r.wire && (r.a?.id === e.id || r.b?.id === e.id));

/** What rests on something. */
export function resting(w: World, e: Entity) {
  const { pos, half } = e.body!,
    top = pos.y + half.y;
  return w.near(pos, Math.max(half.x, half.z) + 2.5).filter(o => {
    if (o === e || o.item?.in || o.rope?.b || o.gear?.rises) return false;
    const b = o.body!,
      foot = b.pos.y - b.half.y - (o.walker?.lift ?? 0),
      wide = o.walker ? 0.1 : Math.min(b.half.x, b.half.z);
    return (
      foot > top - 0.25 &&
      foot < top + 0.22 &&
      Math.abs(b.pos.x - pos.x) < half.x + wide &&
      Math.abs(b.pos.z - pos.z) < half.z + wide
    );
  });
}

/** Whether something closes it now. */
function closes(w: World, e: With<'source'>): boolean {
  const p = at(e),
    s = e.stuff!;
  switch (e.source.sense) {
    case 'weight':
      return (
        !e.item?.in && resting(w, e).reduce((n, o) => n + o.body!.mass + (o.walker ? loadOf(o) : 0), 0) > GEAR.heavy
      );
    case 'noise':
      return w.noises.some(n => n.t > w.t - 0.02 && n.r - flat(n.p, p) > GEAR.loud);
    case 'heat':
      return s.burning || s.heat > GEAR.hot;
    case 'wet':
      return s.wet > 0.25 || e.body!.sub > 0 || w.pools.at(p) > 0.2;
    case 'near':
      return w.anyNear(p, GEAR.near, o => !!o.walker && o.walker.state === 'up' && o !== e.item?.in);
    default:
      return false;
  }
}

/** Every step: which switches are closed, and what runs. */
export function power(w: World, dt: number) {
  for (const e of w.with('source')) {
    const s = e.source,
      was = s.live;
    if (!s.sense) s.live = s.charge > 0;
    else if (s.sense !== 'hand') {
      if (closes(w, e)) s.until = w.t + GEAR.stays;
      s.live = w.t < (s.until ?? -1);
    }
    if (s.sense && s.sense !== 'hand' && s.live !== was) {
      w.sound(at(e), 9, { id: e.id, of: ['metal'], mass: 4 });
      w.emit('switched', { who: null, item: e });
    }
  }
  // What is tied to what
  const wires = new Map<number, number[]>(),
    ends: Entity[] = []; // of wires that hang loose
  for (const e of w.with('rope')) {
    const { a, b, wire } = e.rope;
    if (!wire || a?.id == null) continue;
    const to = b ? b.id : (ends.push(e), e.id);
    if (to === null) continue;
    wires.set(a.id, [...(wires.get(a.id) ?? []), to]);
    wires.set(to, [...(wires.get(to) ?? []), a.id]);
  }
  const fed = new Set<number>();
  for (const e of w.with('source')) {
    if (!e.source.live) continue;
    const mine = new Set([e.id]);
    let runs = 0;
    for (const id of mine) {
      const o = w.entities.get(id);
      if (!o) continue;
      if (o.gear) runs++;
      if (o.source?.sense && !o.source.live) continue; // open: no further
      for (const n of wires.get(id) ?? []) mine.add(n);
    }
    for (const id of mine) fed.add(id);
    if (!e.source.sense) e.source.charge = Math.max(0, e.source.charge - runs * dt);
  }
  for (const e of w.with('gear')) {
    const g = e.gear;
    if (wires.has(e.id)) g.runs = fed.has(e.id);
    else if (e.stuff!.wet > 0.9 && e.body!.sub > 0.5) g.runs = false;
    else {
      if (!g.on) g.cell = Math.min(GEAR.cell, g.cell + dt / 3);
      else if (!g.kicks) g.cell -= dt; // see gear.ts for what a pad takes
      if (g.cell <= 0) g.on = false;
      g.runs = g.on;
    }
  }
  if (Math.floor(w.t * 4) !== Math.floor((w.t - dt) * 4)) leaking(w, fed, ends);
}

/** Bare ends, and what stands in the wet while power goes to it: whoever is in the same water gets it too. */
function leaking(w: World, fed: Set<number>, ends: Entity[]) {
  const from = [...fed].map(id => w.entities.get(id)).filter((e): e is Entity => !!e?.body && !seat(e));
  for (const e of from) {
    const p = at(e),
      bare = ends.includes(e),
      deep = e.body!.sub > 0.1;
    if (e.item?.in && !bare) continue;
    if (bare) for (const o of w.near(p, 0.9)) if (o.walker && e.item?.in !== o) shock(w, o, e);
    if (e.walker) shock(w, e, e);
    if (deep) {
      for (const o of w.near(p, GEAR.conducts)) if (o.walker && o.body!.sub > 0.05) shock(w, o, e);
      continue;
    }
    if (p.y - e.body!.half.y > w.land.y(p.x, p.z) + 0.4) continue;
    for (const c of w.pools.joined(p, 'water', GEAR.conducts))
      if (FLUIDS[c.wet.what].carries)
        for (const o of w.near(c.at, 0.35))
          if (o.walker?.grounded && Math.abs(o.body!.pos.y - c.at.y) < 1.4) shock(w, o, e);
  }
}

/** Off their feet. Machines take it worse. */
function shock(w: World, e: Entity, from: Entity) {
  const s = e.walker!;
  if (s.state !== 'up' || e.item?.in) return;
  w.emit('shocked', { who: e });
  w.noise(at(e), 9, null, { id: e.id, of: ['metal'], mass: 8 });
  knock(e, { x: rnd(-1, 1), z: rnd(-1, 1) }, 2.5);
  if (from.source) from.source.charge = Math.max(0, from.source.charge - GEAR.spends);
  hurt(w, e, GEAR.shock * (e.stuff?.machine ? 2.5 : 1), from.item?.last ?? null);
  if (e.mind && !e.dead) {
    e.mind.state = 'dizzy';
    e.mind.until = w.t + GEAR.stuns;
  }
}

// Who is cross with whom, and why. People and monsters both keep these.
import type { Entity } from './parts';
import { type World, at, flat } from './world';
import { warmTo } from './bonds';
import { ASKS } from './rules';
import { witness } from './senses';

/** People and monsters remember who did what to them. It wears off. */
export function grudge(w: World, e: Entity, by: Entity, k: number, why: string) {
  if (!e.walker || by === e || by.dead) return;
  const was = e.walker.mood.get(by.id) ?? 0;
  e.walker.mood.set(by.id, Math.min(1.5, was + k));
  if (was < 0.4 && was + k >= 0.4) w.emit('cross', { who: e, with: by, why });
}

/** Fell over it, or had it land on them. It was an accident, so the calm get up and the hasty go for whoever left it there. */
export const blame = (w: World, e: Entity, thing: Entity, why: string) => {
  const by = thing.item?.last;
  if (by && e.walker) grudge(w, e, by, 0.2 + e.walker.temper.haste * 0.4, `${why} the ${thing.name}`);
};

/** Who did what to whom. */
export function remember(w: World) {
  w.listeners.push((...[name, d]) => {
    if (name === 'hurt' && d.by && d.amount > 0.03) {
      const deserved = (d.by.agent?.even ?? 0) > w.t || (d.by.walker?.mood.get(d.who.id) ?? 0) > 0.4;
      warmTo(w, d.who, d.by, -d.amount * 2);
      grudge(w, d.who, d.by, deserved ? 0.3 * d.who.walker!.temper.haste : 0.7, 'hitting them');
    }
    if (name === 'died') {
      w.fallen.push({ id: d.who.id, t: w.t });
      // Whoever sees it knows, and so does everyone they live with
      for (const o of w.near(at(d.who), ASKS.heard)) {
        const s = o.agent && w.sides.get(o.agent.side);
        if (s && !s.knows.includes(d.who.id) && witness(w, o, d.who)) s.knows.push(d.who.id);
      }
    }
    if (name === 'stolen') grudge(w, d.from, d.by, 0.8, `taking the ${d.item.name}`);
    if (name === 'lit' && d.who.agent && d.who.stuff?.by) grudge(w, d.who, d.who.stuff.by, 0.8, 'the fire');
    if (name === 'acted' && d.id === 'putdown' && d.outcome === 'done') d.target.item!.owner = d.who;
    if (name === 'fell')
      for (const o of w.with('agent')) {
        const cross = (o.walker!.mood.get(d.who.id) ?? 0) > 0.3;
        if (cross && flat(at(o), at(d.who)) < 9) w.emit('pleased', { who: o }); // serves them right
      }
  });
}

// What there is to bring about. A goal is a state of the world and nothing more: how it comes about is of no interest here, nor
// whether it can. See scenes.ts for how they are drawn.
import type { Entity, P2, P3 } from './parts';
import { trusts } from './bonds';
import { at, flat, type World } from './world';

export type Verdict = 'on' | 'won' | 'lost';
export interface Goal {
  say: string; // what to do, in a few words
  verdict: Verdict; // the first that is not 'on' stays
  mark(w: World): P3 | null; // where to look
  zone?: P2 & { r: number }; // the ground it is about
  how?(w: World): string; // how far along it is
  check(w: World): Verdict;
}
const goal = (o: Omit<Goal, 'verdict'>): Goal => ({ verdict: 'on', ...o });

const up = (w: World, p: P2, over = 1.5): P3 => ({ x: p.x, y: (p.on ?? w.land.y(p.x, p.z)) + over, z: p.z });

/** Whether it is there, on the same floor. */
const there = (w: World, e: Entity, p: P2, r: number) => {
  const q = at(e),
    y = p.on ?? w.land.y(p.x, p.z);
  return !e.dead && flat(q, p) < r && q.y > y - 0.4 && q.y < y + 3;
};
/** Nobody has to reckon with them any more: broken, knocked out, or won over. */
const harmless = (w: World, e: Entity) => !!e.dead || e.walker!.out > 0 || trusts(e, w.me);
const secs = (s: number) => `${Math.max(0, Math.ceil(s))} s`;

export const getTo = (p: P2, what: string) =>
  goal({
    say: `Get to ${what}`,
    zone: { ...p, r: 1.8 },
    mark: w => up(w, p),
    check: w => (there(w, w.me, p, 1.8) && w.me.walker!.grounded && w.me.walker!.state === 'up' ? 'won' : 'on'),
  });

/** A thing or a person, however it gets there. */
export const bring = (e: Entity, p: P2, what: string, where: string) =>
  goal({
    say: `Get ${what} to ${where}`,
    zone: { ...p, r: 2.4 },
    mark: w => (e.dead ? null : flat(at(e), at(w.me)) < 4 || e.item?.in === w.me ? up(w, p) : at(e)),
    how: w =>
      `${Math.round(flat(at(e), p))} m to go`.replace(/^0 m.*/, () => (there(w, e, p, 2.4) ? 'there' : 'wrong floor')),
    check: w => (e.dead ? 'lost' : there(w, e, p, 2.4) && at(e).y < up(w, p).y + 0.6 ? 'won' : 'on'),
  });

export const defeat = (all: Entity[]) =>
  goal({
    say: all.length > 1 ? 'Put all of them out of action' : `Put ${all[0].name} out of action`,
    mark: w => {
      const left = all.filter(e => !harmless(w, e));
      return left.length ? at(left.reduce((a, b) => (flat(at(b), at(w.me)) < flat(at(a), at(w.me)) ? b : a))) : null;
    },
    how: w => `${all.filter(e => !harmless(w, e)).length} left`,
    check: w => (all.every(e => harmless(w, e)) ? 'won' : 'on'),
  });

/** Most of it down. */
export function wreck(ids: string[], p: P2, what: string) {
  const left = (w: World) => ids.filter(id => w.land.pieces(id).length).length / ids.length,
    most = 0.4;
  return goal({
    say: `Bring down ${what}`,
    mark: w => up(w, p, 3),
    how: w => `${Math.round((1 - Math.min(1, (left(w) - most) / (1 - most))) * 100)}% down`,
    check: w => (left(w) <= most ? 'won' : 'on'),
  });
}

/** Whoever it is has to be on their feet when the time is up. */
export const keepSafe = (e: Entity, time: number) =>
  goal({
    say: `Keep ${e.name} from harm`,
    mark: () => (e.dead ? null : at(e)),
    how: w => secs(time - w.t),
    check: w => (e.dead || e.walker!.out > 0 ? 'lost' : w.t > time ? 'won' : 'on'),
  });

export const getOut = (p: P2, r: number) =>
  goal({
    say: 'Get out',
    mark: () => null,
    how: w => `${Math.max(0, Math.round(r - flat(at(w.me), p)))} m to go`,
    check: w => (flat(at(w.me), p) > r && w.me.walker!.state === 'up' ? 'won' : 'on'),
  });

/** They are on their way there, and must not arrive. */
export const stop = (e: Entity, to: P2, time: number) =>
  goal({
    say: `Keep ${e.name} from getting there`,
    zone: { ...to, r: 3 },
    mark: w => (Math.floor(w.t / 3) % 3 ? at(e) : up(w, to)),
    how: w =>
      w.t < (e.agent!.errand?.after ?? 0)
        ? `off in ${secs(e.agent!.errand!.after - w.t)}`
        : `${secs(time - w.t)}, ${Math.round(flat(at(e), to))} m away`,
    check: w => (there(w, e, to, 3) ? 'lost' : w.t > time || e.dead ? 'won' : 'on'),
  });

/** Every step. */
export function judge(w: World) {
  for (const g of w.goals) {
    if (g.verdict !== 'on') continue;
    g.verdict = g.check(w);
    if (g.verdict !== 'on') w.emit('judged', { goal: g });
  }
}

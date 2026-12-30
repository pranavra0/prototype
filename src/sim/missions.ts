// What people want of you: one thing each, picked from what is near them, and something real for it, or they come along. Nobody
// keeps track of how far along it is: whether it has happened is a question about the world, asked again and again.
import { rnd } from '../math';
import { join, robs, trusts, warmTo } from './bonds';
import { decksNear, under } from './decks';
import { pick } from './make';
import type { Entity, Mission, P2 } from './parts';
import { ASKS, RULES } from './rules';
import { witness } from './senses';
import { at, driver, flat, footing, speed, type World } from './world';

type Asker = Entity & { mission: Mission };

interface Kind {
  /** Something they could want of that kind. */
  find(w: World, me: Entity): Pick<Mission, 'look' | 'id' | 'at'> | null;
  done(w: World, me: Asker): boolean;
  /** It has sorted itself out, or never will. */
  over?(w: World, me: Asker): boolean;
}

const homeOf = (me: Entity) => me.agent!.home,
  about = (e: Entity) => ({ look: e.look, id: e.id, at: { x: at(e).x, z: at(e).z } }),
  within = (e: Entity | undefined, p: P2, r: number) => !!e && flat(at(e), p) < r,
  yours = (w: World, e: Entity | null | undefined) => !!e && (e === w.me || e.agent?.boss === w.me),
  fireAt = (w: World, p: P2) => w.camps.find(c => flat(c.p, p) < 9),
  lies = (e: Entity) => !!e.item && !e.walker && !e.item.in && !e.grips?.length && !e.rope?.a && !e.stuff?.burning,
  bare = (e: Entity | undefined) => !!e?.van?.wheels?.some(o => o.off),
  size = (e: Entity) => Math.max(e.body!.half.x, e.body!.half.z);

const KINDS: Record<Mission['kind'], Kind> = {
  /** One of those over there, or another like it. */
  bring: {
    find: (w, me) => {
      const near = w.near(homeOf(me), ASKS.reach).filter(e => lies(e) && !promised(w, e)),
        has = new Set(near.filter(e => within(e, homeOf(me), ASKS.fetch)).map(e => e.look)),
        it = pick(near.filter(e => !has.has(e.look)));
      return it ? about(it) : null;
    },
    done: (w, me) =>
      w
        .near(homeOf(me), ASKS.fire + 3)
        .some(
          e =>
            e.look === me.mission.look &&
            lies(e) &&
            speed(e) < 0.4 &&
            yours(w, e.item!.last) &&
            within(e, homeOf(me), ASKS.fire + size(e)),
        ),
  },
  /** To somewhere big they can see from here. */
  take: {
    find: (w, me) => {
      const s = pick(w.land.sites(at(me), ASKS.trip[1]).filter(s => flat(s, at(me)) > ASKS.trip[0] + s.long / 2)),
        p = s && (pick(s.spots.filter(p => !p.up && p.reach)) ?? s);
      return p ? { look: 'tower', id: null, at: { x: p.x, z: p.z } } : null;
    },
    done: (_w, me) => within(me, me.mission.at, ASKS.there),
  },
  /** Somebody who lives too near and goes for others. Dead or carried off, it is all the same. */
  rid: {
    find: (w, me) => {
      const foe = pick(w.near(homeOf(me), ASKS.reach).filter(o => o.agent && !o.agent.boss && prowls(o)));
      return foe ? about(foe) : null;
    },
    done: (w, me) => {
      const p = whereIs(w, me.mission.id!);
      return !p || flat(p, homeOf(me)) > ASKS.gone;
    },
  },
  /** Something to drive that is missing a wheel. */
  wheel: {
    find: (w, me) => {
      const v = pick(w.near(homeOf(me), ASKS.reach).filter(e => bare(e) && !driver(e)));
      return v ? about(v) : null;
    },
    done: (w, me) => w.entities.has(me.mission.id!) && !bare(w.entities.get(me.mission.id!)),
    over: (w, me) => !whereIs(w, me.mission.id!),
  },
  /** They are cold, and there is no fire where they live. */
  fire: {
    find: (w, me) => {
      const { fears, home } = me.agent!,
        cold = w.clock > RULES.dusk && w.clock < RULES.dawn && me.walker!.chill > 0;
      return cold && fears !== 'fire' && !fireAt(w, home)
        ? { look: 'fire', id: null, at: { x: home.x, z: home.z } }
        : null;
    },
    done: (w, me) => yours(w, fireAt(w, homeOf(me))?.by),
    over: (w, me) => !!fireAt(w, homeOf(me)) || w.clock < RULES.dusk,
  },
  /** A bridge with a piece missing. */
  gap: {
    find: (w, me) => {
      const ends = w.land.valley?.plank,
        p = ends && { x: (ends[0].x + ends[1].x) / 2, z: (ends[0].z + ends[1].z) / 2 };
      return p && flat(p, homeOf(me)) < ASKS.reach + 20 && !crossed(w, p) ? { look: 'way', id: null, at: p } : null;
    },
    done: (w, me) => crossed(w, me.mission.at),
  },
};

/** Something lies there now that will carry somebody over the water. */
const crossed = (w: World, p: P2) =>
  under(w.land, decksNear(w, p, 3), p.x, p.z, Infinity).y > w.land.level(p.x, p.z) + 0.5;

/** One of those who go for others. */
const prowls = (o: Entity) => !!o.mind || robs(o);

function whereIs(w: World, id: number): P2 | null {
  const e = w.entities.get(id),
    r = w.written.get(id);
  return e ? at(e) : r ? { x: r.at[0], z: r.at[2] } : null;
}

/** What somebody would give for something. The others leave it alone. */
export const promised = (w: World, e: Entity) => w.with('mission').some(o => o.mission.prize === e.id);

/** You have done something to them, so there is nothing they want from you. */
const sulks = (w: World, e: Entity) => (e.walker!.mood.get(w.me.id) ?? 0) > 0.4;

/** Whether they would show you what it is, now. Someone on the way with you still does. */
export const pleads = (w: World, e: Entity): e is Asker =>
  !!e.mission && (!e.agent!.boss || e.mission.kind === 'take') && e.walker!.state === 'up' && !sulks(w, e);

/** Where it is, for them to look at. */
export const targetOf = (w: World, { id, at }: Mission) => (id === null ? at : (whereIs(w, id) ?? at));

/** Something out of the ordinary that stands or lies where they live. Null: they would come along themselves. */
function offer(w: World, me: Entity, but: number | null): number | null {
  const all = w
      .near(homeOf(me), ASKS.prize)
      .filter(e => e.id !== but && e !== w.van && (lies(e) || (e.van && !driver(e))) && !promised(w, e)),
    toys = all.filter(e => e.gear || e.sail || e.tyre || e.store || e.van),
    [list] = [toys, rnd(0, 1) < ASKS.joins ? [] : all].filter(l => l.length);
  return list ? pick(list).id : null;
}

/** They live here, have nothing to do with you yet, and nobody near them wants something already. */
const mayAsk = (w: World, e: Entity) =>
  !e.mission &&
  !e.agent!.boss &&
  e.agent!.side !== '' &&
  !prowls(e) &&
  e.walker!.state === 'up' &&
  !trusts(e, w.me) &&
  !sulks(w, e) &&
  !w.with('mission').some(o => flat(at(o), at(e)) < ASKS.apart);

/** Something comes to mind: what is near before what is far off. */
function wish(w: World, me: Entity) {
  const all = (Object.keys(KINDS) as Mission['kind'][]).flatMap(kind => {
    const it = KINDS[kind].find(w, me);
    return it ? [{ kind, ...it }] : [];
  });
  const one = pick(all.filter(m => m.kind !== 'take')) ?? all[0];
  if (one) ask(w, me, { ...one, prize: one.kind === 'take' ? null : offer(w, me, one.id) });
}

export function ask(w: World, me: Entity, mission: Mission) {
  me.mission = mission;
  w.changed();
}

/** Whoever is making off with it: they have it in hand, or drive it. */
const taker = (e: Entity) => (e.item?.in?.walker ? e.item.in : (driver(e.item?.in ?? e) ?? e.grips?.[0] ?? null));

/** You help yourself to what they would have given you, and they see it. */
function robbed(w: World, me: Asker) {
  const e = me.mission.prize === null ? null : w.entities.get(me.mission.prize),
    by = e && taker(e);
  if (!e || !by || !yours(w, by) || !witness(w, me, by)) return false;
  w.emit('stolen', { item: e, by: w.me, from: me });
  return true;
}

/** It has happened. */
function reward(w: World, me: Asker) {
  const { kind, prize } = me.mission,
    e = prize === null ? undefined : w.entities.get(prize);
  drop(w, me);
  if (kind === 'take') Object.assign(me.agent!, { home: footing(w, me), side: '' });
  warmTo(w, me, w.me, RULES.trust);
  w.emit('pleased', { who: me });
  if (e) {
    if (e.item) e.item.owner = w.me;
  } else if (trusts(me, w.me) && flat(at(me), at(w.me)) < RULES.heard) join(w, me, w.me);
}

function drop(w: World, me: Entity) {
  delete me.mission;
  w.changed();
}

/** Twice a second. */
export function missions(w: World) {
  for (const me of w.with('mission')) {
    const { done, over } = KINDS[me.mission.kind];
    if (done(w, me)) reward(w, me);
    else if (robbed(w, me) || over?.(w, me)) drop(w, me);
  }
  if (rnd(0, 1) > ASKS.often) return;
  const me = pick(w.with('agent').filter(e => mayAsk(w, e)));
  if (me) wish(w, me);
}

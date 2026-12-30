// What people do when told to, one kind of work each. True once there is nothing left to do.
import { COOKED } from './matter';
import { CARRY, RULES } from './rules';
import type { P2, Entity, Job, Order } from './parts';
import { type World, at, flat, local, cargo, speed } from './world';
import { lampAt } from './gear';
import { inHands, canLift } from './hands';
import { type Me, type Step, taken, first, nearest, openFloor } from './planning';
import { crew } from './bonds';
import { campFor, patience } from './orders';
import { whither } from './chains';
import { on, suppers } from './jobs';
import { aloft, borne, inPlace, places, poseOf } from './carrying';
import { beside, goThere, type Mull, wish, floorOf, pile, use } from './wishes';

/** They do not know how, and it shows. */
export function baffled(w: World, me: Me) {
  me.agent.lost = w.t + RULES.puzzled;
  w.emit('baffled', { who: me });
}

/** Bring it to the fire, or to whoever asked. */
export function fetch(m: Mull, o: Order, t: Entity, value: number, run: boolean): boolean {
  const { w, me, here, held } = m,
    to = campFor(w, me);
  if (held === t && whither(o)) return true; // that is this step done
  if (held === t) {
    o.had = true;
    const spot = flat(here, to) < 4.5 ? openFloor(w, me, to, pile(t)) : beside(to, here, pile(t));
    wish(m, 'order', value, first(w, me, 'putdown', t, spot), 'bring it back', use(w, me, t), run);
    return false;
  }
  if ((o.had && flat(at(t), to) < 4.5) || (t.item!.in?.walker && t.item!.in !== me)) return true;
  if (canLift(me, t)) wish(m, 'order', value, first(w, me, 'pickup', t), `fetch the ${t.name}`, use(w, me, t), run);
  return false;
}

/** Put wood on it, for as long as there is any about. */
export function feed(m: Mull, o: Order, fire: Entity, value: number): boolean {
  const { w, me, here, held } = m,
    pile = m.fires.filter(f => f.stuff!.kindling && f.item && !f.item.in && flat(at(f), at(fire)) < 3),
    edge = at(pile.sort((a, b) => flat(at(a), here) - flat(at(b), here))[0] ?? fire); // no need to reach over the rest of it
  if (o.job?.what === 'feed' && o.had && !held) return true; // one will do for now
  const log = held?.stuff?.kindling
    ? held
    : nearest(
        w,
        me,
        'pickup',
        e =>
          !!e.stuff?.kindling &&
          !!e.item &&
          !e.item.in &&
          !e.stuff.burning &&
          canLift(me, e) &&
          flat(at(e), at(fire)) > 1.4 &&
          !pile.some(f => flat(at(e), at(f)) < 1.4),
      );
  if (!log) return true;
  o.had = held === log;
  wish(m, 'order', value, first(w, me, 'putdown', log, beside(edge, here, 0.7)), 'feed the fire', 'fire');
  return false;
}

/** Food goes near the fire, and away from it when it is done. Then whoever needs it most gets it. */
export function cook(m: Mull, o: Order, value: number): boolean {
  const { w, me, here, held } = m,
    fire = o.target!,
    p = at(fire);
  if (fire.dead || !fire.stuff!.burning) return true;
  const say = (e: Entity, to: Step | null, what: string) => wish(m, 'order', value, to, what, e);
  if (held?.stuff?.edible) {
    if (held.stuff.done <= COOKED) {
      say(held, first(w, me, 'putdown', held, beside(p, here, RULES.grill)), 'cook something');
      return false;
    }
    const poor = (e: Entity) => e.walker!.strength / e.walker!.whole,
      [who] = [me.agent.boss!, ...crew(w, me.agent.boss!)]
        .filter(e => poor(e) < 0.75 && flat(at(e), here) < 14 && e.walker!.state === 'up')
        .sort((a, b) => poor(a) - poor(b));
    if (who === me) say(held, first(w, me, 'eat', held), 'eat something');
    else if (who?.agent) say(held, first(w, me, 'give', who), `give it to ${who.name}`);
    else {
      const to = beside(p, who ? at(who) : here, 3); // you help yourself
      say(held, first(w, me, 'putdown', held, openFloor(w, me, to, 0.4)), 'supper is ready');
    }
    return false;
  }
  if (held) return true;
  const all = suppers(w, p),
    on = all.filter(e => e.stuff!.heat > 0.3 && flat(at(e), p) < 2.4),
    ready = on.find(e => e.stuff!.done > COOKED);
  if (ready) say(ready, first(w, me, 'pickup', ready), 'it is done');
  else if (on.length) goThere(m, 'order', value, beside(p, here, 2.3), 'cook something', on[0], false, on[0]);
  else {
    const raw = nearest(w, me, 'pickup', e => all.includes(e) && e.stuff!.done <= COOKED && theirsNot(me, e));
    if (!raw) return true;
    say(raw, first(w, me, 'pickup', raw), 'cook something');
  }
  return false;
}

/** Not somebody else's own. */
const theirsNot = (me: Me, e: Entity): boolean =>
  !e.item!.owner || e.item!.owner === me || e.item!.owner === me.agent.boss || !!e.item!.owner.dead;

/** The same as whoever they follow is gathering: to the fire, or into what that one loads. With neither, along with them. */
export function gather(m: Mull, job: Job, value: number): boolean {
  const { w, me, here, held } = m,
    boss = me.agent.boss!,
    { kind, into } = job,
    camp = into ? undefined : w.camps.find(c => flat(c.p, campFor(w, me)) < 0.1),
    mine = held?.item?.kind === kind ? held : null;
  if (mine) {
    if (into && !into.dead && cargo(into).includes(null)) {
      wish(m, 'gather', value, first(w, me, 'load', into), `load the ${into.name}`, into);
      return false;
    }
    if (!camp && inHands(boss)?.item?.kind === kind) {
      const to = at(boss);
      goThere(m, 'gather', value, flat(to, here) > 3.5 ? beside(to, here, 2) : here, 'carry it along', mine);
      return false;
    }
    const to = camp?.p ?? at(boss),
      spot = flat(here, to) < 4.5 ? openFloor(w, me, to, pile(mine)) : beside(to, here, pile(mine));
    wish(m, 'gather', value, first(w, me, 'putdown', mine, spot), 'bring it back', camp ? use(w, me, mine) : mine);
    if (flat(here, to) < 4.5) job.put!.add(mine.id);
    return false;
  }
  const next = nearest(
    w,
    me,
    'pickup',
    e =>
      !!e.item &&
      e.item.kind === kind &&
      !e.walker &&
      !e.item.in &&
      !e.rope?.a &&
      !e.stuff!.burning &&
      !job.put!.has(e.id) &&
      canLift(me, e) &&
      !taken(w, e, me) &&
      flat(at(e), job.point) < RULES.astray &&
      !(camp && flat(at(e), camp.p) < 4.5),
  );
  if (!next) return true;
  wish(
    m,
    'gather',
    value,
    first(w, me, 'pickup', next),
    `fetch the ${next.name}`,
    into ?? (camp ? use(w, me, next) : next),
  );
  return false;
}

/** Out of the back, one thing each, and onto the ground where you pointed. Those who ride stay where they are. */
export function unload(m: Mull, job: Job, value: number): boolean {
  const { w, me, held } = m,
    [{ target: v }, { point }] = job.steps!,
    slots = (job.slots ??= new Map()),
    place = (n: number): P2 => {
      const r = 0.85 * Math.sqrt(n), // round and round, further and further out
        a = n * 2.4;
      return { x: point.x + Math.sin(a) * r, z: point.z + Math.cos(a) * r, on: floorOf(point) };
    };
  if (held?.item && !held.walker && held !== me.walker.towing) {
    let n = slots.get(held.id);
    if (n === undefined) {
      n = 0;
      while ([...slots.values()].includes(n)) n++;
      slots.set(held.id, n);
    }
    wish(m, 'order', value, first(w, me, 'putdown', held, place(n)), 'unload it', held);
    return false;
  }
  if (!v || v.dead || held) return true;
  const next = cargo(v).filter((e): e is Entity => !!e && canLift(me, e) && !taken(w, e, me))[0];
  if (!next) return true;
  wish(m, 'order', value, first(w, me, 'pickup', next), `unload the ${v.name}`, next);
  return false;
}

/** Too heavy to pick up: take hold, and pull it along. Whoever else is sent helps, and so do you if you have hold of it too. */
export function haul(m: Mull, o: Order, t: Entity, value: number): boolean {
  const { w, me, here, held } = m,
    boss = me.agent.boss!,
    job = o.job?.why === 'sent' ? o.job : null,
    size = Math.max(t.body!.half.x, t.body!.half.z),
    camp = w.camps.find(c => flat(c.p, campFor(w, me)) < 0.1);
  const to = whither(o);
  if (job?.over === t) return true;
  if (job && to?.lay && inPlace(t, to.lay) && speed(t) < 0.3 && !aloft(t)) {
    job.over = t;
    return true;
  }
  if (held === t && aloft(t)) {
    // Off the ground. To where it was said to go, or a fire, or else along with whoever asked
    const point = to?.point ?? camp?.p ?? { x: at(boss).x, z: at(boss).z },
      led = t.grips!.includes(boss);
    const left = flat(at(t), point);
    if (led || !to || !o.goal || flat(o.goal, point) > 1 || left < (o.far ?? 1e9) - 0.4) {
      o.goal = point;
      o.far = left;
      o.since = w.t;
    } else if (w.t - o.since > 30) {
      baffled(w, me); // no way to get it there
      return true;
    }
    m.wishes.push({
      key: 'order',
      id: null,
      target: t,
      point,
      score: value + 1, // the others count on them
      say: to ? 'put it there' : `carry the ${t.name}`,
      about: t,
      carry: t,
    });
    return false;
  }
  const rest = job ? on(w, boss, job).filter(e => e.walker!.towing !== t) : [];
  if (held === t && t.item && !t.grips!.includes(boss) && rest.length && w.t - o.since < 15) {
    goThere(m, 'order', value, { x: here.x, z: here.z }, 'wait for the others', t);
    return false;
  }
  if (held === t && t.grips!.includes(boss)) {
    const { vel } = boss.body!;
    o.since = w.t;
    goThere(m, 'order', value, { x: here.x + vel.x * 1.5, z: here.z + vel.z * 1.5 }, `carry the ${t.name}`, t);
    return false;
  }
  const home = campFor(w, me),
    d = flat(at(t), home);
  if (d < 3.5 + size && !to && (!t.item || camp) && !t.grips?.includes(boss)) {
    if (held === t) wish(m, 'order', value, first(w, me, 'release', t), 'here will do');
    return held !== t;
  }
  if (held !== t && aloft(t) && borne(t) > CARRY.enough) {
    // They manage. More would only be in the way, until one of them drops out
    goThere(m, 'order', value, beside(at(t), here, size + 2), `go along with the ${t.name}`, t);
    return false;
  }
  if (held !== t) {
    wish(
      m,
      'order',
      value,
      first(w, me, 'grab', t, t.cart ? null : ((t.item && holdAt(w, me, t, rest)) ?? handle(me, t, home))),
      `take hold of the ${t.name}`,
      t,
    );
    o.since = w.t;
    o.far = d;
    return false;
  }
  if (d < (o.far ?? d) - 0.4) {
    o.far = d;
    o.since = w.t;
  } else if (w.t - o.since > 15) {
    baffled(w, me); // it will not budge
    return true;
  }
  wish(
    m,
    'order',
    value,
    { id: 'release', target: t, point: beside(home, here, 1.6), cost: 0 },
    `bring the ${t.name}`,
    t,
  );
  return false;
}

/** Where to take hold of what is to be carried, so that everyone who is coming has room. */
const holdAt = (w: World, me: Me, t: Entity, coming: Entity[]) =>
  places(w, t, poseOf(t), [...new Set([...(t.grips ?? []), ...coming, me])]).get(me.id) ?? null;

/** Where to take hold: the ends of something long, or the side it has to go. Not where someone else is. */
function handle(me: Me, t: Entity, to: P2): P2 {
  const b = t.body!,
    long = b.half.x > b.half.z * 3,
    out = 0.45 + me.body.half.x;
  const spots = long
    ? [-1, 1].flatMap(x => [-1, 1].map(z => local(t, x * b.half.x * 0.85, 0, z * (b.half.z + out))))
    : [-0.7, 0, 0.7].flatMap(k => [
        local(t, k * b.half.x, 0, b.half.z + out),
        local(t, k * b.half.x, 0, -b.half.z - out),
        local(t, b.half.x + out, 0, k * b.half.z),
        local(t, -b.half.x - out, 0, k * b.half.z),
      ]);
  const cost = (p: P2) =>
    flat(p, me.body.pos) * 0.3 +
    (long ? 0 : flat(p, to)) +
    (t.grips ?? []).reduce((n, g) => n + Math.max(0, 2.2 - flat(g.body!.pos, p)) * 3, 0);
  return spots.sort((a, c) => cost(a) - cost(c))[0];
}

/** Knock it until it comes down, then bring the wood, piece by piece. */
export function knockDown(m: Mull, o: Order, tree: string, value: number): boolean {
  const { w, me, here, held } = m;
  if (w.land.boxesNear(o.point, 1).some(b => b.tree === tree)) {
    if (held) wish(m, 'order', value, first(w, me, 'putdown', held, openFloor(w, me)), 'free their hands', 'tree');
    else
      m.wishes.push({
        key: 'order',
        id: 'shove',
        target: null,
        point: o.point,
        score: value,
        say: 'knock it down',
        run: true,
        about: 'tree',
      });
    o.since = w.t;
    return false;
  }
  const log = held?.stuff?.kindling
    ? held
    : m.all
        .filter(e => e.stuff?.kindling && e.item && !e.item.in && !e.stuff.burning && canLift(me, e))
        .filter(e => flat(at(e), o.point) < 9 && flat(at(e), campFor(w, me)) > 4.5 && !taken(w, e, me))
        .sort((a, b) => flat(at(a), here) - flat(at(b), here))[0];
  if (log) {
    o.had = false;
    fetch(m, o, log, value, false);
    return false;
  }
  if (w.t - o.since > 7 && !w.with('trunk').some(e => flat(at(e), o.point) < 6)) return true;
  goThere(m, 'order', value, beside(o.point, here, 4), 'mind the tree', 'tree');
  return false;
}

/** By the fire, with their back to it. */
export function watch(m: Mull, o: Order, value: number): boolean {
  goThere(m, 'watch', value, o.point, 'watch the dark');
  return false;
}

/** Stand there. For as long as they can bear it. */
export function stay(m: Mull, o: Order, value: number): boolean {
  const { w, me } = m,
    bored = (w.t - o.since) / patience(me);
  if (bored > 1) return true;
  const lit = !w.night || lampAt(w, o.point, 12) || w.camps.some(c => flat(c.p, o.point) < 9),
    uneasy = me.agent.fears === 'dark' && !lit ? 1 : 0;
  goThere(m, 'stay', value - bored * 0.6 - uneasy, o.point, uneasy ? 'stay, in the dark' : 'stay there');
  return false;
}

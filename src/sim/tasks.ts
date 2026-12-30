// What people do when told to, one kind of work each. True once there is nothing left to do.
import { CARRY, RULES } from './rules';
import type { P2, Entity, Order } from './parts';
import { type World, at, flat, local, speed } from './world';
import { canLift } from './hands';
import { type Me, first, openFloor } from './planning';
import { fromBoss, patience } from './orders';
import { more, reach, whither } from './chains';
import { on } from './jobs';
import { aloft, borne, inPlace, places, poseOf } from './carrying';
import { beside, goThere, type Mull, wish } from './wishes';

/** They do not know how, and it shows. */
export function baffled(w: World, me: Me) {
  me.agent.lost = w.t + RULES.puzzled;
  w.emit('baffled', { who: me });
}

/** Bring it to whoever asked. */
export function fetch(m: Mull, o: Order, t: Entity, value: number, run: boolean): boolean {
  const { w, me, here, held } = m,
    to = fromBoss(me);
  if (held === t && whither(o)) return true; // that is this step done
  if (held === t) {
    o.had = true;
    const spot = flat(here, to) < 4.5 ? openFloor(w, me, to, RULES.pile) : beside(to, here, RULES.pile);
    wish(m, 'order', value, first(w, me, 'putdown', t, spot), 'bring it back', t, run);
    return false;
  }
  if ((o.had && flat(at(t), to) < 4.5) || (t.item!.in?.walker && t.item!.in !== me)) return true;
  if (canLift(me, t)) wish(m, 'order', value, first(w, me, 'pickup', t), `fetch the ${t.name}`, t, run);
  return false;
}

/** Too heavy to pick up: take hold, and pull it along. Whoever else is sent helps, and so do you if you have hold of it too. */
export function haul(m: Mull, o: Order, t: Entity, value: number): boolean {
  const { w, me, here, held } = m,
    boss = me.agent.boss!,
    job = o.job?.why === 'sent' ? o.job : null,
    size = Math.max(t.body!.half.x, t.body!.half.z);
  const to = whither(o);
  if (job?.over === t) return true;
  if (job && to?.lay && inPlace(t, to.lay) && speed(t) < 0.3 && !aloft(t)) {
    job.over = t;
    return true;
  }
  if (held === t && aloft(t)) {
    // Off the ground. To where it was said to go, or else along with whoever asked
    const point = to?.point ?? { x: at(boss).x, z: at(boss).z },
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
  if (held === t && t.grips!.includes(boss)) {
    const { vel } = boss.body!;
    o.since = w.t;
    goThere(m, 'order', value, { x: here.x + vel.x * 1.5, z: here.z + vel.z * 1.5 }, `carry the ${t.name}`, t);
    return false;
  }
  // Over a gap it has to be carried. Till then, as far as the edge
  const goal = to ? (to.lay?.over ? to.lay.from : to.point) : fromBoss(me),
    d = flat(at(t), goal);
  if (
    to
      ? !to.lay?.over && d < (to.into ? reach(to.into, t) : CARRY.there)
      : d < 3.5 + size && !t.item && !t.grips?.includes(boss)
  ) {
    if (held === t) wish(m, 'order', value, first(w, me, 'release', t), 'here will do');
    else if (to && job) job.over = t;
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
      first(w, me, 'grab', t, t.cart ? null : ((t.item && holdAt(w, me, t, rest)) ?? handle(me, t, goal))),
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
  } else if (w.t - o.since > CARRY.tries) {
    baffled(w, me); // it will not budge
    if (job) w.emit('failed', { by: boss, step: job.steps![o.at ?? 0], why: 'too heavy' });
    return true;
  }
  wish(
    m,
    'order',
    value,
    { id: 'release', target: t, point: to ? beside(goal, at(t), -size - 1) : beside(goal, here, 1.6), cost: 0 }, // it comes along behind them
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

/** Knock it until it comes down. */
export function knockDown(m: Mull, o: Order, piece: string, value: number): boolean {
  const { w, me, held } = m,
    [b] = w.land.pieces(piece),
    fire = b && w.with('piece').find(e => e.piece[0].id === piece);
  if (!b) return true;
  if (fire) wish(m, 'order', value, first(w, me, 'douse', fire), 'put it out', 'fire', true);
  else if (held) wish(m, 'order', value, first(w, me, 'putdown', held, openFloor(w, me)), 'free their hands', 'piece');
  else {
    m.wishes.push({
      key: 'order',
      id: 'shove',
      target: null,
      point: o.point,
      score: value,
      say: 'knock it down',
      run: true,
      about: 'piece',
    });
    if (w.t - o.since > 20 && !w.worn.has(piece)) {
      baffled(w, me); // it does not notice
      return true;
    }
  }
  return false;
}

/** Stand there, for as long as they can bear it. If there is a mess, see to that. */
export function stay(m: Mull, o: Order, value: number): boolean {
  const { w, me } = m,
    bored = (w.t - o.since) / patience(me),
    mess = w.pools.near(o.point, 1.6).find(c => c.wet.amount > 0.05 && !c.stuff?.burning);
  if (bored > 1 || (more(o) && flat(m.here, o.point) < 1.5 && !mess)) return true;
  if (mess && !m.held && !o.target) wish(m, 'order', value, first(w, me, 'mop', mess), 'wipe that up', 'wet');
  else goThere(m, 'stay', value - bored * 0.6, o.point, 'stay there');
  return false;
}

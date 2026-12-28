// Everything a person could want right now, each with a score. The best one wins.
import { BURNT } from './matter';
import { RULES } from './rules';
import { Vector3 } from 'three';
import { rnd, clamp } from '../math';
import type { P2, Mind, Temper, What, Wish, Entity } from './parts';
import { type World, at, flat, local, tilt, seat, driver, riders, cargo, speed } from './world';
import { burning, fireNear } from './fire';
import { inHands } from './hands';
import { type Me, type Step, place, known, taken, shunned, first, nearest, openFloor, berth } from './planning';
import { inZone } from './systems';
import { SOAKED } from './life';
import { wade } from './steering';
import { against, likes } from './bonds';
import { canLift } from './hands';
import { campFor, patience } from './orders';
import { bold, campOf, claim, close, stands } from './jobs';
import type { Job, Order } from './parts';

/** What someone has in mind while they weigh things up. */
interface Mull {
  w: World;
  me: Me;
  here: Vector3;
  temper: Temper;
  held: Entity | null; // what is in their hands, or the cart they pull
  all: Entity[]; // everything they know of
  fires: Entity[];
  wishes: Wish[];
}

/** Wanting something that takes a first step. Worth less the longer it takes, and nothing if someone else is on it. */
function wish(
  m: Mull,
  key: string,
  value: number,
  step: Step | null,
  say: string,
  run = false,
  about: What | null = null,
) {
  if (!step || shunned(m.w, m.me, step.id, step.target)) return;
  const own =
    step.id === 'release' ||
    step.id === 'grab' ||
    step.id === 'untie' ||
    step.id === 'putdown' ||
    step.target === m.held;
  if (!own && taken(m.w, step.target, m.me)) return;
  m.wishes.push({
    key,
    id: step.id,
    target: step.target,
    point: step.point,
    say,
    run,
    about,
    score: value / (1 + step.cost / 14),
  });
}

function goThere(
  m: Mull,
  key: string,
  score: number,
  point: P2,
  say: string,
  run = false,
  target: Entity | null = null,
  about: What | null = null,
) {
  m.wishes.push({ key, id: null, target, point, say, run, about, score });
}

function hitOut(m: Mull, key: string, score: number, target: Entity, say: string) {
  m.wishes.push({ key, id: 'shove', target, point: null, score, say, run: true, about: target });
}

/** The point r metres from p, on the side of someone standing at `from`. */
function beside(p: P2, from: P2, r: number): P2 {
  const d = flat(p, from) || 1;
  return { x: p.x + ((from.x - p.x) / d) * r, z: p.z + ((from.z - p.z) / d) * r };
}

function awayFrom(p: P2, from: P2, far: number): P2 {
  const d = flat(p, from) || 1;
  return { x: from.x + ((from.x - p.x) / d) * far, z: from.z + ((from.z - p.z) / d) * far };
}

export function options(w: World, me: Me): Wish[] {
  const here = me.body.pos;
  const m: Mull = {
    w,
    me,
    here,
    temper: me.walker.temper,
    held: inHands(me) ?? null,
    all: known(me).filter(e => !e.dead),
    fires: burning(w).filter(f => flat(at(f), here) < me.agent.sight * 1.3),
    wishes: [],
  };
  ordered(m);
  if (me.agent.order?.job?.why !== 'habit') for (const o of m.wishes) o.told = true;
  ashore(m);
  if (me.mind) habits(m, me.mind);
  else danger(m);
  strangers(m);
  grudges(m);
  tiedUp(m);
  stopFires(m);
  hunger(m);
  cold(m);
  curious(m);
  const wet = drying(m);
  delivering(m);
  gathering(m);
  if (!wet) tidying(m);
  idling(m);
  return m.wishes.sort((a, b) => b.score - a.score);
}

/** They do not know how, and it shows. */
function baffled(w: World, me: Me) {
  me.agent.lost = w.t + RULES.puzzled;
  w.emit('baffled', { who: me });
}

/** What this is wanted for: wood that goes to a fire is for the fire, the rest for itself. */
const use = (w: World, me: Me, t: Entity): What =>
  t.stuff?.kindling && !t.cart && w.camps.some(c => flat(c.p, campFor(w, me)) < 0.1) ? 'fire' : t;

/** What there is to do for whoever they go along with, or else keeping up with them. */
function ordered(m: Mull) {
  const { w, me, here, temper, held } = m,
    A = me.agent,
    { boss } = A;
  if (!boss) return;
  const had = A.order?.job;
  if (had && had.why !== 'sent' && !stands(w, boss, had)) A.order = null;
  if ((!A.order || A.order.job?.why === 'habit') && !me.walker.acting && !seat(me)) {
    const job = claim(w, me);
    if (job) {
      const { target, tree, point } = job;
      A.order = { target, tree, point, since: w.t, stuck: 0, had: false, job };
      if (job.why !== 'habit') A.freeze = Math.max(A.freeze, w.t + 0.1 + (1 - temper.obey) * 0.6);
    }
  }
  const o = A.order;
  if (o) {
    const keen = temper.obey * 1.2 + likes(me, boss) * 0.4,
      why = o.job?.why ?? 'sent',
      value = why === 'sent' ? 1.1 + keen : why === 'copy' ? 0.9 + keen * 0.7 : o.job?.what === 'feed' ? 1.2 : 0.8,
      before = m.wishes.length,
      done =
        o.job?.what === 'gather'
          ? gather(m, o.job, value)
          : o.job?.what === 'watch'
            ? watch(m, o, value)
            : o.target
              ? doTo(m, o, o.target, value)
              : o.tree
                ? knockDown(m, o, o.tree, value)
                : stay(m, o, value);
    if (m.wishes.length > before) o.stuck = 0;
    else if (!done && (o.stuck += 0.33) > 5) baffled(w, me);
    if (done || o.stuck > 5) {
      A.order = null;
      if (o.job && done && why !== 'copy') close(boss, o.job);
      else o.job?.no.add(me.id); // somebody else may know how
      m.wishes.length = before;
    } else return;
  }
  if (held && held === me.walker.towing && !held.cart)
    wish(m, 'let go', 1.8, first(w, me, 'release', held), `let go of the ${held.name}`); // the others have
  const p = at(boss),
    d = flat(p, here),
    foe = boss.jobs?.find(j => j.what === 'fight')?.target,
    settled = !!campOf(w, boss),
    room = settled ? 11 : 3.5; // round a fire they do as they please
  const ride = seat(boss);
  if (ride && riders(ride).includes(null) && speed(ride) < 2 && d < 14)
    wish(m, 'ride', 1.3 + temper.obey * 0.5, first(w, me, 'enter', ride), 'go along', true, ride);
  if (
    foe &&
    foe !== me &&
    !bold(me) &&
    stands(
      w,
      boss,
      boss.jobs!.find(j => j.what === 'fight')!,
    )
  ) {
    if (flat(at(foe), here) < 5) goThere(m, 'hang back', 1.7, awayFrom(at(foe), here, 3), 'hang back');
    if (d < 12) return;
  }
  if (d < room) return;
  const a = me.id * 2.4,
    r = 1.1 + me.body.half.x * 1.8 + (me.id % 3) * 0.6; // the big ones further out
  goThere(
    m,
    'follow',
    1 + temper.obey * 0.5,
    { x: p.x + Math.sin(a) * r, z: p.z + Math.cos(a) * r },
    'keep up',
    d > 6.5 || (boss.walker!.want.hurry > 0 && !!(boss.walker!.want.x || boss.walker!.want.z)),
  );
}

/** In over their waist, with nobody to follow through it: out, where it is nearest. */
function ashore(m: Mull) {
  const { w, me, here } = m,
    { boss, task } = me.agent,
    { deep } = wade(me);
  if (me.body.sub < 0.5 || (boss && w.land.depth(here.x, here.z) <= deep)) return;
  if (boss && w.land.depth(at(boss).x, at(boss).z) < deep && flat(at(boss), here) < 40) return; // towards them, then
  const run = w.land.current(here.x, here.z);
  if (task?.key === 'ashore' && task.point) return goThere(m, 'ashore', 2.4, task.point, 'get out of the water');
  for (let r = 4; r <= 44; r += 4)
    for (let k = 0; k < 12; k++) {
      const a = me.id + k * 0.524,
        q = { x: here.x + run.x * r * 0.7 + Math.sin(a) * r, z: here.z + run.z * r * 0.7 + Math.cos(a) * r }; // it takes them along meanwhile
      if (w.land.firm(q)) return goThere(m, 'ashore', 2.4, q, 'get out of the water');
    }
}

/** The target decides the job. True once there is nothing left to do. */
function doTo(m: Mull, o: Order, t: Entity, value: number): boolean {
  const { w, me, here, held, temper } = m,
    boss = me.agent.boss!,
    run = temper.haste > 0.6;
  if (t.dead) return true;
  if (t.stuff?.burning && !(t.stuff.kindling && t.item)) {
    o.had = true;
    wish(m, 'order', value, first(w, me, 'douse', t), 'put it out', true, t);
    return false;
  }
  if (t.stuff?.burning && !t.item?.in) return feed(m, o, t, value);
  if (t.walker) {
    if (held?.item && !held.walker && t.agent) {
      o.had = true;
      wish(m, 'order', value, first(w, me, 'give', t), `give it to ${t.name}`, false, t);
      return false;
    }
    if (o.had || t.walker.out > 0 || t.item?.in) return true;
    if (t.walker.state === 'up') hitOut(m, 'order', value, t, `hit ${t.name}`);
    else stay(m, { ...o, point: beside(at(t), here, 2) }, value);
    return false;
  }
  if (held?.rope && !(t.item && canLift(me, t))) {
    // a rope in hand and something to tie it to
    if (held.rope.a?.id === t.id) return true;
    o.had = true;
    wish(m, 'order', value, first(w, me, 'tie', t), `tie it to the ${t.name}`, false, t);
    return false;
  }
  if (t.cart || (t.item && !canLift(me, t))) return haul(m, o, t, value);
  if (t.bed && held?.item) {
    o.had = true;
    wish(m, 'order', value, first(w, me, 'load', t), 'load it up', false, t);
    return false;
  }
  if (t.van) {
    // Get in. Once someone is at the wheel, or you have hold of it, it wants pulling
    const by = driver(t);
    if (t.grips?.includes(boss) || (by && seat(boss) !== t) || me.body.half.x > 0.6) return haul(m, o, t, value);
    if (riders(t).includes(null)) {
      wish(m, 'order', value, first(w, me, 'enter', t), `get in the ${t.name}`, false, t);
      return false;
    }
  }
  if (t.bed || !t.item) return o.had || stay(m, { ...o, point: beside(at(t), here, 3) }, value);
  return fetch(m, o, t, value, run);
}

/** The same as whoever they follow is gathering: to the fire, or into what that one loads. With neither, along with them. */
function gather(m: Mull, job: Job, value: number): boolean {
  const { w, me, here, held } = m,
    boss = me.agent.boss!,
    { kind, into } = job,
    camp = into ? undefined : w.camps.find(c => flat(c.p, campFor(w, me)) < 0.1),
    mine = held?.item?.kind === kind ? held : null;
  if (mine) {
    if (into && !into.dead && cargo(into).includes(null)) {
      wish(m, 'gather', value, first(w, me, 'load', into), `load the ${into.name}`, false, into);
      return false;
    }
    if (!camp && inHands(boss)?.item?.kind === kind) {
      const to = at(boss);
      goThere(
        m,
        'gather',
        value,
        flat(to, here) > 3.5 ? beside(to, here, 2) : here,
        'carry it along',
        false,
        null,
        mine,
      );
      return false;
    }
    const to = camp?.p ?? at(boss),
      spot = flat(here, to) < 4.5 ? openFloor(w, me, to, RULES.pile) : beside(to, here, RULES.pile);
    wish(
      m,
      'gather',
      value,
      first(w, me, 'putdown', mine, spot),
      'bring it back',
      false,
      camp ? use(w, me, mine) : mine,
    );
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
    false,
    into ?? (camp ? use(w, me, next) : next),
  );
  return false;
}

/** By the fire, with their back to it. */
function watch(m: Mull, o: Order, value: number): boolean {
  goThere(m, 'watch', value, o.point, 'watch the dark');
  return false;
}

/** Put wood on it, for as long as there is any about. */
function feed(m: Mull, o: Order, fire: Entity, value: number): boolean {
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
  wish(m, 'order', value, first(w, me, 'putdown', log, beside(edge, here, 0.7)), 'feed the fire', false, 'fire');
  return false;
}

/** Too heavy to pick up: take hold, and pull it along. Whoever else is sent helps, and so do you if you have hold of it too. */
function haul(m: Mull, o: Order, t: Entity, value: number): boolean {
  const { w, me, here, held } = m,
    boss = me.agent.boss!,
    size = Math.max(t.body!.half.x, t.body!.half.z);
  if (held === t && t.grips!.includes(boss)) {
    const { vel } = boss.body!;
    o.since = w.t;
    goThere(
      m,
      'order',
      value,
      { x: here.x + vel.x * 1.5, z: here.z + vel.z * 1.5 },
      `carry the ${t.name}`,
      false,
      null,
      t,
    );
    return false;
  }
  const to = campFor(w, me),
    d = flat(at(t), to);
  if (d < 3.5 + size && !t.grips?.includes(boss)) {
    if (held === t) wish(m, 'order', value, first(w, me, 'release', t), 'here will do');
    return held !== t;
  }
  if (held !== t) {
    wish(
      m,
      'order',
      value,
      first(w, me, 'grab', t, t.cart ? null : handle(me, t, to)),
      `take hold of the ${t.name}`,
      false,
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
    { id: 'release', target: t, point: beside(to, here, 1.6), cost: 0 },
    `bring the ${t.name}`,
    false,
    t,
  );
  return false;
}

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

/** Bring it to the fire, or to whoever asked. */
function fetch(m: Mull, o: Order, t: Entity, value: number, run: boolean): boolean {
  const { w, me, here, held } = m,
    to = campFor(w, me);
  if (held === t) {
    o.had = true;
    const spot = flat(here, to) < 4.5 ? openFloor(w, me, to, RULES.pile) : beside(to, here, RULES.pile);
    wish(m, 'order', value, first(w, me, 'putdown', t, spot), 'bring it back', run, use(w, me, t));
    return false;
  }
  if ((o.had && flat(at(t), to) < 4.5) || (t.item!.in?.walker && t.item!.in !== me)) return true;
  if (canLift(me, t)) wish(m, 'order', value, first(w, me, 'pickup', t), `fetch the ${t.name}`, run, use(w, me, t));
  return false;
}

/** Knock it until it comes down, then bring the wood, piece by piece. */
function knockDown(m: Mull, o: Order, tree: string, value: number): boolean {
  const { w, me, here, held } = m;
  if (w.land.boxesNear(o.point, 1).some(b => b.tree === tree)) {
    if (held)
      wish(m, 'order', value, first(w, me, 'putdown', held, openFloor(w, me)), 'free their hands', false, 'tree');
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
  goThere(m, 'order', value, beside(o.point, here, 4), 'mind the tree', false, null, 'tree');
  return false;
}

/** Stand there. For as long as they can bear it. */
function stay(m: Mull, o: Order, value: number): boolean {
  const { w, me } = m,
    bored = (w.t - o.since) / patience(me);
  if (bored > 1) return true;
  const lit = !w.night || w.camps.some(c => flat(c.p, o.point) < 9),
    uneasy = me.agent.fears === 'dark' && !lit ? 1 : 0;
  goThere(m, 'stay', value - bored * 0.6 - uneasy, o.point, uneasy ? 'stay, in the dark' : 'stay there');
  return false;
}

/** The shy ones keep their distance from anyone they do not know, unless they have something to offer. */
function strangers(m: Mull) {
  const { w, me, here, temper, held } = m;
  if (temper.shy <= 0) return;
  for (const o of w.near(here, 1.6 + temper.shy * 2.4)) {
    if (o === me || !o.walker || o.mind || o.look === me.look || o.item?.in || likes(me, o) > 0.3) continue;
    if (o.agent?.boss && o.agent.boss === me.agent.boss) continue;
    if (o.walker.load.some(i => i.item && !i.walker) || flat(at(o), here) > 1.6 + temper.shy * 2.4) continue;
    goThere(
      m,
      'keep away',
      1.2 + temper.shy * 0.4,
      awayFrom(at(o), here, held ? 9 : 6),
      `keep away from ${o.name}`,
      true,
      null,
      o,
    );
  }
}

/** A light in the distance. Somebody must have made it. */
function curious(m: Mull) {
  const { w, me, here, temper } = m;
  if (w.nav || me.agent.boss || me.mind) return;
  for (const c of w.camps) {
    const d = flat(c.p, here);
    if (d > c.seen || d < 7 || c.by === me) continue;
    const nosy = (w.night ? 0.5 : 0.3) + (0.5 - temper.shy * 0.3) * 0.5 + Math.min(0.2, c.size * 0.04),
      ring = me.agent.fears === 'fire' ? 6.5 : 3.1 + Math.max(0, temper.shy); // near enough to be warm
    goThere(m, 'look at the fire', nosy, beside(c.p, here, ring), 'see whose fire that is', false, null, 'fire');
  }
}

/** What a monster is after. Someone who follows you hears you over it. */
function habits(m: Mull, mind: Mind) {
  const { w, me, here } = m,
    { foe, goal, last } = mind,
    keen = me.agent.boss ? 1.9 : 3;
  if (mind.state === 'hunt' && foe) {
    const down = foe.walker?.state === 'down';
    if (w.t - mind.seenAt > 0.5 || down)
      goThere(m, 'hunt', keen, down ? beside(last, here, 1.6) : last, `after ${foe.name}`, true, foe, foe);
    else hitOut(m, 'hunt', keen, foe, `get ${foe.name}`);
  }
  if (mind.state === 'look' && goal) goThere(m, 'look', me.agent.boss ? 0.6 : 1.2, goal, 'see what that was');
}

/** The careful run early, the rash hit back. */
function danger(m: Mull) {
  const { w, here, temper } = m;
  for (const o of w.with('mind')) {
    const angry = o.walker && ['hunt', 'charge', 'roar'].includes(o.mind.state);
    if (
      (!angry && (o.look !== 'mimic' || o.agent?.boss)) ||
      !against(o, m.me) ||
      flat(at(o), here) >= 5 + temper.care * 6
    )
      continue;
    goThere(m, 'flee', 2.2 + temper.care, awayFrom(at(o), here, 7), 'get away', true, null, o);
    if (temper.haste > 0.55 && o.look !== 'brute')
      hitOut(m, 'fight' + o.id, 1.6 + temper.haste * 1.8, o, `hit the ${o.name}`);
  }
}

function grudges(m: Mull) {
  const { w, me, here, temper } = m,
    mood = me.walker.mood,
    busy = !!me.agent.order && me.agent.order.job?.why !== 'habit';
  for (const [id, cross] of mood) {
    const o = w.entities.get(id);
    if (!o?.walker) {
      mood.delete(id);
      continue;
    }
    if (
      cross <= (busy ? RULES.serious : 0.4) ||
      seat(o) ||
      (o.walker.state !== 'up' && o !== m.held) ||
      flat(at(o), here) >= 14
    )
      continue;
    if (o === m.held) {
      hitOut(m, 'toss' + id, 9, o, `throw ${o.name}`);
      continue;
    }
    if (o.item?.in) continue;
    if (canLift(me, o) && temper.haste > 0.5 && !m.held)
      // small enough to be thrown
      wish(m, 'toss' + id, cross * (0.5 + temper.haste * 1.3), first(w, me, 'pickup', o), `throw ${o.name}`, true, o);
    hitOut(m, 'get' + id, cross * (0.35 + temper.haste * 1.3), o, o === w.me ? 'get you back' : `get ${o.name} back`);
  }
}

/** Someone they care about is on a rope. */
function tiedUp(m: Mull) {
  const { w, me, here } = m,
    { boss } = me.agent;
  for (const e of w.with('rope')) {
    const by = e.item?.last;
    if (flat(at(e), here) > me.agent.sight || (by && (by === me || by === boss))) continue;
    for (const end of [e.rope.a, e.rope.b]) {
      const o = end?.id ? w.entities.get(end.id) : null;
      if (!o?.walker || o === me) continue;
      const friend =
        likes(me, o) > 0.3 ||
        o === boss ||
        (boss && o.agent?.boss === boss) ||
        (o.look === me.look && o.look !== 'person');
      if (friend) wish(m, 'free' + o.id, 1.3, first(w, me, 'untie', e), `untie ${o.name}`, true, o);
    }
  }
}

/** How bad it is that this burns: people most, a campfire not at all. */
function misplaced(w: World, f: Entity) {
  if (f.walker) return f.agent || f === w.me ? 2.2 : 0;
  if (f.van || f.cart || f.goods) return 1.6;
  if (f.stuff!.fuels) return 0; // too late for that
  return f.stuff!.kindling && !w.nav ? 0 : 1.2;
}

/** Sent to see to this fire, or one right by it. Then they go near it, whether they like fire or not. */
function sentTo(me: Me, f: Entity) {
  const o = me.agent.order;
  return !!o?.target?.stuff?.burning && (o.job?.why ?? 'sent') === 'sent' && flat(at(o.target), at(f)) < 4;
}

function stopFires(m: Mull) {
  const { w, me, here, held, temper } = m,
    hot = me.stuff!.heat > Math.min(1.5, me.stuff!.catches) * 0.5,
    close = m.fires.filter(f => f !== held && f !== me && flat(at(f), here) < 4);
  if (held?.stuff?.burning) {
    const to = close.find(f => f.stuff!.kindling);
    wish(
      m,
      'drop it',
      3,
      first(w, me, 'putdown', held, to ? beside(at(to), here, 0.7) : openFloor(w, me)),
      'let go of it',
    );
  }
  if (hot && close.length) {
    const n = close.length, // away from all of them, not from one into the next
      middle = { x: close.reduce((s, f) => s + at(f).x, 0) / n, z: close.reduce((s, f) => s + at(f).z, 0) / n };
    goThere(m, 'back off', 2.6 + temper.care, awayFrom(middle, here, 3), 'too hot', false);
  }
  for (const f of m.fires) {
    if (f === held || f === me) continue;
    const bad = misplaced(w, f),
      d = flat(at(f), here);
    if (bad)
      wish(
        m,
        'put out ' + f.id,
        bad * (0.4 + temper.tidy * 0.8),
        first(w, me, 'douse', f),
        f.walker ? `put ${f.name} out` : 'put it out',
        true,
        f,
      );
    if (me.agent.fears === 'fire' && d < 5 && !sentTo(me, f))
      goThere(m, 'back off', 2.2, awayFrom(at(f), here, 6), 'keep away from the fire', true);
    if (d < 1.5 || (f.stuff!.fuels && d < 8))
      goThere(m, 'back off', 2.6 + temper.care, awayFrom(at(f), here, 6), 'back off', true);
  }
  if (held?.stuff?.fuels && fireNear(w, here, 4))
    wish(m, 'not here', 2, first(w, me, 'putdown', held, openFloor(w, me)), 'put it down');
}

function hunger(m: Mull) {
  const { w, me, held } = m,
    strength = me.walker.strength / me.walker.whole;
  if (strength >= RULES.hungry) return;
  const food = held?.stuff?.edible
    ? held
    : nearest(w, me, 'pickup', e => !!e.stuff?.edible && !e.item?.in && e.stuff!.done < BURNT);
  if (food) wish(m, 'eat', 1.9 * (1 - strength) + 0.25, first(w, me, 'eat', food), 'eat something', false, food);
}

/** At night, or soaked: find a fire, keep it going, or make one. */
function cold(m: Mull) {
  const { w, me, here, held } = m;
  if ((!w.night && me.stuff!.wet <= SOAKED) || !me.walker.chill || me.agent.fears === 'fire') return;
  const chill = 0.55 + (1 - me.walker.strength / me.walker.whole),
    log = (ok: (e: Entity) => boolean) =>
      held?.stuff?.kindling ? held : nearest(w, me, 'pickup', e => !!e.stuff?.kindling && !e.item?.in && ok(e));
  const fire = m.fires.filter(f => f.stuff!.kindling).sort((a, b) => flat(at(a), here) - flat(at(b), here))[0];
  const far = w.nav
    ? null
    : w.camps
        .filter(c => flat(c.p, here) < c.seen)
        .sort((a, b) => b.size / flat(b.p, here) - a.size / flat(a.p, here))[0];
  if (!fire && far) goThere(m, 'warm', chill + 0.1, beside(far.p, here, 2.4), 'get to that fire', false, null, 'fire');
  if (!fire) {
    const dry = log(e => e.stuff!.wet < 0.2);
    if (dry) wish(m, 'light a fire', chill + 0.3, first(w, me, 'light', dry), 'light a fire', false, 'fire');
    return;
  }
  const p = at(fire),
    d = flat(p, here),
    ours = me.agent.boss && campOf(w, me.agent.boss), // then it is one person's job, see jobs.ts
    more = !ours && fire.stuff!.left < 25 ? log(e => !e.stuff!.burning && flat(at(e), p) > 1.4) : null;
  if (more)
    wish(
      m,
      'feed it',
      0.9 * m.temper.work + 0.3,
      first(w, me, 'putdown', more, beside(p, here, 0.6)),
      'feed the fire',
      false,
      'fire',
    );
  const size = m.fires.reduce((s, f) => s + (flat(at(f), p) < 3 ? f.stuff!.size : 0), 0),
    ring = Math.min(3.4, 1.9 + 0.4 * Math.sqrt(size)); // the bigger it is, the further back
  if (Math.abs(d - ring) > 0.5) goThere(m, 'warm', chill, beside(p, here, ring), 'warm up', false, null, 'fire');
  else goThere(m, 'warm', chill, { x: here.x, z: here.z }, 'warm up', false, fire, 'fire');
}

/** Only a worry indoors. More of it, or a recent fall, makes it matter more. Says whether there is any. */
function drying(m: Mull) {
  const { w, me, here, held, temper } = m,
    s = me.walker;
  const wet = w.nav ? m.all.filter(e => e.wet).sort((a, b) => flat(at(a), here) - flat(at(b), here)) : [];
  if (wet.length) {
    const matters = temper.tidy * clamp(0.45 + wet.length / 25, 0.45, 1.3) + (s.falls && s.t < 20 ? 0.2 : 0);
    wish(m, 'dry the floor', matters, first(w, me, 'absorb', wet[0]), 'dry the floor', false, wet[0]);
  } else if (held?.tool && held.liquid!.amount > 0.1) {
    const into = m.all.find(e => e.pail && !e.item!.in);
    if (into) wish(m, 'empty the tool', 0.7, first(w, me, 'transfer', into), 'wring it out', false, into);
  }
  return wet.length > 0;
}

/** Goods for the marking: by hand, or on a cart if there is one going. */
function delivering(m: Mull) {
  const { w, me, here, held, all } = m,
    { work } = m.temper,
    dest = w.with('zone').find(z => z.zone.wanted);
  if (!dest) return;
  const c = dest.at!,
    far = (e: Entity) => flat(at(e), c),
    aboard = (cart: Entity) => cart.bed!.items.filter(Boolean).length;
  const carts = all.filter(e => e.cart && !e.grips?.length);

  if (held?.cart) {
    const q = { x: c.x - Math.sign(c.x) * (dest.zone.half + 0.2), z: c.z + 1 };
    if (aboard(held))
      wish(
        m,
        'haul',
        1.6 * work,
        { id: 'release', target: held, point: q, cost: flat(q, here) / 2 },
        'pull the load',
        false,
        held,
      );
    else wish(m, 'haul', 1, first(w, me, 'release', held), 'leave the empty cart');
    return;
  }
  if (held?.goods) {
    const q = berth(w, me, dest);
    if (q) wish(m, 'deliver', 1.15 * work, first(w, me, 'putdown', held, q), 'bring it to the marking', false, held);
    for (const b of carts)
      if (far(b) > 7 && flat(at(b), here) < 7 && aboard(b) < 2)
        wish(m, 'deliver', 1.5 * work, first(w, me, 'load', b), 'load it up', false, held);
    return;
  }
  const waiting = all.filter(e => e.goods && !e.stuff!.burning && !inZone(dest, place(me, e), 0.15));
  for (const g of waiting) {
    const on = g.item!.in,
      free = !on || (!on.walker && far(g) < 6 && !on.grips?.length);
    if (free) wish(m, 'fetch' + g.id, 0.85 * work, first(w, me, 'pickup', g), 'fetch goods', false, g);
  }
  for (const g of all) {
    const cart = g.goods && g.item!.in?.cart;
    if (cart && !g.item!.in!.grips?.length && inZone(dest, at(g), 0.4))
      wish(m, 'fetch' + g.id, 0.95 * work, first(w, me, 'pickup', g), 'unload', false, g);
  }
  for (const b of carts) {
    if (far(b) <= 6 || !aboard(b)) continue;
    const ready = aboard(b) > 1 || !waiting.some(g => !g.item!.in && flat(at(g), at(b)) < 6); // full, or nothing left to add
    wish(m, 'haul', (ready ? 1.35 : 0.35) * work, first(w, me, 'grab', b), 'pull the load', false, b);
  }
}

/** Out in the open: bring useful things home. Some are not fussy about whose they were. */
function gathering(m: Mull) {
  const { w, me, here, held } = m,
    { boss, fears } = me.agent,
    { grab } = m.temper;
  if (w.nav && !grab) return;
  const fire = boss && w.camps.find(c => flat(c.p, at(boss)) < 9);
  if (boss && !fire) return;
  const home = fire ? fire.p : me.agent.home,
    reach = grab ? (w.night ? 60 : 34) : 34;
  const useful = (e: Entity) =>
    !!e.item &&
    !e.walker &&
    !e.rope?.a && // someone has a use for it
    !e.stuff!.burning &&
    (grab > 0.5 || (!e.tool && !e.pail)) &&
    canLift(me, e) &&
    !(fears === 'fire' && fireNear(w, at(e), 5, e));
  if (held) {
    if (!useful(held)) return;
    const spot = flat(here, home) < 5 ? openFloor(w, me, home, RULES.pile) : beside(home, here, RULES.pile);
    wish(
      m,
      'gather',
      0.9 * m.temper.work + grab,
      first(w, me, 'putdown', held, spot),
      'bring it home',
      grab > 0.5,
      fire ? use(w, me, held) : held,
    );
    return;
  }
  for (const e of m.all) {
    const d = flat(at(e), home);
    const on = e.item?.in,
      free = !on || (grab > 0.5 && !!on.bed && Math.hypot(on.body!.vel.x, on.body!.vel.z) < 3);
    if (useful(e) && free && d > 5 && d < reach)
      wish(
        m,
        'gather' + e.id,
        0.42 * m.temper.work + grab * 0.8,
        first(w, me, 'pickup', e),
        `fetch the ${e.name}`,
        false,
        fire ? use(w, me, e) : e,
      );
  }
}

/** Things that live somewhere and are not there, or are lying on their side. */
function tidying(m: Mull) {
  const { w, me, held } = m,
    bother = 0.5 * m.temper.tidy;
  for (const e of m.all) {
    if (!e.home || (e.item!.in && e !== held)) continue;
    if (e === held) wish(m, 'put back' + e.id, 0.8, first(w, me, 'putdown', e, e.home), 'put it back', false, e);
    else if (flat(place(me, e), e.home) > 1.2)
      wish(m, 'put back' + e.id, bother, first(w, me, 'pickup', e), 'put it back', false, e);
    else if (e.pail && tilt(e) > 0.6)
      wish(m, 'stand' + e.id, bother, first(w, me, 'upright', e), 'stand it up', false, e);
  }
}

/** Nothing pressing: have a look about, or go and see someone they are not cross with. */
function idling(m: Mull) {
  const { w, me, here, held } = m;
  if (held) {
    if (held === me.walker.towing) {
      if (!held.cart) wish(m, 'set down', 0.2, first(w, me, 'release', held), 'let go');
    } else if (held.walker || !m.wishes.length)
      wish(m, 'set down', 0.2, first(w, me, 'putdown', held, openFloor(w, me)), 'set it down');
    return;
  }
  const t = me.agent.task,
    going = t?.key === 'wander' && t.point && flat(t.point, here) > 0.9 ? t.point : null;
  goThere(m, 'wander', going ? 0.15 : 0.12, going ?? somewhere(w, me), 'look around');
}

function somewhere(w: World, me: Me): P2 {
  const { boss } = me.agent;
  if (boss && !w.camps.some(c => flat(c.p, at(boss)) < 9)) {
    const r = 1.8 + me.body.half.x * 2,
      from = Math.atan2(me.body.pos.x - at(boss).x, me.body.pos.z - at(boss).z),
      a = from + rnd(-0.7, 0.7); // shuffle about, not far, and not through whoever it is
    return { x: at(boss).x + Math.sin(a) * r, z: at(boss).z + Math.cos(a) * r };
  }
  const friend = w
    .with('walker')
    .filter(
      o =>
        o !== me &&
        ((o.agent && (!o.mind || o.agent.boss)) || o === w.me) &&
        !seat(o) &&
        (me.walker.mood.get(o.id) ?? 0) < 0.3 &&
        flat(at(o), me.agent.home) < 20,
    );
  if (friend.length && (!me.mind || boss) && rnd(0, 1) < 0.35) {
    const f = at(friend[Math.floor(rnd(0, friend.length))]);
    return { x: f.x + rnd(-1.4, 1.4), z: f.z + rnd(-1.4, 1.4) };
  }
  const far = me.mind?.kind === 'guard' ? 15 : 9; // a round, or a stroll
  for (let i = 0; i < 40; i++) {
    const p = w.nav
      ? { x: rnd(-w.nav.halfX, w.nav.halfX), z: rnd(-w.nav.halfZ, w.nav.halfZ) }
      : { x: me.agent.home.x + rnd(-far, far), z: me.agent.home.z + rnd(-far, far) };
    if ((w.nav?.clearance(p) ?? 1) > 0.8 && w.land.depth(p.x, p.z) < 0.25 && !w.land.boxesNear(p, 1.5).length) return p;
  }
  return me.agent.home;
}

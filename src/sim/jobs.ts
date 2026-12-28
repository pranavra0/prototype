// What a crew has to do. Each crew has one list, kept by whoever they go along with. People take jobs from it,
// so two never go for the same thing. Everything here only puts jobs on the list. How they are done is in wants.ts.
import type { Aim, Entity, Job, P2 } from './parts';
import { type World, at, driver, flat, seat } from './world';
import { RULES } from './rules';
import { crew, trusts } from './bonds';
import { canLift, inHands } from './hands';

const FEED = 25; // seconds of fire left at which it wants feeding

/** Those who are at it now. */
export const on = (w: World, boss: Entity, job: Job) => crew(w, boss).filter(e => e.agent.order?.job === job);

export const same = (a: Aim, b: Aim) =>
  a.tree || b.tree ? a.tree === b.tree : a.target || b.target ? a.target === b.target : flat(a.point, b.point) < 1.5;

/** Whether it needs more hands than these. */
export function short(aim: Aim, hands: Entity[]): boolean {
  const { target: t } = aim,
    first = hands[0],
    holds = first && inHands(first);
  if (!t) return !first;
  if (!first && !t.grips?.length) return true;
  if (t.stuff?.burning && !(t.stuff.kindling && t.item)) return hands.length < Math.ceil(t.stuff.size);
  if (holds?.item && holds !== t && (t.walker || t.bed || holds.rope)) return false; // to give, load or tie
  if (t.walker) return hands.reduce((n, e) => n + e.body!.mass, 0) < t.body!.mass * 1.5;
  if (t.cart || t.stuff?.burning) return false;
  if (t.van && !t.grips?.length && !driver(t)) return false; // to get in
  if (!t.item && !t.van) return false;
  const all = new Set([...hands, ...(t.grips ?? [])]),
    weight = t.body!.mass * (t.van ? RULES.dragged : 1);
  return all.size < 12 && [...all].reduce((n, e) => n + e.body!.mass * RULES.lift, 0) < weight;
}

/** Whether this one could be any use there. */
const able = (e: Entity, { target: t }: Aim) => !t?.item || !!t.walker || canLift(e, t);

/** Why someone could not be sent anywhere now, or null if they could. */
export function tied(boss: Entity, e: Entity): 'out' | 'held' | 'riding' | 'far' | 'busy' | null {
  if (e.walker!.state !== 'up') return 'out';
  if (e.item?.in && !(seat(e) && driver(seat(e)) === e)) return seat(e) ? 'riding' : 'held';
  if (flat(at(e), at(boss)) >= RULES.heard) return 'far';
  const { order } = e.agent!;
  return order && (order.job?.why ?? 'sent') === 'sent' ? 'busy' : null;
}

/** Those already sent there. */
export function there(w: World, boss: Entity, aim: Aim): Entity[] {
  const old = boss.jobs?.find(j => j.why === 'sent' && same(j, aim));
  return old ? on(w, boss, old) : [];
}

/** Who would go. Someone called by name first, then the nearest. all: everyone who can hear, whatever they are at. */
export function party(w: World, boss: Entity, aim: Aim, all = false): Entity[] {
  const gone = there(w, boss, aim);
  const free = crew(w, boss).filter(e => {
    const why = tied(boss, e);
    return e !== aim.target && (!why || (all && why === 'busy' && !gone.includes(e)));
  });
  const { named } = boss.walker!,
    far = new Map(free.map(e => [e, (able(e, aim) ? (e.id === named ? -1e6 : 0) : 1e6) + flat(at(e), aim.point)]));
  free.sort((a, b) => far.get(a)! - far.get(b)!);
  if (all) return free;
  const go: Entity[] = [];
  for (const e of free) {
    if (!short(aim, [...gone, ...go])) break;
    go.push(e);
  }
  return go;
}

/** How many more it would take once they have gone, if the rest were like whoever asks. */
export function lacking(w: World, boss: Entity, aim: Aim, go: Entity[]): number {
  const hands = [...there(w, boss, aim), ...go];
  let n = 0;
  while (n < 6 && short(aim, hands)) {
    hands.push({ ...boss });
    n++;
  }
  return n;
}

/** Puts something on the list, or finds it there. */
export function post(boss: Entity, job: Job): Job {
  const list = (boss.jobs ??= []),
    old = list.find(j => j.why === job.why && j.what === job.what && same(j, job));
  if (old) return old;
  list.push(job);
  return job;
}

export const close = (boss: Entity, job: Job) => {
  boss.jobs = boss.jobs?.filter(j => j !== job);
};

/** Whether there is still any point to it. */
export function stands(w: World, boss: Entity, job: Job): boolean {
  if (!boss.jobs?.includes(job) || job.target?.dead) return false;
  const away = flat(at(boss), job.target ? at(job.target) : job.point);
  switch (job.what) {
    case 'lift':
      return !!job.target!.grips?.includes(boss);
    case 'fight':
      return w.t - job.since < RULES.brawl && away < RULES.astray;
    case 'gather':
      return away < RULES.astray;
    case 'feed':
    case 'watch':
      return dark(w) && !!campOf(w, boss);
    default:
      return w.t - job.since < 60 || on(w, boss, job).length > 0;
  }
}

const dark = (w: World) => w.night || w.clock > RULES.dusk;

/** The fire someone has settled by. */
export const campOf = (w: World, boss: Entity) => w.camps.find(c => flat(c.p, at(boss)) < 9);

export const bold = (e: Entity) => e.walker!.temper.haste > 0.55;

/** How much this one is the one for it. Nothing: not at all. */
function suits(w: World, e: Entity, boss: Entity, job: Job): number {
  const { tidy, care, shy } = e.walker!.temper,
    { fears } = e.agent!;
  switch (job.what) {
    case 'fight':
      return +(bold(e) && !trusts(e, job.target!));
    case 'gather':
      return +!(job.kind === 'wood' && fears === 'fire');
    case 'feed':
      return fears === 'fire' ? 0 : 0.1 + tidy;
    case 'watch': {
      const nerves = care + Math.max(0, shy) * 0.5 + (fears === 'dark' ? 0.5 : 0);
      return nerves > 0.6 ? nerves : 0;
    }
    default:
      return +(able(e, job) || !crew(w, boss).some(o => able(o, job)));
  }
}

/** Something for someone who has nothing to do, or only a habit to see to. */
export function claim(w: World, e: Entity): Job | null {
  const boss = e.agent!.boss!,
    now = e.agent!.order?.job;
  habits(w, boss);
  if (!boss.jobs?.length) return null;
  boss.jobs = boss.jobs.filter(j => stands(w, boss, j));
  for (const job of boss.jobs) {
    if (job === now || job.full || job.no.has(e.id) || job.target === e || (now && job.why === 'habit')) continue;
    const own = suits(w, e, boss, job);
    if (!own) continue;
    if (job.why === 'habit') {
      const free = crew(w, boss).filter(o => !o.agent.order && !job.no.has(o.id) && o.walker!.state === 'up');
      if (on(w, boss, job).length || free.some(o => suits(w, o, boss, job) > own)) continue;
      return job;
    }
    if (job.all || job.what === 'gather' || job.what === 'fight' || short(job, on(w, boss, job))) return job;
  }
  return null;
}

/** Left to themselves by a fire in the dark: one sees to the fire, one keeps an eye on what is out there. */
function habits(w: World, boss: Entity) {
  const camp = dark(w) && campOf(w, boss);
  if (!camp) return;
  const put = (what: 'feed' | 'watch', target: Entity | null, point: P2) =>
    post(boss, { why: 'habit', what, target, tree: null, point, since: w.t, no: new Set() });
  const fires = w.burning().filter(f => f.item && !f.item.in && f.stuff.kindling && flat(at(f), camp.p) < 4),
    best = fires.sort((a, b) => b.stuff.left - a.stuff.left)[0];
  const catching = (f: Entity) =>
    w.anyNear(at(f), 1.4, e => !!e.item && !e.item.in && !!e.stuff?.kindling && !e.stuff.burning);
  if (best && best.stuff.left < FEED && !boss.jobs?.some(j => j.what === 'feed') && !catching(best))
    // a log takes a while
    put('feed', best, { ...camp.p });
  if (boss.jobs?.some(j => j.what === 'watch')) return;
  const p = at(boss),
    d = flat(p, camp.p) || 1; // you have your own side
  put('watch', null, {
    x: camp.p.x - ((p.x - camp.p.x) / d) * RULES.lookout,
    z: camp.p.z - ((p.z - camp.p.z) / d) * RULES.lookout,
  });
}

/** Those who go along with someone do as that one does, until it is over or they turn to something else. */
export function copying(w: World) {
  const begin = (boss: Entity, job: Pick<Job, 'what' | 'target' | 'point' | 'kind'>) => {
    stop(boss);
    post(boss, { why: 'copy', tree: null, since: w.t, no: new Set(), put: new Set(), ...job });
  };
  const stop = (boss: Entity) => {
    if (boss.jobs) boss.jobs = boss.jobs.filter(j => j.why !== 'copy');
  };
  w.listeners.push((...[name, d]) => {
    if (name === 'acted' && d.outcome === 'done') {
      const { who, target: t, id } = d,
        now = who.jobs?.find(j => j.what === 'gather');
      if (id === 'putdown') now?.put!.add(t.id);
      if (id === 'load' && now) now.into = t;
      if (id === 'putdown' || id === 'load' || id === 'light') return;
      if (!who.jobs && !crew(w, who).length) return;
      const point = { x: at(who).x, z: at(who).z };
      if (id === 'grab' && !t.cart) {
        if (!who.jobs?.some(j => j.why === 'sent' && j.target === t)) begin(who, { what: 'lift', target: t, point });
      } else if (id === 'pickup' && t.item && !t.walker) {
        const { kind } = t.item;
        if (now?.kind !== kind) begin(who, { what: 'gather', target: null, point, kind });
        else {
          now.point = point;
          now.no.clear();
        }
      } else stop(who);
    }
    if (name === 'hurt' && d.by) {
      const { by, who } = d,
        now = by.jobs?.find(j => j.what === 'fight' && j.target === who);
      if (now) now.since = w.t;
      else if (who !== by && who.agent?.boss !== by && by.agent?.boss !== who && crew(w, by).length)
        begin(by, { what: 'fight', target: who, point: { x: at(who).x, z: at(who).z } });
    }
  });
}

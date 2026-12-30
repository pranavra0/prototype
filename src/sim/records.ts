// Things on paper. What is far away is kept as a short note of what it is and what happened to it, and made real again from that.
import { Quaternion } from 'three';
import { seat, riders } from './world';
import type { Agent, End, Entity, ItemKind, Look, Mind, P2, P3, Temper, Trek, Want } from './parts';
import type { World } from './world';
import type { Plan } from './life';
import * as make from './make';
import { weigh } from './fuelling';

export interface Rec {
  id: number;
  look: Look;
  name: string;
  t: number; // when it was written
  at: [number, number, number];
  q?: number[];
  yaw?: number;
  color?: string;
  touched?: boolean;
  goods?: boolean;
  home?: P2;
  owner?: number;
  last?: number;
  litres?: number;
  fuel?: number;
  kilos?: number; // of fuel in a can or a tank
  maker?: [number, number]; // how many little ones it holds, and how many are on their way out
  on?: boolean; // switched on
  bare?: number[]; // hubs without a wheel
  burning?: boolean;
  left?: number;
  done?: number;
  wet?: number;
  load?: Rec[];
  bed?: (Rec | null)[];
  rope?: { a: End; b?: End; long: number }; // what it is tied to
  tied?: boolean; // on a rope, and going nowhere
  seat?: number;
  inside?: number; // the id of what they sit in
  size?: number;
  was?: number; // whose body it is
  walker?: {
    walk: number;
    run: number;
    carry: number;
    strength: number;
    whole: number;
    out: number;
    chill: number;
    temper: Temper;
    mortal?: boolean;
    mood: [number, number][];
  };
  agent?: {
    home: P2;
    side: string;
    sight: number;
    bond: [number, number][];
    knows: number[];
    likes: ItemKind | null;
    fears: Agent['fears'];
    yours?: boolean;
    want?: Want;
    trek?: Trek;
  };
  plan?: Plan; // what they are up to, far away
  mind?: { kind: Mind['kind']; visitor: boolean; kept: number };
}

/** This, and everything it holds. */
export function forEachRec(r: Rec, f: (r: Rec) => void) {
  f(r);
  for (const i of [...(r.load ?? []), ...(r.bed ?? [])]) if (i) forEachRec(i, f);
}

const r2 = (n: number) => Math.round(n * 100) / 100,
  r3 = (n: number) => Math.round(n * 1000) / 1000,
  spot = (p: P2): P2 => (p.on === undefined ? { x: r2(p.x), z: r2(p.z) } : { x: r2(p.x), z: r2(p.z), on: r2(p.on) }),
  pairs = (m: Map<number, number>) =>
    [...m].filter(([, k]) => k > 0.01).map(([id, k]): [number, number] => [id, r2(k)]);

const knotted = (e: End): End => ({ ...e, p: { x: r2(e.p.x), y: r2(e.p.y), z: r2(e.p.z) } });

/** The seed can make it again just as it is, so there is nothing to remember. */
export function untouched(w: World, e: Entity): boolean {
  if (!w.seeded(e.id) || e.touched || e.stuff?.burning || e.stuff?.done) return false;
  if (e.bed?.items.some(i => i) || e.walker?.load.length || e.agent?.knows.length || e.agent?.trek) return false;
  return !e.agent?.bond.size && !e.walker?.mood.size && !e.agent?.boss;
}

/** Writes something down, with everything it holds. Changes nothing. */
export function write(w: World, e: Entity): Rec {
  const { pos, q } = e.body!,
    s = e.stuff,
    k = e.walker,
    a = e.agent ?? e.mind?.self,
    m = e.mind;
  const r: Rec = {
    id: e.id,
    look: m?.kind === 'mimic' ? 'crate' : e.look,
    name: e.name,
    t: r2(w.t),
    at: [r2(pos.x), r2(pos.y), r2(pos.z)],
  };
  if (m?.kind === 'mimic') r.name = 'crate';
  if (k) r.yaw = r2(k.yaw);
  else r.q = [q.x, q.y, q.z, q.w].map(r3);
  if (e.color) r.color = e.color;
  if (e.touched) r.touched = true;
  if (e.goods) r.goods = true;
  if (e.was !== undefined) r.was = e.was;
  if (e.home) r.home = spot(e.home);
  if (e.item?.owner) r.owner = e.item.owner.id;
  if (e.item?.last) r.last = e.item.last.id;
  if (e.liquid) r.litres = r3(e.liquid.amount);
  if (e.van) r.fuel = r3(e.van.fuel);
  if (e.kilos) r.kilos = r2(e.kilos);
  if (e.gear?.on) r.on = true;
  const bare = e.van?.wheels?.flatMap((o, i) => (o.off ? [i] : []));
  if (bare?.length) r.bare = bare;
  if (e.maker) r.maker = [e.maker.holds, e.maker.due];
  if (s?.burning) r.burning = true;
  if (s && s.left !== s.lasts) r.left = r2(s.left);
  if (s?.done) r.done = r2(s.done);
  if (s && s.wet > 0.01) r.wet = r2(s.wet);
  if (e.bed?.items.some(i => i)) r.bed = e.bed.items.map(i => (i && i !== w.me ? write(w, i) : null));
  if (k && w.with('rope').some(o => o.rope.a && o.rope.b && (o.rope.a.id === e.id || o.rope.b.id === e.id)))
    r.tied = true;
  if (e.rope?.a) r.rope = { a: knotted(e.rope.a), long: r2(e.rope.long) };
  if (e.rope?.b) r.rope!.b = knotted(e.rope.b);
  if (seat(e)) {
    r.inside = seat(e)!.id;
    r.seat = riders(seat(e)!).indexOf(e);
  }
  if (k && m?.kind !== 'mimic') {
    if (e.look === 'person') r.size = Math.round((e.body!.half.y / 0.42) * 1e6) / 1e6;
    if (k.load.length) r.load = k.load.map(i => write(w, i));
    r.walker = {
      walk: r2(k.walk),
      run: r2(k.run),
      carry: k.carry,
      strength: r3(k.strength),
      whole: r3(k.whole),
      out: r2(k.out),
      chill: k.chill,
      temper: Object.fromEntries(Object.entries(k.temper).map(([n, v]) => [n, r2(v)])) as unknown as Temper,
      mood: pairs(k.mood),
    };
    if (k.mortal) r.walker.mortal = true;
  }
  if (a)
    r.agent = {
      home: spot(a.home),
      side: a.side,
      knows: [...a.knows],
      sight: a.sight,
      bond: pairs(a.bond),
      likes: a.likes,
      fears: a.fears,
    };
  if (a?.want) r.agent!.want = { ...a.want, rest: r2(a.want.rest) };
  if (a?.trek) r.agent!.trek = { ...a.trek, via: [...a.trek.via] };
  if (a?.boss) r.agent!.yours = true;
  if (m) r.mind = { kind: m.kind, visitor: m.visitor, kept: r2(m.kept) };
  return r;
}

function body(w: World, r: Rec): Entity {
  const p = { x: r.at[0], z: r.at[2] };
  if (r.mind) return { mimic: make.mimic, guard: make.guard, brute: make.brute }[r.mind.kind](w, p);
  switch (r.look) {
    case 'person':
      return make.person(w, r.name, p, r.size);
    case 'goblin':
      return make.goblin(w, p);
    case 'van':
    case 'bike':
    case 'hauler':
      return make.vehicle(w, r.look, p);
    case 'maker':
      return make.maker(w, p);
    case 'cart':
      return make.cart(w, p);
    case 'bucket':
      return make.bucket(w, p);
    case 'mop':
      return make.mop(w, p);
    case 'rope':
      return make.rope(w, p);
    default:
      return make.thing(w, r.look as 'wood', p);
  }
}

/** Makes something real again from what was written, with everything it holds. */
export function read(w: World, r: Rec): Entity {
  const e = w.known(r.id, () => body(w, r)),
    b = e.body!,
    s = e.stuff!,
    k = e.walker;
  e.name = r.name;
  if (r.color) e.color = r.color;
  if (r.touched) e.touched = true;
  if (r.goods) e.goods = true;
  if (r.was !== undefined) e.was = r.was;
  if (r.home) e.home = { ...r.home };
  if (e.item) {
    e.item.owner = (r.owner !== undefined && w.entities.get(r.owner)) || null;
    e.item.last = (r.last !== undefined && w.entities.get(r.last)) || null;
  }
  if (e.liquid) e.liquid.amount = r.litres ?? 0;
  if (e.van) e.van.fuel = r.fuel ?? 0;
  if (r.on && e.gear) e.gear.on = true;
  e.van?.wheels?.forEach((o, i) => (o.off = r.bare?.includes(i) || undefined));
  if (r.kilos && (e.kilos || e.store)) {
    e.kilos = r.kilos;
    weigh(e);
  }
  if (r.maker) Object.assign(e.maker!, { holds: r.maker[0], due: r.maker[1] });
  if (r.left !== undefined) s.left = r.left;
  if (r.done) s.done = r.done;
  if (r.wet) s.wet = r.wet;
  if (r.burning) {
    s.burning = true;
    s.heat = s.catches;
  }
  if (r.walker && k) {
    const { mood, temper, ...rest } = r.walker;
    Object.assign(k, rest, { temper: { ...temper }, mood: new Map(mood), yaw: r.yaw ?? 0, out: 0 });
    if (r.walker.out > 0) k.strength = Math.max(k.strength, 0.35 * k.whole);
  }
  if (r.agent) {
    const { home, bond, yours, ...rest } = r.agent;
    const self = make.agent(home, {
      ...rest,
      knows: [...rest.knows],
      bond: new Map(bond),
      boss: yours ? w.me : null,
      trek: rest.trek ? structuredClone(rest.trek) : null,
    });
    if (r.mind?.kind !== 'mimic') e.agent = self;
    else {
      e.mind!.self = self;
      if (yours) e.mind!.alarm = 1; // no pretending among friends
    }
  }
  if (r.mind) Object.assign(e.mind!, { visitor: r.mind.visitor, kept: r.mind.kept });
  const [x, y, z] = r.at;
  b.pos.set(x, Math.max(y, w.land.y(x, z) + b.half.y + (k?.lift ?? 0)), z);
  if (r.q) b.q.copy(new Quaternion(...(r.q as [number, number, number, number])).normalize());
  move(w, e, b.pos);
  if (r.q) b.rb.setRotation(b.q, true);
  if (r.rope) {
    Object.assign(e.rope!, structuredClone(r.rope));
    if (r.rope.b) b.rb.setEnabled(false);
  }
  r.load?.forEach(i => hold(e, read(w, i), n => k!.load.push(n)));
  r.bed?.forEach((i, n) => i && hold(e, read(w, i), o => ((e.bed!.items[n] = o), (o.item!.slot = n))));
  w.changed();
  return e;
}

function hold(by: Entity, i: Entity, put: (i: Entity) => void) {
  i.item!.in = by;
  i.body!.rb.setEnabled(false);
  put(i);
}

/** Puts something somewhere else, at rest. */
export function move(w: World, e: Entity, p: P3) {
  const b = e.body!;
  b.pos.set(p.x, p.y, p.z);
  b.pos0.copy(b.pos);
  b.q0.copy(b.q);
  w.put(e);
  b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  b.vel.set(0, 0, 0);
  b.out.set(0, 0, 0);
  b.jolt.set(0, 0, 0);
}

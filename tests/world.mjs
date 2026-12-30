// What goes wrong without anyone noticing. node tests/world.mjs saving, people, same room 1, valleys 1 8, or cost
import { createHash } from 'node:crypto';
import { open } from './load.mjs';

const L = await open(),
  [part, ...args] = process.argv.slice(2);
let bad = 0;
const ok = (name, pass, info = '') => {
  if (!pass) bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}  ${info}`);
};

/** Puts you somewhere, alive. */
const put = ({ w, me }, { x, z }) => {
  L.move(w, me, { x, y: w.land.y(x, z) + 1, z });
  me.walker.strength = 1;
  w.blackout = 0;
};
const visit = (s, p, seconds) => s.step(seconds * 120, () => put(s, p));

/** Dry, open ground, too far from the start for what is there to stay real. */
const faraway = w => {
  const { his, camps, bridge } = w.land.valley;
  for (let k = 0; ; k++) {
    const p = L.anywhere(w.land, 999, k);
    if (Math.hypot(p.x, p.z) < 300 || [his, ...camps, ...bridge].some(o => L.flat(o, p) < 130)) continue;
    if (L.sitesNear(w.land, p, 20).length || w.land.shape(p.x, p.z) < w.land.level(p.x, p.z) + 3) continue;
    if (w.land.firm(p)) return p;
  }
};

/** Every record of everything there is, near and far, also what is held or lies in a bed. */
const everything = w => {
  const all = [],
    near = [...w.entities.values()].filter(e => e.body && (!e.item?.in || L.seat(e))).map(e => L.write(w, e));
  for (const r of [...near, ...[...w.filed].map(id => w.written.get(id))]) L.forEachRec(r, o => all.push(o));
  return all;
};
const twice = w => {
  const ids = everything(w).map(r => r.id);
  return ids.filter((id, i) => ids.indexOf(id) !== i);
};

/** What the browser does: rows by id, of which only the changed ones are written. */
const shelf = () => {
  const rows = new Map(),
    water = new Map();
  let head;
  return {
    put(w) {
      const s = structuredClone(L.save(w));
      head = s.head;
      for (const [id, r] of s.rows) r ? rows.set(id, r) : rows.delete(id);
      for (const [k, l] of s.water) l ? water.set(k, l) : water.delete(k);
    },
    open: () => L.world(structuredClone({ head, recs: [...rows.values()], water: [...water] }), 'again'),
  };
};

/** The first difference between two values, but for rounding. */
const difference = (a, b, path = '') => {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 0.03 ? null : `${path}: ${a} / ${b}`;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object')
    return a === b ? null : `${path}: ${a} / ${b}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const d = difference(a[k], b[k], `${path}.${k}`);
    if (d) return d;
  }
  return null;
};

const parts = {
  /** Things in every state there is come back as they were, from a save and from being far away. */
  saving() {
    const s = L.world(1, 'outside'),
      { w, me } = s,
      k = shelf(),
      at = (x, z, y) => ({ x, y: w.land.y(x, z) + y, z }),
      pal = L.stranger(w, { x: 3, z: 1 }),
      van = L.van(w, { x: -6, z: -6 }),
      truck = L.vehicle(w, 'hauler', { x: 20, z: 12 }),
      can = L.fuel(w, { x: 4, z: 4 }),
      rope = L.rope(w, { x: 8, z: 4 }),
      held = L.wood(w, { x: 1, z: 1 }),
      slab = L.slab(w, { x: 9, z: -9 });
    L.stow(van, L.wood(w, { x: 5, z: 5 }));
    L.take(w, pal, L.crate(w, { x: 5, z: 0 }));
    L.take(w, me, held);
    L.warmTo(w, pal, me, 0.9);
    L.join(w, pal, me);
    L.tie(w, rope, { id: null, p: at(8, 4, 3.5) });
    van.van.fuel = 0.77;
    truck.van.wheels[1].off = true;
    can.kilos = 5;
    L.weigh(can);
    w.water.add({ x: 12, z: -4 }, 3);
    const tree = [...w.land.chunks.values()].flatMap(c => c.boxes).find(b => b.tree).tree;
    L.fell(w, tree, { x: 1, z: 0 }, false);
    w.van = van;
    w.clock = 0.4;
    s.step(120);
    k.put(w);
    const t = k.open(),
      now = new Map(everything(t.w).map(r => [r.id, r])),
      mine = [me, pal, van, truck, can, rope, held, slab].map(e => e.id);
    // Far off, people live the last day again, so only what they are has to match. A trunk comes back as logs
    const kept = ({ t, at, plan, walker, ...r }) => (plan ? r : { ...r, walker, at: at.map(n => n / 5) });
    const wrong = everything(w)
      .filter(r => r.look !== 'trunk')
      .map(r => (now.has(r.id) ? difference(kept(r), kept(now.get(r.id)), r.name) : `${r.name} is gone`))
      .filter(Boolean);
    ok('everything comes back from a save as it was', !wrong.length, `${now.size} things. ${wrong.slice(0, 5)}`);
    ok('once', !twice(t.w).length, twice(t.w).join());
    const same = Math.abs(t.w.clock - w.clock) < 1e-6 && Math.abs(t.w.water.total() - w.water.total()) < 0.05;
    ok('with the time, the water and your van', same && t.w.van.id === van.id);
    ok('and a felled tree stays down', t.w.land.gone.has(tree));

    visit(t, faraway(t.w), 4);
    ok(
      'what you leave is put away',
      [van, truck, slab].every(e => !t.w.entities.has(e.id)),
    );
    visit(t, { x: 0, z: 0 }, 4);
    const back = new Map(everything(t.w).map(r => [r.id, r]));
    ok('and is there when you return', mine.every(id => back.has(id)) && !twice(t.w).length);
    const v = t.w.entities.get(van.id);
    ok('with what was in it', v?.van.fuel === 0.77 && v.bed.items.some(i => i));
  },

  /** People are somewhere, once, whatever you do: save, come and go, or black out. */
  people() {
    let s = L.world(1, 'outside');
    const k = shelf(),
      all = [];
    for (let i = 0; i < 24; i++) {
      const p = { x: Math.sin(i * 2.4) * (20 + i * 3), z: Math.cos(i * 2.4) * (20 + i * 3) },
        e = L.stranger(s.w, p);
      L.warmTo(s.w, e, s.me, 0.9);
      if (i < 3) L.join(s.w, e, s.me);
      all.push(e.id);
    }
    const check = when => {
      const lost = all.filter(id => !s.w.entities.has(id) && !s.w.written.has(id));
      ok(`nobody is lost or doubled ${when}`, !lost.length && !twice(s.w).length, `${lost} ${twice(s.w)}`);
      const seen = new Map();
      for (const e of s.w.entities.values())
        for (const i of [...(e.walker?.load ?? []), ...(e.bed?.items ?? [])])
          if (i) seen.set(i, seen.has(i) || i.dead || i.item.in !== e ? null : e);
      const loose = [...s.w.entities.values()].some(e => e.item?.in && !seen.get(e));
      ok('and what is held has one holder', !loose && ![...seen.values()].includes(null));
    };
    const again = () => (k.put(s.w), (s = k.open()));
    s.step(60);
    again();
    check('in a save');
    const far = faraway(s.w);
    visit(s, far, 8);
    for (const p of [{ x: 0, z: 0 }, far, { x: 30, z: 60 }, { x: 0, z: 0 }]) visit(s, p, 3);
    check('in coming and going');
    s.w.hearth = { ...far };
    s.me.walker.strength = 0;
    s.step(480);
    check('when you black out');
    again();
    check('in a second save');
  },

  /** The same seed gives the same game. Tidying up must not change these numbers. */
  same(scene, seed) {
    const play = () => {
      const { w, step } = L.world(+seed, scene),
        hash = createHash('sha1');
      w.listeners.push(name => hash.update(name));
      const walk = () => Object.assign(w.me.walker.want, { x: Math.sin(w.t / 7), z: Math.cos(w.t / 7), hurry: 1 });
      for (let i = 0; i < 15; i++) {
        step(120, walk);
        for (const e of w.entities.values()) {
          const p = e.body?.pos;
          hash.update(`${e.name} ${p ? [p.x, p.y, p.z].map(n => n.toFixed(4)) : ''} ${e.wet?.amount.toFixed(4) ?? ''}`);
        }
      }
      return hash.digest('hex').slice(0, 12);
    };
    const [a, b] = [play(), play()];
    ok(`${scene} ${seed} goes the same way twice`, a === b, `${a} ${b}`);
  },

  /** Every camp can be reached from the start without his bridge. */
  valleys(from, to) {
    const { phys, R } = L.world(1, 'flatland').w,
      alone = [];
    for (let seed = +from; seed <= +to; seed++) {
      const land = new L.Land(seed, phys, R),
        start = { home: { x: 0, z: 0 } };
      if (land.valley.camps.some(home => !L.between({ land, crossings: [] }, start, { home }))) alone.push(seed);
    }
    ok(`valleys ${from} to ${to} join up`, !alone.length, alone.join());
  },

  /** A step has 8 ms. */
  cost() {
    const time = ({ w, step }, n, before) =>
      Array.from({ length: n }, () => {
        before?.();
        const t = performance.now();
        step(1);
        return performance.now() - t;
      }).sort((a, b) => a - b);
    const crowd = L.world(1, 'flatland');
    for (let i = 0; i < 100; i++) {
      const d = 4 + Math.sqrt(i) * 3;
      L.stranger(crowd.w, { x: Math.sin(i * 2.4) * d, z: Math.cos(i * 2.4) * d });
    }
    crowd.step(360);
    const near = time(crowd, 960)[480];
    ok('a hundred people close by', near < 3, `${near.toFixed(2)} ms, at most 3`);

    const trip = L.world(1, 'outside'),
      { his } = trip.w.land.valley,
      far = Math.hypot(his.x, his.z);
    trip.step(240);
    let gone = 0;
    const all = time(trip, 3600, () => {
      const k = (gone += 15 / 120) / far;
      put(trip, { x: his.x * k, z: his.z * k });
    });
    const slow = all[Math.floor(all.length * 0.998)];
    ok(
      'travelling at the speed of a van',
      slow < 8,
      `${slow.toFixed(2)} ms, at most 8. Worst ${all.at(-1).toFixed(1)}`,
    );
  },
};
parts[part](...args);
await L.close();
process.exit(bad ? 1 : 0);

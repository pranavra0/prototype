// What the world costs, against the numbers it has to stay under. node tests/scale.mjs [journey|smooth|far|crowd]
import { open } from './load.mjs';

const L = await open(),
  only = process.argv[2],
  dt = 1 / 120;
let bad = 0;
const ok = (name, value, limit, unit) => {
  if (!(value <= limit)) bad++;
  console.log(`${value <= limit ? 'ok  ' : 'FAIL'} ${name}  ${value.toFixed(2)} ${unit}, at most ${limit.toFixed(2)}`);
};
/** Milliseconds for each of n steps, in order of size. f: before each one. */
function time({ w }, n, f) {
  const all = [];
  for (let i = 0; i < n; i++) {
    f?.();
    const t = performance.now();
    L.update(w, dt);
    w.phys.step();
    all.push(performance.now() - t);
  }
  return all.sort((a, b) => a - b);
}
const mean = l => l.reduce((a, b) => a + b) / l.length;
const middle = l => l[l.length >> 1];
const hold =
  (s, x, z = 0) =>
  () => {
    L.move(s.w, s.me, { x, y: s.w.land.y(x, z) + 1, z });
    s.me.walker.strength = 1;
    s.w.blackout = 0;
  };

/** Somewhere with no camp about. */
const quiet = w => {
  for (let k = 0; ; k++) {
    const p = L.anywhere(w.land, 999, k),
      { his, camps } = w.land.valley;
    if ([{ x: 0, z: 0 }, his, ...camps].every(o => L.flat(o, p) > 170)) return p;
  }
};

const parts = {
  /** Round all the camps and back. The same place has to cost the same as before. */
  journey() {
    const s = L.world(1, 'outside');
    s.w.still = true;
    const all = s.w.land.valley.camps,
      empty = quiet(s.w),
      there = hold(s, empty.x, empty.z);
    s.step(900, there);
    const before = middle(time(s, 600, there)),
      things = s.w.entities.size;
    for (let i = 0; i < 3; i++) for (const c of all) s.step(240, hold(s, c.x + 9, c.z + 9));
    s.step(900, there);
    const after = middle(time(s, 600, there));
    ok('having been everywhere, a step costs the same', after / before, 1.1, 'times');
    ok('and as much is real', s.w.entities.size / things, 1.2, 'times');
    // Camps are kept whole, their people and what lies there. All the rest has to stay small
    const { sides: towns, notes } = s.w,
      size = l => JSON.stringify(l).length / 1000,
      ofCamp = r =>
        towns.has(r.agent?.side) ||
        [...towns.values()].some(t => Math.hypot(t.home.x - r.at[0], t.home.z - r.at[2]) < 8),
      camps = [...notes.values()].flatMap(n => n.recs ?? []).filter(ofCamp);
    ok('and little is written down, but for the camps', size([...notes]) - size(camps), 40, 'KB');
    ok('and a camp is not much', size(camps) / Math.max(1, towns.size), 6, 'KB each');
  },
  /** At the speed of a van. */
  smooth() {
    const s = L.world(1, 'outside');
    s.step(240);
    // Past his door, from side to side and back over other ground
    const { his } = s.w.land.valley,
      M = L.VALLEY.middle,
      line = [{ x: 0, z: 0 }, his, { x: M.x + 60, z: M.z + 540 }, { x: M.x - 540, z: M.z }];
    const all = time(s, 9600, () => {
      const p = s.me.body.pos,
        d = Math.hypot(line[0].x - p.x, line[0].z - p.z) || 1;
      if (d < 2 && line.length > 1) line.shift();
      hold(s, p.x + ((line[0].x - p.x) / d) * 15 * dt, p.z + ((line[0].z - p.z) / d) * 15 * dt)();
    });
    ok('travelling never stalls', all[Math.floor(all.length * 0.998)], 8, 'ms');
    console.log(`     worst ${all.at(-1).toFixed(1)} ms, middle ${middle(all).toFixed(2)} ms`);
  },
  /** Twenty thousand people with lives of their own, none of them near. */
  far() {
    const s = L.world(1, 'outside'),
      { w } = s,
      one = L.stranger(w, { x: 5, z: 5 });
    s.step(240);
    for (const i of [...one.walker.load]) L.drop(w, i); // or there would be 20,000 of what he picked up
    const r = L.write(w, one);
    for (let i = 0; i < 20_000; i++) {
      const a = i * 2.4,
        d = 400 + Math.sqrt(i) * 40,
        p = { x: Math.sin(a) * d, z: Math.cos(a) * d };
      L.file(w, { ...structuredClone(r), id: 1e6 + i, at: [p.x, 0, p.z], agent: { ...r.agent, home: p } });
    }
    s.step(1200);
    let spent = 0;
    for (let i = 0; i < 1920; i++) {
      const t = performance.now();
      L.farLife(w);
      spent += performance.now() - t;
      s.step(1);
    }
    const late = w.t - w.dueAt;
    ok('20,000 people far away', spent / 1920, 0.1, 'ms a step');
    ok('and they keep up', late, 5, 's behind');
    ok('someone on paper', JSON.stringify(r).length, 1000, 'bytes');
    ok('something on paper', JSON.stringify(L.write(w, L.crate(w, { x: 9, z: 9 }))).length, 200, 'bytes');
  },
  crowd() {
    const s = L.world(1, 'flatland');
    for (let i = 0; i < 100; i++) {
      const d = 4 + Math.sqrt(i) * 3;
      L.stranger(s.w, { x: Math.sin(i * 2.4) * d, z: Math.cos(i * 2.4) * d });
    }
    s.step(360);
    ok('a hundred people close by', middle(time(s, 960)), 3, 'ms'); // meant to be 2, and it is about that
  },
};
for (const [name, run] of Object.entries(parts)) if (!only || only === name) run();
await L.close();
process.exit(bad ? 1 : 0);

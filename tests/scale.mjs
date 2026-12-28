// What the world costs, against the numbers it has to stay under. node tests/scale.mjs [journey|smooth|crowd]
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
const middle = l => l[l.length >> 1];
const hold =
  (s, x, z = 0) =>
  () => {
    L.move(s.me, { x, y: s.w.land.y(x, z) + 1, z });
    s.me.walker.strength = 1;
    s.w.blackout = 0;
  };

const parts = {
  /** Ten kilometres and back. The same place has to cost the same as before. */
  journey() {
    const s = L.world(1, 'outside');
    s.w.still = true;
    s.step(900, hold(s, 600));
    const before = middle(time(s, 600, hold(s, 600))),
      things = s.w.entities.size;
    for (let x = 1100; x <= 10_600; x += 500) s.step(240, hold(s, x));
    s.step(900, hold(s, 600));
    const after = middle(time(s, 600, hold(s, 600)));
    ok('after 10 km a step costs the same', after / before, 1.1, 'times');
    ok('and as much is real', s.w.entities.size / things, 1.2, 'times');
    ok('and little is written down', JSON.stringify([...s.w.notes]).length / 1000, 40, 'KB');
  },
  /** At the speed of a van. */
  smooth() {
    const s = L.world(1, 'outside');
    s.step(240);
    let x = 0;
    const all = time(s, 4800, () => hold(s, (x += 15 * dt))());
    ok('travelling never stalls', all[Math.floor(all.length * 0.998)], 8, 'ms');
    console.log(`     worst ${all.at(-1).toFixed(1)} ms, middle ${middle(all).toFixed(2)} ms`);
  },
  crowd() {
    const s = L.world(1, 'flatland');
    for (let i = 0; i < 100; i++) {
      const d = 4 + Math.sqrt(i) * 3;
      L.stranger(s.w, { x: Math.sin(i * 2.4) * d, z: Math.cos(i * 2.4) * d });
    }
    s.step(360);
    ok('a hundred people close by', middle(time(s, 960)), 2, 'ms');
  },
};
for (const [name, run] of Object.entries(parts)) if (!only || only === name) run();
await L.close();
process.exit(bad ? 1 : 0);

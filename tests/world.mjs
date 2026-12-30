// What goes wrong without anyone noticing. node tests/world.mjs same 1, far, afloat, sled, or cost
import { createHash } from 'node:crypto';
import { open } from './load.mjs';

const L = await open(),
  [part, ...args] = process.argv.slice(2);
let bad = 0;
const ok = (name, pass, info = '') => {
  if (!pass) bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}  ${info}`);
};
const put = (w, e, x, y, z) => {
  e.body.pos.set(x, y, z);
  w.put(e);
  e.body.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
};
/** Lies square, to see which way it goes from there. */
const square = e => {
  e.body.q.identity();
  e.body.rb.setRotation(e.body.q, true);
};
/** Ties new ones to something, at these places of it. */
const attach = (w, look, to, spots) =>
  spots.map(([x, y, z]) => {
    const e = L.thing(w, look, { x: to.body.pos.x + 6, z: to.body.pos.z }),
      p = to.body.pos;
    e.body.q.identity();
    L.attach(w, L.thing(w, 'rope', to.body.pos), e, to, { x: p.x + x, y: p.y + y, z: p.z + z });
    return e;
  });
const walk = w => () => Object.assign(w.me.walker.want, { x: Math.sin(w.t / 7), z: Math.cos(w.t / 7), hurry: 1 });

const parts = {
  /** The same seed gives the same game. Tidying up must not change that. */
  same(seed) {
    const play = () => {
      const { w, step, free } = L.world(+seed),
        hash = createHash('sha1');
      w.listeners.push(name => hash.update(name));
      for (let i = 0; i < 12; i++) {
        step(120, walk(w));
        for (const e of w.entities.values())
          hash.update(e.name + [e.body.pos.x, e.body.pos.y, e.body.pos.z].map(n => n.toFixed(4)));
      }
      free();
      return hash.digest('hex').slice(0, 12);
    };
    const [a, b] = [play(), play()];
    ok(`${seed} goes the same way twice`, a === b, `${a} ${b}`);
  },

  /** However far they go there is land under them, no more of it than before, and it is the same when they come back. */
  far() {
    const { w, me, step } = L.world(1),
      many = w.land.chunks.size,
      { x, z } = w.load.body.pos,
      high = w.land.y(x, z + 30);
    for (const d of [60, 400, 5000, 30]) {
      for (const e of [me, w.load, ...w.with('agent')]) put(w, e, x + e.id, w.land.shape(x + e.id, z + d) + 1.5, z + d);
      step(120);
      const p = w.load.body.pos;
      ok(`${d} m on`, w.land.chunkAt(p.x, p.z) && p.y > w.land.y(p.x, p.z), `${w.land.chunks.size} squares`);
      ok(
        `${d} m on it is no bigger`,
        w.land.chunks.size <= many + 9 && w.entities.size < 400,
        `${w.entities.size} things`,
      );
    }
    ok('it is the same as before', w.land.y(x, z + 30) === high);
  },

  /** The load sinks, and enough barrels hold it up. */
  afloat() {
    const { w, me, step } = L.world(1),
      { x } = me.body.pos;
    let { z } = me.body.pos;
    while (w.land.depth(x, z) < 1.4) z++;
    const deep = barrels => {
      square(w.load);
      put(w, w.load, x, w.land.level(x, z) + 0.8, z);
      attach(w, 'drum', w.load, barrels);
      step(360);
      const p = w.load.body.pos;
      return w.land.level(p.x, p.z) - p.y;
    };
    const [bare, held] = [deep([]), deep([-0.6, 0.6].flatMap(a => [-2, 2].map(b => [a, 0, b])))];
    ok('it sinks', bare > 0.5, bare.toFixed(2));
    ok('and with barrels it floats', held < 0.4, held.toFixed(2));
  },

  /** On logs it goes lengthwise, and hardly sideways. */
  sled() {
    const { w, step } = L.world(1);
    square(w.load);
    step(60);
    attach(w, 'log', w.load, [
      [0, -0.41, 0.3],
      [0, -0.41, -0.3],
    ]);
    step(120);
    const slide = (x, z) => {
        const from = w.load.body.pos.clone();
        for (const e of L.whole(w.load)) e.body.rb.setLinvel({ x, y: 0, z }, true);
        step(180);
        return from.distanceTo(w.load.body.pos);
      },
      [along, across] = [slide(4, 0), slide(0, 4)];
    ok('a sled runs forwards', along > across * 3, `${along.toFixed(2)} m, and ${across.toFixed(2)} m sideways`);
  },

  /** A step has 8 ms. */
  cost() {
    const { w, step } = L.world(1);
    step(240);
    const all = Array.from({ length: 960 }, () => {
      const t = performance.now();
      step(1, walk(w));
      return performance.now() - t;
    }).sort((a, b) => a - b);
    ok('on the way', all[480] < 5, `${all[480].toFixed(2)} ms, at most 5. Worst ${all.at(-1).toFixed(1)}`);
  },
};
parts[part](...args);
await L.close();
process.exit(bad ? 1 : 0);

// What goes wrong without anyone noticing. node tests/world.mjs same spill 1, scenes 1 10, goals, or cost
import { createHash } from 'node:crypto';
import { open } from './load.mjs';

const L = await open(),
  [part, ...args] = process.argv.slice(2);
let bad = 0;
const ok = (name, pass, info = '') => {
  if (!pass) bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}  ${info}`);
};
const put = (w, e, x, z, y = w.land.y(x, z) + 1) => {
  e.body.pos.set(x, y, z);
  w.put(e);
};

const parts = {
  /** The same seed gives the same game. Tidying up must not change that. */
  same(scene, seed) {
    const play = () => {
      const { w, step, free } = L.world(+seed, scene),
        hash = createHash('sha1');
      w.listeners.push(name => hash.update(name));
      const walk = () => Object.assign(w.me.walker.want, { x: Math.sin(w.t / 7), z: Math.cos(w.t / 7), hurry: 1 });
      for (let i = 0; i < 12; i++) {
        step(120, walk);
        for (const e of w.entities.values()) {
          const p = e.body?.pos;
          hash.update(`${e.name} ${p ? [p.x, p.y, p.z].map(n => n.toFixed(4)) : ''} ${e.wet?.amount.toFixed(4) ?? ''}`);
        }
      }
      free();
      return hash.digest('hex').slice(0, 12);
    };
    const [a, b] = [play(), play()];
    ok(`${scene} ${seed} goes the same way twice`, a === b, `${a} ${b}`);
  },

  /** Whatever comes up holds together by itself, and is not over before it has begun. */
  scenes(from, to) {
    const all = [];
    for (let seed = +from; seed <= +to; seed++) all.push(['random', seed]);
    if (+from === 1) for (const name of Object.keys(L.SCENES)) all.push([name, 1]);
    for (const [name, seed] of all) {
      const { w, step, free } = L.world(seed, name);
      step(120 * 6);
      const astray = w
        .with('body')
        .filter(e => !e.item?.in && !(w.land.inside(e.body.pos, -2) && Math.abs(e.body.pos.y) < 40))
        .map(e => e.name);
      ok(`${name} ${seed}: everything is somewhere`, !astray.length, astray.join());
      const over = w.goals.filter(g => g.verdict !== 'on').map(g => g.say);
      ok(`${name} ${seed}: there is still something to do`, !over.length, over.join());
      free();
    }
  },

  /** Each goal is decided by how things are, and by nothing else. */
  goals() {
    const { w, me, step } = L.world(1, 'room'),
      { bring, defeat, getOut, keepSafe, getTo, stop, wreck } = L,
      tower = w.land.boxes.map(b => b.id),
      top = { x: 9, z: 9, on: Math.max(...w.land.boxes.map(b => b.y + b.h / 2)) },
      still = { tidy: 0, nosy: 0, greed: 0 },
      crate = L.thing(w, 'crate', { x: -9, z: -9 }),
      foe = L.hostile(w, L.stranger(w, { x: -16, z: 16 }, 'theirs', still)),
      ward = L.stranger(w, { x: 16, z: -16 }, '', still),
      goals = {
        reach: getTo(top, 'the top'),
        bring: bring(crate, { x: 0, z: -9 }, 'it', 'there'),
        defeat: defeat([foe]),
        keep: keepSafe(ward, 1e9),
        stop: stop(ward, { x: 16, z: 0 }, 1e9),
        out: getOut({ x: 0, z: 0 }, 22),
        wreck: wreck(tower, top, 'it'),
      },
      is = (name, verdict, when) => {
        step(90);
        ok(`${name} is ${verdict} ${when}`, goals[name].verdict === verdict, goals[name].verdict);
      };
    w.goals = Object.values(goals);
    for (const name in goals) is(name, 'on', 'at first');
    put(w, me, 9, 9, w.land.y(9, 9) + 1);
    is('reach', 'on', 'below it');
    put(w, me, 9, 9, top.on + 0.8);
    is('reach', 'won', 'on top of it');
    put(w, crate, 0, -9);
    is('bring', 'won', 'once it is there');
    foe.walker.out = 5;
    is('defeat', 'won', 'when nobody is left standing');
    put(w, ward, 16, 0);
    is('stop', 'lost', 'when they get there');
    ward.walker.out = 5;
    is('keep', 'lost', 'when they are out');
    put(w, me, 22, 8);
    is('out', 'won', 'outside');
    for (const id of tower.slice(0, 4)) w.land.uproot(id);
    w.shaky = true;
    is('wreck', 'won', 'when what held it up is gone');
  },

  /** A step has 8 ms. */
  cost() {
    const { w, step } = L.world(1, 'room');
    for (let i = 0; i < 40; i++) {
      const d = 3 + Math.sqrt(i) * 2.6;
      L.stranger(w, { x: Math.sin(i * 2.4) * d, z: Math.cos(i * 2.4) * d });
    }
    for (let i = 0; i < 40; i++)
      L.ALL[Object.keys(L.THINGS)[i % 18]](w, { x: ((i % 8) - 4) * 4.5, z: (Math.floor(i / 8) - 2) * 7 });
    for (let i = 0; i < 400; i++) w.pools.add({ x: (i % 20) * 0.4, z: Math.floor(i / 20) * 0.4 }, 'fuel', 0.2);
    step(240);
    const all = Array.from({ length: 960 }, () => {
      const t = performance.now();
      step(1);
      return performance.now() - t;
    }).sort((a, b) => a - b);
    ok('a crowd in a mess', all[480] < 4, `${all[480].toFixed(2)} ms, at most 4. Worst ${all.at(-1).toFixed(1)}`);
  },
};
parts[part](...args);
await L.close();
process.exit(bad ? 1 : 0);

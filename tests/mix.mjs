// Puts things together with nobody acting, and looks at what comes of it. node tests/mix.mjs
// What has to happen is in MUST. All that happens is printed, so a pair that should do something and does not is easy to spot.
import { open } from './load.mjs';
const L = await open();
let bad = 0;

const { shape } = L.Land.prototype;
/** Flat ground with nobody near. In `river`, a pool 2.5 m deep under x > 40. */
function empty(wet) {
  L.Land.prototype.shape = function (x, z) {
    return this.plain ? (wet && x > 40 ? -2.5 : 0) : shape.call(this, x, z);
  };
  const s = L.world(1, 'flatland');
  L.Land.prototype.shape = shape;
  if (wet) s.w.land.level = () => -0.05;
  return s;
}
/** Let go of from a metre up. */
function drop(w, e, x, z, lying = false) {
  const { pos, rb, half, q } = e.body;
  pos.set(x, half.y + 1, z);
  if (lying) q.set(Math.SQRT1_2, 0, 0, Math.SQRT1_2);
  rb.setRotation(q, true);
  w.put(e);
}

const PLACES = {
  ground: () => {},
  river: () => {},
  puddle: w => {
    for (let x = -1; x <= 1; x += 0.4) for (let z = -1; z <= 1; z += 0.4) w.water.add({ x: x + 30, z: z + 30 }, 0.3);
  },
  fire: w => {
    for (const [x, z] of [
      [0.7, 0],
      [-0.7, 0],
      [0, 0.7],
    ])
      L.light(w, L.wood(w, { x: 30 + x, z: 30 + z }));
  },
};
const THINGS = {
  wood: L.wood,
  food: L.food,
  fuel: L.fuel,
  crate: L.crate,
  beam: L.beam,
  slab: L.slab,
  rope: L.rope,
  mop: L.mop,
  bucket: (w, p) => L.bucket(w, p, 0),
  'full bucket': (w, p) => L.bucket(w, p, 7),
  person: (w, p) => L.stranger(w, p, undefined, 1),
  guard: L.guard,
  bike: (w, p) => L.vehicle(w, 'bike', p),
};
const MUST = {
  ground: {
    wood: ['sounds of wood'],
    fuel: ['sounds of metal'],
    crate: ['sounds of wood'],
    beam: ['sounds of wood'],
    slab: ['sounds of stone'],
    rope: ['sounds of cloth'],
    bucket: ['sounds of metal'],
  },
  river: {
    wood: ['wet', 'floats'],
    food: ['wet'],
    crate: ['wet', 'floats'],
    beam: ['wet', 'floats'],
    slab: ['wet', 'sinks', 'sounds of water'],
    rope: ['wet'],
    mop: ['fills'],
    bucket: ['fills'],
    person: ['wet'],
    guard: ['hurt'],
  },
  puddle: { wood: ['wet'], food: ['wet'], mop: ['fills'], guard: ['hurt'] },
  fire: {
    wood: ['burns'],
    food: ['cooks'],
    fuel: ['gone'],
    crate: ['burns'],
    beam: ['burns'],
    rope: ['burns'],
    'full bucket': ['puts it out'],
  },
};

for (const [place, make] of Object.entries(PLACES)) {
  for (const [name, thing] of Object.entries(THINGS)) {
    const s = empty(place === 'river'),
      { w } = s,
      at = place === 'river' ? { x: 60, z: 30 } : { x: 30, z: 30 };
    make(w);
    const fires = w.burning().length,
      e = thing(w, at),
      seen = new Set(),
      had = e.liquid?.amount ?? 0,
      life = e.walker?.strength;
    w.listeners.push((name, d) => name === 'sound' && d.id === e.id && seen.add(`sounds of ${d.of[0]}`));
    drop(w, e, at.x, at.z, !!e.pail);
    for (let i = 0; i < 25 * 12; i++) {
      s.step(10);
      if (e.dead) seen.add('gone');
      if (e.stuff?.wet > 0.5) seen.add('wet');
      if (e.stuff?.burning) seen.add('burns');
      if (e.stuff?.done > 0) seen.add('cooks');
      if (e.liquid && e.liquid.amount > had + 0.5) seen.add('fills');
      if (e.liquid && e.liquid.amount < had - 0.5) seen.add('spills');
      if (e.walker && e.walker.strength < life - 0.05) seen.add('hurt');
      if (i < 25 && fires && w.burning().length < fires) seen.add('puts it out');
    }
    if (place === 'river' && !e.dead) seen.add(e.body.pos.y > -0.8 ? 'floats' : 'sinks');
    const missing = (MUST[place][name] ?? []).filter(x => !seen.has(x));
    if (missing.length) bad++;
    console.log(
      `${missing.length ? 'FAIL' : 'ok  '} ${name} + ${place}: ${[...seen].join(', ') || 'nothing'}`,
      missing.length ? ` (should: ${missing.join(', ')})` : '',
    );
  }
}
await L.close();
console.log(bad ? `${bad} failed` : 'all as it should be');
process.exit(bad ? 1 : 0);

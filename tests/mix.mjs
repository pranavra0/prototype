// Puts things together with nobody acting, and looks at what comes of it. node tests/mix.mjs
// What has to happen is in MUST. All that happens is printed, so a pair that should do something and does not is easy to spot.
import { open } from './load.mjs';
const L = await open();
let bad = 0,
  block = 0;
const [part = 0, of = 1] = process.argv.slice(2).map(Number), // a share of it: node tests/mix.mjs 0 3
  mine = () => block++ % of === part;

const near = (a, b, by = 0.05) => Math.abs(a - b) < by;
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
  ...Object.fromEntries(
    ['drum', 'tarp', 'lifter', 'lamp', 'siren', 'winch', 'wheel', 'carcass', 'hull'].map(k => [
      k,
      (w, p) => L.thing(w, k, p),
    ]),
  ),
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
    drum: ['fills', 'floats'],
    tarp: ['wet', 'floats'],
    wheel: ['floats'],
    lifter: ['sinks'],
    lamp: ['sinks'],
    siren: ['sinks'],
    winch: ['sinks'],
    carcass: ['floats'],
    hull: ['sinks'],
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
    tarp: ['puts it out'],
    wheel: ['burns'],
    carcass: ['burns'],
    'full bucket': ['puts it out'],
  },
};

for (const [place, make] of Object.entries(PLACES)) {
  for (const [name, thing] of Object.entries(THINGS)) {
    if (!mine()) continue;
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
// The old machine makes little ones of fuel, and of nothing else, however it got in its mouth.
for (const [name, some] of [
  ['fuel', 1],
  ['tank', 1],
  ['crate', 0],
]) {
  if (!mine()) continue;
  const s = empty(),
    { w } = s,
    p = L.mouth(L.maker(w, { x: 30, z: 30 })),
    e = L.thing(w, name, p);
  drop(w, e, p.x, p.z);
  s.step(120 * 18);
  const n = w.with('agent').filter(o => o.look === 'goblin').length,
    ok = some ? n > 0 && (name === 'fuel' ? e.dead : near(e.kilos, 110 - 20 * 2.4)) : !n;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} + machine: ${n} little ones`);
}
// Fuel that lies at the hole in the back of a vehicle runs in. What does not fit stays, and nothing is lost on the way.
for (const [kind, name, had, off] of [
  ['van', 'fuel', 0.1, 0],
  ['bike', 'fuel', 0.8, 0], // there is only room for half of it
  ['hauler', 'tank', 0, 0],
  ['van', 'fuel', 0.1, 3], // too far
]) {
  if (!mine()) continue;
  const s = empty(),
    { w } = s,
    v = L.vehicle(w, kind, { x: 30, z: 30 });
  v.van.fuel = had;
  s.step(120);
  const p = L.intake(v),
    e = L.thing(w, name, p),
    all = e.kilos + had * 30;
  drop(w, e, p.x, p.z - off);
  s.step(240);
  const left = e.dead ? 0 : e.kilos,
    ok =
      near(v.van.fuel * 30 + left, all, 0.2) &&
      (off ? near(left, all - had * 30) : near(left, Math.max(0, all - 30), 0.2));
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} at a ${kind}${off ? ', too far' : ''}: ${left.toFixed(1)} kilos left`);
}
// Two that could have it: the older one is served first.
if (mine()) {
  const s = empty(),
    { w } = s,
    [a, b] = [0, Math.PI].map((yaw, i) => L.vehicle(w, 'bike', { x: 30, z: 30 + i * -2.9 }, yaw));
  a.van.fuel = b.van.fuel = 0.8;
  s.step(120);
  const e = L.fuel(w, { x: 30, z: 28.55 });
  drop(w, e, 30, 28.55);
  s.step(240);
  const ok = near(a.van.fuel, 1) && near(b.van.fuel, 1) && near(e.kilos, 0, 0.2) === e.dead;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} fuel between two bikes: ${a.van.fuel.toFixed(2)} and ${b.van.fuel.toFixed(2)}`);
}
const says = (ok, what) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
const at = { x: 30, z: 30 };
/** On its edge beside them, and held up over them. */
function stood(w, yaw, d = 1.4) {
  const e = L.thing(w, 'slab', { x: 30 + Math.sin(yaw) * d, z: 30 + Math.cos(yaw) * d }, yaw),
    { half, q, pos, rb } = e.body;
  q.setFromAxisAngle(new L.w3(0, 1, 0), yaw).multiply(q.clone().setFromAxisAngle(new L.w3(1, 0, 0), Math.PI / 2));
  pos.y = half.z;
  rb.setRotation(q, true);
  w.put(e);
  rb.setBodyType(w.R.RigidBodyType.Fixed, true);
}
function over(w, kind) {
  const e = L.thing(w, kind, at);
  e.body.pos.y = 3;
  w.put(e);
  e.body.rb.setBodyType(w.R.RigidBodyType.Fixed, true);
}
// Fuel that lies on an open drum runs in, and out again into a vehicle. Then it goes off like any other.
if (mine()) {
  const s = empty(),
    { w } = s,
    d = L.thing(w, 'drum', at),
    f = L.fuel(w, { x: 33, z: 30 });
  s.step(120);
  drop(w, f, 30, 30);
  f.body.pos.y = 1.3;
  w.put(f);
  s.step(240);
  const had = d.kilos ?? 0,
    v = L.vehicle(w, 'van', { x: 40, z: 30 });
  v.van.fuel = 0;
  s.step(120);
  const p = L.intake(v);
  drop(w, d, p.x, p.z - 0.2);
  s.step(240);
  says(
    f.dead && near(had, 12) && near(v.van.fuel * 30, 12, 0.2),
    `fuel, drum, van: ${had} in, ${(v.van.fuel * 30).toFixed(1)} out`,
  );
}
// A lifter holds up what it is tied to or lies in, and no more than it can.
for (const [name, high] of [
  ['slab', true],
  ['hauler', false],
]) {
  if (!mine()) continue;
  const s = empty(),
    { w } = s,
    e = name === 'hauler' ? L.vehicle(w, name, at) : L.thing(w, name, at, 0, 0);
  s.step(120);
  const l = L.thing(w, 'lifter', at, 0.3);
  if (name === 'hauler') L.stow(e, l);
  else {
    const r = (s.step(60), L.rope(w, { x: 33, z: 33 }));
    L.tie(w, r, { id: e.id, p: { x: 0, y: 0.12, z: 0 } });
    L.tie(w, r, { id: l.id, p: { x: 0, y: -0.1, z: 0 } });
  }
  const was = e.body.pos.y;
  l.gear.on = true;
  s.step(360);
  const up = e.body.pos.y - was;
  says(high ? up > 0.2 : up < 0.3, `${name} and a lifter: ${up.toFixed(2)} m higher`);
}
// Two of them in the back of a dead van
if (mine()) {
  const s = empty(),
    { w } = s,
    v = L.vehicle(w, 'van', at),
    was = (s.step(120), v.body.pos.y);
  for (let i = 0; i < 3; i++) {
    const l = L.thing(w, 'lifter', { x: 35 + i, z: 30 });
    L.stow(v, l);
    l.gear.on = true;
  }
  s.step(360);
  says(v.body.pos.y - was > 0.2, `three lifters in a dead van: ${(v.body.pos.y - was).toFixed(2)} m higher`);
}
// Cloth comes down slowly, and so does whoever has it.
for (const name of ['tarp', 'crate']) {
  if (!mine()) continue;
  const s = empty(),
    { w } = s,
    e = L.thing(w, name, at);
  e.body.pos.y = 12;
  w.put(e);
  let n = 0;
  while (e.body.pos.y > 1 && n++ < 3000) s.step(1);
  const who = L.stranger(w, { x: 60, z: 30 }, undefined, 1),
    i = L.thing(w, name, { x: 60, z: 31 }),
    life = who.walker.strength;
  L.take(w, who, i);
  who.body.pos.y = 12;
  w.put(who);
  s.step(400);
  const hurt = life - who.walker.strength > 0.1 || !!who.dead,
    slow = n > 200;
  says(
    name === 'tarp' ? slow && !hurt : !slow && hurt,
    `${name}, twelve metres down: ${(n / 120).toFixed(1)} s, ${hurt ? 'hurt' : 'not hurt'}`,
  );
}
// A winch between a tree or a peg and something heavy
if (mine()) {
  const s = empty(),
    { w } = s,
    v = L.vehicle(w, 'van', at),
    r = L.thing(w, 'winch', { x: 36, z: 30 });
  s.step(120);
  L.tie(w, r, { id: null, p: { x: 30, y: 0.3, z: 42 } });
  L.tie(w, r, { id: v.id, p: { x: 0, y: 0, z: 2.1 } });
  r.gear.on = true;
  s.step(120 * 8);
  says(v.body.pos.z > 32 && !r.dead, `van on a winch: ${(v.body.pos.z - 30).toFixed(1)} m along`);
}
// A lone wheel goes on a hub that is off the ground. With one missing that corner is down, until something holds it up.
for (const up of [true, false]) {
  if (!mine()) continue;
  const s = empty(),
    { w } = s,
    v = L.vehicle(w, 'hauler', at);
  v.van.wheels[2].off = true;
  if (up) {
    const l = L.thing(w, 'lifter', { x: 40, z: 30 });
    v.bed.items[12] = l; // at the back, on that side
    Object.assign(l.item, { in: v, slot: 12 });
    l.body.rb.setEnabled(false);
    l.gear.on = true;
  }
  s.step(300);
  const e = L.thing(w, 'wheel', L.hub(v, 2, 0.3), 0, 0);
  s.step(120);
  const on = !v.van.wheels[2].off;
  says(
    on === up && !!e.dead === up,
    `wheel at a hub ${up ? 'with a lifter there' : 'on the ground'}: ${on ? 'on' : 'not on'}`,
  );
}
// Three people who hold that corner have it off the ground, and one does not.
for (const n of [1, 3]) {
  if (!mine()) continue;
  const s = empty(),
    { w } = s,
    v = L.vehicle(w, 'hauler', at);
  v.van.wheels[2].off = true;
  s.step(300);
  for (let i = 0; i < n; i++) {
    const q = L.hub(v, 2, 0.6),
      e = L.stranger(w, { x: q.x, z: q.z + [0, -0.7, 0.7][i] }, undefined, 1);
    e.agent = undefined;
    w.changed();
    s.step(20);
    L.grab(e, v);
  }
  s.step(300);
  const up = L.clear(w, v, 2);
  says(up === n > 1, `${n} at the corner of a hauler: ${up ? 'up' : 'down'}`);
}
// It howls until somebody sees to it
if (mine()) {
  const s = empty(),
    { w } = s,
    e = L.thing(w, 'siren', at),
    b = L.brute(w, { x: 60, z: 30 }),
    was = 30;
  e.gear.on = true;
  s.step(120 * 8);
  const d = Math.hypot(b.body.pos.x - 30, b.body.pos.z - 30);
  says(d < was - 5, `siren and a brute: ${d.toFixed(0)} m off, was ${was}`);
}
// Anything that is in the way of the wind keeps it off, whoever put it there. Half as cold, but no warmer.
for (const [name, build, out] of [
  ['nothing', () => {}, false],
  ['a slab on one side', w => stood(w, 0), false],
  ['a slab on two sides', w => (stood(w, 0), stood(w, Math.PI / 2)), true],
  ['a slab overhead', w => over(w, 'slab'), true],
  ['a tarp overhead', w => over(w, 'tarp'), true],
  ['the seat of a van', (w, e) => L.sit(L.vehicle(w, 'van', at), e), true],
]) {
  if (!mine()) continue;
  const { w, step } = empty(),
    e = w.me; // the only one who stays put
  L.move(w, e, { ...at, y: 0.8 });
  w.clock = 0.75;
  step(60);
  build(w, e);
  step(70);
  const was = e.walker.strength;
  step(600);
  const lost = (was - e.walker.strength) / (e.walker.whole ?? 1);
  says(
    near(lost * 1000, out ? 11.75 : 23.5, 1),
    `out of the wind, ${name}: ${(lost * 1000).toFixed(1)} lost in five seconds`,
  );
}
// ---------- who knows what ----------
/** Somebody of a side, who stays where they are. */
const of_ = (w, side, x, z) => {
  const e = L.stranger(w, { x, z }, undefined, 1);
  e.agent.side = side;
  e.agent.want = null;
  return e;
};
/** Two sides with their fires far off. */
const sides = w => {
  for (const [i, id] of ['a', 'b'].entries())
    L.shell(w, {
      id,
      x: 200 + i * 100,
      z: 200,
      sign: { shape: 'x', color: '#fff' },
      makes: 'wood',
      none: 'food',
      mast: null,
    });
  return w.sides;
};
const tells = (w, e) => e.agent.knows.map(id => w.facts.get(id));
// Whoever sees it knows who it was. Behind a wall they do not.
for (const wall of [false, true]) {
  if (!mine()) continue;
  const { w, step } = empty();
  sides(w);
  L.move(w, w.me, { x: 30, y: 0.8, z: 30 });
  const hit = of_(w, 'a', 31, 30),
    saw = of_(w, 'b', 30, 37);
  if (wall) stood(w, 0, 3.5);
  step(2);
  L.hurt(w, hit, 0.3, w.me);
  const [f] = tells(w, saw);
  says(
    wall ? !f : f?.by === 'you' && f.what === 'hurt',
    `you hit somebody${wall ? ' behind a wall' : ''}: ${f ? 'seen, by ' + f.by : 'nobody saw'}`,
  );
}
// They see it happen, but not who did it: then they do not know
if (mine()) {
  const { w, step } = empty();
  sides(w);
  L.move(w, w.me, { x: 30, y: 0.8, z: 30 });
  const hit = of_(w, 'a', 30, 33.5),
    saw = of_(w, 'b', 33, 36);
  stood(w, 0, 1.6);
  step(2);
  L.hurt(w, hit, 0.3, w.me);
  says(
    !tells(w, saw).length,
    `somebody is hurt by you, out of sight: ${tells(w, saw).length ? 'known' : 'not known who'}`,
  );
}
// Whoever only finds the body does not know who did it
if (mine()) {
  const { w, step } = empty();
  sides(w);
  const dead = of_(w, 'a', 30, 30);
  dead.walker.mortal = true;
  step(2);
  L.hurt(w, dead, 9, w.me);
  const late = of_(w, 'b', 33, 30);
  step(120);
  const [f] = tells(w, late);
  says(
    f?.what === 'killed' && f.by === null,
    `a body, and somebody who comes by: ${f ? f.what + ' by ' + f.by : 'nothing'}`,
  );
}
// Two who stand together tell each other, and in passing they do not
for (const secs of [1, 3]) {
  if (!mine()) continue;
  const { w, step } = empty();
  sides(w);
  const [one, two] = [of_(w, 'a', 30, 30), of_(w, 'b', 32, 30)];
  one.agent.knows.push(L.fact(w, { what: 'took', by: 'you', to: 'a', p: at }));
  step(120 * secs, () => (L.move(w, one, { x: 30, y: 0.8, z: 30 }), L.move(w, two, { x: 32, y: 0.8, z: 30 })));
  says(
    !!two.agent.knows.length === secs > 2,
    `two together for ${secs} s: ${two.agent.knows.length ? 'told' : 'not told'}`,
  );
}
// What goes off on his bridge, or under it, takes the middle of it along. By the end of it, it does nothing.
for (const [name, x, up] of [
  ['on his bridge', 0, 0.5],
  ['at the end of his bridge', 0.42, 0.5],
]) {
  if (!mine()) continue;
  const { w, step } = L.world(1, 'outside'),
    [a, b] = w.land.valley.bridge,
    p = { x: (a.x + b.x) / 2 + (b.x - a.x) * x, z: (a.z + b.z) / 2 + (b.z - a.z) * x },
    deck = w.land.valley.sites.flatMap(s => s.boxes).find(o => o.falls),
    y = deck.y + deck.h / 2;
  L.move(w, w.me, { x: p.x + 40, y: w.land.y(p.x + 40, p.z) + 1, z: p.z });
  step(30);
  w.land.keep(p, true);
  const can = L.fuel(w, p, y + up);
  can.item.last = w.me;
  L.explode(w, can, 1);
  step(10);
  const down = w.land.gone.has('bridge'),
    gap = w.land.web.ways.some(l => l.his && l.gap);
  says(down === !x && gap === down, `a can that goes off ${name}: ${down ? 'the middle is gone' : 'it stands'}`);
}
await L.close();
console.log(bad ? `${bad} failed` : 'all as it should be');
process.exit(bad ? 1 : 0);

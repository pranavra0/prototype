// Each rule by itself. node tests/rules.mjs, or a share of them: node tests/rules.mjs 0 4 (part 0 of 4)
import { open } from './load.mjs';
const L = await open(),
  [part = 0, of = 1] = process.argv.slice(2).map(Number);
let bad = 0,
  block = 0;
const mine = () => block++ % of === part;
const ok = (name, pass, info = '') => {
  if (!pass) bad++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}  ${info}`);
};
const f1 = n => n.toFixed(1),
  want = (w, o) => () => Object.assign(w.me.walker.want, o);
const put = (w, e, x, z) => {
  const y = w.land.y(x, z) + e.body.half.y + (e.walker?.lift ?? 0.1);
  e.body.rb.setTranslation(w.inner({ x, y, z }), true);
  e.body.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  e.body.pos.set(x, y, z);
  e.body.out.set(0, 0, 0);
  e.body.vel.set(0, 0, 0);
};
const E = (w, look = L.facing(w.me)) => L.available(w, w.me, look, 'E')[0],
  F = (w, look = L.facing(w.me)) => L.available(w, w.me, look, 'F')[0],
  go1 = (w, o) => L.start(w, w.me, o.id, o.target);
const flat = (seed = 1) => {
  const s = L.world(seed, 'flatland');
  put(s.w, s.w.van, 30, 30);
  return s;
};
const loads = (w, n, kind = 'crate') => {
  for (let i = 0; i < n; i++) L.take(w, w.me, L.thing(w, kind, { x: 1, z: 1 }));
};
// falls per 20 seconds of walking on one kind of ground
const walkOn = (rough, grip, o, n = 0) => {
  let falls = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const s = flat(seed),
      old = s.w.land.surface.bind(s.w.land);
    s.w.land.surface = (x, z) => ({ ...old(x, z), rough, grip });
    loads(s.w, n);
    s.step(20 * 120, () => {
      const a = s.w.t * 0.35;
      Object.assign(s.me.walker.want, { x: Math.sin(a), z: Math.cos(a), hurry: 0, careful: false, ...o });
      if (s.me.walker.state === 'up' && s.me.walker.load.length < n && s.me.walker.t < 0.02)
        loads(s.w, n - s.me.walker.load.length);
    });
    falls += s.me.walker.falls;
  }
  return falls / 4;
};

if (mine()) {
  const s = flat();
  s.step(120);
  const y = s.me.body.pos.y;
  ok(
    'someone standing stands still',
    s.me.walker.state === 'up' && Math.abs(y - 0.68) < 0.04 && Math.hypot(s.me.body.pos.x, s.me.body.pos.z) < 0.02,
    `y ${y.toFixed(3)}`,
  );
}
if (mine()) {
  const r = {
    firmRun: walkOn(0, 0.95, { hurry: 1 }),
    firmLoad: walkOn(0, 0.95, { hurry: 1 }, 3),
    looseWalk: walkOn(1, 0.55, {}),
    looseRun: walkOn(1, 0.55, { hurry: 1 }),
    looseLoad: walkOn(1, 0.55, {}, 4),
    careful: walkOn(1, 0.55, { careful: true }, 4),
  };
  ok('firm ground is safe, even running with a load', r.firmRun === 0 && r.firmLoad === 0, JSON.stringify(r));
  ok('loose ground is fine at a walk', r.looseWalk === 0);
  ok('and risky at a run', r.looseRun > 0.4 && r.looseRun < 7);
  ok('a big load makes even walking on it risky', r.looseLoad > 0.4);
  ok('being careful makes that safe', r.careful === 0);
}
if (mine()) {
  // into the lean or away from it
  const t = dir => {
    const s = flat();
    s.step(60);
    s.me.walker.lean.x = 0.7;
    s.step(30, want(s.w, { x: dir, z: 0 }));
    return s.me.walker.lean.x;
  };
  ok(
    'stepping into a lean catches it',
    t(1) < t(0) && t(0) < t(-1),
    [t(1), t(0), t(-1)].map(n => n.toFixed(2)).join(' < '),
  );
}
if (mine()) {
  const s = flat();
  loads(s.w, 3);
  s.step(60);
  L.knock(s.me, { x: 1, z: 0 }, 1.6);
  s.step(20);
  ok('falling scatters the load', s.me.walker.load.length === 0 && s.me.walker.falls === 1);
  s.step(360);
  ok('and then you get up', s.me.walker.state === 'up');
}
if (mine()) {
  // slopes
  const climb = (deg, careful) => {
    const s = flat(),
      n = Math.tan((deg * Math.PI) / 180),
      nn = 1 / Math.hypot(n, 1);
    s.w.phys.gravity = { x: 0, y: -22, z: 0 };
    s.w.land.surface = (x, z) => ({
      y: Math.max(0, x) * n,
      n: x > 0 ? s.me.body.pos.clone().set(-n * nn, nn, 0) : s.me.body.pos.clone().set(0, 1, 0),
      grip: 0.8,
      rough: 0,
      kind: 0,
    });
    const a = (deg * Math.PI) / 360;
    s.w.phys.createCollider(
      s.w.R.ColliderDesc.cuboid(20, 1, 5)
        .setTranslation(Math.cos(a * 2) * 20 + Math.sin(a * 2), Math.sin(a * 2) * 20 - Math.cos(a * 2), 0)
        .setRotation({ x: 0, y: 0, z: Math.sin(a), w: Math.cos(a) }),
    );
    s.step(480, want(s.w, { x: 1, z: 0, careful }));
    return s.me.body.pos.x;
  };
  const a = climb(20),
    b = climb(43),
    c = climb(43, true),
    d = climb(60, true);
  ok(
    'gentle slopes can be walked, steep ones need care, cliffs cannot be climbed',
    a > 5 && b < c && c > 1.5 && d < 1.5,
    [a, b, c, d].map(f1).join(', '),
  );
}
if (mine()) {
  // the van
  const s = flat(),
    { w, me } = s,
    v = w.van;
  s.step(120);
  {
    const q = L.local(v, 1.6, 0, 1.3);
    put(w, me, q.x, q.z);
  }
  s.step(30);
  const parked = v.body.pos.y;
  const o = E(w);
  ok('you can get in', o?.id === 'enter', o?.label);
  go1(w, o);
  s.step(240);
  const hover = v.body.pos.y;
  ok(
    'it lifts off the ground and stays there',
    hover > parked + 0.5 && hover < 1.8,
    `${parked.toFixed(2)} to ${hover.toFixed(2)}`,
  );
  let top = 0;
  s.step(360, () => {
    v.van.input.up = true;
    top = Math.max(top, v.body.pos.y);
  });
  v.van.input.up = false;
  ok(
    'a burst goes up a shelf (5 m), not much more, and comes back down',
    top - hover > 5 && top - hover < 8.5 && v.body.pos.y < 6,
    f1(top - hover),
  );
  s.step(300);
  const x0 = v.body.pos.clone();
  let q = 0;
  s.step(600, () => {
    v.van.input.go = 1;
    q = Math.max(q, L.speed(v));
  });
  ok('it moves faster than a runner', q > 8 && q < 18, `${f1(q)} m/s, ${f1(v.body.pos.distanceTo(x0))} m`);
  v.van.fuel = 0;
  s.step(600, () => {
    v.van.input.go = 1;
  });
  ok('with no fuel it still crawls', L.speed(v) > 1.5 && L.speed(v) < 7, f1(L.speed(v)));
  for (let i = 0; i < 6; i++) L.stow(v, L.crate(w, { x: 60, z: 60 }));
  v.van.input.go = 0;
  s.step(600, () => {
    v.van.input.go = 0;
  });
  ok('a full load makes it sag', v.body.pos.y < hover - 0.05, `${hover.toFixed(2)} to ${v.body.pos.y.toFixed(2)}`);
  v.body.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  s.step(1);
  v.body.out.set(12, 0, 0);
  v.body.rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
  s.step(1);
  ok('a crash throws cargo off', L.cargo(v).filter(Boolean).length < 6, `${L.cargo(v).filter(Boolean).length} left`);
  L.leave(w, me);
  s.step(120);
  ok('you can get out', !L.seat(me) && me.walker.state === 'up' && me.body.pos.distanceTo(v.body.pos) < 5);
}
if (mine()) {
  // fire and cold
  const s = flat(),
    { w, me } = s;
  w.nextVisitor = 1e9;
  w.clock = 0.7;
  loads(w, 1, 'wood');
  s.step(30);
  ok('wood can be lit', F(w)?.id === 'light');
  go1(w, F(w));
  s.step(60);
  ok('a campfire is just a log that is burning', L.burning(w).length === 1 && L.burning(w)[0].name === 'wood');
  put(w, me, 0, -0.9);
  me.walker.strength = 0.5;
  s.step(600);
  const a = me.walker.strength;
  put(w, me, 20, 0);
  s.step(600);
  const b = me.walker.strength;
  ok('fire warms you and the night does not', a > 0.55 && b < a, `${a.toFixed(2)}, ${b.toFixed(2)}`);
  me.walker.strength = 0.001;
  const was = me.body.pos.clone();
  s.step(600);
  ok(
    'passing out ends in the morning, not far off',
    !w.night && w.days === 2 && L.flat(me.body.pos, was) < 30 && me.walker.strength > 0.4,
  );
}
if (mine()) {
  // trees
  const s = flat(),
    { w, me } = s;
  const c = w.land.chunkAt({ x: 1, z: 1 });
  c.boxes.push(...L.tree(0, 0, 1, 4));
  s.step(30);
  for (let i = 0; i < 3; i++) {
    L.shove(w, me, { x: 0, z: 1 });
    s.step(70);
  }
  const falls = w.with('trunk').length;
  s.step(600);
  ok(
    'three knocks fell a tree, and it breaks into logs',
    falls === 1 && w.with('item').filter(i => i.item.kind === 'wood').length === 3,
    `${falls}, ${w.with('item').length}`,
  );
}
if (mine()) {
  // guard: sneaking works, running does not
  const go = o => {
    const s = flat(3),
      { w, me } = s;
    const g = L.guard(w, { x: 0, z: 14 });
    g.walker.yaw = Math.PI / 2;
    g.agent.home = { x: 40, z: 14 };
    w.nextVisitor = 1e9;
    let seen = false;
    w.listeners.push(n => {
      if (n === 'alarmed') seen = true;
    });
    s.step(7 * 120, want(w, { x: 0, z: 1, ...o }));
    return seen;
  };
  ok('a guard notices running behind it', go({ hurry: 1 }));
  ok('and not creeping', !go({ careful: true }));
  const s = flat(4),
    { w, me } = s,
    g = L.guard(w, { x: 0, z: 8 });
  g.walker.yaw = Math.PI;
  s.step(16 * 120);
  ok(
    'caught in the open, it comes and hits you',
    me.walker.strength < 1 || me.walker.falls > 0,
    `strength ${me.walker.strength.toFixed(2)}`,
  );
}
if (mine()) {
  // brute
  const s = flat(5),
    { w, me } = s,
    b = L.brute(w, { x: 0, z: 14 }),
    g = L.person(w, 'Other', { x: 0, z: 4 });
  put(w, me, 6, -8);
  s.step(60);
  w.noise({ x: 0, z: 0 }, 30, null);
  s.step(5 * 120);
  ok(
    'a brute charges a noise and flattens who is in between',
    b.body.pos.z < 9 && g.walker.falls > 0,
    `brute z ${f1(b.body.pos.z)}`,
  );
}
if (mine()) {
  // goblin
  const go = fire => {
    const s = flat(6),
      { w, me } = s;
    put(w, me, 0, -25);
    const c = L.crate(w, { x: 0, z: 0 }),
      g = L.goblin(w, { x: 12, z: 0 });
    if (fire) {
      const l = L.wood(w, { x: 0, z: 1.4 });
      L.light(w, l);
      l.stuff.left = 999;
      c.stuff.catches = 99;
    }
    s.step(20 * 120);
    return L.flat(c.body.pos, g.agent.home) < 4;
  };
  ok('goblins take things home', go(false));
  ok('but not from beside a fire', !go(true));
}
if (mine()) {
  // mimic
  const s = flat(7),
    { w, me } = s,
    m = L.mimic(w, { x: 0, z: 1 });
  s.step(60);
  ok('a mimic is offered like any crate', E(w)?.label === 'take crate');
  L.take(w, me, m);
  s.step(60);
  go1(w, F(w));
  s.step(240);
  ok(
    'opening it wakes it, and it bites',
    m.look === 'mimic' && me.walker.strength < 1,
    `strength ${me.walker.strength.toFixed(2)}`,
  );
}
if (mine()) {
  // throwing
  const s = flat(8),
    { w, me } = s,
    g = L.guard(w, { x: 0, z: 3 });
  g.walker.yaw = 0;
  loads(w, 1);
  s.step(20);
  L.shove(w, me, { x: 0, z: 1 });
  s.step(120);
  ok(
    'a thrown crate knocks a robot over',
    g.walker.falls > 0 && g.walker.strength < 1,
    `strength ${g.walker.strength.toFixed(2)}`,
  );
}
if (mine()) {
  // the land is the same twice, and the ground under your feet is where physics says it is
  const a = L.world(9, 'outside'),
    b = L.world(9, 'outside');
  let same = true,
    off = 0;
  for (let i = 0; i < 300; i++) {
    const x = Math.sin(i) * 60,
      z = Math.cos(i * 1.7) * 60,
      y = a.w.land.y(x, z);
    same &&= y === b.w.land.y(x, z);
  }
  a.step(1);
  for (let i = 0; i < 300; i++) {
    const x = Math.sin(i) * 40,
      z = Math.cos(i * 1.7) * 40,
      h = a.w.phys.castRay(
        a.w.ray({ x, y: 200, z }, { x: 0, y: -1, z: 0 }),
        400,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        c => c.shapeType() === a.w.R.ShapeType.TriMesh,
      );
    off = Math.max(off, Math.abs(200 - h.timeOfImpact - a.w.land.y(x, z)));
  }
  ok('land is repeatable and matches its surface', same && off < 0.01, `off by ${off.toFixed(4)}`);
}
// ---------- combinations: nothing below has a rule of its own ----------
const fire = (w, x, z, kind = 'wood') => {
    const l = L.thing(w, kind, { x, z });
    L.light(w, l);
    return l;
  },
  names = w =>
    L.burning(w)
      .map(e => e.name)
      .join();
if (mine()) {
  // spread
  const s = flat(11),
    { w, me } = s;
  put(w, me, 0, -20);
  fire(w, 0, 0);
  const a = L.wood(w, { x: 0.6, z: 0 }),
    b = L.crate(w, { x: 1.4, z: 0 }),
    c = L.wood(w, { x: 9, z: 0 }),
    f = L.food(w, { x: -0.7, z: 0 });
  s.step(12 * 120);
  ok(
    'fire passes from thing to thing, but not across a gap',
    a.stuff.burning && (b.dead || b.stuff.burning) && !c.stuff.burning,
    names(w),
  );
  ok('food left by it cooks', f.name === 'cooked food', f.name);
  s.step(25 * 120);
  ok('and then burns', f.name === 'burnt food');
}
if (mine()) {
  // a log out of the fire
  const s = flat(12),
    { w, me } = s,
    l = fire(w, 0, 1);
  s.step(30);
  const o = E(w);
  ok('you can take a log out of a fire', o?.target === l);
  go1(w, o);
  s.step(8 * 120);
  ok(
    'and hold it out without burning',
    l.stuff.burning && !me.stuff.burning,
    `heat ${me.stuff.heat.toFixed(2)} of ${me.stuff.catches}`,
  );
  const c = L.crate(w, { x: 0, z: 5 });
  L.shove(w, me, { x: 0, z: 1 });
  s.step(60);
  put(w, l, 0, 4.4);
  s.step(10 * 120);
  ok('thrown at a crate, it lights it', c.dead || c.stuff.burning);
}
if (mine()) {
  // standing in it
  const s = flat(13),
    { w, me } = s;
  for (const [x, z] of [
    [0, 0.2],
    [0.4, 0],
    [-0.4, 0],
  ])
    fire(w, x, z);
  let lit = false;
  s.step(5 * 120, () => {
    lit ||= me.stuff.burning;
  });
  ok('standing in a fire sets you alight', lit && me.walker.strength < 1);
  put(w, me, 0, 8);
  L.light(w, me);
  L.fall(w, me, 0, 1);
  s.step(90);
  ok('falling over puts you out', !me.stuff.burning);
}
if (mine()) {
  // the van over a campfire
  const s = flat(14),
    { w, me } = s,
    v = w.van;
  put(w, me, 6, -14);
  put(w, v, 0, -14);
  v.body.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  const logs = [
    [0, 0],
    [0.3, 0.2],
    [-0.3, 0.1],
  ].map(([x, z]) => fire(w, x, z));
  s.step(30);
  const at0 = logs.map(l => l.body.pos.clone());
  L.sit(v, me);
  s.step(5 * 120, () => {
    v.van.input.go = 1;
  });
  const moved = logs.map((l, i) => l.body.pos.distanceTo(at0[i]));
  ok('driving over a fire scatters it', Math.max(...moved) > 0.8 && v.body.pos.z > 3, moved.map(f1).join(', '));
  put(w, v, 0, 40);
  for (const x of [-0.6, 0, 0.6]) fire(w, x, 40);
  const c = L.wood(w, { x: 50, z: 50 });
  L.stow(v, c);
  L.leave(w, me);
  put(w, me, 10, 0);
  s.step(8 * 120);
  ok(
    'parking on one sets the van alight',
    v.stuff.burning || v.stuff.left < v.stuff.lasts,
    `heat ${v.stuff.heat.toFixed(2)}`,
  );
  s.step(6 * 120);
  ok('and the cargo with it', c.stuff.burning || c.dead, `heat ${c.stuff.heat.toFixed(2)}`);
}
if (mine()) {
  // fuel
  const s = flat(15),
    { w, me } = s;
  put(w, me, 0, -20);
  fire(w, 0, 0);
  L.fuel(w, { x: 0.6, z: 0 });
  L.fuel(w, { x: 3, z: 0 });
  const g = L.person(w, 'Other', { x: 0, z: 2.5 }),
    v = w.van;
  put(w, v, -5, 0);
  const x = v.body.pos.x;
  let booms = 0;
  w.listeners.push(n => {
    if (n === 'boom') booms++;
  });
  s.step(20 * 120);
  ok(
    'fuel by a fire goes off, sets off more, and throws people and vans about',
    booms === 2 && (g.dead || g.walker.falls > 0) && v.body.pos.x < x - 0.3,
    `${booms} bangs, van moved ${f1(x - v.body.pos.x)}`,
  );
}
if (mine()) {
  // trees
  const s = flat(16),
    { w, me } = s;
  put(w, me, 0, -20);
  const c = w.land.chunkAt({ x: 5, z: 5 }),
    n = c.boxes.length;
  for (const x of [5, 8, 11]) c.boxes.push(...L.tree(x, 0, 8, 4));
  fire(w, 5.6, 8);
  let trees = 0,
    logs = 0;
  w.listeners.push((k, d) => {
    if (k === 'lit') d.who.look === 'blaze' ? trees++ : d.who.look === 'wood' && logs++;
  });
  s.step(50 * 120);
  ok(
    'trees catch, pass it on, and come down as burning logs',
    trees === 3 && logs > 3 && c.boxes.length === n,
    `${trees} trees, ${logs} logs`,
  );
}
if (mine()) {
  // creatures and fire
  const s = flat(17),
    { w, me } = s;
  put(w, me, 0, -25);
  const m = L.mimic(w, { x: 0, z: 0 });
  fire(w, 0.7, 0);
  let woke = false;
  w.listeners.push(n => (woke ||= n === 'woke'));
  s.step(8 * 120);
  ok('a crate that is not a crate does not stay by a fire', woke);
  const g = L.goblin(w, { x: 20, z: 20 }),
    l = L.wood(w, { x: 22, z: 20 });
  L.light(w, g);
  const p = g.body.pos.clone();
  s.step(150);
  ok('a burning goblin runs about', g.dead || g.body.pos.distanceTo(p) > 1.5);
  void l;
}
if (mine()) {
  // feet
  const s = flat(18),
    { w, me } = s,
    l = L.food(w, { x: 0, z: 3 });
  s.step(30);
  const z = l.body.pos.z;
  s.step(200, want(w, { x: 0, z: 1, hurry: 1 }));
  ok('running into something kicks it', l.body.pos.z > z + 0.6, f1(l.body.pos.z - z));
}
// ---------- water ----------
if (mine()) {
  const s = flat(20),
    { w, me } = s;
  put(w, me, 0, -1);
  const b = L.bucket(w, { x: 0, z: 0 });
  s.step(60);
  ok('an upright bucket keeps its water', b.liquid.amount === 7);
  L.start(w, me, 'topple', b);
  s.step(400);
  ok(
    'tipped over it spills, and nothing is lost',
    b.liquid.amount < 0.1 && Math.abs(b.liquid.amount + w.water.total() - 7) < 1e-6,
    f1(w.water.total()),
  );
  const f = L.wood(w, { x: 0, z: 1.2 });
  f.stuff.burning = true;
  f.stuff.heat = 1;
  s.step(240);
  ok('a puddle puts out what falls in it', !f.stuff.burning);
}
if (mine()) {
  const run = o => {
    const s = flat(21),
      { w, me } = s;
    for (let x = -1; x <= 1; x += 0.35) for (let z = 3; z <= 7; z += 0.35) w.water.add({ x, z }, 0.14);
    s.step(4 * 120, want(w, { x: 0, z: 1, ...o }));
    return me.walker.falls;
  };
  ok('running on wet floor puts you down, walking does not', run({ hurry: 1 }) > 0 && run({}) === 0);
  const s = flat(22),
    { w, me } = s,
    g = L.guard(w, { x: 0, z: 2.2 }),
    hp = g.walker.strength;
  g.walker.yaw = 0;
  const b = L.bucket(w, { x: 0.8, z: 0 });
  L.take(w, me, b);
  s.step(10);
  L.start(w, me, 'douse', g);
  s.step(100);
  ok('water shorts out a robot', g.mind.state === 'dizzy' && g.walker.strength < hp, g.mind.state);
  L.light(w, me);
  b.liquid.amount = 7;
  s.step(5);
  const m = L.mimic(w, { x: 9, z: 9 });
  void m;
  const t = L.wood(w, { x: 0, z: -2 });
  L.light(w, t);
  L.start(w, me, 'douse', t);
  s.step(120);
  ok('and puts out fires', !t.stuff.burning);
}
if (mine()) {
  const s = flat(23),
    { w, me } = s,
    b = L.bucket(w, { x: 0, z: 1 }, 0);
  w.water.add({ x: 0.5, z: 0.5 }, 5);
  s.step(200);
  L.take(w, me, b);
  const o = F(w);
  ok('an empty bucket can be filled from a puddle', o?.id === 'scoop', o?.label);
  go1(w, o);
  s.step(150);
  ok('and is', b.liquid.amount > 1.5, f1(b.liquid.amount));
  const c = L.cart(w, { x: 6, z: 0 }),
    k = L.crate(w, { x: 6, z: 2 });
  L.stow(c, k);
  L.drop(w, b);
  put(w, me, 6, 1.75);
  s.step(30);
  const p = E(w, { x: 0, z: -1 });
  L.start(w, me, 'grab', c);
  const z = c.body.pos.z;
  s.step(300, want(w, { x: 0, z: 1 }));
  ok('a cart can be pulled, with its load', c.body.pos.z > z + 2 && k.item.in === c, f1(c.body.pos.z - z));
  void p;
}
// ---------- people ----------
const soul = (w, i, p, more = {}) => {
  const who = L.PEOPLE[i];
  return L.villager(w, { ...who, temper: { ...who.temper, ...more } }, p);
};
if (mine()) {
  const s = flat(24),
    { w, me } = s;
  put(w, me, 0, -30);
  const a = soul(w, 1, { x: 0, z: 0 }),
    b = L.bucket(w, { x: 3, z: 0 }),
    c = L.crate(w, { x: -4, z: 0 });
  c.goods = true;
  L.light(w, c);
  c.stuff.left = 99;
  s.step(14 * 120);
  ok(
    'a tidy person fetches water and puts out a fire, unprompted',
    !c.stuff.burning && !c.dead,
    `${a.agent.task?.say}, bucket ${f1(b.liquid.amount)}`,
  );
}
if (mine()) {
  const s = flat(25),
    { w, me } = s;
  put(w, me, 0, -30);
  w.nextVisitor = 1e9;
  w.clock = 0.7;
  soul(w, 0, { x: 0, z: 0 });
  L.wood(w, { x: 4, z: 0 });
  s.step(15 * 120);
  ok(
    'cold people fetch wood and light a fire',
    L.burning(w).some(e => e.name === 'wood'),
  );
}
if (mine()) {
  const s = flat(26),
    { w, me } = s,
    r = soul(w, 0, { x: 0, z: 1.1 });
  s.step(20);
  L.shove(w, me, { x: 0, z: 1 });
  s.step(5);
  const k = r.walker.mood.get(me.id);
  ok('hit someone and they remember', k > 0.4, String(k?.toFixed(2)));
  const hp = me.walker.strength;
  s.step(10 * 120);
  ok('and a rash one comes and hits you back', me.walker.strength < hp - 0.05 || me.walker.falls > 0);
}
if (mine()) {
  const s = flat(27),
    { w, me } = s;
  const b = L.bucket(w, { x: 0, z: 1 }),
    t = soul(w, 4, { x: 8, z: 1.5 }, { care: 0, haste: 1 });
  s.step(20);
  L.start(w, me, 'topple', b);
  s.step(200);
  put(w, me, 0, -5);
  let blamed = false;
  w.listeners.push((n, d) => {
    if (n === 'cross' && d.why === 'the wet floor') blamed = d.with === me;
  });
  for (let i = 0; i < 12 && !blamed; i++)
    s.step(120, () => {
      if (t.walker.state === 'up') {
        put(w, t, t.body.pos.x > 3.5 || t.body.pos.x < -1.5 ? 3.4 : t.body.pos.x, 2.2);
        Object.assign(t.walker.want, { x: -1, z: 0, hurry: 1 });
        t.body.rb.setLinvel({ x: -4.5, y: 0, z: 0 }, true);
      }
    });
  ok('slip on a puddle and whoever spilled it gets the blame', blamed);
}
// ---------- company ----------
const plain = { obey: 0.8, haste: 0.4, care: 0.4, shy: 0, grab: 0 };
/** Someone new, as unremarkable as possible. */
const newcomer = (w, p, size = 1, temper = {}) => {
  const e = L.stranger(w, p, p, size);
  Object.assign(e.walker.temper, plain, temper);
  e.agent.fears = e.agent.likes = null;
  return e;
};
const friend = (w, p, size, temper) => {
  const e = newcomer(w, p, size, temper);
  L.warmTo(w, e, w.me, 1);
  L.call(w, w.me);
  return e;
};
if (mine()) {
  // fire is a signal
  const go = logs => {
    const s = flat(30),
      { w, me } = s;
    w.clock = 0.66;
    w.nextVisitor = 1e9;
    for (let i = 0; i < logs; i++) {
      const l = L.wood(w, { x: (i % 3) * 0.9, z: 1.4 + Math.floor(i / 3) * 0.6 });
      l.item.last = me;
      L.light(w, l);
      l.stuff.left = 999;
    }
    const e = newcomer(w, { x: 40, z: 0 });
    s.step(28 * 120);
    return [L.flat(e.body.pos, me.body.pos), e, s];
  };
  const [near, e, s] = go(6),
    [far] = go(1);
  ok('a big fire is noticed from far off, a small one is not', near < 9 && far > 15, `${f1(near)} m, ${f1(far)} m`);
  s.step(45 * 120);
  ok('and sitting at your fire makes them like you', L.trusts(e, s.me), f1(L.likes(e, s.me)));
  L.call(s.w, s.me);
  ok('then they come when called', e.agent.boss === s.me);
}
if (mine()) {
  const s = flat(31),
    { w, me } = s,
    e = newcomer(w, { x: 0, z: 1.1 });
  L.call(w, me);
  ok('a stranger does not come just because you shout', !e.agent.boss);
  loads(w, 1, 'food');
  s.step(5);
  ok('food can be given', F(w)?.id === 'give', F(w)?.label);
  go1(w, F(w));
  s.step(60);
  ok('and wins them over', L.trusts(e, me) && me.walker.load.length === 0);
}
if (mine()) {
  // over real hills, not just a floor
  const s = L.world(2, 'outside'),
    { w, me } = s;
  w.clock = 0.65;
  w.nextVisitor = 1e9;
  s.step(60);
  for (let i = 0; i < 5; i++) {
    const l = L.wood(w, { x: 1.5 + (i % 3) * 0.8, z: 1.5 + Math.floor(i / 3) * 0.6 });
    L.light(w, l);
    l.stuff.left = 200;
  }
  s.step(60 * 120);
  const here = w.with('agent').filter(e => L.flat(L.at(e), me.body.pos) < 12).length;
  ok('people find their way to a fire across the country', here >= 4, `${here} came`);
}
if (mine()) {
  // send
  const s = flat(32),
    { w, me } = s,
    e = friend(w, { x: 1, z: 1 }),
    c = L.crate(w, { x: 0, z: 14 });
  L.send(w, me, e, { target: c, tree: null, point: c.body.pos });
  s.step(26 * 120);
  ok(
    'sent to a crate, they bring it',
    L.flat(c.body.pos, me.body.pos) < 5 && !c.item.in,
    f1(L.flat(c.body.pos, me.body.pos)),
  );
  const t = w.land.chunkAt({ x: 1, z: 1 });
  t.boxes.push(...L.tree(10, 0, 8, 4));
  L.send(w, me, e, { target: null, tree: t.boxes.at(-1).tree, point: { x: 10, z: 8 } });
  s.step(95 * 120);
  const logs = w.with('item').filter(i => i.item.kind === 'wood' && L.flat(i.body.pos, me.body.pos) < 6).length;
  ok('sent to a tree, they knock it down and bring the wood', logs === 3, `${logs} logs`);
}
if (mine()) {
  const s = flat(36),
    { w, me } = s,
    e = friend(w, { x: 1, z: 1 }),
    f = L.wood(w, { x: 0, z: 5 });
  L.light(w, f);
  f.stuff.left = 200;
  for (const x of [4, 5]) L.wood(w, { x, z: 6 });
  L.send(w, me, e, { target: f, tree: null, point: f.body.pos });
  s.step(25 * 120);
  ok('sent to a fire, they feed it', L.burning(w).length >= 3, `${L.burning(w).length} burning`);
}
if (mine()) {
  const wait = obey => {
    const s = flat(33),
      { w, me } = s,
      e = friend(w, { x: 1, z: 1 }, 1, { obey });
    L.send(w, me, e, { target: null, tree: null, point: { x: 0, z: 12 } });
    s.step(20 * 120);
    const there = L.flat(e.body.pos, { x: 0, z: 12 }) < 1;
    s.step(70 * 120);
    return [there, L.flat(e.body.pos, { x: 0, z: 12 }) < 1];
  };
  const good = wait(1),
    bad = wait(0);
  ok(
    'sent to a spot, they stay there, some longer than others',
    good[0] && good[1] && bad[0] && !bad[1],
    `${good} ${bad}`,
  );
}
if (mine()) {
  // picking up and throwing the living
  const s = flat(34),
    { w, me } = s,
    big = newcomer(w, { x: 0, z: 1.1 }, 1.3);
  ok('someone heavy cannot be picked up', L.blocked(w, me, 'pickup', big) === 'too heavy');
  put(w, big, 20, 0);
  const e = friend(w, { x: 0, z: 1 }, 0.6),
    c = L.crate(w, { x: 0, z: 9 });
  c.stuff.holds = false;
  put(w, c, 0, 7.5);
  ok('someone small can', L.start(w, me, 'pickup', e) === null && e.item.in === me);
  s.step(60);
  ok('and sits on your head', e.body.pos.y > me.body.pos.y + 0.6);
  L.shove(w, me, { x: 0, z: 1 });
  let top = 0;
  for (let i = 0; i < 200; i++) {
    s.step(1);
    top = Math.max(top, e.body.pos.y);
  }
  ok('thrown, they clear a wall', top > 2 && e.body.pos.z > 4, `${f1(top)} m up, ${f1(e.body.pos.z)} m far`);
  ok(
    'and start on what they land by',
    e.agent.order?.target === c || c.item.in === e,
    String(e.agent.order?.target?.name),
  );
  const v = newcomer(w, { x: me.body.pos.x, z: me.body.pos.z + 1 }, 0.6);
  let cross = 0;
  L.take(w, me, v);
  for (let i = 0; i < 30; i++) {
    s.step(60);
    cross = Math.max(cross, v.walker.mood.get(me.id) ?? 0);
  }
  ok('a stranger does not put up with it', !v.item.in && cross > 0.2, f1(cross));
}
if (mine()) {
  // and it can happen to you
  const s = flat(35),
    { w, me } = s,
    e = newcomer(w, { x: 0, z: 2 }, 1.7, { haste: 1 });
  let thrown = false;
  L.grudge(w, e, me, 1.5, 'nothing');
  for (let i = 0; i < 20 && !thrown; i++) {
    s.step(60);
    thrown = me.item.thrown?.by === e || !!me.item.in;
  }
  ok('someone big can pick you up', thrown);
  s.step(3 * 120);
  ok('and lets go of you in the end', !me.item.in);
}
// ---------- nothing is left holding what no longer exists ----------
if (mine()) {
  const s = flat(28),
    { w, me } = s,
    torch = L.wood(w, { x: 0, z: 1 });
  L.take(w, me, torch);
  L.light(w, torch);
  torch.stuff.left = 0.1;
  s.step(60);
  ok('a torch that burns out leaves your hands empty', torch.dead && me.walker.load.length === 0);
  const log = L.wood(w, { x: 0, z: 1 });
  L.stow(w.van, log);
  L.light(w, log);
  log.stuff.left = 0.1;
  s.step(60);
  ok('and one in the van leaves its place free', log.dead && w.van.bed.items.every(i => i === null));
}
if (mine()) {
  const s = flat(29),
    { w } = s,
    c = L.cart(w, { x: 0, z: 0 }),
    g = L.goblin(w, { x: 0, z: 1.5 }),
    k = L.crate(w, { x: 0, z: 2 });
  L.grab(g, c);
  L.take(w, g, k);
  w.remove(g);
  s.step(30);
  ok('whoever goes lets go of everything', !c.grips?.length && k.item.in === null && k.body.rb.isEnabled() && !k.dead);
}

// ---------- far from you, things are only written down ----------
// carried off somewhere at once, and left there for some seconds
const visit = (s, x, z, secs) =>
  s.step(secs * 120, () => {
    L.move(s.w, s.me, { x, y: s.w.land.y(x, z) + 1, z });
    s.me.walker.strength = 1;
    s.w.blackout = 0;
  });
const crowd = (w, x, z) =>
  w
    .with('agent')
    .filter(e => L.flat(e.body.pos, { x, z }) < 80)
    .map(e => e.name)
    .sort()
    .join(' ');
if (mine()) {
  const a = L.world(1, 'outside'),
    b = L.world(1, 'outside');
  visit(a, 500, 0, 5);
  visit(b, 0, 400, 5);
  visit(b, 500, 0, 5);
  const [p, q] = [crowd(a.w, 500, 0), crowd(b.w, 500, 0)];
  ok('the same people live there whichever way you come', p === q && p.length > 0, `${p} / ${q}`);
}
if (mine()) {
  const s = L.world(1, 'outside'),
    { w, me } = s,
    e = L.stranger(w, { x: 4, z: 0 }),
    held = L.crate(w, { x: 5, z: 0 }),
    van = L.van(w, { x: -6, z: -6 }),
    log = L.wood(w, { x: 5, z: 5 });
  L.take(w, e, held);
  L.stow(van, log);
  L.warmTo(w, e, me, 0.8);
  van.van.fuel = 0.77;
  w.van = van;
  s.step(60);
  visit(s, 600, 0, 4);
  ok('what you leave is put away', e.dead && van.dead && held.dead && w.entities.get(e.id) === undefined);
  visit(s, 0, 0, 4);
  const again = w.entities.get(e.id),
    v = w.entities.get(van.id);
  ok(
    'and is as it was when you return',
    again?.name === e.name &&
      L.trusts(again, me) &&
      Math.abs(again.body.half.y - e.body.half.y) < 1e-3 &&
      v?.van.fuel === 0.77,
  );
  ok('with what was in it, and it is still your van', v?.bed.items[0]?.id === log.id && w.van === v);
}
if (mine()) {
  const s = L.world(1, 'outside'),
    { w } = s,
    here = () => w.with('item').filter(i => !i.walker && w.seeded(i.id));
  let x = 0;
  while (here().length < 2 && x < 900) visit(s, (x += 60), 0, 1.5);
  const [gone, moved] = here(),
    at = { x: moved.body.pos.x + 9, z: moved.body.pos.z };
  w.remove(gone);
  L.push(moved, { x: 0, z: 0 }, 0);
  L.move(w, moved, { ...at, y: w.land.y(at.x, at.z) + 0.6 });
  s.step(5);
  visit(s, x + 700, 0, 3);
  visit(s, x, 0, 3);
  const m = w.entities.get(moved.id);
  ok('what is destroyed stays destroyed', !w.entities.has(gone.id));
  ok(
    'what is moved stays moved, and there is one of it',
    m && L.flat(m.body.pos, at) < 4,
    m ? f1(L.flat(m.body.pos, at)) : 'not there',
  );
  visit(s, x + 1500, 0, 128);
  const left = [...w.notes.values()].flatMap(n => n.recs);
  const old = left.filter(r => !r.touched && w.seeded(r.id) && !w.gone.has(r.id) && w.t - r.t > L.RULES.forget + 1);
  ok('what nobody touched is forgotten', !old.length && left.length > 0, `${left.length} written down`);
}
if (mine()) {
  // a pool, half emptied
  const s = L.world(3, 'outside'),
    { w } = s;
  let pool = null;
  for (let r = 40; !pool && r < 900; r += 40) pool = L.placesNear(w.land, r, 0, 200).find(p => p.kind === 'pool');
  visit(s, pool.x, pool.z + 8, 8);
  const full = w.water.total();
  visit(s, pool.x + 900, pool.z, 3);
  visit(s, pool.x, pool.z + 8, 8);
  ok(
    'a pool is there once, however often you come by',
    Math.abs(w.water.total() - full) < 0.01,
    `${f1(full)} then ${f1(w.water.total())}`,
  );
  w.water.take(pool, 3, 6);
  const less = w.water.total();
  visit(s, pool.x + 900, pool.z, 3);
  visit(s, pool.x, pool.z + 8, 8);
  ok('and does not fill up again', Math.abs(w.water.total() - less) < 0.1, `${f1(less)} then ${f1(w.water.total())}`);
}

if (mine()) {
  // life goes on without you
  const s = L.world(1, 'outside'),
    { w, me } = s,
    e = L.stranger(w, { x: 4, z: 0 });
  L.warmTo(w, e, me, 0.8);
  e.walker.temper.haste = 0.9;
  s.step(60);
  visit(s, 700, 0, 3);
  const spots = new Set(),
    does = new Set();
  for (let i = 0; i < 40; i++) {
    visit(s, 700, 0, 4);
    const r = w.written.get(e.id);
    if (!r) break;
    spots.add(r.at.join());
    does.add(r.plan.say);
  }
  ok('far away they go on living', spots.size > 3 && does.size > 1, `${spots.size} places, ${[...does].join(', ')}`);
  const r = w.written.get(e.id),
    to = r.plan.to;
  visit(s, to.x, to.z, 5);
  const again = w.entities.get(e.id);
  ok('and are found where that took them', again && L.flat(again.body.pos, to) < 60 && L.trusts(again, me));
}
if (mine()) {
  const s = flat(40),
    { w } = s,
    a = { strength: 0.9, whole: 1, chill: 1, out: 0 },
    b = { ...a };
  L.weather(a, 60, false, true);
  for (let i = 0; i < 60 * 120; i++) L.weather(b, 1 / 120, false, true);
  ok(
    'the cold is as cold far away',
    Math.abs(a.strength - b.strength) < 1e-6 && a.strength < 0.7,
    a.strength.toFixed(3),
  );
  s.step(360);
  const e = L.stranger(w, { x: 9, z: 0 }),
    r = L.write(w, e);
  w.forget(e);
  Object.assign(r, {
    at: [400, 0, 0],
    plan: { say: 'move on', from: { x: 400, z: 0 }, to: { x: 12, z: 0 }, start: w.t - 145, until: w.t + 60 },
  });
  L.file(w, r);
  s.step(2400);
  const x = w.entities.get(e.id);
  ok(
    'who comes your way walks in from a distance',
    x && x.body.pos.x > 40 && !w.written.has(e.id),
    x ? f1(x.body.pos.x) : 'nowhere',
  );
}
if (mine()) {
  // a log left burning is ashes when you come back, and one that was not is still there
  const s = flat(41),
    { w } = s,
    a = L.wood(w, { x: 3, z: 0 }),
    b = L.wood(w, { x: 9, z: 0 });
  L.light(w, a);
  s.step(120);
  visit(s, 500, 0, 90);
  visit(s, 0, 0, 3);
  ok('a fire burns down while you are away', !w.entities.has(a.id) && !!w.entities.get(b.id));
}

// ---------- keeping the world ----------
/** What the browser does: rows by id, some of them written each time. */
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
      return s;
    },
    kept: () => structuredClone({ head, recs: [...rows.values()], water: [...water] }),
    rows,
  };
};
if (mine()) {
  const s = L.world(1, 'outside'),
    { w, me } = s,
    k = shelf(),
    v = L.van(w, { x: 5, z: -5 }),
    pal = L.stranger(w, { x: 3, z: 1 }),
    log = L.wood(w, { x: 1, z: 1 }),
    chest = L.crate(w, { x: 8, z: 8 });
  s.step(60);
  k.put(w);
  L.stow(v, L.wood(w, { x: 1, z: 2 }));
  L.warmTo(w, pal, me, 0.9);
  visit(s, 500, 0, 3); // the crate stays behind
  const pal2 = L.stranger(w, { x: 503, z: 2 });
  L.warmTo(w, pal2, me, 0.9);
  L.join(w, pal2, me);
  const log2 = L.wood(w, { x: 501, z: 1 });
  L.take(w, me, log2);
  const tree = [...w.land.chunks.values()].flatMap(c => c.boxes).find(b => b.tree).tree;
  L.fell(w, tree, { x: 1, z: 0 }, false);
  w.clock = 0.4;
  s.step(10);
  k.put(w);
  const t = L.world(k.kept(), 'again'),
    b = t.w;
  t.step(30);
  const p = b.entities.get(pal2.id);
  ok('a world comes back with you where you were', L.flat(b.me.body.pos, me.body.pos) < 0.5 && b.me.id === me.id);
  ok('the time, and what you hold', Math.abs(b.clock - 0.4) < 0.01 && b.me.walker.load[0]?.id === log2.id);
  ok('your friends, who still are', p?.agent.boss === b.me && L.trusts(p, b.me));
  ok(
    'and a felled tree stays down',
    b.land.gone.has(tree) && ![...b.land.chunks.values()].some(c => c.boxes.some(x => x.tree === tree)),
  );
  visit(t, 0, 0, 5);
  const van = b.entities.get(v.id);
  ok(
    'and so does everything left behind',
    van?.bed.items.filter(Boolean).length === 1 && b.entities.has(chest.id) && b.entities.has(log.id),
  );
  const ids = [...b.entities.keys(), ...b.written.keys()];
  ok('once', new Set(ids).size === ids.length);
}
if (mine()) {
  const s = L.world(4, 'outside'),
    { w } = s,
    k = shelf(),
    names = () =>
      w
        .with('agent')
        .map(e => e.name)
        .sort()
        .join();
  for (const i of w.with('item')) if (!w.seeded(i.id) && !i.walker) w.remove(i);
  visit(s, 400, 0, 4);
  k.put(w);
  // people see to things by themselves, so not quite nothing
  ok(
    'what nobody touched takes no room',
    k.rows.size === 0 && k.kept().head.near.length < 4,
    `${k.rows.size} and ${k.kept().head.near.length}`,
  );
  const t = L.world(k.kept(), 'again');
  ok(
    'and is there all the same',
    t.w
      .with('agent')
      .map(e => e.name)
      .sort()
      .join() === names(),
    names(),
  );
}
if (mine()) {
  // in the van, with a half empty pool about
  const s = L.world(1, 'outside'),
    { w, me } = s,
    k = shelf(),
    v = L.van(w, { x: 2, z: -2 });
  w.water.add({ x: 6, z: 6 }, 3);
  s.step(120);
  L.move(w, me, { x: v.body.pos.x + 1.7, y: v.body.pos.y + 0.5, z: v.body.pos.z + 1 });
  s.step(10);
  L.ACTIONS.enter.done(w, me, { id: 'enter', target: v });
  s.step(30);
  k.put(w);
  const t = L.world(k.kept(), 'again');
  t.step(30);
  ok(
    'saved in the van, you wake up in it',
    L.seat(t.me)?.id === v.id && L.driver(t.w.van) === t.me && t.w.van === L.seat(t.me),
  );
  ok('and the water is all there', Math.abs(t.w.water.total() - w.water.total()) < 0.05, f1(t.w.water.total()));
}

if (mine()) {
  // a thousand kilometres out, everything is as it was
  const walk = x => {
    const s = flat(42),
      { w, me } = s;
    visit(s, x, 0, 3);
    const c = L.crate(w, { x: x + 3, z: 5 }),
      from = me.body.pos.x;
    s.step(120);
    const at = c.body.pos.clone();
    s.step(600, want(w, { x: 0.7071, z: 0.7071, hurry: 1 }));
    return [me.body.pos.x - from, me.body.pos.z, me.walker.falls, c.body.pos.distanceTo(at)];
  };
  const [a, b] = [walk(0), walk(1_000_000)];
  ok(
    'a thousand kilometres out you walk just the same',
    Math.abs(a[0] - b[0]) < 0.05 && Math.abs(a[1] - b[1]) < 0.05 && !b[2] && b[3] < 0.01,
    `${f1(a[0])} and ${f1(b[0])} m`,
  );
}
if (mine()) {
  // over the line where physics starts counting anew, with a load, a van and a friend
  const s = flat(43),
    { w, me } = s;
  visit(s, 1990, 0, 3);
  const v = L.van(w, { x: 1995, z: 6 }),
    e = L.stranger(w, { x: 1992, z: 3 });
  L.take(w, me, L.crate(w, { x: 1990, z: 1 }));
  L.stow(v, L.crate(w, { x: 1990, z: 2 }));
  s.step(120);
  const y = v.body.pos.y;
  let jump = 0,
    last = me.body.pos.x;
  s.step(600, () => {
    want(w, { x: 1, z: 0, hurry: 0 })();
    jump = Math.max(jump, Math.abs(me.body.pos.x - last));
    last = me.body.pos.x;
  });
  ok(
    'nothing moves when physics counts from somewhere else',
    w.base.x > 0 &&
      last > 2000 &&
      jump < 0.1 &&
      Math.abs(v.body.pos.y - y) < 0.05 &&
      !e.dead &&
      e.walker.falls === 0 &&
      me.walker.load.length === 1,
    `${f1(last)} m, largest step ${jump.toFixed(3)}`,
  );
}

if (mine()) {
  // people all over the place, each on their way somewhere else
  const s = L.world(1, 'outside'),
    { w } = s,
    k = shelf(),
    all = [];
  for (let i = 0; i < 24; i++) {
    const e = L.stranger(w, { x: Math.sin(i * 2.4) * (20 + i * 3), z: Math.cos(i * 2.4) * (20 + i * 3) });
    L.warmTo(w, e, w.me, 0.9);
    all.push(e.id);
  }
  s.step(60);
  k.put(w);
  const b = L.world(k.kept(), 'again');
  b.step(5);
  const there = v => all.filter(id => v.w.entities.has(id) || v.w.written.has(id)).length;
  ok('nobody is lost in a save', there(b) === 24, `${there(b)} of 24`);
  visit(b, 700, 0, 40);
  for (const x of [0, 700, 60, 0]) visit(b, x, 0, 3);
  ok('nor in coming and going', there(b) === 24, `${there(b)} of 24`);
  k.put(b.w);
  const c = L.world(k.kept(), 'again');
  ok('nor the second time', there(c) === 24, `${there(c)} of 24`);
  k.put(c.w);
  const { head, recs } = k.kept(),
    ids = [...head.near, ...recs].map(r => r.id);
  ok('and nobody is kept twice', new Set(ids).size === ids.length, `${ids.length} kept`);
}

if (mine()) {
  // monsters think like anyone else, so they can be won over, called and sent
  const s = flat(50),
    { w, me } = s;
  for (const [make, gift, say] of [
    [L.guard, 'fuel', 'a guard'],
    [L.brute, 'food', 'a brute'],
  ]) {
    const g = make(w, { x: me.body.pos.x, z: me.body.pos.z + (gift === 'fuel' ? 1.2 : 1.7) });
    g.walker.yaw = 0; // looking the other way
    s.step(3, want(w, { x: 0, z: 0, careful: true }));
    L.take(w, me, L.thing(w, gift, { x: 5, z: 5 }));
    const why = L.start(w, me, 'give', g);
    s.step(60, want(w, { x: 0, z: 0, careful: true }));
    L.call(w, me);
    ok(`${say} is won over with the right present, and comes along`, g.agent.boss === me, `${why}`);
    const l = L.wood(w, { x: 9, z: 2 });
    s.step(30);
    L.send(w, me, g, { target: l, tree: null, point: { x: 9, z: 2 } });
    s.step(20 * 120, want(w, { x: 0, z: 0, careful: false }));
    ok('and fetches what it is sent for', L.flat(l.body.pos, me.body.pos) < 5, f1(L.flat(l.body.pos, me.body.pos)));
    ok('without turning on you', me.walker.strength > 0.95 && !me.walker.falls);
    w.remove(l);
    w.remove(g);
  }
  const m = L.mimic(w, { x: 0, z: 1 }),
    was = m.mind;
  L.open(w, m, null);
  s.step(5);
  L.warmTo(w, m, me, 0.9);
  L.join(w, m, me);
  s.step(12 * 120, want(w, { x: 1, z: 0 }));
  ok('a mimic with company stays up', m.look === 'mimic' && L.flat(m.body.pos, me.body.pos) < 8 && m.mind === was);
}
if (mine()) {
  // a guard on your side
  const s = flat(51),
    { w, me } = s,
    g = L.guard(w, { x: 2, z: 0 }),
    o = L.stranger(w, { x: 4, z: 3 }),
    b = L.guard(w, { x: 0, z: 9 }),
    m = L.goblin(w, { x: -3, z: 3 });
  L.warmTo(w, g, me, 1);
  L.join(w, g, me);
  ok('it leaves strangers alone', !L.against(g, me) && !L.against(g, o) && !L.against(g, m));
  ok('until one is trouble', (L.grudge(w, g, m, 0.8, 'test'), L.against(g, m)));
  ok('others still mind you', L.against(b, me) && L.against(L.brute(w, { x: 20, z: 20 }), g));
}

// something lying straight, with people standing at places round it
const heavy = (kind, spots) => {
    const s = flat(60),
      { w, me } = s,
      b = L.thing(w, kind, { x: 0, z: 1 });
    b.body.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    s.step(60);
    const who = spots.map(([x, z], i) => {
      const p = i ? L.stranger(w, { x: 0, z: -9 - i }, undefined, 1) : me;
      if (i) p.agent.next = 1e9; // does as they are told here
      put(w, p, x, z);
      return p;
    });
    const go = v => () => who.forEach(p => Object.assign(p.walker.want, v));
    s.step(10);
    who.forEach(p => L.start(w, p, 'grab', b));
    s.step(120, go({ x: 0, z: 0 }));
    return { ...s, b, who, go };
  },
  end = (e, p = { x: 0, y: 0, z: 0 }) => ({ id: e.id, p }),
  roped = (w, a, b) => {
    const r = L.rope(w, { x: 0, z: 0 });
    L.tie(w, r, a);
    L.tie(w, r, b);
    return r;
  };
if (mine()) {
  // lifting together
  const one = heavy('beam', [[-1.9, 0.5]]),
    two = heavy('beam', [
      [-1.9, 0.5],
      [1.9, 0.5],
    ]);
  one.step(480, one.go({ x: 0, z: 1 }));
  ok('a beam is too much for one', one.b.body.pos.z < 3 && !one.me.walker.falls, f1(one.b.body.pos.z));
  ok('two get it off the ground', two.b.body.pos.y > 0.2, two.b.body.pos.y.toFixed(2));
  two.step(480, two.go({ x: 0, z: 1 }));
  ok('and walk off with it', two.b.body.pos.z > 5, f1(two.b.body.pos.z));
  L.fall(two.w, two.who[1], 1, 0);
  two.step(2);
  ok(
    'when one falls, the other feels it',
    two.b.grips.length === 1 && Math.hypot(two.me.walker.lean.x, two.me.walker.lean.z) > 0.3,
  );
  const s = flat(72),
    { w, me } = s,
    b = L.slab(w, { x: 0, z: 12 }),
    crew = [-1, 0.5, 2].map(x => {
      const p = L.stranger(w, { x, z: 2 }, undefined, 1);
      L.warmTo(w, p, me, 1);
      L.join(w, p, me);
      return p;
    });
  s.step(60);
  for (const p of crew) L.send(w, me, p, { target: b, tree: null, point: { x: 0, z: 12 } });
  s.step(25 * 120);
  ok('people who are sent to the same heavy thing bring it together', L.flat(b.body.pos, me.body.pos) < 7);
}
if (mine()) {
  // rope
  const s = flat(61),
    { w, me } = s,
    c = L.crate(w, { x: 0, z: 1 }),
    r = L.rope(w, { x: 0.3, z: 0.6 });
  L.take(w, me, r);
  s.step(20);
  ok('a rope in hand can be tied to something', F(w)?.label === 'tie rope to crate', F(w)?.label);
  L.start(w, me, 'tie', c);
  s.step(700, want(w, { x: 0, z: -1 }));
  ok('and pulls it along', c.body.pos.z < -3 && r.item.in === me, f1(c.body.pos.z));
  s.step(60);
  ok('the other end goes to the ground', F(w)?.id === 'peg', F(w)?.label);
  L.start(w, me, 'peg', r);
  s.step(120);
  ok('or to anything else', !!r.rope.b && !r.item.in);
  put(w, me, r.rope.b.p.x, r.rope.b.p.z + 0.4);
  s.step(20);
  L.start(w, me, 'untie', r);
  s.step(200);
  ok('and comes undone', !r.rope.b && !!r.rope.a && r.item.in === me);
  const g = L.goblin(w, { x: 20, z: 0 }),
    k = roped(w, end(g), L.peg(w, { x: 20, z: 1 }));
  s.step(8 * 120);
  ok('a goblin on a rope stays there', L.flat(g.body.pos, { x: 20, z: 1 }) < 2.5 && !k.dead);
  L.light(w, k);
  s.step(15 * 120);
  ok('until it burns through', k.dead && !g.dead);
}
if (mine()) {
  const over = o => {
    const s = flat(63),
      r = roped(s.w, L.peg(s.w, { x: -2, z: 4 }), L.peg(s.w, { x: 2, z: 4 }));
    void r;
    s.step(6 * 120, want(s.w, { x: 0, z: 1, ...o }));
    return s.me.walker.falls;
  };
  ok('a tight rope trips whoever runs into it', over({ hurry: 1 }) > 0);
  ok('and not whoever minds their feet', !over({ careful: true }));
  const s = flat(64),
    { w } = s,
    v = w.van;
  put(w, v, 0, 5);
  const r = roped(w, end(v), L.peg(w, { x: 0, z: 4 }));
  let snapped = false;
  w.listeners.push(n => (snapped ||= n === 'snapped'));
  v.body.rb.setLinvel({ x: 0, y: 0, z: 25 }, true);
  s.step(240);
  ok('a rope snaps when it gets too much', snapped && r.dead);
  // over a save
  const a = L.world(4, 'outside'),
    me = a.me,
    c = L.crate(a.w, { x: 2, z: 0 });
  roped(a.w, end(c), L.peg(a.w, { x: 3, z: 1 }));
  a.step(20);
  void me;
  const kept = shelf();
  kept.put(a.w);
  const b = L.world(kept.kept(), 'again'),
    q = b.w.with('rope').find(e => e.rope.b);
  ok('a knot is still tied when you come back', !!q && b.w.entities.get(q.rope.a.id)?.look === 'crate');
}

if (mine()) {
  // three vehicles, one set of rules
  const run = kind => {
    const s = flat(80),
      { w, me } = s,
      v = L.vehicle(w, kind, { x: 0, z: 2 });
    put(w, me, 0, 0);
    L.sit(v, me);
    s.step(120);
    const y = v.body.pos.y;
    s.step(480, () => Object.assign(v.van.input, { go: 1, turn: 0 }));
    return { y, v: L.speed(v), up: L.tilt(v) < 0.4 };
  };
  const [van, bike, hauler] = ['van', 'bike', 'hauler'].map(run);
  ok(
    'all three float and stay upright',
    [van, bike, hauler].every(r => r.up && r.y > 0.6),
    `${f1(van.y)} ${f1(bike.y)} ${f1(hauler.y)}`,
  );
  ok(
    'small is quick, big is slow',
    bike.v > van.v * 1.2 && van.v > hauler.v * 1.2,
    `${f1(bike.v)} ${f1(van.v)} ${f1(hauler.v)}`,
  );
}
const pal = (w, x, z) => {
  const p = L.stranger(w, { x, z }, undefined, 1);
  L.warmTo(w, p, w.me, 1);
  L.join(w, p, w.me);
  return p;
};
if (mine()) {
  // riding along, and being driven
  const s = flat(81),
    { w, me } = s,
    v = w.van;
  put(w, v, 0, 4);
  const [a, b] = [pal(w, 3, 0), pal(w, -3, 0)];
  s.step(60);
  put(w, me, 1.4, 5);
  s.step(5);
  L.start(w, me, 'enter', v);
  ok('you take the wheel', L.driver(v) === me);
  s.step(8 * 120);
  ok(
    'and those with you get in as well',
    L.seat(a) === v && L.seat(b) === v,
    `${a.agent.task?.say} ${b.agent.task?.say}`,
  );
  s.step(6 * 120, () => Object.assign(v.van.input, { go: 1, turn: 0 }));
  ok('they stay in on the way', L.seat(a) === v && v.body.pos.distanceTo(me.body.pos) < 3);
  s.step(5 * 120, () => Object.assign(v.van.input, { go: 0, turn: 0 }));
  L.leave(w, me);
  s.step(6 * 120);
  ok('and get out when you do', !L.seat(a) && !L.seat(b));
  // the other way round
  L.send(w, me, a, { target: v, tree: null, point: v.body.pos });
  s.step(10 * 120);
  ok('someone sent to it gets behind the wheel', L.driver(v) === a, a.agent.task?.say);
  put(w, me, v.body.pos.x + 2.5, v.body.pos.z);
  s.step(5);
  for (const p of L.doors(v)) if (L.flat(p, me.body.pos) > 0) put(w, me, p.x, p.z);
  s.step(5);
  L.start(w, me, 'enter', v);
  ok('you can sit next to them', L.seat(me) === v && L.driver(v) === a);
  const to = { x: v.body.pos.x + 60, z: v.body.pos.z + 20 };
  v.van.fuel = 1;
  L.send(w, me, a, { target: null, tree: null, point: to });
  s.step(20 * 120);
  ok('and they drive where you say', L.flat(v.body.pos, to) < 8 && L.seat(me) === v, f1(L.flat(v.body.pos, to)));
  L.leave(w, me);
  put(w, me, to.x - 50, to.z);
  L.call(w, me);
  s.step(3);
  put(w, me, v.body.pos.x - 20, v.body.pos.z);
  L.call(w, me);
  s.step(12 * 120);
  ok('called, they bring it', L.flat(v.body.pos, me.body.pos) < 12, f1(L.flat(v.body.pos, me.body.pos)));
}
if (mine()) {
  // a person at the wheel of something heavy, and a rope
  const s = flat(82),
    { w, me } = s,
    h = L.hauler(w, { x: 0, z: 10 }),
    v = w.van;
  put(w, v, 0, 0);
  put(w, me, 9, 5);
  h.van.fuel = 1;
  const p = pal(w, 4, 8);
  L.sit(h, p);
  roped(w, end(h, { x: 0, y: 0, z: -3.2 }), end(v, { x: 0, y: 0, z: 2.1 }));
  L.send(w, me, p, { target: null, tree: null, point: { x: 0, z: 40 } });
  s.step(20 * 120);
  ok('a hauler tows a van that is switched off', v.body.pos.z > 15, f1(v.body.pos.z));
  // a plank over a hole is a floor like any other
  const b = L.beam(w, { x: 30, z: 0 });
  s.step(60);
  put(w, me, b.body.pos.x, b.body.pos.z);
  me.body.rb.setTranslation(w.inner({ x: b.body.pos.x, y: 1.4, z: b.body.pos.z }), true);
  s.step(120, want(w, { x: 0, z: 0 }));
  ok('a beam can be stood on', me.walker.grounded && me.body.pos.y > 0.9, me.body.pos.y.toFixed(2));
}

// a van without fuel at the bottom of a ditch that is too steep for it. True once it is out
const ditch = help => {
  const { shape } = L.Land.prototype;
  L.Land.prototype.shape = function (x, z) {
    return this.plain ? -Math.max(0, Math.min(1.5, (3.6 - Math.abs(z - 40)) * 0.7)) : shape.call(this, x, z);
  };
  const s = flat(90),
    { w, me } = s,
    v = w.van;
  L.Land.prototype.shape = shape;
  v.van.fuel = 0;
  put(w, me, 3, 32);
  s.step(30);
  put(w, v, 0, 40);
  v.body.rb.setRotation({ x: 0, y: 1, z: 0, w: 0 }, true);
  s.step(60);
  const each = help(s, w, me, v);
  for (let i = 0; i < 45; i++) {
    s.step(120, each);
    if (v.body.pos.z < 36.5 && v.body.pos.y > 0) return true;
  }
  return false;
};
if (mine()) {
  // nobody wrote any of these down: they come out of weight, hands, rope and somebody at the wheel
  const away = { target: null, tree: null, point: { x: 0, z: 0 } },
    at = v => ({ target: v, tree: null, point: { x: v.body.pos.x, z: v.body.pos.z } });
  ok(
    'a dead van does not get out of a ditch by itself',
    !ditch((s, w, me, v) => {
      L.sit(v, me);
      return () => Object.assign(v.van.input, { go: 1, turn: 0 });
    }),
  );
  ok(
    'three get it out with their hands',
    ditch((s, w, me, v) => {
      const a = pal(w, 2, 36),
        b = pal(w, -2, 36);
      L.sit(v, a);
      put(w, me, 0.5, 37.3);
      s.step(5);
      L.start(w, me, 'grab', v);
      L.send(w, me, a, away);
      L.send(w, me, b, at(v));
      return want(w, { x: 0, z: -1 });
    }),
  );
}
if (mine()) {
  ok(
    'or with a rope and something that pulls',
    ditch((s, w, me, v) => {
      const h = L.hauler(w, { x: 0, z: 28 }, Math.PI),
        a = pal(w, 4, 30);
      h.van.fuel = 1;
      L.sit(h, a);
      L.sit(v, me);
      s.step(30);
      roped(w, end(h, { x: 0, y: 0, z: -3.2 }), end(v, { x: 0, y: 0, z: 2.1 }));
      L.send(w, me, a, { target: null, tree: null, point: { x: 0, z: -20 } });
      return () => Object.assign(v.van.input, { go: 1, turn: 0 });
    }),
  );
}

if (mine()) {
  // over the edge of a cliff
  const { shape } = L.Land.prototype;
  L.Land.prototype.shape = function (x, z) {
    return this.plain ? (z > 21 ? -4 : 0) : shape.call(this, x, z);
  };
  const s = flat(91),
    { w, me } = s,
    c = L.crate(w, { x: 0, z: 24 }),
    r = L.rope(w, { x: 0, z: 19 });
  L.Land.prototype.shape = shape;
  put(w, me, 0, 19);
  s.step(60);
  const low = c.body.pos.y;
  L.tie(w, r, end(c, { x: 0, y: 0.25, z: 0 }));
  L.take(w, me, r);
  s.step(330, want(w, { x: 0, z: -1 }));
  const hung = c.body.pos.y;
  let fast = 0;
  s.step(400, () => {
    Object.assign(me.walker.want, { x: 0, z: me.body.pos.z < 18.5 ? 1 : 0, careful: true });
    fast = Math.min(fast, c.body.vel.y);
  });
  ok(
    'a crate is let down a cliff on a rope',
    hung > low + 1.5 && c.body.pos.y < hung - 1.5 && fast > -6, // falling, it would be 10

    `${f1(hung)} to ${f1(c.body.pos.y)} at ${f1(fast)}`,
  );
  s.step(1000, want(w, { x: 0, z: -1 }));
  ok('and hauled up it', c.body.pos.y > -0.5 && r.item.in === me && !me.walker.falls, f1(c.body.pos.y));
}

await L.close();
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);

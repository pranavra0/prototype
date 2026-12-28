// What goes wrong without anyone noticing: lost saves, people who vanish, things held by nobody, impossible land.
// Whatever you would notice by playing does not belong here. node tests/world.mjs, or a share: node tests/world.mjs 0 3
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
const flat = (seed = 1) => {
  const s = L.world(seed, 'flatland');
  put(s.w, s.w.van, 30, 30);
  return s;
};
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
  // the country itself
  const s = L.world(1, 'flatland'),
    lands = [1, 2, 3].map(seed => new L.Land(seed, s.w.phys, s.w.R));
  let rises = 0,
    dry = 0,
    fords = 0,
    deeps = 0,
    n = 0,
    flooded = 0;
  for (const land of lands)
    for (let k = -4; k < 4; k++) {
      let was = Infinity;
      for (let u = -3000; u < 3000; u += 30) {
        const r = L.stretch(land, k, u),
          { x: ux, z: uz } = land.down,
          x = ux * u + uz * r.v,
          z = uz * u - ux * r.v,
          level = land.level(x, z);
        if (level > was + 1e-9) rises++;
        was = level;
        if (land.shape(x, z) > level) dry++;
        if (r.deep < 0.5) fords++;
        if (r.deep > 1.1) deeps++;
        n++;
      }
    }
  for (const land of lands)
    for (let i = -8; i < 8; i++)
      for (let k = -8; k < 8; k++)
        for (const p of L.placesNear(land, i * 200, k * 200, 140))
          if (land.shape(p.x, p.z) < land.level(p.x, p.z) + 0.5) flooded++;
  ok('water never runs uphill, and rivers have no gaps', !rises && !dry, `${rises} ${dry}`);
  ok(
    'some of it is shallow, some deep',
    fords / n > 0.15 && deeps / n > 0.15,
    `${f1((fords / n) * 100)}% ${f1((deeps / n) * 100)}%`,
  );
  ok('no place is under water', !flooded, flooded);
  ok(
    'you start on dry land',
    lands.every(l => l.shape(0, 0) > l.level(0, 0) + 5),
  );
}
await L.close();
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);

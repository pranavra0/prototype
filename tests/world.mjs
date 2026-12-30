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
// beside the nearest camp, and somewhere empty, too far off for what is at the start to stay real
const lived = w => {
  const camps = [...w.land.valley.camps].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  for (const c of camps) if (beside(w, c)) return beside(w, c);
};
const beside = (w, p) => {
  const boxes = L.sitesNear(w.land, p, 60).flatMap(s => s.boxes);
  for (let k = 0; k < 250; k++) {
    const q = { x: p.x + Math.sin(k * 2.4) * (8 + k * 0.1), z: p.z + Math.cos(k * 2.4) * (8 + k * 0.1) };
    const free = !boxes.some(b => L.topOf(b, q.x, q.z, 1.5) !== null);
    if (free && w.land.firm(q) && w.land.shape(q.x, q.z) > w.land.level(q.x, q.z) + 0.5) return q;
  }
};
const off = (w, far = 300) => {
  const { his, camps, bridge } = w.land.valley;
  for (let k = 0; ; k++) {
    const p = L.anywhere(w.land, 999, k);
    if (Math.hypot(p.x, p.z) < far || [his, ...camps, ...bridge].some(o => L.flat(o, p) < 130)) continue;
    if (L.sitesNear(w.land, p, 20).length || w.land.shape(p.x, p.z) < w.land.level(p.x, p.z) + 3) continue;
    if (w.land.firm(p)) return p;
  }
};
const crowd = (w, x, z) =>
  w
    .with('agent')
    .filter(e => L.flat(e.body.pos, { x, z }) < 80)
    .map(e => e.name)
    .sort()
    .join(' ');
if (mine()) {
  const a = L.world(1, 'outside'),
    b = L.world(1, 'outside'),
    { x, z } = lived(a.w);
  visit(a, x, z, 5);
  const by = off(b.w);
  visit(b, by.x, by.z, 5);
  visit(b, x, z, 5);
  const [p, q] = [crowd(a.w, x, z), crowd(b.w, x, z)];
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
  const far = off(w);
  visit(s, far.x, far.z, 4);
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
    here = () => w.with('item').filter(i => !i.walker && !i.item.in && w.seeded(i.id));
  // by one of the big ruins, where nobody lives
  const { sites, camps } = w.land.valley,
    ruin = sites.filter(o => o.big && !o.dens.length && camps.every(c => L.flat(c, o) > 150));
  let at0 = ruin[0];
  for (const o of ruin) {
    visit(s, (at0 = o).x, o.z, 2);
    if (here().length > 1) break;
  }
  const [gone, moved] = here(),
    at = { x: moved.body.pos.x + 9, z: moved.body.pos.z },
    far = off(w);
  w.remove(gone);
  L.push(moved, { x: 0, z: 0 }, 0);
  L.move(w, moved, { ...at, y: w.land.y(at.x, at.z) + 0.6 });
  s.step(5);
  visit(s, far.x, far.z, 3);
  visit(s, at.x + 6, at.z, 3);
  const m = w.entities.get(moved.id);
  ok('what is destroyed stays destroyed', !w.entities.has(gone.id));
  ok(
    'what is moved stays moved, and there is one of it',
    m && L.flat(m.body.pos, at) < 4,
    m ? f1(L.flat(m.body.pos, at)) : 'not there',
  );
  visit(s, far.x, far.z, 128);
  const left = [...w.notes.values()].flatMap(n => n.recs);
  const old = left.filter(r => !r.touched && w.seeded(r.id) && !w.gone.has(r.id) && w.t - r.t > L.RULES.forget + 1);
  ok('what nobody touched is forgotten', !old.length && left.length > 0, `${left.length} written down`);
}
if (mine()) {
  // a pool, half emptied
  const s = L.world(3, 'outside'),
    { w } = s;
  const pool = w.land.valley.sites.find(p => p.form === 'basin'),
    far = off(w);
  visit(s, pool.x, pool.z + 8, 8);
  const full = w.water.total();
  visit(s, far.x, far.z, 3);
  visit(s, pool.x, pool.z + 8, 8);
  ok(
    'a pool is there once, however often you come by',
    Math.abs(w.water.total() - full) < 0.01,
    `${f1(full)} then ${f1(w.water.total())}`,
  );
  w.water.take(pool, 3, 6);
  const less = w.water.total();
  visit(s, far.x, far.z, 3);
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
  const far = off(w);
  visit(s, far.x, far.z, 3);
  const spots = new Set(),
    does = new Set();
  for (let i = 0; i < 40; i++) {
    visit(s, far.x, far.z, 4);
    const r = w.written.get(e.id);
    if (!r) break;
    spots.add(r.at.join());
    does.add(r.plan.say);
  }
  ok('far away they go on living', spots.size > 1 && does.size > 1, `${spots.size} places, ${[...does].join(', ')}`);
  // Where they are off to may be a long way, so go there until they turn up
  let x, z;
  for (let i = 0; i < 40 && !w.entities.has(e.id); i++) {
    ({ x, z } = w.written.get(e.id).plan.to);
    visit(s, x, z, 5);
  }
  const again = w.entities.get(e.id);
  ok('and are found where that took them', again && L.flat(again.body.pos, { x, z }) < 60 && L.trusts(again, me));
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
  const { x, z } = off(w);
  visit(s, x, z, 3); // the crate stays behind
  const pal2 = L.stranger(w, { x: x + 3, z: z + 2 });
  L.warmTo(w, pal2, me, 0.9);
  L.join(w, pal2, me);
  const log2 = L.wood(w, { x: x + 1, z: z + 1 });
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
  const { x, z } = lived(w);
  visit(s, x, z, 9);
  k.put(w);
  // people see to things by themselves, so not quite nothing
  // and camps go on whether anybody is there or not
  const camps = new Set(w.sides.keys()),
    theirs = r =>
      r.id === w.van.id || // that one is yours
      camps.has(r.agent?.side) ||
      [...w.sides.values()].some(t => Math.hypot(r.at[0] - t.home.x, r.at[2] - t.home.z) < 9),
    rest = [...k.rows.values()].filter(r => !theirs(r)).length,
    near = k.kept().head.near.filter(r => !theirs(r)).length;
  ok('what nobody touched takes no room', rest === 0 && near < 6, `${rest} and ${near}`);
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
  // camps, what they have, who is out for them and what they ask: the same after a save, and after you have been there
  const s = L.world(3, 'outside'),
    { w } = s,
    k = shelf();
  const [asks] = [...w.sides.values()].filter(t => t.ask),
    pass = (w, days) => {
      for (let i = 0; i < days * L.RULES.day; i++) {
        w.t++;
        w.clock += 1 / L.RULES.day;
        if (w.clock >= 1) (w.clock--, w.days++);
        for (let n = 0; n < 40; n++) L.farLife(w);
        L.sideLife(w);
      }
    };
  w.agreed.add(asks.id);
  w.fallen.push({ id: 1, t: 5 });
  asks.knows.push(L.fact(w, { what: 'took', by: 'you', to: asks.id, p: asks.home }));
  pass(w, 1.3);
  const tell = w =>
      [...w.sides.values()]
        .map(t => {
          const who = t.folk.map(id => w.written.get(id) ?? w.entities.get(id));
          return [
            t.id,
            who.map(e => e?.name + (e?.agent.trek?.kind ?? '')),
            ...[t.meals, t.bad, t.gave, t.ask, t.mood, t.knows, t.needs].map(o => JSON.stringify(o)),
            w.agreed.has(t.id),
            L.lots(w, t.home)
              .map(o => o.id)
              .sort(),
          ].join(' ');
        })
        .join('\n'),
    once = w => {
      const ids = [...w.entities.keys()];
      for (const id of w.filed) L.forEachRec(w.written.get(id), o => ids.push(o.id));
      return new Set(ids).size === ids.length;
    };
  k.put(w);
  const b = L.world(k.kept(), 'again');
  ok('camps are kept as they are', w.sides.size > 2 && tell(w) === tell(b.w) && once(b.w), `${w.sides.size} camps`);
  ok('and what they ask and know', [...w.sides.values()].some(t => t.ask) && b.w.fallen.length === w.fallen.length);
  const lost = w => [...w.sides.values()].filter(t => t.ask?.prize && !L.exists(w, t.ask.prize)).map(t => t.id);
  ok('what they would give for it is somewhere', !lost(w).length && !lost(b.w).length, lost(w).join());
  const t = asks,
    all = t.folk.length;
  visit(b, t.home.x, t.home.z, 20);
  const here = once(b.w) && t.folk.every(id => b.w.entities.has(id) || b.w.written.has(id));
  visit(b, 0, 0, 5);
  ok(
    'and nobody is lost or doubled by a visit',
    here && once(b.w) && t.folk.every(id => b.w.entities.has(id) || b.w.written.has(id)),
    `${all} people`,
  );
}
if (mine()) {
  // twelve days with nobody there: they still carry things about and ask for things, and what they would give is not lost
  const { w } = L.world(4, 'outside'),
    late = { sent: 0, brought: 0 },
    lost = new Set(),
    days = 12;
  w.listeners.push((name, d) => {
    if (name === 'town' && w.days > days - 5 && d.what in late) late[d.what]++;
  });
  for (let i = 0; i < days * L.RULES.day; i++) {
    w.t++;
    w.clock += 1 / L.RULES.day;
    if (w.clock >= 1) (w.clock--, w.days++);
    for (let n = 0; n < 40; n++) L.farLife(w);
    L.sideLife(w);
    L.answers(w);
    if (i % 60 === 0) for (const t of w.sides.values()) if (t.ask?.prize && !L.exists(w, t.ask.prize)) lost.add(t.id);
  }
  const asks = [...w.sides.values()].filter(t => t.ask).length;
  ok(
    'after twelve days goods still move and camps still ask',
    late.sent > 0 && late.brought > 0 && asks > 0,
    `sent ${late.sent}, brought ${late.brought}, ${asks} of ${w.sides.size} ask`,
  );
  ok('and what they would give is still there', !lost.size, [...lost].join());
}
if (mine()) {
  // Nobody knows what they could not know: they saw it, came across it, were told, or it is known at their fire
  const s = L.world(6, 'outside'),
    { w, me } = s,
    k = shelf(),
    { ASKS, NEWS, TOWNS } = L,
    had = new Map(),
    knew = new Map(),
    odd = [];
  const everybody = () =>
    [
      ...w.with('agent').map(e => [e.id, e.agent, L.at(e)]),
      ...[...w.written.values()].filter(r => r.agent).map(r => [r.id, r.agent, L.spotOf(r)]),
    ].map(([id, a, p]) => ({ id, a, p: { x: p.x, z: p.z } }));
  const bodies = () => [
    ...w.with('was').map(e => [e.was, L.at(e)]),
    ...[...w.written.values()].filter(r => r.was !== undefined).map(r => [r.was, L.spotOf(r)]),
  ];
  const look = (slack = 3) => {
    const all = everybody(),
      sides = [...w.sides.values()];
    for (const { id, a, p } of all)
      for (const f of a.knows) {
        if (had.get(id)?.has(f)) continue;
        const it = w.facts.get(f);
        if (!it) continue; // forgotten since
        const ok =
          (w.t - it.t < 1 && L.flat(p, it.p) < NEWS.loud + slack) ||
          all.some(o => o.id !== id && had.get(o.id)?.has(f) && L.flat(o.p, p) < ASKS.heard + slack) ||
          bodies().some(([was, q]) => was === it.about && L.flat(q, p) < ASKS.heard + slack) ||
          sides.some(t => t.knows.includes(f) && Math.min(L.flat(t.home, p), L.flat(a.home, p)) < ASKS.heard + slack);
        if (!ok) odd.push(`${id} ${it.what}`);
      }
    for (const t of sides)
      for (const f of t.knows) {
        if (knew.get(t.id)?.has(f)) continue;
        const it = w.facts.get(f);
        const told = o =>
          o.a.knows.includes(f) && Math.min(L.flat(o.p, t.home), L.flat(o.p, o.a.home)) < ASKS.heard + slack;
        const there = it?.to === t.id && w.t - it.t < 1; // far off, it is done and seen at once
        if (it && !there && !all.some(told) && !(t.id === 'his' && !knew.get('his')?.size))
          odd.push(`${t.id} ${it.what}`);
      }
    had.clear();
    knew.clear();
    for (const { id, a } of all) had.set(id, new Set(a.knows));
    for (const t of sides) knew.set(t.id, new Set(t.knows));
  };
  look();
  const days = n => {
    for (let i = 0; i < n * L.RULES.day * 2; i++) {
      w.t += 0.5;
      w.clock += 0.5 / L.RULES.day;
      if (w.clock >= 1) (w.clock--, w.days++);
      for (let j = 0; j < 20; j++) L.farLife(w);
      L.sideLife(w);
      look();
    }
  };
  days(1.2);
  // somebody at a camp is hit, and he is killed, both with others about
  const c = w.land.valley.camps[0],
    his = w.sides.get('his'),
    lord = L.whereIs(w, his.lord);
  for (const [p, hit] of [
    [c, () => w.with('agent').find(e => e.agent.side === c.id)],
    [lord, () => w.entities.get(his.lord)],
  ]) {
    visit(s, p.x + 9, p.z, 4);
    look(9);
    const e = hit();
    if (e) L.hurt(w, e, 9, me);
    for (let i = 0; i < 40; i++) (visit(s, p.x + 9, p.z, 0.1), look());
  }
  const died = !L.exists(w, his.lord);
  visit(s, 0, 0, 2);
  look(99); // whoever was put away since is where that took them
  days(3);
  const about = [...w.facts.values()];
  ok('nobody knows a thing they could not know', died && !odd.length, `${about.length} facts, ${odd.slice(0, 5)}`);
  k.put(w);
  const b = L.world(k.kept(), 'again').w,
    tell = w =>
      JSON.stringify([
        [...w.facts.values()],
        w.nextFact,
        [...w.sides.values()].map(t => [t.id, t.lord, t.sign, t.knows, t.mood]),
        [...had.keys()].sort().map(id => [id, L.someone(w, id)?.knows.join() ?? '']),
      ]);
  ok('and that is all still known after a save', tell(w) === tell(b), `${had.size} people`);
}
if (mine()) {
  // half a can is half a can
  const s = flat(44),
    { w } = s,
    k = shelf(),
    e = L.fuel(w, { x: 4, z: 4 }),
    m = L.maker(w, { x: 9, z: 9 });
  e.kilos = 5;
  L.weigh(e);
  Object.assign(m.maker, { holds: 7, due: 0 });
  visit(s, 500, 0, 5);
  visit(s, 0, 0, 5);
  k.put(w);
  const t = L.world(k.kept(), 'again'),
    f = t.w.entities.get(e.id),
    holds = t.w.entities.get(m.id).maker.holds;
  t.step(1); // that is when physics works out the weights
  ok(
    'what is left in a can and a machine is left',
    f.kilos === 5 && Math.abs(f.body.rb.mass() - 5) < 0.1 && holds === 7,
    `${f.kilos} kilos, weighs ${f.body.rb.mass().toFixed(1)}, holds ${holds}`,
  );
}
if (mine()) {
  // a slab, a hanging rope, a load, a path, a wheel taken off and whatever was switched on: as you left them
  const s = L.world(45, 'outside'), // on real ground, or a rope is too short when it comes back
    { w } = s,
    k = shelf(),
    slab = L.slab(w, { x: 4, z: 4 }),
    beam = L.beam(w, { x: -6, z: 4 }),
    rope = L.rope(w, { x: 8, z: 4 }),
    lamp = L.thing(w, 'lamp', { x: 2, z: 8 }),
    winch = L.thing(w, 'winch', { x: 14, z: 4 }),
    drum = L.thing(w, 'drum', { x: 4, z: 10 }),
    v = L.vehicle(w, 'hauler', { x: 20, z: 12 }),
    crate = L.crate(w, { x: 26, z: 12 });
  L.tie(w, rope, { id: null, p: { x: 8, y: w.land.y(8, 4) + 3.5, z: 4 } });
  L.tie(w, winch, { id: slab.id, p: { x: 0, y: 0.12, z: 0 } });
  L.tie(w, winch, { id: null, p: { x: 14, y: w.land.y(14, 4) + 0.3, z: 4 } });
  L.stow(v, crate);
  drum.kilos = 21;
  L.weigh(drum);
  lamp.gear.on = true;
  v.van.wheels[1].off = true;
  for (const e of [slab, beam, rope, lamp, winch, drum, v]) e.touched = true;
  for (let i = 0; i < 20; i++) L.trodden(w, { x: 0, z: 0 }, { x: 30, z: 0 });
  s.step(240);
  const tell = w =>
      [
        ...[slab, beam].flatMap(e => {
          const { x, z } = L.at(w.entities.get(e.id));
          return [Math.round(x * 4), Math.round(z * 4)];
        }),
        !!L.hanging(w.entities.get(rope.id)),
        w.entities.get(winch.id).rope.a.id === slab.id && !!w.entities.get(winch.id).rope.b,
        w.entities.get(lamp.id).gear.on,
        w.entities.get(drum.id).kilos,
        w.entities.get(drum.id).stuff.fuels,
        w.entities
          .get(v.id)
          .van.wheels.map(o => +!!o.off)
          .join(''),
        L.cargo(w.entities.get(v.id)).filter(Boolean).length,
        L.wornAt(w, 15, 0) > 0.5,
      ].join(' '),
    was = tell(w);
  const far = off(w);
  visit(s, far.x, far.z, 5);
  const gone = !w.entities.has(slab.id);
  visit(s, 0, 0, 5);
  ok('what was left behind is there when you come back', gone && tell(w) === was, tell(w));
  k.put(w);
  const t = L.world(k.kept(), 'again');
  t.step(240);
  ok('and after a save', tell(t.w) === was, `${tell(t.w)}, was ${was}`);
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
  const far = off(b.w);
  visit(b, far.x, far.z, 40);
  for (const p of [{ x: 0, z: 0 }, far, { x: 30, z: 60 }, { x: 0, z: 0 }]) visit(b, p.x, p.z, 3);
  ok('nor in coming and going', there(b) === 24, `${there(b)} of 24`);
  k.put(b.w);
  const c = L.world(k.kept(), 'again');
  ok('nor the second time', there(c) === 24, `${there(c)} of 24`);
  k.put(c.w);
  const { head, recs } = k.kept(),
    ids = [...head.near, ...recs].map(r => r.id);
  ok('and nobody is kept twice', new Set(ids).size === ids.length, `${ids.length} kept`);
}

/** The land of a seed, with nothing on it but itself. */
const phys = L.world(1, 'flatland').w;
const valley = seed => {
  const land = new L.Land(seed, phys.phys, phys.R);
  return land;
};
if (mine()) {
  // you wake by your last fire, and everything you had is still somewhere
  const s = L.world(6, 'outside'),
    { w, me } = s,
    pal = L.stranger(w, { x: 3, z: 1 }),
    log = L.wood(w, { x: 1, z: 1 }),
    far = off(w);
  s.step(60);
  L.warmTo(w, pal, me, 0.9);
  L.join(w, pal, me);
  L.take(w, me, log);
  w.hearth = { x: far.x, z: far.z };
  w.clock = 0.8;
  me.walker.strength = 0;
  s.step(480);
  ok(
    'you wake at your last fire, with nothing and nobody',
    L.flat(me.body.pos, far) < 4 && me.walker.strength > 0 && !me.walker.load.length && !L.crew(w, me).length,
  );
  const is = e =>
    +w.entities.has(e.id) +
    +w.written.has(e.id) +
    [...w.notes.values()].flatMap(n => n.recs ?? []).filter(r => r.id === e.id && !w.written.has(r.id)).length;
  ok('and they are where you left them, once', is(pal) === 1 && is(log) === 1, `${is(pal)} ${is(log)}`);
  const k = shelf();
  k.put(w);
  ok('and that fire is kept', L.flat(L.world(k.kept(), 'again').w.hearth, far) < 1);
}
// ---------- the valley itself ----------
const RUNS = 5;
for (let run = 0; run < RUNS; run++) {
  // fifty of them, ten at a time
  if (!mine()) continue;
  const alone = [],
    badly = [];
  let slow = 0;
  for (let seed = 1 + run * 10; seed <= 10 + run * 10; seed++) {
    const t = performance.now(),
      land = valley(seed),
      { camps, his, sites } = land.valley;
    slow = Math.max(slow, performance.now() - t);
    // along the ways people take, which never go over his bridge
    if (camps.some(p => !L.between({ land, crossings: [] }, { home: { x: 0, z: 0 } }, { home: p }))) alone.push(seed);
    const near = camps.some((a, i) => camps.some((b, j) => i < j && L.flat(a, b) < L.VALLEY.apart)),
      count = camps.length < L.VALLEY.camps[0] || camps.length > L.VALLEY.camps[1],
      wet =
        [his, ...camps, { x: 0, z: 0 }].some(p => land.shape(p.x, p.z) < land.level(p.x, p.z) + 1) ||
        sites.some(o => o.dens.some(({ spot }) => spot.y < land.level(spot.x, spot.z)));
    let open = 0;
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2,
        { x, z } = L.VALLEY.middle,
        up = r => land.shape(x + Math.sin(a) * r, z + Math.cos(a) * r);
      if (up(760) < up(640) + 100) open++;
    }
    // nothing lies over his bridge, and it ends on the ground
    const [a, b] = land.valley.bridge,
      deck = Math.max(...sites.find(o => o.id === 'bridge').boxes.map(o => L.topOf(o, a.x, a.z, 1) ?? -Infinity)),
      buried = [0, 0.05, 0.95, 1].some(k => land.shape(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k) > deck + 0.45),
      short = [a, b].some(q => land.shape(q.x, q.z) < deck - 1);
    if (near || count || wet || open || buried || short)
      badly.push(`${seed}:${[near, count, wet, open, buried, short].map(Number)}`);
  }
  ok(`valleys ${run * 10 + 1} to ${run * 10 + 10} join up without his bridge`, !alone.length, alone.join());
  ok('with room between the camps, dry, mountains all round and a bridge to cross', !badly.length, badly.join(' '));
  ok('and each is made in under four seconds', slow < 4000, `${Math.round(slow)} ms at most`);
}
if (mine()) {
  let rises = 0,
    dry = 0,
    wide = 0,
    hung = 0;
  for (const seed of [1, 2, 3]) {
    const land = valley(seed);
    let was = Infinity;
    for (let u = -640; u < 640; u += 10) {
      const p = L.spotAt(land, u, L.stretch(land, u).v),
        level = land.level(p.x, p.z);
      if (level > was + 1e-9) rises++;
      was = level;
      if (land.shape(p.x, p.z) > level) dry++;
    }
    for (const s of land.valley.sites) {
      if (s.form === 'bridge') continue; // stands on its banks
      const g = L.unheld(s.boxes, (x, z) => land.shape(x, z));
      hung += g.size;
      for (const b of s.boxes) if (Math.hypot(b.w, b.d) > 48) wide++;
    }
  }
  ok('water never runs uphill, and the river has no gaps', !rises && !dry, `${rises} ${dry}`);
  ok('nothing hangs in the air', !hung, hung);
  ok('nothing built is too wide to be made real a region at a time', !wide, wide);
}
await L.close();
console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);

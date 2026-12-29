// Looks at whole worlds and says what they are like, to balance WORLD in rules.ts by. Not a test, read it. Nothing is put right.
// node tests/survey.mjs [worlds] [days] [first seed] [folder for pictures]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open } from './load.mjs';

const [worlds = 6, days = 12, first = 1] = process.argv.slice(2, 5).map(Number),
  dir = process.argv[5] === 'one' ? process.argv[6] : process.argv[5],
  R = 1500; // metres round the start

if (process.argv[5] !== 'one') {
  // three at a time, each on its own
  const seeds = Array.from({ length: worlds }, (_, i) => first + i),
    all = [];
  if (dir) mkdirSync(dir, { recursive: true });
  const work = async () => {
    for (let s; (s = seeds.shift()) !== undefined;)
      all.push(
        await new Promise((yes, no) => {
          const p = spawn(process.execPath, [fileURLToPath(import.meta.url), 1, days, s, 'one', dir ?? '']);
          let out = '',
            err = '';
          p.stdout.on('data', d => (out += d));
          p.stderr.on('data', d => (err += d));
          p.on('close', () => (out.includes('{') ? yes(JSON.parse(out.slice(out.indexOf('{')))) : no(new Error(err))));
        }),
      );
  };
  await Promise.all([work(), work(), work()]);
  all.sort((a, b) => a.seed - b.seed);
  const col = (name, f) => console.log(name.padEnd(34), all.map(o => String(f(o)).padStart(7)).join(' '));
  const share = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '-');
  col('seed', o => o.seed);
  console.log('\nWhat you see, standing anywhere');
  col('  big things in view', o => o.view.toFixed(1));
  col('  ways they pull (of 8)', o => o.pulls.toFixed(1));
  col('  nothing at all', o => share(o.blank, o.stood));
  col('  lights or smoke', o => o.lights.toFixed(1));
  col('  metres to something', o => Math.round(o.next));
  console.log('\nHow it can be reached');
  col('  spots up high', o => o.up);
  col('  on foot', o => share(o.foot, o.up));
  col('  and with beams or slabs', o => share(o.beam, o.up));
  col('  and with ropes as well', o => share(o.rope, o.up));
  col('  not at all', o => share(o.up - o.foot - o.beam - o.rope, o.up));
  console.log(`\nWho lives there, and after ${days} days`);
  col('  homes', o => o.dens);
  for (const who of ['camp', 'settlement', 'raiders', 'guards', 'beast', 'little', 'nobody'])
    col('  ' + who, o => `${o.then[who] ?? 0}>${o.now[who] ?? 0}`);
  col('  changed hands', o => o.news);
  col('  never lived in', o => share(o.unused, o.dens));
  console.log('\nHow different the countries are');
  col('  countries', o => o.countries);
  col('  shared by two of them', o => share(o.alike, 1));
  const has = o => o.folk + o.about > 0 && o.vehicle > 0 && o.maker > 0 && o.tank + o.cans > 0;
  console.log('\nOn the way to the horizon');
  col('  camps within 350 m', o => o.folk);
  col('  people out near the start', o => o.about);
  col('  vehicles, 150 m to each side', o => o.vehicle);
  col('  up on something', o => o.aloft);
  col('  old machines', o => o.maker);
  col('  tanks', o => o.tank);
  col('  cans of fuel lying about', o => o.cans);
  col('  longest stretch with none, m', o => Math.round(o.dull));
  col('  people, vehicle, machine, fuel', o => (has(o) ? 'all' : '-'));
  console.log(`  all four: ${all.filter(has).length} of ${all.length}`);
  console.log(`\nHow camps get on, over ${days} days`);
  const e = f => o => f(o.towns);
  col(
    '  camps, at first and at last',
    e(t => `${t.first}>${t.last}`),
  );
  col(
    '  of them settlements',
    e(t => `${t.big}>${t.bigLast}`),
  );
  col(
    '  people in them',
    e(t => `${t.folk}>${t.folkLast}`),
  );
  col(
    '  grew, shrank, died, driven out',
    e(t => `${t.grew}/${t.shrank}/${t.over}/${t.moved}`),
  );
  col(
    '  no fire tonight',
    e(t => t.dark),
  );
  col(
    '  can get to another',
    e(t => t.joined),
  );
  col(
    '  went looking, and found',
    e(t => `${t.found + t.nothing}>${t.found}`),
  );
  col(
    '  sent to others',
    e(t => t.sent),
  );
  col(
    '  brought, there and back',
    e(t => t.brought),
  );
  col(
    '  out on the road by day',
    e(t => t.out),
  );
  col(
    '  things in one, middle and most',
    e(t => `${t.middle}/${t.most}`),
  );
  for (const k of ['wood', 'food', 'fuel', 'crate', 'rope'])
    col(
      `  make ${k}, lack it`,
      e(t => `${t.makes[k] ?? 0}/${t.lacks[k] ?? 0}`),
    );
  const odd = all.flatMap(o => o.odd.map(e => ({ ...e, seed: o.seed }))).sort((a, b) => b.how - a.how);
  console.log('\nThe oddest');
  for (const e of odd.slice(0, 12))
    console.log(`  seed ${e.seed} at ${Math.round(e.x)}, ${Math.round(e.z)}: ${e.text}`);
  process.exit(0);
}

const L = await open(),
  { w } = L.world(first, 'outside'),
  { land } = w,
  sites = L.sitesNear(land, { x: 0, z: 0 }, R).map(s => L.raised(land, s)),
  big = sites.filter(s => s.big),
  o = { seed: first, view: 0, pulls: 0, blank: 0, stood: 0, lights: 0, next: 0, up: 0, foot: 0, beam: 0, rope: 0 };

// ---------- who ----------
const none = new Map(),
  count = l => l.reduce((n, who) => ((n[who ?? 'nobody'] = (n[who ?? 'nobody'] ?? 0) + 1), n), {}),
  lives = sites.map(s => ({ s, ...L.keepers(land, s, days, none) })),
  news = lives.flatMap(l => l.news.map(n => ({ ...n, s: l.s })));
o.dens = sites.reduce((n, s) => n + s.dens.length, 0);
o.then = count(sites.flatMap(s => s.dens.map(d => d.first)));
o.now = count(lives.flatMap(l => l.now));
o.news = news.length;
const used = new Set([...sites.flatMap(s => s.dens.filter(d => d.first).map(d => d.id)), ...news.map(n => n.den.id)]);
o.unused = o.dens - used.size;

// ---------- what can be seen, from points all over ----------
const lit = lives.flatMap(l =>
    l.s.dens.filter((d, i) => ['camp', 'settlement', 'guards'].includes(l.now[i])).map(d => d.spot),
  ),
  hidden = (p, x, y, z) => {
    const d = Math.hypot(x - p.x, z - p.z),
      n = Math.ceil(d / 25);
    for (let i = 1; i < n; i++) {
      const k = i / n;
      if (land.shape(p.x + (x - p.x) * k, p.z + (z - p.z) * k) > p.y + (y - p.y) * k) return true;
    }
    return false;
  };
for (let i = 0; i < 60; i++) {
  const x = (land.hash(i, 1, 9000) - 0.5) * 1400,
    z = (land.hash(i, 2, 9000) - 0.5) * 1400,
    p = { x, z, y: land.shape(x, z) + 1.7 };
  if (land.level(x, z) > p.y) continue;
  o.stood++;
  const ways = new Set();
  let seen = 0;
  for (const s of big) {
    // a few of its tallest pieces will do
    const tops = (s.tops ??= [...s.boxes]
        .sort((a, b) => b.y + b.h / 2 - a.y - a.h / 2)
        .filter((_, i) => i % 12 === 0)
        .slice(0, 8)),
      b = tops.find(b => Math.hypot(b.x - x, b.z - z) < 800 && !hidden(p, b.x, b.y + b.h / 2, b.z));
    if (!b) continue;
    seen++;
    ways.add(Math.floor(((Math.atan2(b.x - x, b.z - z) + Math.PI) / (Math.PI * 2)) * 7.999));
  }
  o.view += seen;
  o.pulls += ways.size;
  if (!seen) o.blank++;
  o.lights += lit.filter(q => Math.hypot(q.x - x, q.z - z) < 800 && !hidden(p, q.x, q.y + 25, q.z)).length;
  let near = 1e9;
  for (const s of sites)
    for (const b of s.boxes) near = Math.min(near, Math.hypot(b.x - x, b.z - z) - Math.hypot(b.w, b.d) / 2);
  o.next += Math.max(0, near);
}
for (const k of ['view', 'pulls', 'lights', 'next']) o[k] /= o.stood;

// ---------- what can be reached ----------
// Floors that hang together are one island. A beam gets you from one to the next, or a rope down from above.
const at = (x, z) => Math.floor(x / 6) + ',' + Math.floor(z / 6);
for (const s of big) {
  let g = L.footholds(land, new L.Built(s.boxes)),
    r;
  while (!(r = g.next()).done);
  const { nodes, root } = r.value,
    cells = new Map(),
    size = new Map(),
    ways = new Map(); // island: [other, how]
  const link = (a, b, how) =>
    (ways.get(a) ?? ways.set(a, new Map()).get(a)).set(b, Math.min(how, ways.get(a).get(b) ?? 9));
  nodes.forEach((n, i) => {
    if (!i || n.y < n.g + 0.6) return;
    const me = root(i);
    size.set(me, (size.get(me) ?? 0) + 1);
    if (n.y - land.shape(n.x, n.z) < 2.5) link(0, me, 1); // leaned against it
    const X = Math.floor(n.x / 6),
      Z = Math.floor(n.z / 6);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const o of cells.get(X + a + ',' + (Z + b)) ?? []) {
          if (o.me === me) continue;
          const d = Math.hypot(o.n.x - n.x, o.n.z - n.z),
            up = o.n.y - n.y;
          if (d < 6 && Math.abs(up) < 2.5) (link(me, o.me, 1), link(o.me, me, 1));
          else if (d < 5 && Math.abs(up) < 12) up > 0 ? link(o.me, me, 2) : link(me, o.me, 2);
        }
    const key = at(n.x, n.z);
    (cells.get(key) ?? cells.set(key, []).get(key)).push({ n, me });
  });
  const flood = most => {
    const seen = new Set([0]),
      todo = [0];
    for (const i of todo)
      for (const [b, how] of ways.get(i) ?? []) if (how <= most && !seen.has(b)) (seen.add(b), todo.push(b));
    return [...seen].reduce((n, i) => n + (size.get(i) ?? 0), 0);
  };
  const walk = size.get(0) ?? 0,
    beam = flood(1),
    all = flood(2);
  o.up += [...size.values()].reduce((a, b) => a + b, 0);
  o.foot += walk;
  o.beam += beam - walk;
  o.rope += all - beam;
}

// ---------- countries ----------
const lands = [...new Map(big.map(s => [s.country.id, s.country])).values()],
  marks = c => [
    ...c.forms,
    'ruin ' + c.ruin,
    'much ' + c.plenty,
    'no ' + c.none,
    ...(c.full > 0.1 ? c.folk : ['nobody']),
  ],
  pairs = lands.flatMap((a, i) => lands.slice(i + 1).map(b => [marks(a), marks(b)]));
o.countries = lands.length;
o.alike = pairs.length
  ? pairs.reduce((n, [a, b]) => n + a.filter(m => b.includes(m)).length / Math.max(a.length, b.length), 0) /
    pairs.length
  : 0;

// ---------- on the way ----------
{
  const far = L.horizon(land),
    long = Math.hypot(far.x, far.z),
    ux = far.x / long,
    uz = far.z / long,
    along = p => p.x * ux + p.z * uz,
    beside = p => Math.abs(p.x * uz - p.z * ux) <= 150 && along(p) >= 0 && along(p) <= long,
    there = new Map(sites.map(s => [s.id, s]));
  for (let d = 0; d <= long; d += 100)
    for (const s of L.sitesNear(land, { x: ux * d, z: uz * d }, 200)) there.set(s.id, L.raised(land, s));
  const stands = [...there.values()].flatMap(s => s.placed).filter(beside),
    cans = [...there.values()].flatMap(s => s.loose.filter(l => l.kind === 'fuel')).filter(beside),
    at = [0, ...[...stands, ...cans].map(along), long].sort((a, b) => a - b);
  o.folk = lives.flatMap(l => l.s.dens.filter(d => L.isTown(d.first) && Math.hypot(d.spot.x, d.spot.z) < 350)).length;
  o.about = w.with('agent').filter(e => e.look === 'person').length;
  o.vehicle = stands.filter(p => p.row === 0).length;
  o.aloft = stands.filter(p => p.row === 0 && p.on !== undefined).length;
  o.maker = stands.filter(p => p.what === 'maker').length;
  o.tank = stands.filter(p => p.what === 'tank').length;
  o.cans = cans.length;
  o.dull = Math.max(...at.slice(1).map((d, i) => d - at[i]));
}

// ---------- how camps get on ----------
{
  const n = { found: 0, nothing: 0, sent: 0, brought: 0, over: 0, moved: 0, came: 0, left: 0 },
    r = Math.ceil(R / L.CHUNK),
    sum = (l, f) => l.reduce((a, b) => a + f(b), 0),
    lot = t => L.lots(w, t.p);
  w.listeners.push((name, d) => name === 'town' && n[d.what]++);
  for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) L.openTowns(w, i, k);
  const was = new Map([...w.towns].map(([id, t]) => [id, t.folk.length])),
    all = () => [...w.towns.values()],
    t = (o.towns = {
      first: was.size,
      folk: sum([...was.values()], x => x),
      big: all().filter(t => t.who !== 'camp').length,
    });
  let road = 0,
    looked = 0;
  for (let s = 0; s < (days - 1) * L.RULES.day * 2; s++) {
    w.t += 0.5;
    w.clock += 0.5 / L.RULES.day;
    if (w.clock >= 1) (w.clock--, w.days++);
    for (let i = 0; i < 20; i++) L.farLife(w);
    L.townLife(w);
    if (s % 240 === 0 && w.clock < 0.5) {
      looked++;
      road += [...w.written.values()].filter(r => r.agent?.trek || r.agent?.want?.what === 'reach').length;
    }
  }
  const kinds = l => l.reduce((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {}),
    things = all()
      .map(t => lot(t).length)
      .sort((a, b) => a - b);
  Object.assign(t, n, {
    last: w.towns.size,
    bigLast: all().filter(t => t.who !== 'camp').length,
    folkLast: sum(all(), t => t.folk.length),
    grew: all().filter(t => t.folk.length > (was.get(t.id) ?? 99)).length,
    shrank: all().filter(t => t.folk.length < (was.get(t.id) ?? 0)).length,
    dark: all().filter(t => !t.lit).length,
    joined: all().filter(a =>
      all().some(b => a !== b && Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) < 700 && L.between(w, a, b)),
    ).length,
    out: Math.round(road / looked),
    middle: things[things.length >> 1] ?? 0,
    most: things.at(-1) ?? 0,
    makes: kinds(all().map(t => t.makes)),
    lacks: kinds(all().flatMap(t => L.lacks(t, lot(t)))),
  });
}

// ---------- the oddest ----------
o.odd = [];
const say = (how, p, text) => o.odd.push({ how, x: p.x, z: p.z, text });
for (const s of big) {
  if (s.long > 1250) say(s.long / 700, s, `a ${s.form}, ${Math.round(s.long)} m long and ${s.country.ruin}`);
  const top = s.spots.filter(p => p.reach).sort((a, b) => b.y - a.y)[0];
  if (top && top.y - s.y > 45)
    say((top.y - s.y) / 32, top, `a ${s.form} that can be walked up for ${Math.round(top.y - s.y)} m`);
  const over = big.find(
    b => b.id > s.id && b.form !== s.form && b.boxes.some(q => s.boxes.some(r => Math.hypot(q.x - r.x, q.z - r.z) < 6)),
  );
  if (over) say(1.4, s, `a ${s.form} and a ${over.form} run through each other`);
}
for (const l of lives)
  for (const d of l.s.dens) {
    const had = l.news.filter(n => n.den === d);
    if (had.length > 3)
      say(
        had.length / 2,
        d.spot,
        `${l.s.form}: ${[d.first, ...had.map(n => n.to)].map(x => x ?? 'nobody').join(' > ')}`,
      );
  }
o.odd.sort((a, b) => b.how - a.how);
o.odd = o.odd.slice(0, 5);

// ---------- from above ----------
if (process.argv[6]) {
  const N = 150,
    c = (2 * R) / N,
    out = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-R} ${-R} ${2 * R} ${2 * R}" width="1100" height="1100">`,
    ];
  for (let i = 0; i < N; i++)
    for (let k = 0; k < N; k++) {
      const x = -R + (i + 0.5) * c,
        z = -R + (k + 0.5) * c,
        y = land.shape(x, z),
        g = Math.max(120, Math.min(245, Math.round(165 + y * 0.9))),
        wet = land.level(x, z) > y;
      out.push(
        `<rect x="${x - c / 2}" y="${z - c / 2}" width="${c + 1}" height="${c + 1}" fill="${wet ? '#7fb2d6' : `rgb(${g},${g},${g})`}"/>`,
      );
    }
  const colour = {
    camp: '#ff8a2a',
    settlement: '#ffd02a',
    raiders: '#c02020',
    guards: '#2060d0',
    beast: '#7a2aa0',
    little: '#2a9a3a',
  };
  for (const s of sites)
    for (const b of s.boxes)
      out.push(
        `<rect x="${(-b.w / 2).toFixed(1)}" y="${(-b.d / 2).toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.d.toFixed(1)}" fill="#33383d" fill-opacity="0.55" transform="translate(${b.x.toFixed(1)} ${b.z.toFixed(1)}) rotate(${((-b.yaw * 180) / Math.PI).toFixed(1)})"/>`,
      );
  for (const l of lives)
    l.s.dens.forEach((d, i) => {
      const who = l.now[i];
      out.push(
        `<circle cx="${d.spot.x}" cy="${d.spot.z}" r="${who ? 15 : 8}" fill="${who ? colour[who] : 'none'}" stroke="#fff" stroke-width="3"><title>${who ?? 'nobody'}</title></circle>`,
      );
    });
  for (const p of sites.flatMap(s => s.placed))
    out.push(
      `<rect x="${p.x - 9}" y="${p.z - 9}" width="18" height="18" fill="${p.what === 'maker' ? '#d9534a' : p.what === 'tank' ? '#e3bd37' : '#fff'}" stroke="#000" stroke-width="3"><title>${p.what}</title></rect>`,
    );
  out.push('<circle r="12" fill="#fff" stroke="#000" stroke-width="4"/></svg>');
  writeFileSync(`${process.argv[6]}/world-${first}.svg`, out.join('\n'));
}
console.log(JSON.stringify(o));
await L.close();
process.exit(0);

// Looks at whole valleys and says what they are like, to balance WORLD and TOWNS in rules.ts by. Not a test, read it. Nothing is
// put right.
// node tests/survey.mjs [valleys] [days] [first seed] [folder for pictures]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { open } from './load.mjs';

const [valleys = 6, days = 12, first = 1] = process.argv.slice(2, 5).map(Number),
  dir = process.argv[5] === 'one' ? process.argv[6] : process.argv[5];

if (process.argv[5] !== 'one') {
  // three at a time, each on its own
  const seeds = Array.from({ length: valleys }, (_, i) => first + i),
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
  for (const name of Object.keys(all[0]))
    console.log(name.padEnd(36), all.map(o => String(o[name]).padStart(9)).join(' '));
  process.exit(0);
}

const L = await open(),
  { w } = L.world(first, 'outside'),
  { land } = w,
  v = land.valley,
  { middle: M } = L.VALLEY,
  o = { seed: first },
  sum = (l, f) => l.reduce((a, b) => a + f(b), 0),
  flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
  share = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '-');

// ---------- the lie of it ----------
o['camps'] = v.camps.length;
o['fords'] = land.lie.fords.length;
o['metres of path'] = Math.round(sum(land.web.ways, l => l.long));
o['longest way from camp to camp'] = Math.round(
  Math.max(
    ...v.camps.flatMap(a =>
      v.camps
        .filter(b => b !== a)
        .map(b => L.between(w, w.sides.get(a.id), w.sides.get(b.id))?.length * L.TOWNS.stage || Infinity),
    ),
  ),
);
o['his'] = v.sites[0].form;

// ---------- what can be seen, from points all over ----------
const hidden = (p, q) => {
  const d = flat(p, q),
    n = Math.ceil(d / 20);
  for (let i = 1; i < n; i++) {
    const k = i / n;
    if (land.shape(p.x + (q.x - p.x) * k, p.z + (q.z - p.z) * k) > p.y + (q.y - p.y) * k) return true;
  }
  return false;
};
let stood = 0,
  his = 0,
  signs = 0,
  blind = 0,
  nook = 0;
for (let i = 0; i < 150; i++) {
  const p = L.anywhere(land, 9000, i);
  p.y = land.shape(p.x, p.z) + 2.5;
  if (land.level(p.x, p.z) > p.y) continue;
  stood++;
  const see = v.camps.filter(c => !hidden(p, { ...c.mast, y: c.mast.y + 2 })).length,
    him = !hidden(p, v.his.mast);
  his += him;
  signs += see;
  blind += !see && !him;
  nook += Math.min(...v.sites.map(s => flat(s, p) - s.long / 2));
}
o['his place in sight'] = share(his, stood);
o['signs in sight'] = (signs / stood).toFixed(1);
o['nothing in sight'] = share(blind, stood);
o['metres to something built'] = Math.round(nook / stood);
o['signs from the start'] = v.camps.filter(c => !hidden({ x: 0, z: 0, y: land.y(0, 0) + 2.5 }, c.mast)).length;
o['camps that see another'] = v.camps.filter(a =>
  v.camps.some(b => a !== b && !hidden({ ...a, y: a.y + 2.5 }, b.mast)),
).length;

// ---------- who and what ----------
const dens = v.sites.flatMap(s => s.dens),
  stands = v.sites.flatMap(s => s.placed);
for (const who of ['guards', 'raiders', 'beast', 'little'])
  o['homes of ' + who] = dens.filter(d => d.who === who).length;
for (const what of ['maker', 'tank', 'bike', 'hauler', 'van'])
  o['stands: ' + what] = stands.filter(p => p.what === what).length;
for (const form of ['ruin', 's'])
  o[form === 's' ? 'small things' : 'ruins'] = v.sites.filter(s => s.id.startsWith(form)).length;

// ---------- how camps get on ----------
const n = { found: 0, nothing: 0, sent: 0, brought: 0, over: 0, came: 0, left: 0, toll: 0, took: 0 },
  him = w.sides.get('his'),
  towns = () => [...w.sides.values()].filter(t => t !== him);
w.listeners.push((name, d) => name === 'town' && n[d.what]++);
o['people'] = sum(towns(), t => t.folk.length);
for (let s = 0; s < (days - 1) * L.RULES.day * 2; s++) {
  w.t += 0.5;
  w.clock += 0.5 / L.RULES.day;
  if (w.clock >= 1) (w.clock--, w.days++);
  for (let i = 0; i < 20; i++) L.farLife(w);
  L.sideLife(w);
}
o[`people after ${days} days`] = sum(towns(), t => t.folk.length);
o['camps left'] = towns().length;
o['smallest, biggest'] = [Math.min, Math.max].map(f => f(...towns().map(t => t.folk.length))).join('-');
o['camps without a fire'] = towns().filter(t => !t.lit).length;
for (const [k, name] of Object.entries({
  sent: 'sent to others',
  brought: 'brought, there and back',
  found: 'found something',
  nothing: 'found nothing',
  came: 'people who came',
  left: 'and left',
  toll: 'times his went for a toll',
  took: 'times his place was taken',
}))
  o[name] = n[k];
o['camps that lack something'] = towns().filter(t => L.lacks(t, L.lots(w, t.home)).length).length;
o['his people, and he is there'] = him.folk.length + (L.exists(w, him.lord) ? ' yes' : ' no');
o['what lies at his place'] = L.lots(w, him.home).length;
o['camps that cannot stand him'] = towns().filter(t => (t.mood.his ?? 0) <= L.ASKS.grudge).length;
o['facts about, known at a camp'] = w.facts.size + '-' + new Set(towns().flatMap(t => t.knows)).size;
o['squares of path worn'] = sum([...w.worn.values()], r => r.cells.filter(c => c > L.WEAR.shows).length);

// ---------- from above ----------
if (dir) {
  const R = 800,
    N = 200,
    c = (2 * R) / N,
    out = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${M.x - R} ${M.z - R} ${2 * R} ${2 * R}" width="1100" height="1100">`,
    ];
  for (let i = 0; i < N; i++)
    for (let k = 0; k < N; k++) {
      const x = M.x - R + (i + 0.5) * c,
        z = M.z - R + (k + 0.5) * c,
        y = land.shape(x, z),
        slope = land.shape(x - 4, z - 4) - land.shape(x + 4, z + 4),
        g = Math.max(60, Math.min(250, Math.round(150 + y * 0.8 - slope * 7))),
        wet = land.level(x, z) > y;
      out.push(
        `<rect x="${x - c / 2}" y="${z - c / 2}" width="${c + 1}" height="${c + 1}" fill="${wet ? '#7fb2d6' : `rgb(${g},${g},${g})`}"/>`,
      );
    }
  for (const { pts, his } of land.web.ways)
    out.push(
      `<polyline points="${pts.map(p => p.x.toFixed(0) + ',' + p.z.toFixed(0)).join(' ')}" fill="none" stroke="${his ? '#a02020' : '#7a5a30'}" stroke-width="4"/>`,
    );
  for (const s of v.sites)
    for (const b of s.boxes)
      out.push(
        `<rect x="${(-b.w / 2).toFixed(1)}" y="${(-b.d / 2).toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.d.toFixed(1)}" fill="#33383d" fill-opacity="0.55" transform="translate(${b.x.toFixed(1)} ${b.z.toFixed(1)}) rotate(${((-b.yaw * 180) / Math.PI).toFixed(1)})"/>`,
      );
  const dot = (p, r, fill, title) =>
    out.push(
      `<circle cx="${p.x}" cy="${p.z}" r="${r}" fill="${fill}" stroke="#fff" stroke-width="3"><title>${title}</title></circle>`,
    );
  for (const p of [v.his, ...v.camps]) dot(p, 16, p.sign.color, p.sign.shape + ', makes ' + p.makes);
  const colour = { raiders: '#c02020', guards: '#2060d0', beast: '#7a2aa0', little: '#2a9a3a', him: '#000' };
  for (const d of dens) dot(d.spot, 8, colour[d.who], d.who);
  for (const p of stands)
    out.push(
      `<rect x="${p.x - 7}" y="${p.z - 7}" width="14" height="14" fill="${p.what === 'maker' ? '#d9534a' : p.what === 'tank' ? '#e3bd37' : '#fff'}" stroke="#000" stroke-width="3"><title>${p.what}</title></rect>`,
    );
  dot({ x: 0, z: 0 }, 10, '#000', 'you');
  out.push('</svg>');
  writeFileSync(`${dir}/valley-${first}.svg`, out.join('\n'));
}
console.log(JSON.stringify(o));
await L.close();
process.exit(0);

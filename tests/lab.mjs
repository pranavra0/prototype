// Leaves the lab alone many times over and says what came of it. Not a test: read it, and look at the odd ones.
// node tests/lab.mjs [from] [count] [minutes] [bridged]
// The same number is the same start in the browser: ?scene=lab&seed=N. You stand still in these, and do not die.
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';

const [from, count, minutes, mode, one] = process.argv.slice(2);
if (one) await run(Number(from), Number(minutes), mode === 'bridged');
else await all(Number(from ?? 1), Number(count ?? 12), Number(minutes ?? 3), mode ?? 'broken');

async function run(seed, minutes, bridged) {
  const { open } = await import('./load.mjs');
  const L = await open(),
    { w, step } = L.world(seed, 'lab'),
    trace = new L.Trace(w);
  if (bridged) {
    const s = w.with('item').find(e => e.name === 'slab');
    s.body.q.set(0, 0, 0, 1);
    s.body.rb.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    L.move(w, s, new L.w3(0, L.LAB.top + 0.15, 0));
  }
  const trips = new Map();
  for (const e of w.with('agent'))
    if (e.agent.want)
      trips.set(e, { name: e.name, at: null, how: [], blocked: 0, gaveUp: 0, fell: 0, doing: {}, dead: false });
  w.listeners.push((name, d) => {
    const t = trips.get(d.who);
    if (!t || t.at !== null) return;
    if (name === 'arrived') t.at = Math.round(w.t);
    if (name === 'blocked' || name === 'gaveUp' || name === 'fell') t[name]++;
    if (name === 'died') t.dead = true;
  });
  for (let i = 0; i < minutes * 60 * 4; i++) {
    step(30, () => (w.me.walker.strength = 1));
    trace.look();
    for (const [e, t] of trips) {
      if (t.at !== null || e.dead) continue;
      const how = L.crossing(e.body.pos, e.body.sub, !!L.seat(e)),
        now =
          e.walker.state !== 'up' || e.walker.out > 0
            ? 'on the ground'
            : (e.agent.task?.key?.replace(/\d+$/, '') ?? 'nothing');
      if (how && !t.how.includes(how)) t.how.push(how);
      t.doing[now] = (t.doing[now] ?? 0) + 0.25;
    }
  }
  const odd = [...trace.odd].map(([key, o]) => ({ key, times: o.times, say: L.tell(o.chain) }));
  console.log(JSON.stringify({ seed, trips: [...trips.values()], odd }));
  process.exit(0);
}

async function all(from, count, minutes, mode) {
  const seeds = Array.from({ length: count }, (_, i) => from + i),
    done = [];
  const work = async () => {
    for (let s; (s = seeds.shift()) !== undefined;) {
      const out = await new Promise(ok => {
        const c = spawn(process.execPath, [fileURLToPath(import.meta.url), s, 1, minutes, mode, 'one']);
        let text = '',
          wrong = '';
        c.stdout.on('data', d => (text += d));
        c.stderr.on('data', d => (wrong += d));
        c.on('close', () => ok({ text, wrong }));
      });
      const line = out.text.split('\n').find(l => l.startsWith('{"seed"'));
      if (line) done.push(JSON.parse(line));
      else {
        console.log(`seed ${s} broke: ${out.wrong.slice(0, 400)}`);
        process.exitCode = 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(count, Math.max(1, cpus().length >> 1)) }, work));
  done.sort((a, b) => a.seed - b.seed);
  for (const r of done)
    for (const t of r.trips) {
      const [main] = Object.entries(t.doing)
        .filter(([k]) => k !== 'long')
        .sort((a, b) => b[1] - a[1]);
      console.log(
        `${String(r.seed).padStart(3)} ${t.name.padEnd(8)} ${(t.at !== null ? `there at ${t.at}s` : t.dead ? 'died' : 'not there').padEnd(15)}`,
        `${(t.how.join(', ') || 'never crossed').padEnd(32)} stopped ${t.blocked}, gave up ${t.gaveUp}, fell ${t.fell}`,
        main ? `, otherwise mostly: ${main[0]} ${Math.round(main[1])}s` : '',
      );
    }
  const trips = done.flatMap(r => r.trips),
    there = trips.filter(t => t.at !== null).sort((a, b) => a.at - b.at);
  console.log(`\n${there.length} of ${trips.length} got there, half of them within ${there[there.length >> 1]?.at}s`);
  console.log(
    `${trips.filter(t => t.blocked).length} saw a way was shut, ${trips.filter(t => t.gaveUp).length} left it for a while`,
  );
  const odd = new Map();
  for (const r of done)
    for (const o of r.odd) odd.set(o.key, { ...(odd.get(o.key) ?? { ...o, seed: r.seed, runs: 0 }) }).get(o.key).runs++;
  console.log('\nWhat led to what, rarest first:');
  for (const o of [...odd.values()].sort((a, b) => a.runs - b.runs).slice(0, 14))
    console.log(`  in ${o.runs} of ${done.length}, as in seed ${o.seed}: ${o.say}`);
}

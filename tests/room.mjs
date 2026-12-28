// The room with nobody at the keys. Counts what happens and anyone stuck. node tests/room.mjs [seed] [minutes] [verbose]
import { open } from './load.mjs';
const [seed = 1, min = 2, verbose] = process.argv.slice(2).map(Number),
  L = await open(),
  { w, step } = L.world(seed, 'room'),
  n = {},
  last = new Map(),
  stuck = {},
  t0 = performance.now(),
  count = k => {
    n[k] = (n[k] ?? 0) + 1;
  };
w.listeners.push((k, d) => {
  if (k === 'acted') {
    if (d.outcome !== 'started') count(`${d.id} ${d.outcome}`);
    if (verbose && d.outcome === 'done') console.log(w.t.toFixed(1), d.who.name, d.id, d.target.name);
  } else if (['fell', 'order', 'lit', 'out', 'boom', 'cross', 'hurt', 'stolen'].includes(k)) {
    count(k + (k === 'cross' ? ` ${d.who.name} with ${d.with.name}` : ''));
    if (verbose) console.log(w.t.toFixed(1), '**', k, d.who?.name ?? '', d.with?.name ?? '', d.why ?? '');
  }
});
for (let i = 0; i < min * 7200; i++) {
  step();
  if (i % 120 === 0)
    for (const a of w.with('agent')) {
      count('~' + (a.agent.task?.key.replace(/\d+/, '') ?? 'none'));
      const p = a.body.pos,
        l = last.get(a.id);
      if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 0.5) last.set(a.id, { x: p.x, z: p.z, t: w.t });
      else if (w.t - l.t > 15)
        stuck[
          `${a.name} ${a.agent.task?.say}/${a.walker.acting?.id} ${a.walker.state} out ${a.walker.out.toFixed(0)} at ${p.x.toFixed(1)},${p.z.toFixed(1)} towing ${!!a.walker.towing} freeze ${(a.agent.freeze - w.t).toFixed(1)}`
        ] = Math.round(w.t);
      if (Math.abs(p.x) > 12.1 || Math.abs(p.z) > 7.1 || p.y < 0) count('OUT ' + a.name);
    }
}
console.log(
  `seed ${seed}: ${((performance.now() - t0) / (min * 7200)).toFixed(2)} ms/step`,
  JSON.stringify(n),
  'stuck',
  JSON.stringify(stuck),
  'falls',
  w
    .with('agent')
    .map(a => a.name + ' ' + a.walker.falls)
    .join(', '),
);
await L.close();
process.exit();

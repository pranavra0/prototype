// Walks and flies about the real land with nobody at the keys, looking for things that break. node tests/wander.mjs [seed] [minutes]
import { open } from './load.mjs';
const [seed = 1, min = 9] = process.argv.slice(2).map(Number),
  L = await open(),
  { w, me, step } = L.world(seed, 'outside'),
  n = {},
  _ = (w.van ??= L.van(w, { x: 4, z: 3 }, 0.5)),
  t0 = performance.now();
let when = '',
  over = 0,
  slow = 0,
  a = seed,
  stuck = 0,
  last = me.body.pos.clone(),
  bad = 0,
  far = 0;
w.listeners.push((k, d) => {
  const s = ['step', 'crash'].includes(k)
    ? null
    : k + (d.who ? ' ' + d.who.name : d.item ? ' ' + d.item.name : d.name ? ' ' + d.name : '');
  if (s) n[s] = (n[s] ?? 0) + 1;
});
for (let i = 0; i < min * 7200; i++) {
  const t = performance.now(),
    s = me.walker,
    van = Math.floor(w.t / 60) % 2 === 1;
  if (i % 360 === 0) {
    a += (Math.random() - 0.4) * 1.2;
    const p = L.at(me);
    if (p.distanceTo(last) < 1.5 && i) {
      stuck++;
      a += 2;
    }
    last = p.clone();
  }
  step(1, () => {
    const o = i % 30 === 0 ? L.available(w, me, L.facing(me), 'E')[0] : null;
    if (van && !me.inside && !s.load.length) {
      if (i % 1200 === 0) {
        {
          me.inside = w.van;
          w.van.van.driver = me;
          me.body.rb.setEnabled(false);
        }
      }
    } else if (!van && me.inside) L.leave(w, me);
    else if (o && o.id === 'pickup' && !van) L.start(w, me, o.id, o.target);
    else if (van && s.load.length) L.drop(w, s.load[0]);
    if (me.inside) {
      const f = new L.w3(0, 0, 1).applyQuaternion(w.van.body.q);
      Object.assign(w.van.van.input, { go: 1, turn: Math.sin(a - Math.atan2(f.x, f.z)), up: i % 900 < 120 });
      if (w.van.van.fuel < 0.05) w.van.van.fuel = 0.5;
    } else Object.assign(s.want, { x: Math.sin(a), z: Math.cos(a), hurry: i % 2400 < 700 ? 1 : 0, careful: false });
  });
  for (const e of w.with('body')) {
    const p = e.body.pos;
    if (!Number.isFinite(p.x + p.y + p.z) || p.y < w.land.y(p.x, p.z) - 1.5) {
      bad++;
      n['UNDER ' + e.name] = (n['UNDER ' + e.name] ?? 0) + 1;
    }
  }
  far = Math.max(far, Math.hypot(L.at(me).x, L.at(me).z));
  {
    const ms = performance.now() - t;
    if (ms > slow) {
      slow = ms;
      when = `t ${w.t.toFixed(1)}, ${w.with('body').length} bodies`;
    }
    if (ms > 25) over++;
  }
}
console.log(
  `seed ${seed}: ${((performance.now() - t0) / (min * 7200)).toFixed(2)} ms/step, worst ${slow.toFixed(0)} at ${when}, over 25 ms ${over} times, went ${far.toFixed(0)} m, stuck ${stuck}, day ${w.days}, falls ${me.walker.falls}, entities ${w.entities.size}, underground ${bad}`,
);
console.log(
  '  ' +
    Object.entries(n)
      .sort()
      .map(([k, v]) => `${k} x${v}`)
      .join(', '),
);
await L.close();
process.exit();

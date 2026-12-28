// Does random things for a while and checks that the world never contradicts itself.
// node tests/chaos.mjs [seed] [minutes] [room|outside]
import { createHash } from 'node:crypto';
import { open } from './load.mjs';

const [seed, minutes, scene] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 1), process.argv[4] ?? 'room'];
const L = await open();
const { w, me, step } = L.world(seed, scene);
w.van ??= L.van(w, { x: 4, z: 3 }, 0.5);

let state = seed * 7919; // separate from the simulation's own random numbers
const random = () => (state = (Math.imul(state, 1103515245) + 12345) >>> 0) / 4294967296;
const pick = list => list[Math.floor(random() * list.length)];

const problems = new Map();
const report = text => problems.set(text, (problems.get(text) ?? 0) + 1);
const finite = v => Number.isFinite(v.x) && Number.isFinite(v.z) && (v.y === undefined || Number.isFinite(v.y));

function check() {
  const seen = new Map(); // item -> who has it
  const hold = (holder, item, where) => {
    if (item.dead) report(`${holder.name} still has a removed ${item.name} (${where})`);
    if (item.item?.in !== holder) report(`${holder.name} has a ${item.name} that does not know it (${where})`);
    if (seen.has(item)) report(`${item.name} is in two places`);
    seen.set(item, holder);
  };
  for (const e of w.entities.values()) {
    if (e.dead) report(`${e.name} is removed but still listed`);
    for (const i of e.walker?.load ?? []) hold(e, i, 'hands');
    for (const i of e.bed?.items ?? []) if (i) hold(e, i, 'bed');
  }
  for (const e of w.entities.values()) {
    if (e.item?.in && !seen.has(e)) report(`${e.name} thinks ${e.item.in.name} has it`);
    if (e.body && !(finite(e.body.pos) && finite(e.body.vel))) report(`${e.name} has a broken position`);
    if (e.body && !e.item?.in && e.body.pos.y < w.land.y(e.body.pos.x, e.body.pos.z) - 1)
      report(`${e.name} is under the ground`);
    for (const g of e.grips ?? [])
      if (g.dead || g.walker.towing !== e) report(`a ${e.name} is held by someone who does not know it`);
    if (e.walker?.towing && (e.walker.towing.dead || !e.walker.towing.grips?.includes(e)))
      report(`${e.name} has hold of a ${e.walker.towing.name} that does not know it`);
    if (e.rope?.b && (!e.rope.a || e.item.in || e.body.rb.isEnabled())) report('a rope is tied and loose at once');
    if (
      e.walker &&
      !(finite(e.walker.lean) && Number.isFinite(e.walker.strength) && e.walker.strength <= e.walker.whole + 1e-6)
    )
      report(`${e.name} has broken balance or strength`);
    if (e.van?.driver && (e.van.driver.dead || e.van.driver.inside !== e))
      report('the van has a driver who is not in it');
    if (e.inside && e.inside.van.driver !== e) report(`${e.name} sits in a van that does not know it`);
    if (e.liquid && !(e.liquid.amount >= -1e-6 && e.liquid.amount <= e.liquid.capacity + 1e-6))
      report(`${e.name} holds ${e.liquid.amount.toFixed(2)} litres`);
    if (e.wet && !(e.wet.amount > 0)) report('a wet patch without water');
    if (e.look === 'blaze' && !w.burningTrees.has(e.tree[0].tree)) report('a burning tree nobody keeps track of');
  }
  const blazes = [...w.entities.values()].filter(e => e.tree).length;
  if (w.burningTrees.size > blazes) report(`${w.burningTrees.size - blazes} burnt trees never forgotten`);
}

const KINDS = ['wood', 'crate', 'fuel', 'food', 'rope', 'rope', 'beam', 'slab'],
  make = (w, kind, p) => (kind === 'rope' ? L.rope(w, p) : L.thing(w, kind, p));
function trouble() {
  const p = me.body.pos,
    near = { x: p.x + random() * 6 - 3, z: p.z + random() * 6 - 3 },
    r = random();
  const inside = scene !== 'room' || (Math.abs(near.x) < 11 && Math.abs(near.z) < 6);
  if (random() < 0.12) {
    const a = pick(w.with('agent')),
      t = pick([null, ...w.with('body')]);
    if (a) {
      if (random() < 0.7) L.warmTo(w, a, me, 0.6);
      L.call(w, me);
      if (a.agent.boss === me && t !== a)
        L.send(w, me, a, { target: t, tree: null, point: t ? { x: t.body.pos.x, z: t.body.pos.z } : near });
    }
    return;
  }
  if (r < 0.25 && inside && w.with('item').length < 60) make(w, pick(KINDS), near);
  else if (r < 0.4) {
    const e = pick([...me.walker.load, ...w.with('stuff')]);
    if (e) L.light(w, e);
  } else if (r < 0.46) L.knock(pick(w.with('walker')), { x: random() - 0.5, z: random() - 0.5 }, 3);
  else if (r < 0.5 && inside) {
    const m = pick([L.goblin, L.stranger, L.guard, L.mimic, L.brute]);
    if (w.with('walker').length < 16) m(w, near, near);
  } else if (r < 0.54) {
    const e = pick(w.with('stuff').filter(e => e.item?.kind === 'fuel'));
    if (e) L.explode(w, e, 1);
  } else if (r < 0.6 && !me.inside && !me.item.in && w.van) {
    const v = w.van.body.pos;
    if (me.walker.state === 'up') {
      me.body.rb.setTranslation(w.inner({ x: v.x + 2.2, y: v.y + 1.5, z: v.z }), true);
    }
  } else if (r < 0.65 && w.van?.bed.items.includes(null)) {
    const i = make(w, pick(KINDS), near);
    L.stow(w.van, i);
    if (random() < 0.5) L.light(w, i);
  }
}
const intent = { x: 0, z: 0, hurry: 0 };
function control() {
  if (random() < 0.01) {
    const a = random() * 6.283;
    Object.assign(intent, { x: Math.sin(a), z: Math.cos(a), hurry: random() < 0.5 ? 1 : 0 });
  }
  Object.assign(me.walker.want, intent, { careful: random() < 0.1, jump: random() < 0.004 });
  if (me.inside) {
    Object.assign(me.inside.van.input, { go: 1, turn: intent.x, up: random() < 0.5 });
    if (random() < 0.003) L.leave(w, me);
    return;
  }
  if (random() > 0.03) return;
  const offers = L.available(w, me, L.facing(me));
  if (random() < 0.25) L.shove(w, me);
  else if (offers.length) {
    const o = pick(offers);
    L.start(w, me, o.id, o.target);
  } else if (me.walker.load.length && random() < 0.3) L.start(w, me, 'putdown', me.walker.load.at(-1));
}
let crashed = null;
try {
  for (let i = 0; i < minutes * 7200; i++) {
    step(1, control);
    if (i % 60 === 30) trouble();
    if (i % 12 === 0) check();
  }
} catch (error) {
  crashed = error;
}
const print = createHash('sha1')
  .update(
    [...w.entities.values()]
      .map(e => `${e.name} ${e.body ? [e.body.pos.x, e.body.pos.y, e.body.pos.z].map(n => n.toFixed(4)) : ''}`)
      .join('\n'),
  )
  .digest('hex')
  .slice(0, 12);
for (const [text, n] of problems) console.log(`FAIL ${text}  x${n}`);
if (crashed) console.log('FAIL crashed:', crashed.stack.split('\n').slice(0, 5).join('\n'));
console.log(
  `${scene} ${seed}: ${problems.size || crashed ? 'failed' : 'ok'}, ${w.t.toFixed(0)} s, ${w.entities.size} things, fingerprint ${print}`,
);
await L.close();
process.exit(problems.size || crashed ? 1 : 0);

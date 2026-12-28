// A short number for exactly what happened in each scene. The same code must always give the same one, and tidying up must not change it.
// node tests/fingerprint.mjs
import { createHash } from 'node:crypto';
import { open } from './load.mjs';

const L = await open();
function run(scene, seed, seconds) {
  const { w, step } = L.world(seed, scene),
    hash = createHash('sha1');
  w.listeners.push(name => hash.update(name));
  for (let i = 0; i < seconds; i++) {
    step(120, () => Object.assign(w.me.walker.want, { x: Math.sin(w.t / 7), z: Math.cos(w.t / 7), hurry: 1 }));
    for (const e of w.entities.values())
      hash.update(
        `${e.name} ${e.body ? [e.body.pos.x, e.body.pos.y, e.body.pos.z].map(n => n.toFixed(4)) : ''} ${e.wet?.amount.toFixed(4) ?? ''}`,
      );
  }
  return hash.digest('hex').slice(0, 12);
}
let bad = 0;
for (const [scene, seed] of [
  ['room', 1],
  ['room', 2],
  ['outside', 1],
]) {
  const a = run(scene, seed, 15),
    b = run(scene, seed, 15);
  if (a !== b) bad++;
  console.log(`${a === b ? 'ok  ' : 'FAIL'} ${scene} ${seed} ${a}${a === b ? '' : ' then ' + b}`);
}
await L.close();
process.exit(bad ? 1 : 0);

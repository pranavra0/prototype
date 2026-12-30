// Everything `npm test` checks. The parts run side by side, but for the timed one, which has to run alone.
import { spawn } from 'node:child_process';

const started = Date.now();
let failed = 0;
function run(name, ...args) {
  return new Promise(done => {
    const child = spawn(process.execPath, args);
    let text = '';
    for (const out of [child.stdout, child.stderr]) out.on('data', d => (text += d));
    child.on('close', code => {
      if (code !== 0) failed++;
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name}${code === 0 ? '' : '\n' + text}`);
      done();
    });
  });
}
const part = (name, ...more) => run([name, ...more].join(' '), 'tests/world.mjs', name, ...more);
await Promise.all([
  run('types', 'node_modules/typescript/bin/tsc', '--noEmit'),
  run('format', 'node_modules/prettier/bin/prettier.cjs', '--check', '.'),
  part('goals'),
  ...['random', 'spill', 'siege'].map(scene => part('same', scene, 1)),
  part('scenes', 1, 6),
  part('scenes', 7, 18),
]);
await part('cost');
console.log(`${failed ? `${failed} failed` : 'all passed'} in ${Math.round((Date.now() - started) / 1000)} s`);
process.exit(failed ? 1 : 0);

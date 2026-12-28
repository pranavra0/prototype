// Everything that has to hold, a few at a time: types, formatting, every rule, the same result twice, and random trouble in both scenes. Then what it costs.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

const rules = 6;
const jobs = [
  ['types', 'node_modules/typescript/bin/tsc', '--noEmit'],
  ['format', 'node_modules/prettier/bin/prettier.cjs', '--check', '.'],
  ['same twice', 'tests/fingerprint.mjs'],
  ...Array.from({ length: rules }, (_, i) => [`rules ${i + 1}/${rules}`, 'tests/rules.mjs', i, rules]),
  ...[1, 2, 3].flatMap(seed =>
    ['room', 'outside'].map(scene => [`chaos ${scene} ${seed}`, 'tests/chaos.mjs', seed, 0.7, scene]),
  ),
];
const started = Date.now();
const failed = [];

function run([name, ...args]) {
  return new Promise(done => {
    const child = spawn(process.execPath, args.map(String));
    let text = '';
    child.stdout.on('data', d => (text += d));
    child.stderr.on('data', d => (text += d));
    const limit = setTimeout(() => ((text += '\ntook too long'), child.kill()), 180_000);
    child.on('close', code => {
      clearTimeout(limit);
      console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name}`);
      if (code !== 0) {
        failed.push(name);
        console.log(
          text
            .split('\n')
            .filter(l => l.trim() && !l.startsWith('ok'))
            .slice(0, 20)
            .join('\n'),
        );
      }
      done();
    });
  });
}
async function worker() {
  while (jobs.length) await run(jobs.shift());
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 2)) }, worker));
// These are timed, so nothing else may run meanwhile.
for (const part of ['journey', 'smooth', 'far', 'crowd']) await run([`cost ${part}`, 'tests/scale.mjs', part]);
console.log(
  failed.length ? `\n${failed.length} failed: ${failed.join(', ')}` : '\nall passed',
  `in ${Math.round((Date.now() - started) / 1000)} s`,
);
process.exit(failed.length ? 1 : 0);

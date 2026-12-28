// Loads the simulation in Node, without the screen parts.
import { createServer } from 'vite';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
export async function open() {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const vite = await createServer({
    root,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  const all = {};
  for (const f of readdirSync(new URL('../src/sim/', import.meta.url)))
    Object.assign(all, await vite.ssrLoadModule(`/src/sim/${f}`));
  const R = (await import('@dimforge/rapier3d-compat')).default;
  const log = console.warn;
  console.warn = () => {};
  await R.init();
  console.warn = log;
  const world = (seed, scene) => {
    const p = new R.World({ x: 0, y: -22, z: 0 });
    p.timestep = 1 / 120;
    const w = all[scene](p, R, seed); // or what was kept, for `again`
    return {
      w,
      me: w.me,
      step: (n = 1, f) => {
        for (let i = 0; i < n; i++) {
          all.update(w, 1 / 120, f);
          p.step();
        }
      },
    };
  };
  return { ...all, w3: (await import('three')).Vector3, world, close: () => vite.close() };
}

// What each thing looks like. Every look needs a line here, or it will not compile.
import { INK, part, type Model } from './blocks';
import { THREE } from './engine';
import { creature } from './puppet';
import type { Entity, Look } from './sim/parts';
import { local } from './sim/world';

function rope(): Model {
  const root = new THREE.Group(),
    color = '#d0b277',
    coil = [0, 1, 2].map(i =>
      part(root, i % 2 ? INK : color, [0, i * 0.06 - 0.06, 0], [0.4 - i * 0.05, 0.06, 0.4 - i * 0.05]),
    ),
    bits = Array.from({ length: 10 }, () => part(root, color, [0, 0, 0], [0.05, 0.05, 1]));
  return {
    root,
    tick(e) {
      const { line, b, long, holds } = e.rope!;
      coil.forEach(c => (c.visible = !b));
      bits.forEach(m => (m.visible = !!line));
      if (!line) return;
      if (holds) {
        // wound tight: a turn of it wherever two things meet
        bits.forEach((m, i) => {
          const t = holds[i];
          if (!(m.visible = !!t)) return;
          const turn = root.quaternion.clone().invert();
          m.position
            .copy(local(t.a, t.at[0].x, t.at[0].y, t.at[0].z))
            .sub(root.position)
            .applyQuaternion(turn);
          m.quaternion.copy(turn).multiply(t.a.body.q);
          m.scale.set(0.24, 0.24, 0.24);
        });
        return;
      }
      // It hangs, the more the looser it is, unless it lies over an edge.
      const from = line[0],
        to = line.at(-1)!,
        edge = line.length > 2 ? line[1] : null,
        sag = edge ? 0 : Math.min(1.2, Math.sqrt(Math.max(0, long ** 2 - from.distanceToSquared(to))) * 0.35),
        turn = root.quaternion.clone().invert(),
        at = (k: number) => {
          const p = !edge
            ? from.clone().lerp(to, k)
            : k < 0.5
              ? from.clone().lerp(edge, k * 2)
              : edge.clone().lerp(to, k * 2 - 1);
          p.y -= sag * 4 * k * (1 - k);
          return p.sub(root.position).applyQuaternion(turn);
        };
      bits.forEach((m, i) => {
        const p = at(i / bits.length),
          q = at((i + 1) / bits.length),
          d = q.clone().sub(p),
          l = d.length() || 1e-3;
        m.position.copy(p).lerp(q, 0.5);
        m.scale.set(0.05, 0.05, l + 0.03);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.divideScalar(l));
      });
    },
  };
}

/** What has to get there: a bright chest with dark bands, unlike anything else that lies about. */
function load(e: Entity): Model {
  const root = new THREE.Group(),
    { x, y, z } = e.body.half;
  part(root, '#ff8a2a', [0, 0, 0], [x * 2, y * 2, z * 2]);
  for (const k of [-0.62, 0.62]) part(root, INK, [k * x, 0, 0], [0.16, y * 2 + 0.03, z * 2 + 0.03]);
  part(root, '#fff3d6', [0, y + 0.01, 0], [0.5, 0.02, 0.5]);
  return { root };
}

function log(e: Entity): Model {
  const root = new THREE.Group(),
    { x, y, z } = e.body.half;
  part(root, '#9a7650', [0, 0, 0], [x * 2, y * 2, z * 2]);
  part(root, '#d9bd92', [0, 0, 0], [x * 2 + 0.02, y * 1.5, z * 1.5]); // cut ends
  return { root };
}

/** Four slabs make a round enough barrel. */
function drum(e: Entity): Model {
  const root = new THREE.Group(),
    { x, y } = e.body.half;
  for (let k = 0; k < 4; k++) {
    const turn = (k * Math.PI) / 4;
    part(root, '#3f8fb0', [0, 0, 0], [x * 1.84, y * 1.96, x * 0.76]).rotation.y = turn;
    for (const h of [-0.94, 0, 0.94]) part(root, INK, [0, y * h, 0], [x * 1.92, 0.06, x * 0.8]).rotation.y = turn;
  }
  return { root };
}

function wheel(e: Entity): Model {
  const root = new THREE.Group(),
    { x, y } = e.body.half;
  for (let k = 0; k < 4; k++) part(root, INK, [0, 0, 0], [x * 2, y * 1.98, y * 0.8]).rotation.x = (k * Math.PI) / 4;
  part(root, '#c3c8cd', [0, 0, 0], [x * 2 + 0.04, y * 0.8, y * 0.8]);
  return { root };
}

/** An iron basket with something in it that never quite goes out. */
function brazier(e: Entity): Model {
  const root = new THREE.Group(),
    { x, y } = e.body.half;
  for (const h of [-0.9, 0, 0.9]) part(root, INK, [0, h * y, 0], [x * 1.9, 0.06, x * 1.9]);
  for (const a of [-1, 1])
    for (const b of [-1, 1]) part(root, INK, [a * x * 0.85, 0, b * x * 0.85], [0.06, y * 2, 0.06]);
  part(root, '#a8452a', [0, y * 0.3, 0], [x * 1.4, y, x * 1.4]);
  return { root };
}

export const MODELS: Record<Look, (e: Entity) => Model> = { person: creature, load, log, drum, wheel, rope, brazier };

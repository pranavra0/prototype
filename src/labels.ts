// Words that float over things.
import { INK } from './blocks';
import { camera, hud, scene, THREE } from './engine';
import type { Trace } from './sim/trace';
import { at, type World } from './sim/world';

export function label(p: { x: number; y: number; z: number }, lines: string[]) {
  const v = new THREE.Vector3(p.x, p.y, p.z).add(scene.position).project(camera);
  if (v.z > 1) return;
  const x = ((v.x + 1) / 2) * innerWidth,
    y = ((1 - v.y) / 2) * innerHeight;
  hud.font = '14px system-ui';
  hud.textAlign = 'center';
  const wide = Math.max(...lines.map(l => hud.measureText(l).width)) + 16,
    h = lines.length * 18 + 6;
  hud.fillStyle = 'rgba(255,255,255,.88)';
  hud.fillRect(x - wide / 2, y - h, wide, h);
  hud.fillStyle = INK;
  lines.forEach((l, i) => hud.fillText(l, x, y - h + 17 + i * 18));
}
/** The best ideas each person had, with their scores, and what everyone else is up to. In the lab, also what led to it. */
export function thoughts(w: World, trace: Trace | null) {
  for (const e of w.with('walker')) {
    const s = e.walker,
      p = e.body!.pos;
    if (e === w.me || p.distanceTo(at(w.me)) > 45) continue;
    const now =
      s.out > 0
        ? 'out cold'
        : s.state !== 'up'
          ? 'getting up'
          : e.stuff?.burning
            ? 'on fire'
            : e.mind && ['roar', 'charge', 'dizzy'].includes(e.mind.state)
              ? e.mind.state
              : s.acting
                ? s.acting.id
                : (e.agent?.task?.say ?? 'thinking');
    const bond = Math.round((e.agent?.bond.get(w.me.id) ?? 0) * 100);
    const cross = [...s.mood]
      .filter(([id, k]) => k > 0.3 && w.entities.has(id))
      .map(([id]) => w.entities.get(id)!.name);
    label({ x: p.x, y: p.y + e.body!.half.y + 0.5, z: p.z }, [
      `${e.name}: ${now}`,
      ...(e.agent?.options.slice(0, 3).map(o => `${o.score.toFixed(2)}  ${o.say}`) ?? []),
      ...(e.agent ? [`likes you ${bond}%${e.agent.boss === w.me ? ', with you' : ''}`] : []),
      ...(trace
        ?.why(e)
        .slice(-4, -1)
        .map(n => `because ${n.who.name} ${n.say}`) ?? []),
      ...(cross.length ? ['cross with ' + cross.join(', ')] : []),
    ]);
  }
}

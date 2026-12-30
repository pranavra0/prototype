// Words that float over things.
import { INK } from './blocks';
import { hud } from './engine';
import { project } from './hud';
import type { Entity, P3 } from './sim/parts';
import { nature } from './sim/make';
import { at, cargo, riders, type World } from './sim/world';

export function label(p: P3, lines: string[]) {
  const s = project(p);
  if (!s) return;
  hud.font = '600 13px system-ui';
  hud.textAlign = 'center';
  const wide = Math.max(...lines.map(l => hud.measureText(l).width)) + 16,
    h = lines.length * 17 + 7;
  hud.fillStyle = 'rgba(255,255,255,.9)';
  hud.fillRect(s.x - wide / 2, s.y - h, wide, h);
  hud.fillStyle = INK;
  lines.forEach((l, i) => hud.fillText(l, s.x, s.y - h + 16 + i * 17));
}
const over = (e: Entity): P3 => ({ x: at(e).x, y: at(e).y + (e.body?.half.y ?? 0) + 0.5, z: at(e).z });

/** What someone is at. */
function doing(e: Entity) {
  const s = e.walker!;
  if (s.out > 0) return 'out cold';
  if (s.state !== 'up') return 'getting up';
  if (e.stuff?.burning) return 'on fire';
  if (e.mind?.state === 'dizzy') return 'dizzy';
  return s.acting ? s.acting.id : (e.agent?.task?.say ?? 'thinking');
}

/** Who somebody is, or what something has in it and whether it works. */
export function about(w: World, e: Entity) {
  const { source, gear, liquid, gas, stuff } = e,
    lines: (string | false | undefined)[] = [];
  if (e.walker) {
    const bond = e.agent?.bond.get(w.me.id) ?? 0;
    lines.push(
      nature(e.walker.temper).join(', '),
      e.agent && doing(e),
      e.agent?.boss === w.me ? 'with you' : bond > 0.3 && 'likes you',
    );
  }
  if (source) lines.push(source.sense ? (source.live ? 'closed' : 'open') : `${Math.ceil(source.charge)} s of power`);
  if (gear) lines.push(gear.runs ? 'runs' : gear.on ? 'on, but has no power' : 'off');
  if (liquid) lines.push(`${Math.round(liquid.amount)} l of ${liquid.what}${liquid.hole ? ', leaking' : ''}`);
  if (gas) lines.push(`${Math.ceil(gas)} s of gas`);
  if (e.van) lines.push(`${riders(e).filter(o => !o).length} seats free, ${cargo(e).filter(Boolean).length} on board`);
  if ((e.glued ?? 0) > 0.1) lines.push('sticky');
  if ((stuff?.oiled ?? 0) > 0.1) lines.push('soaked in fuel');
  if ((stuff?.wet ?? 0) > 0.3) lines.push('wet');
  label(over(e), [e.name, ...lines.filter((l): l is string => !!l)]);
}

/** The best ideas each person had, with their scores. */
export function thoughts(w: World) {
  for (const e of w.with('agent')) {
    const cross = [...(e.walker?.mood ?? [])]
      .filter(([id, k]) => k > 0.3 && w.entities.has(id))
      .map(([id]) => w.entities.get(id)!.name);
    label(over(e), [
      `${e.name}: ${doing(e)}`,
      ...e.agent.options.slice(0, 3).map(o => `${o.score.toFixed(2)}  ${o.say}`),
      `likes you ${Math.round((e.agent.bond.get(w.me.id) ?? 0) * 100)}%`,
      ...(cross.length ? ['cross with ' + cross.join(', ')] : []),
    ]);
  }
}

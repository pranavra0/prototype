// Guards think, follow and take orders like anyone else, in people.ts. Here is only what comes on top: they look into noises and
// hunt what they see. They leave their post for a while, not for good.
import { clamp } from '../math';
import type { Alert, Entity, Mind, With } from './parts';
import { type World, at, flat } from './world';
import { sees, hears } from './senses';
import { against } from './bonds';

type Guard = With<'mind' | 'agent' | 'walker' | 'body'>;

const become = (m: Mind, w: World, state: Alert, secs = 0) => {
  m.state = state;
  m.until = w.t + secs;
};

/** What they notice, and what it does to them. True while their body is not theirs to command. */
export function watching(w: World, me: Guard, dt: number): boolean {
  const m = me.mind;
  if (m.state === 'dizzy') {
    if (w.t > m.until) become(m, w, 'idle');
    return true;
  }
  const A = me.agent,
    p = me.body.pos;
  let best = 0,
    foe: Entity | null = null;
  for (const o of w.with('walker'))
    if (against(me, o)) {
      const s = sees(w, me, o);
      if (s > best) {
        best = s;
        foe = o;
      }
    }
  if (foe) Object.assign(m, { foe, last: { x: at(foe).x, z: at(foe).z }, seenAt: w.t });
  const was = m.alarm;
  m.alarm = clamp(
    m.alarm +
      (best ? best * (1.1 + me.walker.temper.haste * 0.8 + (foe ? (me.walker.mood.get(foe.id) ?? 0) : 0)) : -0.25) * dt,
    0,
    1,
  );
  if (m.state === 'hunt') {
    const post = A.boss ? at(A.boss) : A.side ? A.home : p; // those who belong to nobody have none
    if (m.foe && !m.foe.dead && against(me, m.foe) && w.t - m.seenAt <= 5 && flat(p, post) <= 60) return false;
    m.foe = null;
    m.alarm = 0.25;
    m.goal = m.last;
    become(m, w, 'look', 6);
    return false;
  }
  if (m.alarm >= 1) {
    become(m, w, 'hunt', 99);
    A.next = 0;
    w.noise(p, 16, me);
    w.emit('alarmed', { who: me });
    return false;
  }
  const n = hears(w, me);
  if (n && (!n.by || against(me, n.by))) {
    m.goal = n.p;
    become(m, w, 'look', 8);
  } else if (was < 0.3 && m.alarm >= 0.3 && m.state === 'idle') {
    m.goal = m.last;
    become(m, w, 'look', 7);
  } else if (m.state === 'look' && w.t > m.until) become(m, w, 'idle');
  return false;
}

// What can be seen of how someone is. It only looks.
import { clamp } from '../math';
import { aloft } from './carrying';
import type { Entity, P3 } from './parts';
import { at, weak, type World } from './world';

export type Mood = 'scared' | 'stuck' | 'idle' | 'strain' | 'weak';
export interface Feeling {
  what: Mood;
  how: number; // 1 is ordinary. It depends on who they are
  at: P3 | null; // what it is about
}

/** How someone stands, whatever they are doing. The worst of it wins. */
export function feeling(w: World, e: Entity): Feeling | null {
  const s = e.walker!,
    A = e.agent,
    t = A?.task,
    { care, haste, brave } = s.temper,
    still = !s.want.x && !s.want.z;
  if (s.state !== 'up') return null;
  // They pull, and it does not come
  if (s.towing && !aloft(s.towing) && !still) return { what: 'strain', how: 0.8 + haste * 0.4, at: at(s.towing) };
  if (t?.key === 'flee') return { what: 'scared', how: 0.8 + care * 0.4, at: null };
  if (A && (w.t < A.lost || (still && s.legs.wait && t?.point))) return { what: 'stuck', how: 1, at: null };
  if (weak(e)) return { what: 'weak', how: clamp(1.5 - (s.strength / s.whole) * 1.5, 1, 1.4), at: null };
  if (A && still && !s.acting && !s.load.length && !s.towing && !A.order)
    return { what: 'idle', how: clamp(0.8 + brave * 0.5, 0.7, 1.3), at: null };
  return null;
}

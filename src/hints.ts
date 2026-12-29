// Keys that nothing on screen would tell you about. Each shows when it is of use, until you have used it a few times.
import { axis, held } from './engine';
import { key, keyWide, word } from './hud';
import { crew } from './sim/bonds';
import { inHands } from './sim/hands';
import { RULES } from './sim/rules';
import { at, driver, seat, type World } from './sim/world';

interface Hint {
  id: string;
  key: string;
  codes: string[];
  word: string;
  long?: boolean; // held, not tapped
  talk?: boolean; // while you talk to them, and the others only when you do not
  there?: boolean; // shown where it happens instead, see prompts() in main.ts. Here only to know when it is learned
  when(w: World): boolean;
}
const walking = (w: World) => !seat(w.me),
  moving = () => !!(axis().x || axis().y);

/** The most pressing first. */
const HINTS: Hint[] = [
  { id: 'out', key: 'E', codes: ['KeyE'], word: 'get out', when: w => !!seat(w.me) },
  {
    id: 'burst',
    key: 'Space',
    codes: ['Space'],
    word: 'burst',
    when: w => driver(seat(w.me)) === w.me && !seat(w.me)!.van!.wheels,
  },
  { id: 'put', key: 'E', codes: ['KeyE'], word: 'put down', there: true, when: w => walking(w) && !!inHands(w.me) },
  {
    id: 'throw',
    key: 'left',
    codes: ['Mouse'],
    word: 'throw',
    there: true,
    when: w => walking(w) && !!w.me.walker!.load.length,
  },
  {
    id: 'call',
    key: 'R',
    codes: ['KeyR'],
    word: 'call',
    when: w => w.near(at(w.me), RULES.heard).some(e => !!e.agent && e !== w.me),
  },
  {
    id: 'ask',
    key: 'R',
    codes: ['KeyR'],
    word: 'look around',
    long: true,
    when: w => w.agreed.size > 0 || w.near(at(w.me), RULES.heard).some(e => !!e.agent && e !== w.me),
  },
  { id: 'talk', key: 'G', codes: ['KeyG'], word: 'talk to them', long: true, when: w => crew(w, w.me).length > 0 },
  { id: 'this', key: 'left', codes: ['Mouse'], word: 'this, then there', talk: true, when: () => true },
  { id: 'fewer', key: 'Wheel', codes: [], word: 'how many', talk: true, when: () => true },
  {
    id: 'undo',
    key: 'right',
    codes: ['Mouse2'],
    word: 'take back',
    talk: true,
    when: w => !!w.me.telling?.steps.length,
  },
  {
    id: 'careful',
    key: 'right',
    codes: ['Mouse2', 'KeyC'],
    word: 'careful',
    when: w => walking(w) && moving() && w.land.loose(at(w.me).x, at(w.me).z) > 0.3,
  },
  { id: 'run', key: 'Shift', codes: ['ShiftLeft', 'ShiftRight'], word: 'run', when: w => walking(w) && moving() },
  { id: 'jump', key: 'Space', codes: ['Space'], word: 'jump', when: w => walking(w) && moving() },
  {
    id: 'shove',
    key: 'left',
    codes: ['Mouse'],
    word: 'shove',
    there: true,
    when: w => walking(w) && !inHands(w.me) && w.near(at(w.me), 2.2).some(e => !!e.walker && e !== w.me),
  },
];
const ENOUGH = 3, // times
  FEW = 3; // at once

let known: Record<string, number> = {};
try {
  known = JSON.parse(localStorage.getItem('keys') ?? '{}');
} catch {
  /* then they show again */
}
export const learned = (id: string) => (known[id] ?? 0) >= ENOUGH;
export function used(id: string) {
  if (learned(id)) return;
  known[id] = (known[id] ?? 0) + 1;
  try {
    localStorage.setItem('keys', JSON.stringify(known));
  } catch {
    /* only for now, then */
  }
}

const since = new Map<string, number>(); // when each went down. Below 0 once it has counted
let useful: { hint: Hint; until: number }[] = [];
export function hints(w: World) {
  for (const h of HINTS) {
    if (learned(h.id)) continue;
    const down = held(...h.codes),
      had = since.get(h.id);
    if (!down) {
      if (had !== undefined && had >= 0 && !h.long && w.t - had < RULES.hold) used(h.id);
      since.delete(h.id);
    } else if (had === undefined) {
      if (useful.some(u => u.hint === h)) since.set(h.id, w.t);
    } else if (had >= 0 && w.t - had >= RULES.hold) {
      if (h.long || h.codes[0] !== 'KeyR') used(h.id);
      since.set(h.id, -1);
    }
  }
  // for a moment longer than it is of use, so that nothing flickers
  for (const hint of HINTS) {
    if (learned(hint.id) || !hint.talk !== !w.me.telling || !hint.when(w)) continue;
    const u = useful.find(u => u.hint === hint);
    if (u) u.until = w.t + 0.3;
    else useful.push({ hint, until: w.t + 0.3 });
  }
  useful = useful.filter(u => u.until > w.t && !learned(u.hint.id));
  HINTS.filter(h => !h.there && useful.some(u => u.hint === h))
    .slice(0, FEW)
    .forEach((h, i) => {
      const y = innerHeight - 46 - i * 34;
      key(h.key, innerWidth - 116 - keyWide(h.key), y, held(...h.codes), h.long ? 0 : null);
      word(h.word, innerWidth - 104, y + 16);
    });
}

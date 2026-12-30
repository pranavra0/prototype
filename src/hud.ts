// Everything drawn flat over the picture: keys, cubes for people, marks around things. What to show is up to main.ts.
import { INK, WATER } from './blocks';
import { camera, hud, scene, THREE } from './engine';
import { clamp } from './math';
import { colorOf } from './puppet';
import type { Entity, Look, P3, What } from './sim/parts';
import { RULES } from './sim/rules';

const PAPER = '#ffffff',
  EMPTY = '#d5d9dd',
  LOW = '#d9534a',
  LIT = '#ff8a2a',
  KEY = 22, // pixels
  FACE = 16,
  ROW = 32,
  MOST = 6; // faces in a row before the rest is a number

const rect = (x: number, y: number, w: number, h: number, color: string) => {
  hud.fillStyle = color;
  hud.fillRect(x, y, w, h);
};
const round = (x: number, y: number, w: number, h: number, r: number) => {
  hud.beginPath();
  hud.roundRect(x, y, w, h, r);
};
const font = (size: number) => void (hud.font = `600 ${size}px system-ui`);

/** Words with an edge, to read them against anything. */
export function word(text: string, x: number, y: number, align: CanvasTextAlign = 'left', size = 14) {
  font(size);
  hud.textAlign = align;
  hud.lineJoin = 'round';
  hud.lineWidth = 3.5;
  hud.strokeStyle = INK;
  hud.strokeText(text, x, y);
  hud.fillStyle = PAPER;
  hud.fillText(text, x, y);
}

/** Where a place is on screen, or nothing if it is behind you. */
export function project(p: P3) {
  const v = new THREE.Vector3(p.x, p.y, p.z).add(scene.position).project(camera);
  return v.z > 1 ? null : { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
}

export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** What a box in the world takes up on screen. */
export function frame(at: P3, half: P3, q?: THREE.Quaternion): Frame | null {
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (let i = 0; i < 8; i++) {
    const c = new THREE.Vector3(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, i & 4 ? half.z : -half.z);
    if (q) c.applyQuaternion(q);
    const s = project(c.add(at as THREE.Vector3));
    if (!s) return null;
    x0 = Math.min(x0, s.x);
    x1 = Math.max(x1, s.x);
    y0 = Math.min(y0, s.y);
    y1 = Math.max(y1, s.y);
  }
  return { x: x0 - 5, y: y0 - 5, w: x1 - x0 + 10, h: y1 - y0 + 10 };
}

/** Four corners around what is meant. lit: it has just been told to somebody. */
export function corners({ x, y, w, h }: Frame, lit = false) {
  const l = Math.min(10, w / 3, h / 3);
  hud.beginPath();
  for (const [cx, cy, sx, sy] of [
    [x, y, 1, 1],
    [x + w, y, -1, 1],
    [x + w, y + h, -1, -1],
    [x, y + h, 1, -1],
  ]) {
    hud.moveTo(cx, cy + sy * l);
    hud.lineTo(cx, cy);
    hud.lineTo(cx + sx * l, cy);
  }
  hud.lineCap = 'square';
  for (const [wide, color] of [
    [5, INK],
    [2.5, lit ? LIT : PAPER],
  ] as const) {
    hud.lineWidth = wide;
    hud.strokeStyle = color;
    hud.stroke();
  }
}

/** The outline of something that will lie there. */
export function lying({ x, y, z, yaw }: { x: number; y: number; z: number; yaw: number }, half: P3, lit = false) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    points = [];
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const u = a * half.x,
      v = b * half.z,
      q = project({ x: x + u * c + v * s, y: y + half.y * 2, z: z - u * s + v * c });
    if (!q) return;
    points.push(q);
  }
  hud.beginPath();
  for (const q of points) hud.lineTo(q.x, q.y);
  hud.closePath();
  hud.lineWidth = 2;
  hud.strokeStyle = lit ? LIT : 'rgba(255,255,255,.7)';
  hud.stroke();
}

/** From one thing to the next, and back to the first if it goes round. */
export function path(points: P3[], ring: boolean, faint = false) {
  const all = ring ? [...points, points[0]] : points;
  hud.globalAlpha = faint ? 0.45 : 1;
  for (let i = 1; i < all.length; i++) {
    const a = project(all[i - 1]),
      b = project(all[i]);
    if (!a || !b) continue; // behind you
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 40) continue;
    // Out of each other's way, there and back, and clear of what it goes between
    const mx = (a.x + b.x) / 2 + (a.y - b.y) * 0.12,
      my = (a.y + b.y) / 2 + (b.x - a.x) * 0.12,
      on = (k: number) => ({
        x: a.x * (1 - k) ** 2 + 2 * mx * k * (1 - k) + b.x * k * k,
        y: a.y * (1 - k) ** 2 + 2 * my * k * (1 - k) + b.y * k * k,
      }),
      gap = Math.min(0.3, 14 / d),
      end = on(1 - gap),
      turn = Math.atan2(end.y - on(0.9 - gap).y, end.x - on(0.9 - gap).x);
    hud.lineCap = 'round';
    hud.lineJoin = 'round';
    for (const [wide, color] of [
      [6, INK],
      [2.5, PAPER],
    ] as const) {
      hud.beginPath();
      for (let k = gap; k < 1 - gap + 1e-3; k += (1 - 2 * gap) / 12) hud.lineTo(on(k).x, on(k).y);
      for (const s of [-1, 1]) {
        hud.moveTo(end.x, end.y);
        hud.lineTo(end.x - Math.cos(turn + s * 0.5) * 11, end.y - Math.sin(turn + s * 0.5) * 11);
      }
      hud.lineWidth = wide;
      hud.strokeStyle = color;
      hud.stroke();
    }
  }
  hud.globalAlpha = 1;
}

/** A step, with its number and what they do there. Moved up where there is something already. Gives back where it is. */
export function badge(n: string, text: string, x: number, y: number, how?: 'lit' | 'no' | 'faint'): Frame {
  font(13);
  const w = hud.measureText(text).width + 38,
    h = 24,
    f = { x: clamp(x - w / 2, 12, innerWidth - w - 12), y: clamp(y - h, 12, innerHeight - 100), w, h };
  clear(f);
  hud.globalAlpha = how === 'faint' ? 0.55 : 1;
  rect(f.x, f.y, w, h, INK);
  rect(f.x + 2, f.y + 2, 20, 20, how === 'lit' ? LIT : how === 'no' ? LOW : PAPER);
  hud.fillStyle = INK;
  hud.textAlign = 'center';
  hud.fillText(n, f.x + 12, f.y + 17);
  hud.fillStyle = PAPER;
  hud.textAlign = 'left';
  hud.fillText(text, f.x + 29, f.y + 17);
  hud.globalAlpha = 1;
  return f;
}

/** How much of what it takes to lift something they are good for, each as wide as they are strong. next: who would come. */
export function strength(x: number, y: number, all: { e: Entity; k: number }[], next: Entity | null) {
  const W = 96;
  let from = x - W / 2;
  rect(from - 3, y - 3, W + 6, 14, INK);
  rect(from - 2, y - 2, W + 4, 12, PAPER);
  rect(from, y, W, 8, EMPTY);
  for (const { e, k } of all) {
    const w = Math.min(k * W, x + W / 2 - from);
    if (w <= 0) break;
    hud.globalAlpha = e === next ? 0.45 : 1;
    rect(from, y, w, 8, colorOf(e));
    hud.globalAlpha = 1;
    from += w;
    if (from < x + W / 2 - 1) rect(from - 1, y, 1, 8, INK);
  }
}

/** A mark on bare ground. y: how high the ground is. */
export function spot(p: { x: number; z: number }, y: (x: number, z: number) => number, lit = false) {
  const points = [];
  for (let i = 0; i < 16; i++) {
    const x = p.x + Math.cos((i * Math.PI) / 8) * 0.45,
      z = p.z + Math.sin((i * Math.PI) / 8) * 0.45,
      s = project({ x, y: y(x, z) + 0.03, z });
    if (!s) return;
    points.push(s);
  }
  hud.beginPath();
  for (const s of points) hud.lineTo(s.x, s.y);
  hud.closePath();
  hud.lineWidth = 2;
  hud.strokeStyle = lit ? LIT : 'rgba(255,255,255,.7)';
  hud.stroke();
}

const keyWide = (key: string) => {
  if (key === 'left' || key === 'right') return 16;
  font(13);
  return Math.max(KEY, hud.measureText(key).width + 12);
};
/** A key, or a button of the mouse. ring: how much of the way it has been held, if holding it does something. */
export function key(name: string, x: number, y: number, down = false, ring: number | null = null) {
  const w = keyWide(name),
    mouse = name === 'left' || name === 'right';
  if (ring !== null) {
    round(x - 3.5, y - 3.5, w + 7, KEY + 7, 7);
    hud.lineWidth = 5;
    hud.strokeStyle = INK;
    hud.stroke();
    hud.lineWidth = 2.5;
    hud.strokeStyle = 'rgba(255,255,255,.55)';
    hud.stroke();
    if (ring > 0) {
      // from the middle of the top, clockwise
      const r = 7,
        l = x - 3.5,
        t = y - 3.5,
        W = w + 7,
        H = KEY + 7,
        round = 2 * (W + H - 4 * r) + 2 * Math.PI * r;
      hud.beginPath();
      hud.moveTo(l + W / 2, t);
      hud.arcTo(l + W, t, l + W, t + H, r);
      hud.arcTo(l + W, t + H, l, t + H, r);
      hud.arcTo(l, t + H, l, t, r);
      hud.arcTo(l, t, l + W, t, r);
      hud.closePath();
      hud.lineCap = 'butt';
      hud.setLineDash([round * clamp(ring, 0, 1), round]);
      hud.lineWidth = 3.5;
      hud.strokeStyle = LIT;
      hud.stroke();
      hud.setLineDash([]);
    }
  }
  if (down) y += 1;
  round(x, y, w, KEY, mouse ? 7 : 4);
  hud.fillStyle = down ? INK : PAPER;
  hud.fill();
  hud.lineWidth = 1.5;
  hud.strokeStyle = down ? PAPER : INK;
  hud.stroke();
  if (mouse) {
    rect(name === 'left' ? x + 2 : x + 8, y + 3, 6, 7, down ? PAPER : INK);
    return w;
  }
  font(13);
  hud.textAlign = 'center';
  hud.fillStyle = down ? PAPER : INK;
  hud.fillText(name, x + w / 2, y + 16);
  return w;
}

/** Someone, as a cube as full as they are strong. was: how full a moment ago. */
export function cube(e: Entity, x: number, y: number, size: number, was?: number) {
  const s = e.walker!,
    k = clamp(s.strength / s.whole, 0, 1),
    weak = k < RULES.weak,
    shut = s.out > 0;
  rect(x - 3, y - 3, size + 6, size + 6, INK);
  rect(x - 2, y - 2, size + 4, size + 4, PAPER);
  rect(x, y, size, size, EMPTY);
  if (was !== undefined && was > k) rect(x, y + size * (1 - was), size, size * (was - k), '#e9a39d');
  rect(x, y + size * (1 - k), size, size * k, weak ? LOW : colorOf(e));
  const open = shut ? 0.07 : weak ? 0.11 : 0.24;
  for (const side of [0.14, 0.58]) {
    const top = y + size * (0.52 - open);
    rect(x + size * side, top, size * 0.28, Math.max(1.5, size * open), '#120c0e');
    if (!shut && !weak) rect(x + size * (side + 0.1), top + size * 0.07, size * 0.09, size * 0.1, PAPER);
  }
}

/** Colour, width and height of each thing, made very small. */
const SMALL: Partial<Record<Look, [string, number, number]>> = {
  wood: ['#8a6a48', 16, 5],
  beam: ['#9a7650', 20, 5],
  trunk: ['#8a6a48', 20, 6],
  slab: ['#8b939c', 20, 6],
  tank: ['#d9534a', 16, 9],
  drum: ['#4f7d8c', 9, 13],
  tarp: ['#4a86b8', 18, 4],
  lifter: ['#e8e6df', 14, 6],
  lamp: ['#f4fbff', 8, 11],
  winch: ['#5f7f78', 13, 8],
  wheel: ['#5b6670', 12, 12],
  maker: ['#7d8a8c', 12, 14],
  crate: ['#c79a62', 11, 11],
  food: ['#e3bd37', 11, 8],
  fuel: ['#d9534a', 8, 11],
  bucket: ['#d9534a', 10, 10],
  rope: ['#d0b277', 11, 7],
  cart: ['#c3c8cd', 18, 6],
  van: ['#7f97ab', 18, 9],
  bike: ['#7f97ab', 14, 7],
  hauler: ['#7f97ab', 20, 8],
  wet: [WATER, 14, 4],
};
/** What somebody is at. x: its middle, y: its foot. Null is only a place. */
export function icon(what: What | null, x: number, y: number) {
  const box = (dx: number, dy: number, w: number, h: number, color: string) =>
    rect(x + dx - w / 2, y - dy - h, w, h, color);
  const solid = (w: number, h: number, color: string) => {
    box(0, -2, w + 4, h + 4, INK);
    box(0, -1, w + 2, h + 2, PAPER);
    box(0, 0, w, h, color);
  };
  if (what === null) {
    solid(10, 3, PAPER);
  } else if (what === 'fire' || (typeof what !== 'string' && what.look === 'blaze')) {
    solid(11, 9, '#ff7a2a');
    box(0, 0, 5, 6, '#ffe08a');
  } else if (what === 'tree') {
    solid(11, 10, '#7f9a72');
    box(0, 0, 3, 3, '#8a6a48');
  } else if (what === 'tower') {
    solid(6, 14, '#6f767e');
  } else if (typeof what !== 'string' && what.walker) solid(10, 10, colorOf(what));
  else {
    const [color, w, h] = SMALL[typeof what === 'string' ? what : what.look] ?? [PAPER, 10, 10];
    solid(w, h, color);
  }
}

export interface Row {
  key: string;
  word?: string;
  down?: boolean;
  ring?: number | null; // see key()
  who?: Entity[]; // whoever it is about
  empty?: number; // and how many more it would take
  no?: boolean; // it cannot be done, and the word is why
  also?: Row; // on the same line
}
let taken: Frame[] = []; // by other rows, this time round
/** Forget where rows were put. Once for every picture. */
export const clean = () => void (taken = []);
/** Moves something up until it is in nobody's way. */
function clear(f: Frame) {
  for (const o of taken)
    if (f.x < o.x + o.w && o.x < f.x + f.w && f.y < o.y + o.h && o.y < f.y + f.h) f.y = Math.max(12, o.y - f.h);
  taken.push(f);
}

/** Rows of keys over something, moved up where there are some already. */
export function rows(p: { x: number; y: number }, list: Row[]) {
  const width = (r: Row): number => {
    const faces = Math.min(MOST, r.who?.length ?? 0) + (r.empty ?? 0);
    font(14);
    return (
      keyWide(r.key) +
      9 +
      faces * (FACE + 7) +
      ((r.who?.length ?? 0) > MOST ? 26 : 0) +
      (r.word ? hud.measureText(r.word).width : 0) +
      (r.also ? 22 + width(r.also) : 0)
    );
  };
  const w = Math.max(...list.map(width)),
    h = list.length * ROW,
    x = clamp(p.x - w / 2, 12, innerWidth - w - 12);
  let y = clamp(p.y - h, 12, innerHeight - h - 70);
  const f = { x, y, w, h };
  clear(f);
  y = f.y;
  const line = (r: Row, x: number, top: number) => {
    hud.globalAlpha = r.no ? 0.6 : 1;
    let at = x + key(r.key, x, top, r.down, r.ring ?? null) + 10;
    for (const e of r.who?.slice(0, MOST) ?? []) {
      cube(e, at, top + 3, FACE);
      at += FACE + 7;
    }
    if (r.who && r.who.length > MOST) {
      word(`+${r.who.length - MOST}`, at, top + 16, 'left', 13);
      at += 26;
    }
    for (let k = 0; k < (r.empty ?? 0); k++) {
      hud.setLineDash([3, 3]);
      hud.lineWidth = 2;
      hud.strokeStyle = PAPER;
      hud.strokeRect(at, top + 3, FACE, FACE);
      hud.setLineDash([]);
      at += FACE + 7;
    }
    if (r.word) word(r.word, at, top + 16);
    hud.globalAlpha = 1;
    if (r.also) line(r.also, x + width(r) - width(r.also), top);
  };
  list.forEach((r, i) => line(r, x, y + i * ROW + 4));
}

/** Something you could use, if you went up to it. k: 0 only just near enough to show, 1 right there. */
export function pip(p: { x: number; y: number }, k: number, lit = false) {
  const s = 4 + 4 * clamp(k, 0, 1);
  hud.globalAlpha = clamp(k * 3, 0, 1);
  rect(p.x - s / 2 - 2, p.y - s / 2 - 2, s + 4, s + 4, INK);
  rect(p.x - s / 2, p.y - s / 2, s, s, lit ? LIT : PAPER);
  hud.globalAlpha = 1;
}

/** Upright and narrow, for what a vehicle has left. */
export function gauge(x: number, y: number, h: number, k: number, color: string) {
  rect(x - 3, y - 3, 13, h + 6, INK);
  rect(x - 2, y - 2, 11, h + 4, PAPER);
  rect(x, y, 7, h, EMPTY);
  rect(x, y + h * (1 - clamp(k, 0, 1)), 7, h * clamp(k, 0, 1), color);
}

/** The places in something, and who or what is in them. x: the left of the first. Gives back how wide that is. */
export function berths(x: number, y: number, size: number, all: (Entity | null)[]) {
  all.forEach((e, i) => {
    const q = x + i * (size + 8);
    if (e?.walker) return cube(e, q, y, size);
    rect(q - 3, y - 3, size + 6, size + 6, INK);
    rect(q - 2, y - 2, size + 4, size + 4, e ? PAPER : EMPTY);
    if (!e) return;
    const [color, w, h] = SMALL[e.look] ?? [PAPER, 10, 10],
      k = Math.min(1, size / Math.max(w, h));
    rect(q + (size - w * k) / 2, y + (size - h * k) / 2, w * k, h * k, color);
  });
  return all.length * (size + 8);
}

/** Where the sun is, or the moon. k: 0 it comes up, 1 it goes down. */
export function sky(x: number, y: number, k: number, night: boolean) {
  const R = 34;
  for (const [wide, color] of [
    [5, INK],
    [2.5, PAPER],
  ] as const) {
    hud.beginPath();
    hud.arc(x, y, R, Math.PI, 0);
    hud.moveTo(x - R - 8, y);
    hud.lineTo(x + R + 8, y);
    hud.lineWidth = wide;
    hud.strokeStyle = color;
    hud.stroke();
  }
  const a = Math.PI * (1 + clamp(k, 0, 1)),
    sx = x + Math.cos(a) * R,
    sy = y + Math.sin(a) * R;
  rect(sx - 8, sy - 8, 16, 16, INK);
  rect(sx - 6.5, sy - 6.5, 13, 13, night ? '#c9d4e4' : '#ffd166');
}

/** Points out something that may be out of sight: over it, or at the edge of the picture on that side. */
export function towards(p: P3, what: Entity, text: string) {
  const v = new THREE.Vector3(p.x, p.y, p.z).add(scene.position).applyMatrix4(camera.matrixWorldInverse),
    s = v.z < 0 ? project(p) : null,
    edge = 60;
  let x = s?.x ?? 0,
    y = s?.y ?? 0,
    turn: number | null = null;
  if (!s || x < edge || x > innerWidth - edge || y < edge || y > innerHeight - 90) {
    turn = Math.atan2(v.z > 0 ? Math.max(0.2 * v.length(), -v.y) : -v.y, v.x);
    const k = Math.min(
      (innerWidth / 2 - edge) / Math.max(1e-3, Math.abs(Math.cos(turn))),
      (innerHeight / 2 - 90) / Math.max(1e-3, Math.abs(Math.sin(turn))),
    );
    x = innerWidth / 2 + Math.cos(turn) * k;
    y = innerHeight / 2 + Math.sin(turn) * k;
    hud.save();
    hud.translate(x, y);
    hud.rotate(turn);
    hud.beginPath();
    hud.moveTo(38, 0);
    hud.lineTo(27, -8);
    hud.lineTo(27, 8);
    hud.closePath();
    hud.lineWidth = 4;
    hud.strokeStyle = INK;
    hud.stroke();
    hud.fillStyle = PAPER;
    hud.fill();
    hud.restore();
  }
  icon(what, x, y);
  word(text, x, y + 18, 'center', 12);
}

/** What is over it belongs together. */
export function line(from: number, to: number, y: number) {
  rect(from - 1, y - 1, to - from + 2, 4, INK);
  rect(from, y, to - from, 2, PAPER);
}

/** Your pointer, and how many would go. */
export function arrow(x: number, y: number, n: number, like?: Entity) {
  hud.beginPath();
  for (const [a, b] of [
    [0, 0],
    [0, 19],
    [5, 15],
    [13, 14],
  ])
    hud.lineTo(x + a, y + b);
  hud.closePath();
  hud.lineJoin = 'round';
  hud.lineWidth = 4;
  hud.strokeStyle = INK;
  hud.stroke();
  hud.fillStyle = PAPER;
  hud.fill();
  if (like) cube(like, x + 20, y + 16, 14);
  word(like ? String(n) : 'nobody is free', x + (like ? 41 : 20), y + 28, 'left', 15);
}

/** The middle of the picture. */
export function dot() {
  rect(innerWidth / 2 - 3, innerHeight / 2 - 3, 6, 6, 'rgba(34,37,44,.6)');
  rect(innerWidth / 2 - 1.5, innerHeight / 2 - 1.5, 3, 3, PAPER);
}

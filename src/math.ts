// Seeded random and small maths. Use these instead of Math.random so runs can be replayed.
export const TAU = Math.PI * 2;

let s = 1;
export function seedRng(n: number) {
  s = n >>> 0;
}
export function random() {
  // mulberry32
  s = (s + 0x6d2b79f5) >>> 0;
  let t = Math.imul(s ^ (s >>> 15), s | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Run something with its own row of random numbers, so what it makes depends on nothing that happened before. */
export function seeded<T>(n: number, f: () => T): T {
  const was = s;
  s = n >>> 0;
  try {
    return f();
  } finally {
    s = was;
  }
}
export const rnd = (a: number, b: number) => a + random() * (b - a);

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0 up to a, 1 from b on, and an even curve between them. */
export const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
export const approach = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(b, a, Math.exp(-rate * dt)); // smooth follow, frame-rate independent
export const angleDiff = (from: number, to: number) => {
  // shortest signed turn
  const d = (to - from) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};

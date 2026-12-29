// The shape of one piece of a structure: a box that is turned, and may be tipped along its length.
import type { Box } from './land';

type Solid = Omit<Box, 'color'>;

/** How high its top is over a point, or null beside it. room: metres past its edge that still count. */
export function topOf(b: Solid, x: number, z: number, room = 0): number | null {
  const dx = x - b.x,
    dz = z - b.z,
    far = (b.w + b.d + (b.tip ? b.h : 0)) / 2 + room * 2; // however it is turned. Most of what is asked about is nowhere near
  if (dx * dx + dz * dz > far * far) return null;
  const s = Math.sin(b.yaw),
    c = Math.cos(b.yaw);
  if (Math.abs(dx * c - dz * s) > b.w / 2 + room) return null;
  const along = dx * s + dz * c;
  if (!b.tip) return Math.abs(along) > b.d / 2 + room ? null : b.y + b.h / 2;
  const S = Math.sin(b.tip),
    C = Math.cos(b.tip),
    v = (along - (b.h / 2) * S) / C;
  return Math.abs(v) > b.d / 2 + room ? null : b.y + (b.h / 2) * C - v * S;
}

/** From its top straight down to its underside. */
export const thick = (b: Solid) => (b.tip ? b.h / Math.cos(b.tip) : b.h);

/** How it is turned, for physics and for drawing. */
export function turned(b: Pick<Box, 'yaw' | 'tip'>) {
  const y = b.yaw / 2,
    x = (b.tip ?? 0) / 2;
  return {
    x: Math.cos(y) * Math.sin(x),
    y: Math.sin(y) * Math.cos(x),
    z: -Math.sin(y) * Math.sin(x),
    w: Math.cos(y) * Math.cos(x),
  };
}

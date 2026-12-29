// The sign of every camp and of his place, on a pole over it: one shape in one colour. However far off it is, it stays big enough
// to be told from the others.
import { cube, INK } from './blocks';
import { camera, scene, THREE } from './engine';
import { dark } from './models';
import type { Place, SignShape } from './sim/valley';
import type { World } from './sim/world';

type Bar = [x: number, y: number, long: number, turn: number];
const Q = Math.PI / 4,
  round = (n: number, r: number, long: number, from = 0): Bar[] =>
    Array.from({ length: n }, (_, i) => {
      const a = from + (i / n) * Math.PI * 2;
      return [Math.sin(a) * r, Math.cos(a) * r, long, -a];
    });
/** Each is a few bars, in a square one across. */
const SHAPES: Record<SignShape, Bar[]> = {
  ring: round(8, 0.38, 0.4),
  cross: [
    [0, 0, 1.15, Q],
    [0, 0, 1.15, -Q],
  ],
  triangle: round(3, 0.27, 1.05, Math.PI),
  square: round(4, 0.4, 0.98),
  diamond: round(4, 0.36, 0.88, Q),
  bars: [-0.38, 0, 0.38].map(y => [0, y, 1, 0]),
  hook: [
    [0.3, 0.08, 0.95, Q * 2],
    [0.02, -0.4, 0.74, 0],
    [-0.3, -0.24, 0.5, Q * 2],
  ],
  star: [0, 1, 2, 3].map(i => [0, 0, 1.2, i * Q]),
};
export const THICK = 0.2;
export const barsOf = (shape: SignShape) => SHAPES[shape];
const LEAST = 13, // pixels across
  FAR = 1000;

export class Signs {
  private all: { p: Place; root: THREE.Group; size: number; paint: THREE.MeshBasicMaterial; color: THREE.Color }[];
  constructor(private w: World) {
    const { valley } = w.land;
    this.all = (valley ? [valley.his, ...valley.camps] : []).map(p => {
      const root = new THREE.Group(),
        color = new THREE.Color(p.sign.color),
        paint = new THREE.MeshBasicMaterial({ color, fog: false }),
        size = p.id === 'his' ? 9 : 3.4,
        bar = ([x, y, long, turn]: Bar, more: number, z: number, m: THREE.Material) => {
          const b = new THREE.Mesh(cube, m);
          b.position.set(x, y, z);
          b.scale.set(long + more, THICK + more, 0.05);
          b.rotation.z = turn;
          root.add(b);
        };
      const edge = new THREE.MeshBasicMaterial({ color: p.id === 'his' ? '#e8e4da' : INK, fog: false });
      for (const b of SHAPES[p.sign.shape]) {
        bar(b, 0, 0.06, paint);
        bar(b, 0, -0.06, paint);
        bar(b, 0.1, 0, edge);
      }
      scene.add(root);
      if (p.id === 'his') {
        const pole = new THREE.Mesh(cube, new THREE.MeshBasicMaterial({ color: INK }));
        pole.position.set(p.mast.x, p.mast.y - 6, p.mast.z);
        pole.scale.set(0.7, 13, 0.7);
        scene.add(pole);
      }
      return { p, root, size, paint, color };
    });
  }
  draw() {
    const eye = camera.position, // the scene is moved, the camera is not: both count from the base
      { base } = this.w,
      tall = (innerHeight / 2 / Math.tan(((camera.fov / 2) * Math.PI) / 180)) * 1,
      light = 0.35 + 0.65 * dark(this.w);
    for (const { p, root, size, paint, color } of this.all) {
      const { x, y, z } = p.mast,
        [dx, dz] = [eye.x - (x - base.x), eye.z - (z - base.z)],
        d = Math.hypot(dx, dz, eye.y - y),
        big = Math.max(size, (LEAST * (p.id === 'his' ? 2 : 1) * d) / tall);
      root.visible = d < FAR || p.id === 'his';
      root.position.set(x, y + big * 0.55, z);
      root.rotation.y = Math.atan2(dx, dz);
      root.scale.set(big, big, big);
      paint.color.copy(color).multiplyScalar(light);
    }
  }
}

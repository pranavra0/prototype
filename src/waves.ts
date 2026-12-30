// Draws water that stands there, with bits of foam that go as fast as it does, and whatever is in the air: rain, and dust in the wind.
import { cube } from './blocks';
import { camera, THREE } from './engine';
import { CELL } from './sim/land';
import type { World } from './sim/world';

const SHALLOW = new THREE.Color('#a9d3ea'),
  DEEP = new THREE.Color('#1f5f93'),
  FOAM = 160,
  DROPS = 420,
  AROUND = 16; // metres from the camera there is anything in the air

const water = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.2,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  }),
  foamy = new THREE.MeshStandardMaterial({ color: '#eef7fc', roughness: 1 }),
  airy = new THREE.MeshBasicMaterial({ color: '#dfe9f0', transparent: true, opacity: 0.55 });
const AHEAD = new THREE.Vector3(0, 0, 1);

export class Waves {
  private foam = new THREE.InstancedMesh(cube, foamy, FOAM);
  private drops = new THREE.InstancedMesh(cube, airy, DROPS);
  private flecks: { x: number; z: number; age: number; long: number }[] = [];
  private bits = Array.from({ length: DROPS }, () =>
    new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(AROUND * 2),
  );
  constructor(
    private w: World,
    stage: THREE.Group,
  ) {
    this.foam.frustumCulled = this.drops.frustumCulled = false;
    this.foam.count = this.drops.count = 0;
    stage.add(this.foam, this.drops);
    const sheet = this.sheet();
    if (sheet) stage.add(sheet);
  }
  /** Over every square that has water on it, darker the deeper it is. */
  private sheet() {
    const { land } = this.w,
      pos: number[] = [],
      col: number[] = [],
      color = new THREE.Color();
    for (let x = -land.half; x < land.half; x += CELL)
      for (let z = -land.half; z < land.half; z += CELL) {
        const [a, b, c, d] = [
          [x, z],
          [x, z + CELL],
          [x + CELL, z + CELL],
          [x + CELL, z],
        ].map(([x, z]) => ({ x, y: land.level(x, z), z, deep: land.depth(x, z) }));
        if (!(a.deep + b.deep + c.deep + d.deep)) continue;
        for (const p of [a, b, c, a, c, d]) {
          pos.push(p.x, p.y, p.z);
          color.lerpColors(SHALLOW, DEEP, Math.min(1, p.deep / 1.8)).toArray(col, col.length);
        }
      }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, water);
    m.receiveShadow = true;
    return m;
  }
  draw(dt: number) {
    this.running(dt);
    this.falling(dt);
  }
  /** Foam goes with the water, so you can see how fast it is before you are in it. */
  private running(dt: number) {
    const { land } = this.w,
      m4 = new THREE.Matrix4();
    for (let tries = 0; tries < 12 && this.flecks.length < FOAM; tries++) {
      const x = (Math.random() * 2 - 1) * land.half,
        z = (Math.random() * 2 - 1) * land.half;
      if (land.depth(x, z) > 0.12) this.flecks.push({ x, z, age: 0, long: 3 + Math.random() * 4 });
    }
    let n = 0;
    this.flecks = this.flecks.filter(f => {
      const run = land.current(f.x, f.z),
        fast = Math.hypot(run.x, run.z);
      f.x += run.x * dt;
      f.z += run.z * dt;
      f.age += dt;
      if (f.age > f.long || land.depth(f.x, f.z) < 0.05 || !land.inside(f)) return false;
      if (fast < 0.15) return true; // still water has none
      const size = Math.min(1, f.age, f.long - f.age);
      m4.compose(
        new THREE.Vector3(f.x, land.level(f.x, f.z) + 0.02, f.z),
        new THREE.Quaternion().setFromUnitVectors(AHEAD, new THREE.Vector3(run.x / fast, 0, run.z / fast)),
        new THREE.Vector3(0.07 * size, 0.03, (0.12 + fast * 0.3) * size),
      );
      this.foam.setMatrixAt(n++, m4);
      return true;
    });
    this.foam.count = n;
    this.foam.instanceMatrix.needsUpdate = true;
  }
  /** Drawn out along the way they go. What leaves on one side comes back on the other. */
  private falling(dt: number) {
    const { rain, gale } = this.w.sky,
      way = new THREE.Vector3(gale.x, rain ? -17 : -0.3, gale.z),
      fast = way.length(),
      many = rain ? DROPS : Math.min(120, Math.floor(Math.hypot(gale.x, gale.z) * 12)),
      wide = AROUND * 2,
      turn = new THREE.Quaternion().setFromUnitVectors(AHEAD, way.clone().normalize()),
      size = new THREE.Vector3(0.018, 0.018, fast * 0.035),
      m4 = new THREE.Matrix4(),
      p = new THREE.Vector3(),
      within = (v: number, from: number) => from - AROUND + ((((v - from + AROUND) % wide) + wide) % wide);
    for (let i = 0; i < many; i++) {
      const b = this.bits[i].addScaledVector(way, dt);
      for (const k of ['x', 'y', 'z'] as const) b[k] = within(b[k], camera.position[k]);
      this.drops.setMatrixAt(i, m4.compose(p.copy(b), turn, size));
    }
    this.drops.count = many;
    this.drops.instanceMatrix.needsUpdate = true;
  }
}

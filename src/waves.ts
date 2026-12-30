// Draws water, with bits of foam that go as fast as it does.
import { cube } from './blocks';
import { THREE } from './engine';
import { CELL, type Chunk, type Land, N } from './sim/land';
import { at, type World } from './sim/world';

const SHALLOW = new THREE.Color('#a9d3ea'),
  DEEP = new THREE.Color('#1f5f93'),
  FOAM = 260,
  AROUND = 55; // metres from you there is any
const water = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.2,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  }),
  foamy = new THREE.MeshStandardMaterial({ color: '#eef7fc', roughness: 1 });
const AHEAD = new THREE.Vector3(0, 0, 1);

/** Over every square that has water on it, darker the deeper it is. */
export function sheet(land: Land, { cx, cz }: Chunk) {
  const pos: number[] = [],
    col: number[] = [],
    color = new THREE.Color();
  for (let i = 0; i < N; i++)
    for (let k = 0; k < N; k++) {
      const x = (cx * N + i) * CELL,
        z = (cz * N + k) * CELL,
        around = [
          [x, z],
          [x, z + CELL],
          [x + CELL, z + CELL],
          [x + CELL, z],
        ].map(([x, z]) => ({ x, y: land.level(x, z), z, deep: land.depth(x, z) })),
        y = Math.max(...around.map(p => p.y)); // it is flat, also where it ends
      if (around.every(p => !p.deep)) continue;
      const [a, b, c, d] = around;
      for (const p of [a, b, c, a, c, d]) {
        pos.push(p.x, y, p.z);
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

/** Foam goes with the water, so you can see how fast it is before you are in it. */
export class Foam {
  private mesh = new THREE.InstancedMesh(cube, foamy, FOAM);
  private flecks: { x: number; z: number; age: number; long: number }[] = [];
  constructor(
    private w: World,
    stage: THREE.Group,
  ) {
    this.mesh.frustumCulled = false;
    stage.add(this.mesh);
  }
  draw(dt: number) {
    const { land, me } = this.w,
      m4 = new THREE.Matrix4();
    for (let tries = 0; tries < 24 && this.flecks.length < FOAM; tries++) {
      const x = at(me).x + (Math.random() * 2 - 1) * AROUND,
        z = at(me).z + (Math.random() * 2 - 1) * AROUND;
      if (land.level(x, z) > -Infinity && land.depth(x, z) > 0.12)
        this.flecks.push({ x, z, age: 0, long: 3 + Math.random() * 4 });
    }
    let n = 0;
    this.flecks = this.flecks.filter(f => {
      const run = land.current(f.x, f.z),
        fast = Math.hypot(run.x, run.z);
      f.x += run.x * dt;
      f.z += run.z * dt;
      f.age += dt;
      if (f.age > f.long || land.depth(f.x, f.z) < 0.05) return false;
      const size = Math.min(1, f.age, f.long - f.age);
      m4.compose(
        new THREE.Vector3(f.x, land.level(f.x, f.z) + 0.02, f.z),
        new THREE.Quaternion().setFromUnitVectors(AHEAD, new THREE.Vector3(run.x / fast, 0, run.z / fast)),
        new THREE.Vector3(0.07 * size, 0.03, (0.12 + fast * 0.3) * size),
      );
      this.mesh.setMatrixAt(n++, m4);
      return true;
    });
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

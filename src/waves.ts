// Draws rivers and lakes: a sheet over every piece of ground that has water on it, darker the deeper it is, with bits of foam
// that go as fast as it does. Far off, rivers are ribbons and lakes are where one great sheet comes out of the ground.
import { cube, WATER } from './blocks';
import { scene, THREE } from './engine';
import { CELL, CHUNK, type Chunk, N } from './sim/land';
import { stretch } from './sim/rivers';
import { RIVERS } from './sim/rules';
import { at, type World } from './sim/world';

const SHALLOW = new THREE.Color('#a9d3ea'),
  DEEP = new THREE.Color('#1f5f93'),
  FOAM = 260,
  AROUND = 34; // metres from you there is foam

const water = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.2,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  }),
  distant = new THREE.MeshStandardMaterial({ color: WATER, roughness: 0.4 });

export class Waves {
  private sheets = new Map<string, THREE.Mesh | null>();
  private ribbons = new THREE.Mesh(new THREE.BufferGeometry(), distant);
  private foam = new THREE.InstancedMesh(
    cube,
    new THREE.MeshStandardMaterial({ color: '#eef7fc', roughness: 1 }),
    FOAM,
  );
  private flecks: { x: number; z: number; age: number; long: number }[] = [];
  constructor(private w: World) {
    this.ribbons.frustumCulled = this.foam.frustumCulled = false;
    scene.add(this.ribbons, this.foam);
  }
  /** Keeps up with the ground that is there. */
  follow(chunks: Map<string, Chunk>) {
    for (const [key, m] of this.sheets)
      if (!chunks.has(key)) {
        if (m) scene.remove(m);
        m?.geometry.dispose();
        this.sheets.delete(key);
      }
    for (const [key, c] of chunks) if (!this.sheets.has(key)) this.sheets.set(key, this.sheet(c));
  }
  private sheet(c: Chunk) {
    const { land } = this.w,
      pos: number[] = [],
      col: number[] = [],
      color = new THREE.Color();
    if (land.plain) return null;
    const corner = (i: number, k: number) => {
      const x = c.cx * CHUNK + i * CELL,
        z = c.cz * CHUNK + k * CELL,
        y = land.level(x, z);
      return { x: i * CELL, y, z: k * CELL, deep: y - c.high[i * (N + 1) + k] };
    };
    for (let i = 0; i < N; i++)
      for (let k = 0; k < N; k++) {
        const [a, b, d, e] = [corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k)];
        if (Math.max(a.deep, b.deep, d.deep, e.deep) <= 0) continue;
        for (const p of [a, b, d, a, d, e]) {
          pos.push(p.x, p.y, p.z);
          color.lerpColors(SHALLOW, DEEP, Math.min(1, Math.max(0, p.deep) / 1.8)).toArray(col, col.length);
        }
      }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, water);
    m.receiveShadow = true;
    m.position.set(c.cx * CHUNK, 0, c.cz * CHUNK);
    scene.add(m);
    return m;
  }
  /** Every river within sight, except where the real one is there to be seen. */
  farOff(x: number, z: number, far: number) {
    const { land } = this.w;
    if (!land.wild) return;
    const { x: ux, z: uz } = land.down,
      u = x * ux + z * uz,
      v = x * uz - z * ux,
      pos: number[] = [],
      S = 12;
    for (let k = Math.floor((v - far) / RIVERS.apart); k <= Math.floor((v + far) / RIVERS.apart); k++) {
      let was: number[] | null = null;
      for (let q = Math.floor((u - far) / S) * S; q <= u + far; q += S) {
        const s = stretch(land, k, q),
          ends = [-1, 1].map(e => ({
            x: ux * q + uz * (s.v + e * s.half * 1.1),
            z: uz * q - ux * (s.v + e * s.half * 1.1),
          })),
          here = ends.every(
            p =>
              land.chunkAt(p) &&
              land.chunkAt({ x: p.x + ux * S, z: p.z + uz * S }) &&
              land.chunkAt({ x: p.x - ux * S, z: p.z - uz * S }),
          )
            ? null
            : ends.flatMap(p => [p.x - x, land.level(p.x, p.z) + 0.3, p.z - z]);
        if (here && was) {
          const [a, b, c, d] = [was.slice(0, 3), was.slice(3), here.slice(0, 3), here.slice(3)];
          pos.push(...a, ...c, ...b, ...b, ...c, ...d);
        }
        was = here;
      }
    }
    const g = this.ribbons.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        pos.map((_, i) => +(i % 3 === 1)),
        3,
      ),
    );
    this.ribbons.position.set(x, 0, z);
  }
  /** Foam goes with the water, so you can see how fast it is before you are in it. */
  draw(dt: number) {
    const { w } = this,
      me = at(w.me),
      m4 = new THREE.Matrix4(),
      turn = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0);
    if (w.land.plain) return;
    for (let tries = 0; tries < 12 && this.flecks.length < FOAM; tries++) {
      const a = Math.random() * 6.283,
        d = Math.sqrt(Math.random()) * AROUND,
        x = me.x + Math.sin(a) * d,
        z = me.z + Math.cos(a) * d;
      if (w.land.depth(x, z) > 0.12) this.flecks.push({ x, z, age: 0, long: 3 + Math.random() * 4 });
    }
    let n = 0;
    this.flecks = this.flecks.filter(f => {
      const run = w.land.current(f.x, f.z),
        fast = Math.hypot(run.x, run.z);
      f.x += run.x * dt;
      f.z += run.z * dt;
      f.age += dt;
      if (f.age > f.long || w.land.depth(f.x, f.z) < 0.05 || Math.hypot(f.x - me.x, f.z - me.z) > AROUND + 4)
        return false;
      if (fast < 0.15) return true; // still water has none
      const size = Math.min(1, f.age, f.long - f.age);
      m4.compose(
        new THREE.Vector3(f.x - w.base.x, w.land.level(f.x, f.z) + 0.02, f.z - w.base.z),
        turn.setFromAxisAngle(up, Math.atan2(run.x, run.z)),
        new THREE.Vector3(0.07 * size, 0.03, (0.12 + fast * 0.3) * size),
      );
      this.foam.setMatrixAt(n++, m4);
      return true;
    });
    this.foam.position.set(w.base.x, 0, w.base.z);
    this.foam.count = n;
    this.foam.instanceMatrix.needsUpdate = true;
  }
}

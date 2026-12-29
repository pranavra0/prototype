// What can be told from afar about who lives where: smoke by day, a fire at night, a lamp going back and forth. Near you the fire
// and the guard are real, and only the smoke is drawn here. The signs are in signs.ts.
import { cube } from './blocks';
import { scene, THREE } from './engine';
import { regionOf } from './sim/land';
import { RULES } from './sim/rules';
import { manned } from './sim/residents';
import { sideOf } from './sim/sides';
import { at, flat, type World } from './sim/world';

interface Signal {
  x: number;
  y: number;
  z: number;
  out: number; // where its smoke gets into the open
  n: number;
  lamp: boolean;
  big: number;
}

const GLOW = new THREE.Color('#e0762a'),
  SOOT = new THREE.Color('#1d1c20'),
  HAZE = new THREE.Color('#e4e6e7'),
  tint = new THREE.Color();
const PUFFS = 9,
  MOST = 400;

export class Signals {
  private smoke = new THREE.InstancedMesh(
    cube,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, fog: false }),
    MOST * PUFFS,
  );
  private fires = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: '#ff9a3d', fog: false }), MOST);
  private lamps = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: '#dff4ff', fog: false }), MOST);
  all: Signal[] = [];
  private next = 0;
  constructor(private w: World) {
    for (const m of [this.smoke, this.fires, this.lamps]) {
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
    }
  }
  private look() {
    const { w } = this;
    const { valley } = w.land,
      seen = (x: number, z: number) => !w.live.has(regionOf(x) + ',' + regionOf(z)),
      n = (x: number, z: number) => w.land.hash(Math.round(x), Math.round(z), 77);
    this.all = [];
    if (!valley) return;
    for (const { x, y, z, id } of valley.camps) {
      const lit = seen(x, z) ? w.sides.get(id)?.lit : w.camps.some(c => flat(c.p, { x, z }) < 9);
      if (lit) this.all.push({ x, y, z, out: y + 2, n: n(x, z), lamp: false, big: 1 });
    }
    for (const { dens } of w.land.sites(at(w.me), 900))
      for (const d of dens) {
        const { x, y, z } = d.spot;
        if (d.who === 'guards' && seen(x, z) && manned(w, d))
          this.all.push({ x, y, z, out: y, n: n(x, z), lamp: true, big: 1 });
      }
    // His never goes out as long as anybody is there to feed it
    const { x, y, z } = valley.his.mast,
      lair = valley.sites.find(s => s.id === 'his')!;
    if (lair.dens.some(d => manned(w, d))) this.all.push({ x: x + 6, y, z, out: y - 13, n: 0.4, lamp: false, big: 2 });
    // And whoever sits by a fire on the way to somewhere
    for (const r of w.written.values()) {
      const p = r.plan;
      if (!p?.fire || (sideOf(w, r.agent) && !r.agent!.trek)) continue;
      if (w.t < p.start || !seen(p.to.x, p.to.z) || flat(p.to, at(w.me)) > 900) continue;
      const y = p.to.on ?? w.land.shape(p.to.x, p.to.z);
      this.all.push({ x: p.to.x, y, z: p.to.z, out: y + 1, n: w.land.hash(r.id % 9973, 3, 77), lamp: false, big: 0.7 });
    }
  }
  draw() {
    const { w } = this,
      m4 = new THREE.Matrix4(),
      still = new THREE.Quaternion(),
      put = (m: THREE.InstancedMesh, n: number, x: number, y: number, z: number, s: number) =>
        m.setMatrixAt(
          n,
          m4.compose(new THREE.Vector3(x - w.base.x, y, z - w.base.z), still, new THREE.Vector3(s, s, s)),
        );
    if (w.t > this.next) {
      this.next = w.t + 2;
      this.look();
    }
    let puffs = 0,
      fires = 0,
      lamps = 0;
    const dark = w.clock > RULES.dusk - 0.04 && w.clock < RULES.dawn;
    for (const s of this.all.slice(0, MOST)) {
      if (s.lamp) {
        const a = s.n * 6.283,
          k = Math.sin(w.t * 0.25 + a) * 7;
        put(this.lamps, lamps++, s.x + Math.sin(a) * k, s.y + 1.3, s.z + Math.cos(a) * k, dark ? 1 : 0.5);
        continue;
      }
      if (dark && !w.live.has(regionOf(s.x) + ',' + regionOf(s.z)))
        put(this.fires, fires++, s.x, s.y + 0.6, s.z, 1.5 + Math.sin(w.t * 9 + s.n * 40) * 0.25);
      for (let i = 0; i < PUFFS; i++) {
        const up = (((w.t * 0.045 + i / PUFFS + s.n) % 1) + 1) % 1;
        // lit from below in the dark, for the fire itself is mostly under a roof
        this.smoke.setColorAt(puffs, dark ? tint.lerpColors(GLOW, SOOT, Math.min(1, up * 1.3)) : HAZE);
        put(
          this.smoke,
          puffs++,
          s.x + up * up * 26 * s.big,
          s.out + up * 60 * s.big,
          s.z + Math.sin(i * 2 + s.n * 9) * up * 4,
          (1.4 + up * 6) * s.big,
        );
      }
    }
    for (const [m, n] of [
      [this.smoke, puffs],
      [this.fires, fires],
      [this.lamps, lamps],
    ] as const) {
      m.count = n;
      m.position.set(w.base.x, 0, w.base.z);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

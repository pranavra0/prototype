// A call, seen: small cubes running out over the ground as far as it is heard.
import { scene, THREE } from './engine';
import { cube } from './blocks';
import { RULES } from './sim/rules';
import type { World } from './sim/world';

const MANY = 72,
  LASTS = 0.7; // seconds

export class Rings {
  private at: { x: number; z: number } | null = null;
  private age = 0;
  private bits = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial({ color: '#ffffff' }), MANY);
  constructor(private w: World) {
    this.bits.frustumCulled = this.bits.visible = false;
    scene.add(this.bits);
  }
  call(p: { x: number; z: number }) {
    this.at = { x: p.x, z: p.z };
    this.age = 0;
  }
  draw(dt: number) {
    this.age += dt;
    this.bits.visible = !!this.at && this.age < LASTS;
    if (!this.bits.visible) return;
    const { land, base } = this.w,
      k = this.age / LASTS,
      r = RULES.heard * (1 - (1 - k) ** 2),
      m = new THREE.Matrix4(),
      turn = new THREE.Quaternion(),
      up = new THREE.Vector3(0, 1, 0),
      size = new THREE.Vector3((r * 2 * Math.PI * 0.55) / MANY + 0.03, 0.08, 0.14 * (1 - k) + 0.02);
    for (let i = 0; i < MANY; i++) {
      const a = (i / MANY) * Math.PI * 2,
        x = this.at!.x + Math.sin(a) * r,
        z = this.at!.z + Math.cos(a) * r,
        y = Math.max(land.y(x, z), land.level(x, z)) + 0.12;
      m.compose(new THREE.Vector3(x - base.x, y, z - base.z), turn.setFromAxisAngle(up, a), size);
      this.bits.setMatrixAt(i, m);
    }
    this.bits.position.set(base.x, 0, base.z);
    this.bits.instanceMatrix.needsUpdate = true;
  }
}

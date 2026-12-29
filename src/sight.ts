// Whether you can see a place from where you stand, however far off it is: over the hills, and past whatever was built there.
import type { P3 } from './sim/parts';
import { turned } from './sim/solid';
import type { World } from './sim/world';
import { THREE } from './engine';

const STRIDE = 6; // metres from one look at the ground to the next

export function inSight(w: World, from: P3, to: P3) {
  const a = new THREE.Vector3(from.x, from.y + 0.6, from.z),
    b = new THREE.Vector3(to.x, to.y, to.z),
    long = a.distanceTo(b);
  for (let k = STRIDE; k < long - 2; k += STRIDE) {
    const p = a.clone().lerp(b, k / long);
    if (w.land.y(p.x, p.z) > p.y) return false;
  }
  const box = new THREE.Box3(),
    way = new THREE.Ray();
  for (const s of w.land.sites(from, long + 100))
    for (const o of s.boxes) {
      const q = turned(o),
        back = new THREE.Quaternion(q.x, q.y, q.z, q.w).invert(),
        // seen from the box, where it stands straight
        p = a
          .clone()
          .sub(new THREE.Vector3(o.x, o.y, o.z))
          .applyQuaternion(back),
        d = b.clone().sub(a).normalize().applyQuaternion(back);
      box.min.set(-o.w / 2, -o.h / 2, -o.d / 2);
      box.max.set(o.w / 2, o.h / 2, o.d / 2);
      const hit = way.set(p, d).intersectBox(box, new THREE.Vector3());
      if (hit && hit.distanceTo(p) < long - 0.5) return false;
    }
  return true;
}

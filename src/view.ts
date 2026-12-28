// Draws the simulation: boxes, a grid on the ground, nothing else. It reads and never changes.
import { burst, camera, centre, daylight, focus, mat, scene, THREE } from './engine';
import { cube, WATER, type Model } from './blocks';
import { Flames } from './flames';
import { Marks } from './marks';
import { Rings } from './rings';
import { dark, MODELS } from './models';
import { AROUND, CHUNK, type Chunk } from './sim/land';
import { placesNear, type Place } from './sim/places';
import type { Entity, EventArgs, Look, P3 } from './sim/parts';
import { at, yawQ, type World, seat } from './sim/world';
import { crew } from './sim/bonds';
import { riverAt } from './sim/rivers';
import { Waves } from './waves';

const GROUND = ['#c3c8cd', '#8b9198', '#d08a48'].map(c => new THREE.Color(c)); // firm, loose, steep
const grid = await new THREE.TextureLoader().loadAsync(new URL('./textures/light.png', import.meta.url).href);
grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
grid.colorSpace = THREE.SRGBColorSpace;
grid.anisotropy = 16;
const ground = new THREE.MeshStandardMaterial({ map: grid, vertexColors: true, roughness: 1 }),
  distant = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
const DUST = '#8b9198',
  SOOT = '#4a4643';
const UP = new THREE.Vector3(0, 1, 0);
const MANY = 9000,
  FAR = 900;
export class View {
  private models = new Map<number, { look: Look; model: Model }>();
  private pieces = new Map<string, THREE.Mesh>();
  private marks = new Map<string, THREE.Mesh>();
  private boxes = new THREE.InstancedMesh(cube, new THREE.MeshStandardMaterial({ roughness: 1 }), MANY);
  private flames = new Flames();
  private over = new Marks();
  private rings: Rings;
  private wet = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: WATER,
      roughness: 0.15,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
    1500,
  );
  private version = 0;
  private waves: Waves;
  private far: THREE.Mesh;
  private lakes: THREE.Mesh;
  private horizon: THREE.Group | null = null;
  private farAt = { x: 1e9, z: 1e9 };
  private k = 1;
  asking = false; // to see what everyone with you is after
  private clock = 0;
  constructor(private w: World) {
    w.listeners.push((...event) => this.hear(...event));
    this.wet.frustumCulled = false;
    this.wet.receiveShadow = true;
    scene.add(this.wet);
    this.boxes.castShadow = this.boxes.receiveShadow = true;
    this.boxes.frustumCulled = false;
    scene.add(this.boxes);
    this.far = new THREE.Mesh(new THREE.BufferGeometry(), distant);
    this.lakes = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ color: WATER, roughness: 0.4 }),
    );
    this.far.frustumCulled = this.lakes.frustumCulled = false;
    scene.add(this.far, this.lakes);
    this.waves = new Waves(w);
    this.rings = new Rings(w);
  }
  private modelOf(e: Entity, look: Exclude<Look, 'wet'>) {
    const had = this.models.get(e.id);
    if (had) return had.model;
    const model = MODELS[look](e);
    this.models.set(e.id, { look, model });
    scene.add(model.root);
    if (e.at) model.root.position.copy(e.at);
    return model;
  }
  /** Where something is on screen, between two physics steps. */
  at(e: Entity) {
    const o = seat(e) ?? e;
    if (!o.body) return o.at!.clone();
    return o.body!.pos0.clone().lerp(o.body!.pos, this.k);
  }
  /** Something happened: shake whoever it happened to, and throw some bits about. */
  private hear(...[name, d]: EventArgs) {
    const kick = (e: Entity, hard = 1) => this.models.get(e.id)?.model.kick?.(name, hard);
    const bits = (p: P3, n: number, speed: number, color: string) => burst(p, n, speed, color);
    switch (name) {
      case 'step': {
        const b = d.who.body!,
          heavy = d.who.look === 'brute',
          loose = d.rough > 0.3;
        kick(d.who, heavy ? 1.5 : 1);
        if (loose || heavy) bits({ x: b.pos.x, y: b.pos.y - b.half.y - 0.15, z: b.pos.z }, loose ? 3 : 2, 1.3, DUST);
        break;
      }
      case 'landed':
      case 'startled':
        kick(d.who, d.hard);
        break;
      case 'jumped':
      case 'rose':
      case 'kicked':
      case 'pleased':
      case 'swung':
      case 'lit':
      case 'cross':
        kick(d.who);
        break;
      case 'woke':
      case 'alarmed':
      case 'frightened':
        kick(d.who);
        this.over.show(d.who, '!');
        break;
      case 'called':
        if (d.who === this.w.me && d.all) this.rings.call(at(d.who));
        break;
      case 'sent':
        this.nod(d.who);
        break;
      case 'won':
      case 'joined':
        this.models.get(d.who.id)?.model.kick?.('pleased', 1);
        break;
      case 'fell':
      case 'trip':
        kick(d.who);
        bits(at(d.who), 7, 2.4, DUST);
        break;
      case 'hurt':
        kick(d.who, d.amount);
        bits(at(d.who), 6, 3, '#ffffff');
        break;
      case 'died':
        bits(at(d.who), 24, 5, '#4b5058');
        break;
      case 'crash':
        kick(d.who, d.hard);
        bits(at(d.who), Math.min(14, d.hard * 1.5), 3, '#9ea4aa');
        break;
      case 'out':
        kick(d.who);
        bits(at(d.who), 8, 1.6, SOOT);
        break;
      case 'ash':
        bits(at(d.who), 5, 1, SOOT);
        break;
      case 'taken':
        kick(d.by, d.item.body!.mass / 20);
        break;
      case 'broke':
        bits(at(d.item), 16, 4, '#c79a62');
        break;
      case 'shaken':
        bits(d, 8, 2.5, '#7f9a72');
        break;
      case 'splashed':
        bits(at(d.who), Math.min(40, 6 + d.hard * 3), Math.min(6, 1.5 + d.hard * 0.5), WATER);
        break;
      case 'wants':
        this.over.show(d.who, d.what);
        break;
      case 'baffled':
        this.over.show(d.who, '?');
        break;
      case 'balked':
        this.over.show(d.who, '…');
        break;
      case 'spilled':
        if (Math.random() < d.amount * 14) bits(d.at, 2, 2.2, WATER);
        break;
      case 'boom':
        bits(d.at, 60, 13, '#ffab3d');
        bits(d.at, 40, 9, '#ff7a2a');
        bits(d.at, 40, 6, SOOT);
        break;
      case 'acted':
        if (d.id === 'douse' && d.outcome === 'done')
          bits(
            at(d.target)
              .clone()
              .setY(at(d.target).y + 0.3),
            22,
            3.5,
            WATER,
          );
        kick(d.who);
        break;
    }
  }
  /** They heard you, and will. */
  nod(e: Entity) {
    this.models.get(e.id)?.model.kick?.('jumped', 1);
  }
  private piece(c: Chunk) {
    const n = c.tris.length / 3,
      uv = new Float32Array(n * 2),
      col = new Float32Array(n * 3),
      g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) {
      uv[i * 2] = c.tris[i * 3] / 2;
      uv[i * 2 + 1] = c.tris[i * 3 + 2] / 2;
      GROUND[c.kind[Math.floor(i / 3)]].toArray(col, i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(c.tris, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, ground);
    m.receiveShadow = m.castShadow = true;
    m.position.set(c.cx * CHUNK, 0, c.cz * CHUNK);
    scene.add(m);
    return m;
  }
  private terrain() {
    const { land } = this.w,
      m4 = new THREE.Matrix4(),
      color = new THREE.Color();
    let changed = false;
    for (const [key, m] of this.pieces)
      if (!land.chunks.has(key)) {
        scene.remove(m);
        m.geometry.dispose();
        this.pieces.delete(key);
        changed = true;
      }
    for (const [key, c] of land.chunks)
      if (!this.pieces.has(key)) {
        this.pieces.set(key, this.piece(c));
        changed = true;
      }
    const { base } = this.w;
    if (this.boxes.position.x !== base.x || this.boxes.position.z !== base.z) {
      this.boxes.position.set(base.x, 0, base.z);
      changed = true;
    }
    if (land.version !== this.version) {
      this.version = land.version;
      changed = true;
    }
    if (changed) {
      let n = 0;
      const put = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, c: string) => {
        if (n >= MANY) return;
        m4.compose(new THREE.Vector3(x - base.x, y, z - base.z), yawQ(yaw), new THREE.Vector3(w, h, d));
        this.boxes.setMatrixAt(n, m4);
        this.boxes.setColorAt(n++, color.set(c));
      };
      for (const c of land.chunks.values()) {
        for (const b of c.boxes) put(b.x, b.y, b.z, b.w, b.h, b.d, b.yaw, b.color);
        for (const s of c.stones) put(s.x, s.y + s.r * 0.3, s.z, s.r * 2, s.r * 1.3, s.r * 1.7, s.yaw, '#5f656c');
      }
      this.boxes.count = n;
      this.boxes.instanceMatrix.needsUpdate = true;
      if (this.boxes.instanceColor) this.boxes.instanceColor.needsUpdate = true;
    }
    if (changed) this.waves.follow(land.chunks);
    this.beyondGround(changed);
  }
  /** The country beyond: the same shape in big squares, sunk out of the way where the real ground is. */
  private beyondGround(changed: boolean) {
    const { land } = this.w,
      p = at(this.w.me),
      S = CHUNK / 2,
      cells = Math.ceil(FAR / S),
      side = cells * 2 + 1,
      ox = Math.round(p.x / CHUNK) * CHUNK,
      oz = Math.round(p.z / CHUNK) * CHUNK,
      moved = ox !== this.farAt.x || oz !== this.farAt.z,
      g = this.far.geometry,
      l = this.lakes.geometry;
    if (!moved && !changed) return;
    if (!g.index) {
      const index: number[] = [];
      for (let i = 1; i < side; i++)
        for (let k = 1; k < side; k++) {
          const j = i * side + k;
          index.push(j - side - 1, j - side, j, j - side - 1, j, j - 1);
        }
      g.setIndex(index);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(side * side * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(side * side * 3), 3));
      l.setIndex(index);
      l.setAttribute('position', new THREE.BufferAttribute(new Float32Array(side * side * 3), 3));
      l.setAttribute(
        'normal',
        new THREE.BufferAttribute(
          new Float32Array(side * side * 3).fill(1).map((_, i) => +(i % 3 === 1)),
          3,
        ),
      );
    }
    const pos = g.getAttribute('position'),
      sea = l.getAttribute('position'),
      col = g.getAttribute('color'),
      c = new THREE.Color();
    if (moved) {
      this.farAt = { x: ox, z: oz };
      for (let i = 0; i < side; i++)
        for (let k = 0; k < side; k++) {
          const x = (i - cells) * S,
            z = (k - cells) * S,
            j = i * side + k,
            { y, loose, sea: high } = this.height(ox + x, oz + z);
          pos.setXYZ(j, x, y - 0.4, z);
          sea.setXYZ(j, x, high, z);
          c.lerpColors(GROUND[0], GROUND[1], 0.25 + loose * 0.5);
          col.setXYZ(j, c.r, c.g, c.b);
        }
      g.computeVertexNormals();
      col.needsUpdate = true;
      this.far.position.set(ox, 0, oz);
      this.lakes.position.set(ox, 0, oz);
      this.landmarks(p.x, p.z);
    }
    const near = (AROUND + 2) * 2,
      solid = (x: number, z: number) => [-1, 1].every(a => [-1, 1].every(b => land.chunkAt({ x: x + a, z: z + b })));
    for (let i = -near; i <= near; i++)
      for (let k = -near; k <= near; k++) {
        const x = ox + i * S,
          z = oz + k * S,
          j = (i + cells) * side + k + cells,
          h = this.height(x, z),
          sunk = solid(x, z) ? 40 : 0;
        pos.setY(j, h.y - 0.4 - sunk);
        sea.setY(j, h.sea - sunk * 1.2);
      }
    pos.needsUpdate = sea.needsUpdate = true;
    this.waves.farOff(p.x, p.z, FAR);
  }
  /** Too far to draw where it is, so it is drawn nearer and smaller, which looks the same. */
  private beyond() {
    const far = this.w.land.horizon;
    if (!far) return;
    if (!this.horizon) {
      const g = (this.horizon = new THREE.Group()),
        haze = new THREE.MeshBasicMaterial({ fog: false });
      for (const b of far.boxes) {
        const m = new THREE.Mesh(cube, haze);
        m.position.set(b.x - far.x, b.y - far.y, b.z - far.z);
        m.quaternion.copy(yawQ(b.yaw));
        m.scale.set(b.w, b.h, b.d);
        g.add(m);
      }
      g.userData.haze = haze;
      scene.add(g);
    }
    const p = camera.position,
      d = Math.hypot(far.x - p.x, far.z - p.z),
      k = Math.min(1, 1250 / d);
    this.horizon.visible = d > FAR * 0.9;
    this.horizon.position.set(p.x + (far.x - p.x) * k, p.y + (far.y - p.y) * k, p.z + (far.z - p.z) * k);
    this.horizon.scale.setScalar(k);
    (this.horizon.userData.haze as THREE.MeshBasicMaterial).color
      .copy(scene.background as THREE.Color)
      .multiplyScalar(0.8);
  }
  private high = new Map<string, { y: number; loose: number; sea: number }>();
  private older = this.high; // what was not used lately goes, but never all of it at once
  private height(x: number, z: number) {
    const k = x + ',' + z;
    let h = this.high.get(k);
    if (!h) {
      if (this.high.size > 30000) {
        this.older = this.high;
        this.high = new Map();
      }
      h = this.older.get(k) ?? this.seen(x, z);
      this.high.set(k, h);
    }
    return h;
  }
  /** Squares this big would lose a river, so the ground near one is lowered to let it show. */
  private seen(x: number, z: number) {
    const { land } = this.w,
      level = land.level(x, z),
      r = riverAt(land, x, z),
      by = !!r && r.d < r.half + CHUNK * 0.6,
      y = land.shape(x, z);
    return {
      y: by ? Math.min(y, level - 0.6) : y,
      loose: land.loose(x, z),
      sea: land.plain ? -99 : level - (by ? 8 : 0.4),
    };
  }
  /** Big places are drawn from as far as you can see. Each has a box on top, orange until you have been there. */
  private landmarks(x: number, z: number) {
    const now = new Map(placesNear(this.w.land, x, z, FAR, 'big').map(p => [p.id, p]));
    for (const [id, m] of this.marks)
      if (!now.has(id)) {
        scene.remove(m);
        m.traverse(o => {
          if (o instanceof THREE.InstancedMesh) o.dispose();
        });
        this.marks.delete(id);
      }
    for (const [id, p] of now) if (!this.marks.has(id)) this.marks.set(id, this.mark(p));
  }
  private mark(p: Place) {
    const top = p.boxes.reduce((a, b) => (b.y + b.h / 2 > a.y + a.h / 2 ? b : a)),
      m = new THREE.Mesh(cube, mat('#ff8a2a'));
    m.position.set(top.x, top.y + top.h / 2 + 1.5, top.z);
    m.scale.set(3, 3, 3);
    scene.add(m);
    const i = new THREE.InstancedMesh(cube, new THREE.MeshStandardMaterial({ roughness: 1 }), p.boxes.length),
      inv = new THREE.Matrix4();
    m.updateMatrix();
    inv.copy(m.matrix).invert(); // slightly smaller than the solid ones, so the two never flicker
    p.boxes.forEach((b, n) => {
      i.setMatrixAt(
        n,
        new THREE.Matrix4()
          .compose(new THREE.Vector3(b.x, b.y - 0.03, b.z), yawQ(b.yaw), new THREE.Vector3(b.w - 0.06, b.h, b.d - 0.06))
          .premultiply(inv),
      );
      i.setColorAt(n, new THREE.Color(b.color));
    });
    i.frustumCulled = false;
    m.add(i);
    return m;
  }
  draw(dt: number) {
    const { w } = this;
    this.clock = Math.min(w.t, Math.max(w.t - 1 / 120, this.clock + dt));
    const k = (this.k = 1 - (w.t - this.clock) * 120);
    centre(w.base);
    this.terrain();
    daylight(dark(w));
    this.beyond();
    this.waves.draw(dt);
    focus.y = at(w.me).y;
    for (const [id, m] of this.marks) m.material = mat(w.found.has(id) ? '#6f767e' : '#ff8a2a');
    for (const [id, { look, model }] of this.models)
      if (w.entities.get(id)?.look !== look) {
        scene.remove(model.root);
        this.models.delete(id);
      }
    const m4 = new THREE.Matrix4();
    let n = 0;
    for (const e of w.entities.values()) {
      if (e.look === 'wet') {
        const s = 0.38 * Math.min(1, Math.sqrt(e.wet!.amount / 0.1)),
          wob = Math.sin(e.id * 12.9) * 0.05;
        if (n < 1500 && s > 0.04) {
          const u = w.land.plain ? UP : w.land.surface(e.at!.x, e.at!.z).n;
          this.wet.setMatrixAt(
            n++,
            m4.compose(
              new THREE.Vector3(e.at!.x + wob - w.base.x, e.at!.y + 0.03, e.at!.z + wob * 0.6 - w.base.z),
              new THREE.Quaternion().setFromUnitVectors(UP, u),
              new THREE.Vector3(s + wob * s, 1, s - wob * s),
            ),
          );
        }
        continue;
      }
      const m = this.modelOf(e, e.look);
      if (e.body) {
        m.root.position.lerpVectors(e.body.pos0, e.body.pos, k);
        m.root.quaternion.slerpQuaternions(e.body.q0, e.body.q, k);
      }
      m.tick?.(e, dt, w);
    }
    this.wet.position.set(w.base.x, 0, w.base.z);
    this.wet.count = n;
    this.wet.instanceMatrix.needsUpdate = true;
    this.rings.draw(dt);
    this.flames.draw(w, dt, e => this.at(e));
    this.over.draw(dt, e => this.models.get(e.id)?.model.root.position ?? at(e), this.asking ? crew(w, w.me) : []);
  }
}

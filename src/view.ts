// Draws the simulation: boxes, a grid on the ground, nothing else. It reads and never changes.
import { burst, camera, centre, daylight, focus, scene, THREE } from './engine';
import { cube, WATER, type Model } from './blocks';
import { Flames } from './flames';
import { Marks } from './marks';
import { Rings } from './rings';
import { dark, MODELS } from './models';
import { AROUND, type Box, CHUNK, type Chunk } from './sim/land';
import { horizon, raised, type Site } from './sim/sites';
import { turned } from './sim/solid';
import type { Entity, EventArgs, Look, P3 } from './sim/parts';
import { at, type World, seat } from './sim/world';
import { riverAt } from './sim/rivers';
import { wornAt } from './sim/worn';
import { TRAILS } from './sim/rules';
import { clamp } from './math';
import { Signals } from './signals';
import { Waves } from './waves';

const GROUND = ['#c3c8cd', '#8b9198', '#d08a48'].map(c => new THREE.Color(c)), // firm, loose, steep
  WORN = new THREE.Color('#a39d92');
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
const facing = (b: Pick<Box, 'yaw' | 'tip'>) => {
  const { x, y, z, w } = turned(b);
  return new THREE.Quaternion(x, y, z, w);
};
const bare = new THREE.MeshStandardMaterial({ roughness: 1 });
/** Structures too far off to be there. Slightly smaller than the solid ones, so the two never flicker. */
function shadowless(boxes: Box[], within: THREE.Matrix4) {
  const i = new THREE.InstancedMesh(cube, bare, boxes.length);
  boxes.forEach((b, n) => {
    i.setMatrixAt(
      n,
      new THREE.Matrix4()
        .compose(new THREE.Vector3(b.x, b.y - 0.03, b.z), facing(b), new THREE.Vector3(b.w - 0.06, b.h, b.d - 0.06))
        .premultiply(within),
    );
    i.setColorAt(n, new THREE.Color(b.color));
  });
  i.frustumCulled = false;
  return i;
}
export class View {
  private models = new Map<number, { look: Look; model: Model }>();
  private pieces = new Map<string, THREE.Mesh>();
  private sites = new Map<Site, THREE.InstancedMesh>();
  private signals: Signals;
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
  asking = false; // to see what everyone about is after
  one: Entity | null = null; // or only whoever you look at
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
    this.signals = new Signals(w);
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
      case 'hoisted':
        for (const e of d.item.grips ?? []) kick(e);
        break;
      case 'fitted':
        kick(d.who);
        bits(d.at, 10, 2.5, '#8fa3b5');
        break;
      case 'switched':
        kick(d.who);
        break;
      case 'fuelled':
        kick(d.who);
        bits(at(d.who), 6, 1.5, '#d9534a');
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
      case 'blocked':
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
      g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) {
      uv[i * 2] = c.tris[i * 3] / 2;
      uv[i * 2 + 1] = c.tris[i * 3 + 2] / 2;
    }
    g.setAttribute('position', new THREE.BufferAttribute(c.tris, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(this.tints(c), 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, ground);
    m.receiveShadow = m.castShadow = true;
    m.position.set(c.cx * CHUNK, 0, c.cz * CHUNK);
    scene.add(m);
    return m;
  }
  /** Where feet have been since it was drawn. One piece at a time, nobody sees it happen. */
  private wear() {
    const { w } = this;
    for (const [key, m] of this.pieces) {
      const r = w.worn.get(key),
        c = w.land.chunks.get(key);
      if (!r || !c || w.t < (m.userData.next ?? 0) || m.userData.news === r.news) continue;
      m.userData.next = w.t + 6;
      m.userData.news = r.news;
      const color = m.geometry.getAttribute('color') as THREE.BufferAttribute;
      color.copyArray(this.tints(c)).needsUpdate = true;
      return;
    }
  }
  private tints(c: Chunk) {
    const n = c.tris.length / 3,
      col = new Float32Array(n * 3),
      tint = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = c.cx * CHUNK + c.tris[i * 3],
        z = c.cz * CHUNK + c.tris[i * 3 + 2],
        off = this.w.land.offTrail(x, z);
      tint
        .copy(GROUND[c.kind[Math.floor(i / 3)]])
        .lerp(WORN, Math.max(clamp(1.4 - off / TRAILS.worn, 0, 1), wornAt(this.w, x, z) * 0.85))
        .toArray(col, i * 3);
    }
    return col;
  }
  private terrain() {
    this.wear();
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
      const put = (
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        yaw: number,
        c: string,
        tip = 0,
      ) => {
        if (n >= MANY) return;
        m4.compose(new THREE.Vector3(x - base.x, y, z - base.z), facing({ yaw, tip }), new THREE.Vector3(w, h, d));
        this.boxes.setMatrixAt(n, m4);
        this.boxes.setColorAt(n++, color.set(c));
      };
      for (const c of land.chunks.values()) {
        for (const b of c.boxes) put(b.x, b.y, b.z, b.w, b.h, b.d, b.yaw, b.color, b.tip);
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
    const far = horizon(this.w.land);
    if (!far) return;
    if (!this.horizon) {
      raised(this.w.land, far);
      const g = (this.horizon = new THREE.Group()),
        haze = new THREE.MeshBasicMaterial({ fog: false });
      for (const b of far.boxes) {
        const m = new THREE.Mesh(cube, haze);
        m.position.set(b.x - far.x, b.y - far.y, b.z - far.z);
        m.quaternion.copy(facing(b));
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
  /** Everything big, from as far as you can see. */
  private landmarks() {
    const p = at(this.w.me),
      now = new Set(this.w.land.sites(p, FAR));
    for (const [site, m] of this.sites)
      if (!now.has(site)) {
        scene.remove(m);
        m.dispose();
        this.sites.delete(site);
      }
    for (const site of now)
      if (!this.sites.has(site)) {
        const m = shadowless(site.boxes, new THREE.Matrix4().makeTranslation(-site.x, 0, -site.z));
        m.position.set(site.x, 0, site.z);
        this.sites.set(site, m);
        scene.add(m);
      }
  }
  private looked = -9;
  draw(dt: number) {
    const { w } = this;
    this.clock = Math.min(w.t, Math.max(w.t - 1 / 120, this.clock + dt));
    const k = (this.k = 1 - (w.t - this.clock) * 120);
    centre(w.base);
    this.terrain();
    daylight(dark(w));
    this.beyond();
    if (w.t - this.looked > 0.5) {
      this.looked = w.t;
      this.landmarks();
    }
    this.signals.draw();
    this.waves.draw(dt);
    focus.y = at(w.me).y;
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
    this.over.draw(
      dt,
      e => this.models.get(e.id)?.model.root.position ?? at(e),
      this.asking ? w.near(at(w.me), 32).filter(e => e.agent && e !== w.me) : this.one ? [this.one] : [],
      w,
    );
  }
}

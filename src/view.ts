// Draws the simulation: boxes, a grid on the ground, nothing else. It reads and never changes.
import { burst, daylight, focus, scene, THREE } from './engine';
import { cube, WATER, type Model } from './blocks';
import { Flames } from './flames';
import { Bubbles } from './bubbles';
import { MODELS } from './models';
import type { Goal } from './sim/goals';
import type { Box } from './sim/land';
import { FLUIDS } from './sim/matter';
import { turned } from './sim/solid';
import type { Entity, EventArgs, Look, P3 } from './sim/parts';
import { at, type World, seat } from './sim/world';
import { Waves } from './waves';

const GROUND = ['#c3c8cd', '#8b9198', '#d08a48'].map(c => new THREE.Color(c)), // firm, loose, steep
  ICE = new THREE.Color('#dff1fb'),
  WET = new THREE.Color('#8f979e'),
  DUST = '#8b9198',
  SOOT = '#4a4643';
/** What stands there, by what it is made of. */
const MADE: Partial<Record<Look, string>> = {
  timber: '#a37d54',
  stone: '#949ba3',
  iron: '#66757f',
  tree: '#8a6a48',
};
const grid = await new THREE.TextureLoader().loadAsync(new URL('./textures/light.png', import.meta.url).href);
grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
grid.colorSpace = THREE.SRGBColorSpace;
grid.anisotropy = 16;
const ground = new THREE.MeshStandardMaterial({ map: grid, vertexColors: true, roughness: 1 }),
  side = new THREE.MeshStandardMaterial({ color: '#7d756b', roughness: 1, side: THREE.DoubleSide }),
  plain = new THREE.MeshStandardMaterial({ roughness: 1 }),
  shiny = new THREE.MeshStandardMaterial({
    roughness: 0.15,
    metalness: 0.1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  }),
  glow = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
const GOAL = '#ffd23f';
const UP = new THREE.Vector3(0, 1, 0),
  DEEP = -16, // how far down the edge of the ground is drawn
  MANY = 3000,
  PATCHES = 3000;

export class View {
  private stage = new THREE.Group(); // everything of this world
  private models = new Map<number, Model>();
  private boxes = new THREE.InstancedMesh(cube, plain, MANY);
  private coats = new THREE.InstancedMesh(cube, plain, 300); // what is on things: fuel and glue
  private wet = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), shiny, PATCHES);
  private flames = new Flames(this.stage);
  private land: THREE.Mesh;
  private waves: Waves;
  private over: Bubbles;
  private k = 1;
  private clock = 0;
  one: Entity | null = null; // whoever you look at, to see what they are after
  constructor(private w: World) {
    w.listeners.push((...event) => this.hear(...event));
    this.land = this.terrain();
    this.boxes.castShadow = this.boxes.receiveShadow = this.wet.receiveShadow = this.coats.receiveShadow = true;
    for (const m of [this.boxes, this.coats, this.wet]) m.frustumCulled = false;
    this.stage.add(this.boxes, this.coats, this.wet, this.land, this.edge());
    for (const g of w.goals) if (g.zone) this.stage.add(this.zone(g.zone));
    this.waves = new Waves(w, this.stage);
    this.over = new Bubbles(w, this.stage);
    scene.add(this.stage);
  }
  /** Nothing of it is left on screen. */
  close() {
    scene.remove(this.stage);
    this.stage.traverse(o => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else if (o instanceof THREE.Mesh && o.geometry !== cube) o.geometry.dispose();
    });
  }
  private modelOf(e: Entity, look: Exclude<Look, 'wet' | 'tree'>) {
    const had = this.models.get(e.id);
    if (had) return had;
    const model = MODELS[look](e),
      [first] = model.root.children;
    if (e.color && !e.walker && first instanceof THREE.Mesh)
      first.material = new THREE.MeshStandardMaterial({ color: e.color, roughness: 1 });
    this.models.set(e.id, model);
    this.stage.add(model.root);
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
    const kick = (e: Entity, hard = 1) => this.models.get(e.id)?.kick?.(name, hard);
    const bits = (p: P3, n: number, speed: number, color: string) => burst(p, n, speed, color);
    switch (name) {
      case 'step': {
        const b = d.who.body!;
        kick(d.who);
        if (d.rough > 0.3) bits({ x: b.pos.x, y: b.pos.y - b.half.y - 0.15, z: b.pos.z }, 3, 1.3, DUST);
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
      case 'acted':
        kick(d.who);
        break;
      case 'alarmed':
      case 'frightened':
        kick(d.who);
        this.over.show(d.who, '!');
        break;
      case 'sent':
        this.nod(d.who);
        break;
      case 'won':
      case 'joined':
        this.models.get(d.who.id)?.kick?.('pleased', 1);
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
      case 'shocked':
        bits(at(d.who), 14, 4, '#bfe8ff');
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
      case 'switched':
        kick(d.item);
        break;
      case 'taken':
        kick(d.by, d.item.body!.mass / 20);
        break;
      case 'broke':
        bits(at(d.item), 16, 4, '#c79a62');
        break;
      case 'gave':
        bits(d.p, 12, 3.5, MADE[d.look] ?? DUST);
        break;
      case 'snapped':
        for (const p of d.rope.rope!.line ?? []) bits(p, 5, 3, '#d0b277');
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
        if (Math.random() < d.amount * 14) bits(d.at, 2, 2.2, FLUIDS[d.what].color);
        break;
      case 'judged':
        if (d.goal.verdict !== 'won') break;
        for (const c of [GOAL, '#ffffff', '#4fb7a5']) bits({ ...at(this.w.me), y: at(this.w.me).y + 1 }, 40, 9, c);
        break;
      case 'boom':
        bits(d.at, 60, 13, d.hot ? '#ffab3d' : '#ffffff');
        bits(d.at, 40, 9, d.hot ? '#ff7a2a' : '#c3c8cd');
        bits(d.at, 40, 6, d.hot ? SOOT : DUST);
        break;
    }
  }
  /** They heard you, and will. */
  nod(e: Entity) {
    this.models.get(e.id)?.kick?.('jumped', 1);
  }
  /** Light standing on the ground that a goal is about, brightest at its foot. */
  private zone({ x, z, on, r }: NonNullable<Goal['zone']>) {
    const g = new THREE.CylinderGeometry(r, r, 2.2, 40, 1, true),
      p = g.getAttribute('position'),
      c = new THREE.Color(GOAL),
      color = Array.from({ length: p.count }, (_, i) => [c.r, c.g, c.b, p.getY(i) < 0 ? 0.6 : 0]).flat();
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
    const m = new THREE.Mesh(g, glow);
    m.position.set(x, (on ?? this.w.land.y(x, z)) + 1.1, z);
    return m;
  }
  private terrain() {
    const { tris, kinds } = this.w.land,
      uv = new Float32Array((tris.length / 3) * 2),
      g = new THREE.BufferGeometry();
    for (let i = 0; i < uv.length / 2; i++) {
      uv[i * 2] = tris[i * 3] / 2;
      uv[i * 2 + 1] = tris[i * 3 + 2] / 2;
    }
    g.setAttribute('position', new THREE.BufferAttribute(tris, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(kinds.length * 9), 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, ground);
    m.receiveShadow = m.castShadow = true;
    return m;
  }
  /** The sides of it, down to nothing. */
  private edge() {
    const { land } = this.w,
      h = land.half,
      pos: number[] = [],
      round: [number, number][] = [];
    for (let i = -h; i < h; i += 2) round.push([i, -h]);
    for (let i = -h; i < h; i += 2) round.push([h, i]);
    for (let i = h; i > -h; i -= 2) round.push([i, h]);
    for (let i = h; i > -h; i -= 2) round.push([-h, i]);
    round.forEach(([x, z], i) => {
      const [u, v] = round[(i + 1) % round.length],
        a = [x, land.y(x, z), z],
        b = [u, land.y(u, v), v];
      pos.push(...a, ...b, x, DEEP, z, ...b, u, DEEP, v, x, DEEP, z);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, side);
  }
  private toned = '';
  /** Frozen, wet or neither. */
  private tone() {
    const { rain, ice } = this.w.sky,
      now = `${rain} ${ice}`;
    if (now === this.toned) return;
    this.toned = now;
    const col = this.land.geometry.getAttribute('color'),
      c = new THREE.Color();
    this.w.land.kinds.forEach((k, i) => {
      c.copy(GROUND[k]);
      if (rain) c.lerp(WET, 0.4);
      if (ice) c.lerp(ICE, 0.75);
      for (let v = 0; v < 3; v++) col.setXYZ(i * 3 + v, c.r, c.g, c.b);
    });
    col.needsUpdate = true;
  }
  /** What stands there. It gets darker as it burns and paler as it is battered. */
  private standing() {
    const { land, hot, worn } = this.w,
      color = new THREE.Color(),
      black = new THREE.Color('#2f2824'),
      pale = new THREE.Color('#ffffff');
    let n = 0;
    const put = (b: Pick<Box, 'x' | 'y' | 'z' | 'w' | 'h' | 'd' | 'yaw' | 'tip'>) => {
      const { x, y, z, w } = turned(b);
      this.boxes.setMatrixAt(
        n,
        new THREE.Matrix4().compose(
          new THREE.Vector3(b.x, b.y, b.z),
          new THREE.Quaternion(x, y, z, w),
          new THREE.Vector3(b.w, b.h, b.d),
        ),
      );
      this.boxes.setColorAt(n++, color);
    };
    for (const b of land.boxes.slice(0, MANY - land.stones.length)) {
      const heat = hot.get(b.id) ?? 0,
        blows = worn.get(b.id) ?? 0;
      color.set(b.color ?? MADE[b.look] ?? '#ffffff');
      if (heat) color.lerp(black, heat < 0 ? 0.6 : Math.min(0.6, heat * 0.5));
      if (blows) color.lerp(pale, Math.min(0.5, blows * 0.03));
      put(b);
    }
    color.set('#5f656c');
    for (const s of land.stones)
      put({ x: s.x, y: s.y + s.r * 0.3, z: s.z, w: s.r * 2, h: s.r * 1.3, d: s.r * 1.7, yaw: s.yaw });
    this.boxes.count = n;
    this.boxes.instanceMatrix.needsUpdate = true;
    if (this.boxes.instanceColor) this.boxes.instanceColor.needsUpdate = true;
  }
  draw(dt: number) {
    const { w } = this;
    this.clock = Math.min(w.t, Math.max(w.t - 1 / 120, this.clock + dt));
    const k = (this.k = 1 - (w.t - this.clock) * 120);
    daylight(w.sky.dark ? 0.12 : w.sky.rain ? 0.75 : 1);
    this.tone();
    this.standing();
    this.waves.draw(dt);
    focus.y = at(w.me).y;
    for (const [id, model] of this.models)
      if (!w.entities.has(id)) {
        this.stage.remove(model.root);
        this.models.delete(id);
      }
    const m4 = new THREE.Matrix4(),
      color = new THREE.Color();
    let n = 0,
      on = 0;
    for (const e of w.entities.values()) {
      if (e.look === 'tree') continue;
      if (e.look === 'wet') {
        const { what, amount } = e.wet!,
          s = 0.38 * Math.min(1, Math.sqrt(amount / (0.1 * FLUIDS[what].thick))),
          wob = Math.sin(e.id * 12.9) * 0.05;
        if (n < PATCHES && s > 0.04) {
          this.wet.setMatrixAt(
            n,
            m4.compose(
              new THREE.Vector3(e.at!.x + wob, e.at!.y + 0.03, e.at!.z + wob * 0.6),
              new THREE.Quaternion().setFromUnitVectors(UP, w.land.surface(e.at!.x, e.at!.z).n),
              new THREE.Vector3(s + wob * s, 1, s - wob * s),
            ),
          );
          this.wet.setColorAt(n++, color.set(FLUIDS[what].color));
        }
        continue;
      }
      const m = this.modelOf(e, e.look);
      if (e.body) {
        m.root.position.lerpVectors(e.body.pos0, e.body.pos, k);
        m.root.quaternion.slerpQuaternions(e.body.q0, e.body.q, k);
      }
      m.tick?.(e, dt, w);
      const glue = e.glued ?? 0,
        much = Math.max(glue, e.stuff?.oiled ?? 0);
      if (!e.body || much < 0.05 || on >= 300) continue;
      const { x, y, z } = e.body.half; // round the foot of it, as high as there is much of it
      this.coats.setMatrixAt(
        on,
        m4
          .makeScale(x * 2 + 0.05, y * much, z * 2 + 0.05)
          .setPosition(0, -y - (e.walker?.lift ?? 0) + (y * much) / 2, 0)
          .premultiply(m.root.matrix.compose(m.root.position, m.root.quaternion, m.root.scale)),
      );
      this.coats.setColorAt(on++, color.set(FLUIDS[glue > 0.05 ? 'glue' : 'fuel'].color));
    }
    for (const [mesh, count] of [
      [this.wet, n],
      [this.coats, on],
    ] as const) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.flames.draw(w, dt, e => this.at(e));
  }
  /** Once the camera is where it will be: what hangs in the air and faces it. */
  above(dt: number) {
    this.over.draw(dt, e => this.models.get(e.id)?.root.position ?? at(e), this.one);
  }
}

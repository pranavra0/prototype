// Draws the simulation: boxes, a grid on the ground, nothing else. It reads and never changes.
import { cube, part, WATER, type Model } from './blocks';
import { Bubbles } from './bubbles';
import { burst, focus, scene, THREE } from './engine';
import { Flames } from './flames';
import { MODELS } from './models';
import { lightAt } from './sim/journey';
import type { Chunk } from './sim/land';
import type { Entity, EventArgs, P3, Tie } from './sim/parts';
import { JOURNEY } from './sim/rules';
import { at, type World } from './sim/world';
import { Foam, sheet } from './waves';

const GROUND = ['#c3c8cd', '#8b9198', '#d08a48'].map(c => new THREE.Color(c)), // firm, loose, steep
  DUST = '#8b9198',
  LAMP = '#ffd23f';
const grid = await new THREE.TextureLoader().loadAsync(new URL('./textures/light.png', import.meta.url).href);
grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
grid.colorSpace = THREE.SRGBColorSpace;
grid.anisotropy = 16;
const ground = new THREE.MeshStandardMaterial({ map: grid, vertexColors: true, roughness: 1 }),
  plain = new THREE.MeshStandardMaterial({ roughness: 1 }),
  bright = new THREE.MeshBasicMaterial({ color: LAMP, fog: false, toneMapped: false }), // through any mist
  spent = new THREE.MeshBasicMaterial({ color: '#fff3d6' });

export class View {
  private stage = new THREE.Group(); // everything of this world
  private models = new Map<number, Model>();
  private knots = new Map<Tie, THREE.Mesh>();
  private squares = new Map<Chunk, THREE.Group>();
  private lamps = [-1, 0].map(() => new THREE.Mesh(cube, bright)); // the last one, and where to
  private foam: Foam;
  private flames = new Flames(this.stage);
  private over: Bubbles;
  private k = 1;
  private clock = 0;
  constructor(private w: World) {
    w.listeners.push((...event) => this.hear(...event));
    this.stage.add(...this.lamps);
    this.foam = new Foam(w, this.stage);
    this.over = new Bubbles(this.stage);
    scene.add(this.stage);
  }
  /** Nothing of it is left on screen. */
  close() {
    scene.remove(this.stage);
    this.free(this.stage);
  }
  private free(all: THREE.Object3D) {
    all.traverse(o => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      else if (o instanceof THREE.Mesh && o.geometry !== cube) o.geometry.dispose();
    });
  }
  private modelOf(e: Entity) {
    let model = this.models.get(e.id);
    if (!model) {
      this.models.set(e.id, (model = MODELS[e.look](e)));
      this.stage.add(model.root);
    }
    return model;
  }
  /** Where something is on screen, between two physics steps. */
  at(e: Entity) {
    return e.body.pos0.clone().lerp(e.body.pos, this.k);
  }
  /** Something happened: shake whoever it happened to, and throw some bits about. */
  private hear(...[name, d]: EventArgs) {
    const kick = (e: Entity, hard = 1) => this.models.get(e.id)?.kick?.(name, hard);
    const bits = (p: P3, n: number, speed: number, color: string) => burst(p, n, speed, color);
    switch (name) {
      case 'step': {
        const b = d.who.body;
        kick(d.who);
        if (d.rough > 0.3) bits({ x: b.pos.x, y: b.pos.y - b.half.y - 0.15, z: b.pos.z }, 3, 1.3, DUST);
        break;
      }
      case 'skid':
        bits({ ...at(d.who), y: d.who.body.pos.y - d.who.body.half.y - 0.15 }, 1, 1.8, DUST);
        break;
      case 'startled':
        this.over.show(d.who, '!');
        kick(d.who, d.hard);
        break;
      case 'landed':
        kick(d.who, d.hard);
        break;
      case 'jumped':
      case 'rose':
      case 'kicked':
      case 'pleased':
      case 'swung':
      case 'acted':
        kick(d.who);
        break;
      case 'sent':
        this.nod(d.who);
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
      case 'crash':
        kick(d.who, d.hard);
        bits(at(d.who), Math.min(14, d.hard * 1.5), 3, '#9ea4aa');
        break;
      case 'taken':
        kick(d.by, d.item.body.mass / 20);
        break;
      case 'snapped':
        for (const p of d.rope.rope!.line ?? []) bits(p, 5, 3, '#d0b277');
        break;
      case 'splashed':
        bits(at(d.who), Math.min(40, 6 + d.hard * 3), Math.min(6, 1.5 + d.hard * 0.5), WATER);
        break;
      case 'baffled':
        this.over.show(d.who, '?');
        break;
      case 'balked':
        this.over.show(d.who, '…');
        break;
      case 'stuck':
        bits(at(d.who), 8, 2.4, DUST);
        break;
      case 'tied':
        bits(d.at, 8, 2, '#d0b277');
        break;
      case 'lit':
        bits(at(d.who), 10, 2.5, '#ffab3d');
        break;
      case 'out':
        bits(at(d.who), 10, 1.6, '#e8eef2');
        break;
      case 'ash':
        bits(d.at, 14, 1.5, '#4a4643');
        break;
      case 'parted':
        bits(d.at, 14, 4, '#d0b277');
        break;
      case 'reached': {
        const { x, z } = lightAt(this.w.land, d.light),
          p = { x, y: this.w.land.y(x, z) + JOURNEY.mast, z };
        for (const c of [LAMP, '#ffffff']) bits(p, 120, 14, c);
        for (const e of this.w.with('walker')) this.models.get(e.id)?.kick?.('pleased', 1);
      }
    }
  }
  /** They heard you, and will. */
  nod(e: Entity) {
    this.models.get(e.id)?.kick?.('jumped', 1);
  }
  /** One square of the land, and all that stands on it. */
  private square(c: Chunk) {
    const { tris, kinds, posts, stones } = c,
      all = new THREE.Group(),
      uv = new Float32Array((tris.length / 3) * 2),
      col = new Float32Array(tris.length),
      g = new THREE.BufferGeometry();
    for (let i = 0; i < uv.length / 2; i++) {
      uv[i * 2] = (tris[i * 3] / 2) % 64;
      uv[i * 2 + 1] = (tris[i * 3 + 2] / 2) % 64;
      GROUND[kinds[Math.floor(i / 3)]].toArray(col, i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(tris, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const land = new THREE.Mesh(g, ground),
      wet = sheet(this.w.land, c),
      boxes: [color: string, x: number, y: number, z: number, w: number, h: number, d: number, yaw: number][] = [];
    for (const p of posts)
      if (p.light !== undefined) boxes.push(['#5f656c', p.x, p.y + p.h / 2, p.z, 0.5, p.h, 0.5, 0]);
      else boxes.push(['#8a6a48', p.x, p.y + p.h / 2, p.z, p.r * 2, p.h, p.r * 2, p.x]);
    for (const s of stones) boxes.push(['#5f656c', s.x, s.y + s.r * 0.3, s.z, s.r * 2, s.r * 1.3, s.r * 1.7, s.yaw]);
    const up = new THREE.Vector3(0, 1, 0),
      standing = new THREE.InstancedMesh(cube, plain, boxes.length);
    boxes.forEach(([color, x, y, z, w, h, d, yaw], i) => {
      standing.setMatrixAt(
        i,
        new THREE.Matrix4().compose(
          new THREE.Vector3(x, y, z),
          new THREE.Quaternion().setFromAxisAngle(up, yaw),
          new THREE.Vector3(w, h, d),
        ),
      );
      standing.setColorAt(i, new THREE.Color(color));
    });
    for (const m of [land, standing]) m.receiveShadow = m.castShadow = true;
    all.add(land, standing);
    if (wet) all.add(wet);
    this.stage.add(all);
    return all;
  }
  private country() {
    const { land, light, t } = this.w,
      now = new Set(land.chunks.values());
    for (const [c, g] of this.squares)
      if (!now.has(c)) {
        this.stage.remove(g);
        this.free(g);
        this.squares.delete(c);
      }
    for (const c of now) if (!this.squares.has(c)) this.squares.set(c, this.square(c));
    this.lamps.forEach((lamp, i) => {
      const n = light - 1 + i,
        { x, z } = lightAt(land, n),
        y = (land.chunkAt(x, z) ? land.y(x, z) : land.shape(x, z)) + JOURNEY.mast + 0.4;
      lamp.visible = n >= 0;
      lamp.material = i ? bright : spent;
      lamp.position.set(x, y, z);
      lamp.scale.setScalar(i ? 1.7 + Math.sin(t * 2.5) * 0.35 : 1);
      lamp.rotation.y = i ? t * 0.6 : 0;
    });
  }
  draw(dt: number) {
    const { w } = this;
    this.clock = Math.min(w.t, Math.max(w.t - 1 / 120, this.clock + dt));
    const k = (this.k = 1 - (w.t - this.clock) * 120);
    this.country();
    this.foam.draw(dt);
    focus.y = at(w.me).y;
    for (const [id, model] of this.models)
      if (!w.entities.has(id)) {
        this.stage.remove(model.root);
        this.models.delete(id);
      }
    for (const e of w.entities.values()) {
      const m = this.modelOf(e);
      m.root.position.lerpVectors(e.body.pos0, e.body.pos, k);
      m.root.quaternion.slerpQuaternions(e.body.q0, e.body.q, k);
      m.tick?.(e, dt, w);
    }
    for (const [t, knot] of this.knots) if (!t.a.ties?.includes(t)) (knot.removeFromParent(), this.knots.delete(t));
    for (const { ties } of w.with('ties'))
      for (const t of ties)
        if (!this.knots.has(t))
          this.knots.set(t, part(this.modelOf(t.a).root, '#d0b277', t.at[0].toArray(), [0.24, 0.24, 0.24]));
    this.flames.draw(w, dt, e => this.at(e));
  }
  /** Once the camera is where it will be: what hangs in the air and faces it. */
  above(dt: number) {
    this.over.draw(dt, e => this.models.get(e.id)?.root.position ?? at(e));
  }
}

// What each thing looks like. Every look needs a line here, or it will not compile.
import { FLUIDS } from './sim/matter';
import { INK, part, type Model } from './blocks';
import { burst, mat, scene, THREE } from './engine';
import { clamp, damp } from './math';
import { creature } from './puppet';
import type { Entity, Look, Sense } from './sim/parts';
import { GEAR, VEHICLES, type Vehicle, type VehicleKind } from './sim/rules';
import { driver } from './sim/world';

/** Shared by every vehicle and always there: when the number of lights changes, everything on screen has to be prepared again. */
const beam = new THREE.SpotLight('#fff3d6', 0, 60, 0.55, 0.5, 1.2);
let beamOf = 0;
scene.add(beam, beam.target);

/** What says that this has to do with fuel, on whatever holds it or takes it in: a red plate with a white band. */
function fuelMark(to: THREE.Object3D, [x, y, z]: [number, number, number], [w, h, d]: [number, number, number]) {
  part(to, '#d9534a', [x, y, z], [w, h, d]);
  part(to, '#ffffff', [x, y, z], [w + 0.012, h * 0.24, d + 0.012]);
}

/** A vehicle: a box with a cab or without, from its numbers. */
const drives = (kind: VehicleKind) => (): Model => {
  const root = new THREE.Group(),
    box = new THREE.Group(),
    { half, cab, sides, color: c, wheels }: Vehicle = VEHICLES[kind],
    [X, Y, Z] = half;
  root.add(box);
  part(box, c, [0, 0, 0], [X * 2, Y * 2, Z * 2]);
  const top = cab ? cab.at[1] + cab.half[1] + 0.16 : Y,
    loose = [part(box, INK, [0, 0.05, -Z - 0.04], [0.6 * X, 0.16, 0.05])]; // bits that rattle
  let back = Z;
  if (cab) {
    const [, , z] = cab.at,
      d = cab.half[2];
    part(box, c, [0, Y + 0.2, z], [X * 2, 0.42, d * 2]);
    part(box, c, [0, top, z], [X * 2, 0.12, d * 2]); // the cab is open, so you can see who is driving
    for (const x of [-X + 0.07, X - 0.07])
      for (const k of [-1, 1]) part(box, c, [x, (top + Y + 0.4) / 2, z + k * (d - 0.07)], [0.12, top - Y - 0.4, 0.12]);
    loose.push(part(box, INK, [0.7, top + 0.12, z - 0.5], [0.3, 0.12, 0.4]));
    back = (z - d + Z) / 2;
  } else {
    part(box, INK, [0, Y + 0.08, -0.2], [X * 1.3, 0.16, 1.1]); // a long saddle, and something to hold on to
    part(box, c, [0, Y + 0.35, Z * 0.62], [0.12, 0.7, 0.12]);
    loose.push(part(box, INK, [0, Y + 0.72, Z * 0.6], [X * 2.4, 0.09, 0.09]));
  }
  fuelMark(box, [0, -Y * 0.35, -Z - 0.06], [Math.min(0.42, X), Math.min(0.34, Y * 1.3), 0.16]);
  if (sides) for (const x of [-X + 0.03, X - 0.03]) part(box, c, [x, Y + 0.2, back - Z], [0.1, 0.4, back * 2]);
  const rest = loose.map(l => l.position.y);
  let dip = 0,
    dipV = 0,
    jx = 0,
    jz = 0;
  const turning = (wheels?.at ?? []).map(([x, y, z]) => {
    const hub = new THREE.Group(),
      tyre = new THREE.Group();
    hub.position.set(x, y, z);
    hub.add(tyre);
    root.add(hub);
    part(hub, '#5b6670', [0, 0, 0], [wheels!.width * 0.7, 0.2, 0.2]); // where one goes, if there is none
    const r = wheels!.radius;
    for (let k = 0; k < 4; k++) {
      // four slabs make a round enough wheel, with lugs at the corners
      const slab = part(tyre, INK, [0, 0, 0], [wheels!.width, r * 1.98, r * 0.8]);
      slab.rotation.x = (k * Math.PI) / 4;
    }
    part(tyre, c, [0, 0, 0], [wheels!.width + 0.04, r * 0.7, r * 0.7]);
    return { hub, tyre, y };
  });
  const pads = (
    wheels
      ? []
      : [
          [-1, 1],
          [1, 1],
          [-1, -1],
          [1, -1],
        ]
  ).map(([x, z]) =>
    part(root, INK, [x * (X - Math.min(0.25, X / 2)), -Y - 0.08, z * (Z - 0.5)], [X * 0.43, 0.2, Z / 3]),
  );
  for (const x of [-1, 1]) part(box, '#ffffff', [x * X * 0.7, 0.05, Z + 0.01], [X * 0.28, 0.18, 0.04]);
  return {
    root,
    tick(e, dt, w) {
      const v = e.van!,
        on = !!driver(e),
        b = e.body!,
        q = b.q.clone().invert(),
        hit = b.jolt.clone().applyQuaternion(q),
        shake = on ? 0.006 + Math.abs(v.throttle) * 0.01 + (v.bursting ? 0.03 : 0) : 0;
      // A tired body on soft springs: squats before it heaves, rocks when knocked, and rattles all the time it runs.
      dipV +=
        ((v.bursting ? 0.1 : on ? Math.sin(w.t * 5) * 0.012 : 0) - dip) * 260 * dt -
        dipV * 9 * dt +
        clamp(hit.y, -4, 4) * 0.12;
      dip = clamp(dip + dipV * dt, -0.2, 0.25);
      jx = damp(jx, 0, 7, dt) + clamp(hit.x, -5, 5) * 0.012;
      jz = damp(jz, 0, 7, dt) + clamp(hit.z, -5, 5) * 0.012;
      box.position.y = dip + Math.sin(w.t * 53) * shake;
      box.scale.y = 1 + dip * 0.5;
      box.rotation.set(jz + Math.sin(w.t * 47) * shake * 0.4, 0, -jx + Math.sin(w.t * 41) * shake * 0.5);
      loose.forEach((l, i) => {
        l.rotation.z = Math.sin(w.t * (31 + i * 9)) * shake * 9;
        l.position.y = rest[i] + Math.abs(Math.sin(w.t * 37 + i)) * shake * 1.6;
      });
      if (on) beamOf = e.id;
      if (beamOf === e.id) {
        beam.position
          .set(0, 0.6, Z + 0.1)
          .applyQuaternion(root.quaternion)
          .add(root.position);
        beam.target.position.set(0, -1.5, 14).applyQuaternion(root.quaternion).add(root.position);
        beam.intensity = damp(beam.intensity, on && w.sky.dark ? 160 : 0, 6, dt);
      }
      pads.forEach((p, i) => {
        p.position.y = -Y - 0.08 + (on ? Math.sin(w.t * 40 + i * 2) * 0.015 : 0);
        p.material = mat(v.bursting ? '#ffab3d' : INK);
      });
      turning.forEach(({ hub, tyre, y }, i) => {
        const t = v.wheels![i];
        hub.position.y = damp(hub.position.y, y - t.drop, 25, dt);
        hub.rotation.y = t.steer;
        tyre.rotation.x = t.angle;
        if (Math.abs(t.slip) > 1 && t.weight && Math.random() < dt * 30) {
          const p = hub.position.clone().applyQuaternion(b.q).add(b.pos); // it digs
          burst({ x: p.x, y: w.land.y(p.x, p.z) + 0.1, z: p.z }, 1, 2.5, '#6d6558');
        }
      });
      if (!wheels && on && Math.random() < dt * (v.bursting ? 90 : 14)) {
        const x = (Math.random() < 0.5 ? -1 : 1) * X * 0.76,
          z = (Math.random() < 0.5 ? -1 : 1) * (Z - 0.5),
          q = new THREE.Vector3(x, -0.4, z).applyQuaternion(b.q).add(b.pos);
        burst(
          { x: q.x, y: v.bursting ? q.y : w.land.y(q.x, q.z) + 0.1, z: q.z },
          1,
          2.5,
          v.bursting ? '#ffab3d' : '#9ea4aa',
        );
      }
    },
  };
};

/** A rope, or whatever else runs like one, or a winch with one on it. */
function rope(color = '#d0b277', winch = false): Model {
  const root = new THREE.Group(),
    coil = [0, 1, 2].map(i =>
      winch
        ? part(
            root,
            i % 2 ? '#d0b277' : '#5f7f78',
            [(i - 1) * 0.2, 0, 0],
            [i % 2 ? 0.26 : 0.08, i % 2 ? 0.22 : 0.36, i % 2 ? 0.22 : 0.44],
          )
        : part(root, i % 2 ? INK : color, [0, i * 0.06 - 0.06, 0], [0.4 - i * 0.05, 0.06, 0.4 - i * 0.05]),
    ),
    lamp = winch ? part(root, INK, [0, 0.2, 0], [0.09, 0.08, 0.09]) : null,
    bits = Array.from({ length: 10 }, () => part(root, color, [0, 0, 0], [0.05, 0.05, 1]));
  return {
    root,
    tick(e, _dt, w) {
      const { line, b, long } = e.rope!;
      coil.forEach(c => (c.visible = !b || winch));
      if (lamp) lamp.material = mat(e.gear!.runs && w.t % 0.5 < 0.25 ? '#ffab3d' : INK);
      bits.forEach(m => (m.visible = !!line));
      if (!line) return;
      // It hangs, the more the looser it is, unless it lies over an edge.
      const from = line[0],
        to = line.at(-1)!,
        edge = line.length > 2 ? line[1] : null,
        sag = edge ? 0 : Math.min(1.2, Math.sqrt(Math.max(0, long ** 2 - from.distanceToSquared(to))) * 0.35),
        turn = root.quaternion.clone().invert(),
        at = (k: number) => {
          const p = !edge
            ? from.clone().lerp(to, k)
            : k < 0.5
              ? from.clone().lerp(edge, k * 2)
              : edge.clone().lerp(to, k * 2 - 1);
          p.y -= sag * 4 * k * (1 - k);
          return p.sub(root.position).applyQuaternion(turn);
        };
      bits.forEach((m, i) => {
        const p = at(i / bits.length),
          q = at((i + 1) / bits.length),
          d = q.clone().sub(p),
          l = d.length() || 1e-3;
        m.position.copy(p).lerp(q, 0.5);
        m.scale.z = l + 0.03;
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.divideScalar(l));
      });
    },
  };
}

/** A lamp that says whether something runs. */
const lamp = (to: THREE.Object3D, x: number, y: number, z: number) => part(to, INK, [x, y, z], [0.1, 0.06, 0.1]);
const RUNS = '#ffab3d';

/** A piece of whatever it is made of, as big as it is. */
const block =
  (color: string, black = color) =>
  (e: Entity): Model => {
    const root = new THREE.Group(),
      { x, y, z } = e.body!.half,
      m = part(root, e.color ?? color, [0, 0, 0], [x * 2, y * 2, z * 2]);
    return {
      root,
      tick(e) {
        const s = e.stuff!,
          k = s.lasts ? clamp(s.left / s.lasts, 0, 1) : 1;
        m.scale.set(x * 2, y * 2 * (0.5 + 0.5 * k), z * 2 * (0.5 + 0.5 * k));
        m.material = mat(k < 0.95 ? black : (e.color ?? color));
      },
    };
  };

/** What each sense of a switch is shown as. */
export const SENSE: Record<Sense, string> = {
  hand: '#ffffff',
  weight: '#9a7650',
  noise: '#b07cd8',
  heat: '#ff6a2a',
  wet: '#5fa9d8',
  near: '#6fbf5a',
};

export const MODELS: Record<Exclude<Look, 'wet' | 'tree'>, (e: Entity) => Model> = {
  person: creature,
  guard: creature,
  timber: block('#9a7650', '#3a2f28'),
  stone: block('#8b939c'),
  iron: block('#5b6b78'),
  food: () => {
    const root = new THREE.Group();
    part(root, '#e3bd37', [0, 0, 0], [0.34, 0.24, 0.34]);
    return { root };
  },
  crate: () => {
    const root = new THREE.Group();
    part(root, '#c79a62', [0, 0, 0], [0.64, 0.64, 0.64]);
    for (const y of [-0.31, 0.31]) part(root, '#a37b48', [0, y, 0], [0.68, 0.07, 0.68]);
    return { root };
  },
  rope: () => rope(),
  cord: () => rope('#e0563f'),
  wire: () => rope('#3d4650'),
  winch: () => rope('#d0b277', true),
  // A barrel, with a band as high as it is full, in the colour of what is in it
  drum: () => {
    const root = new THREE.Group(),
      band: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
    for (let k = 0; k < 4; k++) {
      part(root, '#56636e', [0, 0, 0], [0.59, 0.96, 0.25]).rotation.y = (k * Math.PI) / 4;
      const b = part(root, INK, [0, 0, 0], [0.62, 0.9, 0.27]);
      b.rotation.y = (k * Math.PI) / 4;
      band.push(b);
    }
    for (const y of [-0.47, 0.47])
      for (let k = 0; k < 4; k++) part(root, INK, [0, y, 0], [0.64, 0.05, 0.28]).rotation.y = (k * Math.PI) / 4;
    return {
      root,
      tick(e) {
        const l = e.liquid!,
          k = l.amount / l.capacity;
        for (const b of band) {
          b.visible = k > 0.02;
          b.scale.y = 0.88 * k;
          b.position.y = -0.44 + 0.44 * k;
          b.material = mat(FLUIDS[l.what].color);
        }
      },
    };
  },
  // Gas under pressure, with a valve at one end
  bottle: () => {
    const root = new THREE.Group();
    for (let k = 0; k < 2; k++)
      part(root, k ? '#c8483e' : '#d9534a', [0.04, 0, 0], [0.7, 0.28, 0.28]).rotation.x = (k * Math.PI) / 4;
    part(root, INK, [-0.36, 0, 0], [0.1, 0.14, 0.14]);
    part(root, '#ffffff', [0.1, 0, 0], [0.1, 0.3, 0.3]);
    return {
      root,
      tick(e, dt) {
        if (!e.jet || Math.random() > dt * 60) return;
        const b = e.body!,
          p = new THREE.Vector3(-0.5, 0, 0).applyQuaternion(b.q).add(b.pos);
        burst(p, 2, 3, e.stuff!.heat > 0.8 ? RUNS : '#ffffff');
      },
    };
  },
  tarp: () => {
    const root = new THREE.Group(),
      cloth = [-0.82, -0.27, 0.27, 0.82].map((x, i) =>
        part(root, i % 2 ? '#3f78a8' : '#4a86b8', [x, 0, 0], [0.55, 0.05, 2.2]),
      );
    return {
      root,
      tick(e, _dt, w) {
        const by = e.item!.in,
          full = by?.walker ? !by.walker.grounded && by.walker.air > 0.2 : Math.abs(e.body!.vel.y) > 1,
          kept = !!by && !full;
        root.scale.set(kept ? 0.3 : 1, kept ? 6 : 1, kept ? 0.3 : 1); // rolled up under an arm
        cloth.forEach((c, i) => {
          c.position.y = full ? (i === 1 || i === 2 ? 0.28 : 0) + Math.sin(w.t * 17 + i) * 0.05 : 0;
          c.rotation.z = full ? (i < 2 ? 0.4 : -0.4) : 0;
        });
      },
    };
  },
  lifter: () => {
    const root = new THREE.Group();
    part(root, '#e8e6df', [0, 0.02, 0], [0.72, 0.16, 0.72]);
    part(root, '#9ea4aa', [0, 0.11, 0], [0.4, 0.05, 0.4]);
    const pad = part(root, INK, [0, -0.09, 0], [0.56, 0.06, 0.56]);
    return {
      root,
      tick(e, dt, w) {
        const on = e.gear!.runs;
        pad.material = mat(on ? '#ffab3d' : INK);
        pad.position.y = -0.09 + (on ? Math.sin(w.t * 40) * 0.012 : 0);
        if (on && Math.random() < dt * 9) {
          const p = e.body!.pos;
          burst({ x: p.x, y: w.land.y(p.x, p.z) + 0.1, z: p.z }, 1, 2.2, '#9ea4aa');
        }
      },
    };
  },
  fan: () => {
    const root = new THREE.Group(),
      blades = new THREE.Group();
    for (const [x, y, w, h] of [
      [0, 0.42, 0.9, 0.08],
      [0, -0.42, 0.9, 0.08],
      [0.42, 0, 0.08, 0.9],
      [-0.42, 0, 0.08, 0.9],
    ])
      part(root, '#7d8a99', [x, y, 0], [w, h, 0.44]);
    root.add(blades);
    for (const r of [0, 1]) part(blades, INK, [0, 0, 0.02], [0.74, 0.13, 0.05]).rotation.z = r * 1.57;
    const l = lamp(root, 0, 0.48, 0);
    let fast = 0;
    return {
      root,
      tick(e, dt) {
        const on = e.gear!.runs;
        fast = damp(fast, on ? 26 : 0, 2, dt);
        blades.rotation.z += fast * dt;
        l.material = mat(on ? RUNS : INK);
        if (!on || Math.random() > dt * 24) return;
        const b = e.body!,
          at = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, 0.4 + Math.random() * 5);
        burst(at.applyQuaternion(b.q).add(b.pos), 1, 0.8, '#ffffff');
      },
    };
  },
  // A plate on a strong spring
  pad: () => {
    const root = new THREE.Group();
    part(root, '#5b6670', [0, -0.05, 0], [1.2, 0.1, 1.2]);
    const top = part(root, '#ffc933', [0, 0.05, 0], [1.05, 0.08, 1.05]),
      l = lamp(root, 0.52, 0.03, 0.52);
    let up = 0;
    return {
      root,
      kick: what => void (what === 'kicked' && (up = 0.5)),
      tick(e, dt, w) {
        const ready = e.gear!.runs && w.t >= e.gear!.ready!;
        up = damp(up, 0, 7, dt);
        top.position.y = 0.05 + up;
        l.material = mat(ready ? RUNS : INK);
      },
    };
  },
  horn: () => {
    const root = new THREE.Group();
    part(root, '#7d8a99', [0, 0, -0.1], [0.24, 0.3, 0.3]);
    const bell = part(root, '#b07cd8', [0, 0.02, 0.16], [0.4, 0.4, 0.14]);
    return {
      root,
      tick(e, _dt, w) {
        const k = e.gear!.runs ? 1 + Math.sin(w.t * 60) * 0.12 : 1;
        bell.scale.set(0.4 * k, 0.4 * k, 0.14);
      },
    };
  },
  burner: () => {
    const root = new THREE.Group();
    part(root, '#5b6670', [0, -0.03, 0], [0.52, 0.26, 0.52]);
    const top = part(root, INK, [0, 0.12, 0], [0.4, 0.08, 0.4]);
    return {
      root,
      tick(e, dt) {
        const on = e.gear!.runs;
        top.material = mat(on ? '#ff6a2a' : INK);
        if (on && Math.random() < dt * 14) burst(e.body!.pos.clone().setY(e.body!.pos.y + 0.25), 1, 1.5, RUNS);
      },
    };
  },
  // A gate, or the floor of a lift
  hoist: e => {
    const root = new THREE.Group(),
      { x, y, z } = e.body!.half,
      wide = x * 2;
    part(root, '#77838f', [0, 0, 0], [wide, y * 2, z * 2]);
    for (const k of [-1, 0, 1])
      part(root, '#ffc933', [k * wide * 0.33, 0, 0], [wide * 0.08, y * 2 + 0.02, z * 2 + 0.02]);
    return { root };
  },
  battery: () => {
    const root = new THREE.Group(),
      box = part(root, '#3d6b52', [0, -0.02, 0], [0.6, 0.34, 0.4]),
      full = part(root, '#8fe388', [0, 0, 0.2], [0.5, 0.1, 0.03]);
    for (const x of [-0.18, 0.18]) part(root, INK, [x, 0.18, 0], [0.1, 0.08, 0.1]);
    return {
      root,
      tick(e) {
        const k = clamp(e.source!.charge / GEAR.charge, 0, 1);
        box.material = mat(e.color ?? '#3d6b52');
        full.scale.x = 0.5 * k + 0.001;
        full.position.x = -0.25 * (1 - k);
      },
    };
  },
  switch: () => {
    const root = new THREE.Group();
    part(root, '#5b6670', [0, -0.02, 0], [0.48, 0.1, 0.48]);
    const top = part(root, '#ffffff', [0, 0.05, 0], [0.32, 0.06, 0.32]),
      l = lamp(root, 0.18, 0.05, 0.18);
    return {
      root,
      tick(e) {
        const { sense, live } = e.source!;
        top.material = mat(SENSE[sense!]);
        top.position.y = live ? 0.02 : 0.05;
        l.material = mat(live ? '#8fe388' : INK);
      },
    };
  },
  wheel: () => {
    const root = new THREE.Group();
    for (let k = 0; k < 4; k++) part(root, INK, [0, 0, 0], [0.42, 1.19, 0.48]).rotation.x = (k * Math.PI) / 4;
    part(root, '#8fa3b5', [0, 0, 0], [0.46, 0.42, 0.42]);
    return { root };
  },
  bucket: () => {
    const root = new THREE.Group(),
      r = 0.27;
    part(root, '#6d7a84', [0, -0.25, 0], [0.5, 0.05, 0.5]);
    for (const s of [-1, 1]) {
      part(root, '#9aa7b0', [s * r, 0, 0], [0.05, 0.54, 0.59]);
      part(root, '#9aa7b0', [0, 0, s * r], [0.59, 0.54, 0.05]);
    }
    const water = part(root, INK, [0, 0, 0], [0.5, 0.02, 0.5]);
    return {
      root,
      tick(e) {
        const f = e.liquid!.amount / e.liquid!.capacity;
        water.visible = f > 0.01;
        water.material = mat(FLUIDS[e.liquid!.what].color);
        water.position.y = -0.22 + f * 0.46;
      },
    };
  },
  cart: () => {
    const root = new THREE.Group(),
      c = '#7d8a99',
      handle = new THREE.Group();
    root.add(handle);
    part(root, '#c3c8cd', [0, 0.12, 0], [1, 0.1, 1.9]);
    for (const z of [-0.93, 0.93]) part(root, c, [0, 0.2, z], [1, 0.09, 0.05]);
    const wheels = [-0.47, 0.47].flatMap(x => [-0.62, 0.62].map(z => part(root, INK, [x, -0.02, z], [0.09, 0.3, 0.3]))),
      bar = part(handle, INK, [0, 0, 0.35], [0.05, 0.05, 0.7]),
      grip = part(handle, INK, [0, 0, 0.7], [0.42, 0.06, 0.06]);
    return {
      root,
      tick(e) {
        for (const m of wheels) m.rotation.x = e.cart!.spin;
        const by = e.grips?.[0],
          end = Math.sign(by?.walker!.grip.z ?? 1),
          who = by?.body;
        handle.position.set(0, 0.1, end * 0.95);
        let long = 0.6,
          up = -0.12;
        if (who) {
          const l = who.pos
            .clone()
            .sub(e.body!.pos)
            .applyQuaternion(e.body!.q.clone().invert())
            .sub(new THREE.Vector3(0, 0, end * 0.95));
          handle.rotation.y = Math.atan2(l.x, l.z);
          long = Math.max(0.2, Math.hypot(l.x, l.z) - 0.2);
          up = 0.12;
        } else handle.rotation.y = end < 0 ? Math.PI : 0;
        bar.scale.z = long;
        bar.position.set(0, (up * long) / 2, long / 2);
        bar.rotation.x = -up;
        grip.position.set(0, up * long, long);
      },
    };
  },
  trunk: e => {
    const root = new THREE.Group(),
      h = e.trunk!.h;
    part(root, '#8a6a48', [0, 0, 0], [0.4, h, 0.4]);
    part(root, '#7f9a72', [0, h / 2 + 0.6, 0], [2, 2.2, 2]);
    return { root };
  },
  blaze: () => ({ root: new THREE.Group() }), // something that stands there and burns: only the flames are drawn
  van: drives('van'),
  hauler: drives('hauler'),
};

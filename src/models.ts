// What each thing looks like. Every look needs a line here, or it will not compile.
import { BURNT, COOKED } from './sim/matter';
import { INK, part, WATER, type Model } from './blocks';
import { burst, mat, scene, THREE } from './engine';
import { clamp, damp } from './math';
import { creature } from './puppet';
import type { Entity, Look } from './sim/parts';
import { RULES, VEHICLES, type Vehicle, type VehicleKind } from './sim/rules';
import { driver, type World } from './sim/world';

/** Shared by every van and always there: when the number of lights changes, everything on screen has to be prepared again. */
const beam = new THREE.SpotLight('#fff3d6', 0, 60, 0.55, 0.5, 1.2);
let beamOf = 0;
scene.add(beam, beam.target);

/** What says that this has to do with fuel, on whatever holds it or takes it in: a red plate with a white band. */
function fuelMark(to: THREE.Object3D, [x, y, z]: [number, number, number], [w, h, d]: [number, number, number]) {
  part(to, '#d9534a', [x, y, z], [w, h, d]);
  part(to, '#ffffff', [x, y, z], [w + 0.012, h * 0.24, d + 0.012]);
}

/** Anything that floats: a box with a cab or without, from its numbers. */
const floats = (kind: VehicleKind) => (): Model => {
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
        beam.intensity = damp(beam.intensity, on && dark(w) < 0.6 ? 160 : 0, 6, dt);
      }
      pads.forEach((p, i) => {
        p.position.y = -Y - 0.08 + (on ? Math.sin(w.t * 40 + i * 2) * 0.015 : 0);
        p.material = mat(v.bursting ? '#ffab3d' : INK);
      });
      turning.forEach(({ hub, tyre, y }, i) => {
        const t = v.wheels![i];
        tyre.visible = !t.off;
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

/** A rope, or a winch with a rope on it. */
function rope(winch = false): Model {
  const root = new THREE.Group(),
    coil = [0, 1, 2].map(i =>
      winch
        ? part(
            root,
            i % 2 ? '#d0b277' : '#5f7f78',
            [(i - 1) * 0.2, 0, 0],
            [i % 2 ? 0.26 : 0.08, i % 2 ? 0.22 : 0.36, i % 2 ? 0.22 : 0.44],
          )
        : part(root, i % 2 ? '#b99a5e' : '#d0b277', [0, i * 0.06 - 0.06, 0], [0.4 - i * 0.05, 0.06, 0.4 - i * 0.05]),
    ),
    lamp = winch ? part(root, INK, [0, 0.2, 0], [0.09, 0.08, 0.09]) : null,
    bits = Array.from({ length: 10 }, () => part(root, '#d0b277', [0, 0, 0], [0.05, 0.05, 1]));
  return {
    root,
    tick(e, _dt, w) {
      const { line, b, long } = e.rope!;
      coil.forEach(c => (c.visible = !b || winch));
      if (lamp) lamp.material = mat(e.gear!.on && w.t % 0.5 < 0.25 ? '#ffab3d' : INK);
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

/** Two bars across each other, where an eye was. */
function shutEye(to: THREE.Object3D, p: [number, number, number], size: number, up = false) {
  for (const s of [-1, 1]) {
    const m = part(to, INK, p, up ? [size, 0.02, size * 0.28] : [size, size * 0.28, 0.02]);
    if (up) m.rotation.y = (s * Math.PI) / 4;
    else m.rotation.z = (s * Math.PI) / 4;
  }
}

export const MODELS: Record<Exclude<Look, 'wet'>, (e: Entity) => Model> = {
  person: creature,
  guard: creature,
  brute: creature,
  goblin: creature,
  mimic: creature,
  wood: () => {
    const root = new THREE.Group();
    const m = part(root, '#8a6a48', [0, 0, 0], [0.9, 0.26, 0.26]);
    return {
      root,
      tick(e) {
        const s = e.stuff!,
          k = 0.45 + 0.55 * clamp(s.left / s.lasts, 0, 1);
        m.scale.set(0.9 * k ** 0.4, 0.26 * k, 0.26 * k);
        m.material = mat(s.left < s.lasts * 0.97 ? (s.left < s.lasts * 0.6 ? '#2f2824' : '#5a4632') : '#8a6a48');
      },
    };
  },
  fuel: () => {
    const root = new THREE.Group();
    fuelMark(root, [0, -0.03, 0], [0.4, 0.46, 0.26]);
    part(root, INK, [0.08, 0.23, 0], [0.12, 0.08, 0.12]);
    return { root };
  },
  food: () => {
    const root = new THREE.Group();
    const m = part(root, '#e3bd37', [0, 0, 0], [0.34, 0.24, 0.34]);
    return {
      root,
      tick(e) {
        const d = e.stuff!.done;
        m.material = mat(d > BURNT ? '#2a2522' : d > COOKED ? '#a8622c' : '#e3bd37');
      },
    };
  },
  crate: () => {
    const root = new THREE.Group();
    part(root, '#c79a62', [0, 0, 0], [0.64, 0.64, 0.64]);
    for (const y of [-0.31, 0.31]) part(root, '#a37b48', [0, y, 0], [0.68, 0.07, 0.68]);
    return { root };
  },
  rope: () => rope(),
  winch: () => rope(true),
  drum: () => {
    const root = new THREE.Group();
    for (let k = 0; k < 4; k++) part(root, '#4f7d8c', [0, 0, 0], [0.59, 0.88, 0.25]).rotation.y = (k * Math.PI) / 4;
    for (const y of [-0.43, 0, 0.43])
      for (let k = 0; k < 2; k++) part(root, '#3b606c', [0, y, 0], [0.62, 0.05, 0.3]).rotation.y = k * 1.57;
    part(root, INK, [0, 0.445, 0], [0.38, 0.02, 0.38]);
    const mark = new THREE.Group(),
      water = part(root, WATER, [0, 0.46, 0], [0.38, 0.02, 0.38]);
    fuelMark(mark, [0, 0.1, 0], [0.61, 0.3, 0.61]);
    root.add(mark);
    return {
      root,
      tick(e) {
        mark.visible = !!e.kilos;
        water.visible = e.liquid!.amount > 4;
      },
    };
  },
  // Lying down, with nobody looking out of it any more
  carcass: () => {
    const root = new THREE.Group();
    part(root, '#7d3a34', [0, 0, 0], [1.7, 1.2, 1.9]);
    for (const x of [-0.42, 0.42]) shutEye(root, [x, 0.25, 0.96], 0.42);
    return { root };
  },
  hull: () => {
    const root = new THREE.Group();
    part(root, '#4b5058', [0, 0, 0], [0.76, 0.6, 1.5]);
    for (const x of [-0.17, 0.17]) shutEye(root, [x, 0.31, 0.45], 0.2, true);
    return { root };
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
        const { on } = e.gear!;
        pad.material = mat(on ? '#ffab3d' : INK);
        pad.position.y = -0.09 + (on ? Math.sin(w.t * 40) * 0.012 : 0);
        if (on && Math.random() < dt * 9) {
          const p = e.body!.pos;
          burst({ x: p.x, y: w.land.y(p.x, p.z) + 0.1, z: p.z }, 1, 2.2, '#9ea4aa');
        }
      },
    };
  },
  lamp: () => {
    const root = new THREE.Group();
    part(root, INK, [0, -0.16, 0], [0.26, 0.08, 0.26]);
    part(root, INK, [0, 0.16, 0], [0.26, 0.06, 0.26]);
    const glass: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = part(root, '#c9d3d8', [0, 0, 0], [0.2, 0.26, 0.2]),
      lit = new THREE.MeshBasicMaterial({ color: '#f4fbff' }),
      off = glass.material;
    return { root, tick: e => void (glass.material = e.gear!.on ? lit : off) };
  },
  siren: () => {
    const root = new THREE.Group(),
      horn = new THREE.Group();
    root.add(horn);
    part(root, INK, [0, -0.14, -0.05], [0.3, 0.12, 0.36]);
    part(horn, '#e3bd37', [0, 0.04, -0.06], [0.18, 0.18, 0.28]);
    part(horn, '#e3bd37', [0, 0.04, 0.17], [0.38, 0.34, 0.14]);
    part(horn, INK, [0, 0.04, 0.245], [0.28, 0.24, 0.01]);
    return {
      root,
      tick(e, _dt, w) {
        const k = e.gear!.on ? Math.abs(Math.sin(w.t * 3.9)) : 0;
        horn.scale.setScalar(1 + k * 0.18);
        horn.rotation.z = k ? Math.sin(w.t * 60) * 0.05 : 0;
      },
    };
  },
  wheel: () => {
    const root = new THREE.Group();
    for (let k = 0; k < 4; k++) part(root, INK, [0, 0, 0], [0.42, 1.19, 0.48]).rotation.x = (k * Math.PI) / 4;
    part(root, '#8fa3b5', [0, 0, 0], [0.46, 0.42, 0.42]);
    return { root };
  },
  beam: () => {
    const root = new THREE.Group(),
      m = part(root, '#9a7650', [0, 0, 0], [4.6, 0.3, 0.4]);
    return { root, tick: e => void (m.material = mat(e.stuff!.left < e.stuff!.lasts * 0.9 ? '#3a2f28' : '#9a7650')) };
  },
  tank: () => {
    const root = new THREE.Group();
    fuelMark(root, [0, 0, 0], [1.6, 0.84, 0.84]);
    for (const x of [-0.5, 0.5]) part(root, INK, [x, 0, 0], [0.12, 0.88, 0.88]);
    return { root };
  },
  maker: () => {
    const root = new THREE.Group(),
      box = part(root, '#7d8a8c', [0, 0, 0], [1.8, 2.2, 1.8]);
    part(root, INK, [0, -0.5, 0.86], [1, 0.9, 0.12]); // its mouth
    fuelMark(root, [0, 0.14, 0.94], [1.2, 0.26, 0.2]);
    part(root, '#59646a', [0.5, 1.4, -0.4], [0.35, 0.8, 0.35]);
    const lamp = part(root, INK, [0, 0.65, 0.92], [0.3, 0.3, 0.06]);
    return {
      root,
      tick(e, _dt, w) {
        const { due, holds } = e.maker!,
          shake = due ? Math.sin(w.t * 40) * 0.02 : 0;
        box.position.x = shake;
        box.scale.y = 2.2 + (due ? Math.sin(w.t * 14) * 0.05 : 0);
        lamp.material = mat(due ? '#ffd76a' : holds ? '#9c6b2f' : INK);
      },
    };
  },
  slab: () => {
    const root = new THREE.Group();
    part(root, '#8b939c', [0, 0, 0], [3, 0.24, 1.7]);
    return { root };
  },
  bucket: () => {
    const root = new THREE.Group(),
      r = 0.27;
    part(root, '#a33d36', [0, -0.25, 0], [0.5, 0.05, 0.5]);
    for (const s of [-1, 1]) {
      part(root, '#d9534a', [s * r, 0, 0], [0.05, 0.54, 0.59]);
      part(root, '#d9534a', [0, 0, s * r], [0.59, 0.54, 0.05]);
    }
    const water = part(root, WATER, [0, 0, 0], [0.5, 0.02, 0.5]);
    return {
      root,
      tick(e) {
        const f = e.liquid!.amount / e.liquid!.capacity;
        water.visible = f > 0.01;
        water.position.y = -0.22 + f * 0.46;
      },
    };
  },
  mop: () => {
    const root = new THREE.Group(),
      h = 0.62;
    part(root, '#b98a55', [0, 0.08, 0], [0.055, h * 2 - 0.16, 0.055]);
    part(root, INK, [0, -h + 0.2, 0], [0.34, 0.07, 0.12]);
    const s = [-0.14, -0.07, 0, 0.07, 0.14].map(x => part(root, '#efe9da', [x, -h + 0.09, 0], [0.06, 0.18, 0.17]));
    return {
      root,
      tick(e, _dt, w) {
        const k = e.liquid!.amount / e.liquid!.capacity,
          busy = e.item!.in?.walker?.acting?.id === 'absorb' ? 1 : 0;
        s.forEach((m, i) => {
          m.rotation.x = busy * Math.sin(w.t * 16 + i) * 0.5;
          m.material = mat(k > 0.5 ? '#7fa7bd' : k > 0.1 ? '#b8c9cc' : '#efe9da');
        });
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
  zone: e => {
    const root = new THREE.Group(),
      s = e.zone!.half,
      m = mat(e.name === 'Zone A' ? '#e3bd37' : '#58a04c').clone(),
      fill = part(root, '#ffffff', [0, 0.004, 0], [s * 2, 0.008, s * 2]);
    m.transparent = true;
    fill.material = m;
    fill.castShadow = false;
    const edges = [
      [0, -s, s * 2, 0.12],
      [0, s, s * 2, 0.12],
      [-s, 0, 0.12, s * 2],
      [s, 0, 0.12, s * 2],
    ].map(([x, z, a, b]) => {
      const p = part(root, e.name === 'Zone A' ? '#e3bd37' : '#58a04c', [x, 0.01, z], [a, 0.012, b]);
      p.castShadow = false;
      return p;
    });
    return {
      root,
      tick(e, dt, w) {
        m.opacity = damp(m.opacity, e.zone!.wanted ? 0.42 + Math.sin(w.t * 3) * 0.08 : 0.07, 5, dt);
        for (const p of edges) p.scale.y = damp(p.scale.y, e.zone!.wanted ? 0.05 : 0.012, 5, dt);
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
  blaze: () => ({ root: new THREE.Group() }), // a standing tree on fire: the flames are drawn like any others
  van: floats('van'),
  bike: floats('bike'),
  hauler: floats('hauler'),
};

/** 1 by day, down to 0.0 at night. */
export function dark(w: World) {
  const c = w.clock,
    s = (a: number, b: number) => {
      const k = clamp((c - a) / (b - a), 0, 1);
      return k * k * (3 - 2 * k);
    };
  return c < 0.5 ? 0.35 + 0.65 * s(0, 0.05) : 1 - s(RULES.dusk, RULES.night + 0.03) + 0.35 * s(RULES.dawn - 0.03, 1);
}

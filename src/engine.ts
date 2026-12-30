// The window, the clock, keyboard and mouse, and the lights. Three.js draws, Rapier does the physics.
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
export { RAPIER, THREE };

export const STEP = 1 / 120,
  GRAVITY = 22;
const SKY = '#aab2bb';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1400);
/** A 2D canvas over the picture, in CSS pixels, for words. Cleared every frame. */
export const hud = document.createElement('canvas').getContext('2d')!;

scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 70, 260);
const sun = new THREE.DirectionalLight('#ffffff', 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.04;
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 });
const ambient = new THREE.HemisphereLight('#ffffff', '#b9bec4', 2);
scene.add(sun, sun.target, ambient, camera);
const DAY = new THREE.Color(SKY),
  NIGHT = new THREE.Color('#14171c');
/** 1 is day, 0 is night. */
export function daylight(k: number) {
  sun.intensity = 1.6 * k;
  ambient.intensity = 0.22 + 1.78 * k;
  (scene.background as THREE.Color).lerpColors(NIGHT, DAY, k);
  scene.fog!.color.copy(scene.background as THREE.Color);
}
/** Height of the ground the player is on, so shadows are cast around it. */
export const focus = { y: 0 };

// ---------- keyboard and mouse: KeyboardEvent.code, plus Mouse, Mouse1, Mouse2, WheelUp, WheelDown ----------
const keys: Record<string, boolean> = {},
  presses: Record<string, number> = {},
  look = { dx: 0, dy: 0 };
/** Where the pointer is while it is free. */
export const mouse = { x: 0, y: 0 };
let clock = 0;
export const held = (...codes: string[]) => codes.some(k => keys[k]);
/** True once per press, for a press up to `window` seconds ago. */
export function pressed(code: string, window = 0.15) {
  if (clock - (presses[code] ?? -1e9) > window) return false;
  delete presses[code];
  return true;
}
/** WASD or arrows as a direction no longer than 1. y is down, as on screen. */
export function axis() {
  const x = +held('KeyD', 'ArrowRight') - +held('KeyA', 'ArrowLeft'),
    y = +held('KeyS', 'ArrowDown') - +held('KeyW', 'ArrowUp'),
    m = Math.hypot(x, y) || 1;
  return { x: x / m, y: y / m };
}
/** Read and clear mouse movement. */
export function takeLook() {
  const { dx, dy } = look;
  look.dx = look.dy = 0;
  return { dx, dy };
}
export const captured = () => !!document.pointerLockElement;

const down = (code: string) => {
  if (!code.startsWith('Wheel')) keys[code] = true;
  presses[code] = clock;
};
const up = (code: string) => {
  keys[code] = false;
};
const button = (e: MouseEvent) => (e.button ? 'Mouse' + e.button : 'Mouse');
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
  if (['Space', 'Tab', 'Backspace'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
  if (!e.repeat) down(e.code);
});
addEventListener('keyup', e => up(e.code));
const point = (e: MouseEvent) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
};
addEventListener('mousemove', e => {
  point(e);
  if (captured() || held('KeyQ', 'Mouse1')) {
    look.dx += e.movementX;
    look.dy += e.movementY;
  }
});
/** The pointer is yours, until Escape. */
export const capture = () => {
  try {
    (document.documentElement.requestPointerLock() as any)?.catch?.(() => {});
  } catch {
    /* the next click tries again */
  }
};
addEventListener('mousedown', e => {
  point(e);
  if (captured() || e.target === hud.canvas) down(button(e));
});
addEventListener('mouseup', e => up(button(e)));
addEventListener('wheel', e => down(e.deltaY < 0 ? 'WheelUp' : 'WheelDown'), { passive: true });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('blur', () => {
  for (const k in keys) keys[k] = false;
});

// ---------- things to draw with ----------
const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Shared per colour, so clone() it before changing one object's look. */
export function mat(color: string) {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 1 })));
  return m;
}
const MAX = 600,
  dots = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), MAX),
  m4 = new THREE.Matrix4();
dots.frustumCulled = false;
scene.add(dots);
let bits: { p: THREE.Vector3; v: THREE.Vector3; life: number; size: number; color: THREE.Color }[] = [];
/** A handful of small cubes thrown outwards. */
export function burst(pos: { x: number; y: number; z: number }, n: number, speed: number, color: string) {
  const c = new THREE.Color(color),
    r = () => Math.random() * 2 - 1; // Math.random: looks must not change seeded runs
  for (let i = 0; i < n; i++)
    bits.push({
      p: new THREE.Vector3(pos.x, pos.y, pos.z),
      v: new THREE.Vector3(r(), r() + 0.4, r()).multiplyScalar(speed),
      life: 0.3 + Math.random() * 0.5,
      size: 0.06 + Math.random() * 0.12,
      color: c,
    });
  if (bits.length > MAX) bits.splice(0, bits.length - MAX);
}
function drawBits(dt: number) {
  for (const b of bits) {
    b.v.y -= 16 * dt;
    b.p.addScaledVector(b.v, dt);
    b.life -= dt;
  }
  bits = bits.filter(b => b.life > 0);
  bits.forEach((b, i) => {
    const s = b.size * Math.min(1, b.life * 4);
    dots.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(b.p));
    dots.setColorAt(i, b.color);
  });
  dots.count = bits.length;
  dots.instanceMatrix.needsUpdate = true;
  if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
}

// ---------- the loop ----------
function resize() {
  const dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  Object.assign(hud.canvas, { width: innerWidth * dpr, height: innerHeight * dpr });
  hud.canvas.style.width = innerWidth + 'px';
  hud.canvas.style.height = innerHeight + 'px';
  hud.setTransform(dpr, 0, 0, dpr, 0, 0);
}
let phys: RAPIER.World | null = null;
/** An empty world, instead of the one there was. */
export function empty() {
  phys?.free();
  phys = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
  phys.timestep = STEP;
  bits = [];
  return phys;
}
export interface Game {
  init(): void;
  /** One fixed step, 120 a second. The physics step follows straight after. */
  update(dt: number): void;
  /** How fast time goes: 0 it stands still. */
  pace(): number;
  draw(dt: number): void;
  hud(): void;
}
export async function start(game: Game) {
  await RAPIER.init();
  document.body.prepend(renderer.domElement, hud.canvas);
  resize();
  addEventListener('resize', resize);
  game.init();
  const step = () => {
    game.update(STEP);
    phys!.step();
    clock += STEP;
  };
  const draw = (dt: number) => {
    game.draw(dt);
    drawBits(dt);
    // Shadows cover the area in front of the camera, moved in whole metres so their edges do not crawl.
    const f = camera.getWorldDirection(new THREE.Vector3()).setY(0).multiplyScalar(18).add(camera.position).round();
    const y = Math.round(focus.y);
    sun.target.position.set(f.x, y, f.z);
    sun.position.set(f.x + 30, y + 70, f.z + 22);
    renderer.render(scene, camera);
    camera.updateMatrixWorld();
    hud.clearRect(0, 0, innerWidth, innerHeight);
    game.hud();
  };
  let last = performance.now(),
    left = 0,
    manual = false;
  requestAnimationFrame(function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
    last = now;
    if (manual) return;
    for (left += dt * game.pace(); left >= STEP; left -= STEP) step();
    if (!game.pace()) clock += dt; // keys still count
    draw(dt);
  });
  // For the console and for tests: game.step(120) stops real time and moves one second on.
  if (import.meta.env.DEV)
    (window as any).game = {
      down,
      up,
      step(n = 1) {
        manual = true;
        for (let i = 0; i < n; i++) step();
        draw(n * STEP);
      },
      resume() {
        manual = false;
      },
    };
}

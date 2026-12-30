// Plays what the simulation says made a noise. Harder is louder and heavier is deeper. It reads and never changes.
import { camera, THREE } from './engine';
import { clamp } from './math';
import type { ActionId, Events, Ground, Material, P2 } from './sim/parts';
import { at, flat, type World } from './sim/world';

/** kilos: what weighed about as much as what was recorded, so it plays as it is. loud: next to the others. */
const SETS: Record<Material | Ground, { kilos: number; loud: number }> = {
  wood: { kilos: 12, loud: 1 },
  metal: { kilos: 12, loud: 0.8 },
  stone: { kilos: 40, loud: 1 },
  earth: { kilos: 40, loud: 1 },
  cloth: { kilos: 12, loud: 0.8 },
  water: { kilos: 20, loud: 0.8 },
  dirt: { kilos: 60, loud: 0.35 },
  gravel: { kilos: 60, loud: 0.4 },
  floor: { kilos: 60, loud: 0.35 },
};
/** Your own buttons, when they do something. Only you hear these. Higher takes, lower lets go. */
const BUTTONS = {
  take: { file: 'grab', rate: 1.12, loud: 0.35 },
  put: { file: 'grab', rate: 0.84, loud: 0.35 },
  use: { file: 'use', rate: 1, loud: 0.3 },
  call: { file: 'call', rate: 1, loud: 0.35 },
  send: { file: 'send', rate: 1.1, loud: 0.35 },
  everyone: { file: 'send', rate: 0.88, loud: 0.45 },
  tied: { file: 'use', rate: 0.75, loud: 0.5 },
  nothing: { file: 'grab', rate: 0.6, loud: 0.12 }, // there was nothing to do
};
const TAKES: ActionId[] = ['pickup', 'grab'],
  PUTS: ActionId[] = ['putdown', 'release', 'give'];

const FULL = 12, // metres a noise carries that is played as loud as it was recorded
  AGAIN = 0.09, // seconds before the same thing is heard again, unless it hits harder
  MOST = 28; // at once

const FILES = import.meta.glob<string>('./sounds/*.ogg', { eager: true, query: '?url', import: 'default' });

/** How loud something is from there. */
const loudness = (r: number, d: number) => (d >= r ? 0 : (1 - d / r) * Math.min(1.6, (r / FULL) ** 0.8));

export class Sounds {
  private ctx = new AudioContext();
  private out = this.ctx.createDynamicsCompressor(); // many at once must not crackle
  private takes = new Map<string, AudioBuffer[]>();
  private last = new Map<string, number>(); // which take was played last
  private lately = new Map<string, { t: number; r: number }>();
  private playing = 0;
  private right = new THREE.Vector3();
  private fire: GainNode | null = null;
  private w!: World;
  constructor() {
    this.out.connect(this.ctx.destination);
    const wake = () => void (document.hidden ? this.ctx.suspend() : this.ctx.resume());
    for (const e of ['mousedown', 'keydown']) addEventListener(e, wake); // browsers stay silent until then
    document.addEventListener('visibilitychange', wake);
    void this.load();
  }
  /** Listens to that world from now on. */
  follow(w: World) {
    this.w = w;
    w.listeners.push((name, d) => {
      if (name === 'sound') this.hear(d);
      if (name === 'tied') this.button('tied');
      if (name === 'reached') this.button('everyone');
      if (name === 'called' && d.who === w.me) this.button('call');
      if (name === 'acted' && d.who === w.me && d.outcome === 'started')
        this.button(TAKES.includes(d.id) ? 'take' : PUTS.includes(d.id) ? 'put' : 'use');
    });
  }
  private async load() {
    await Promise.all(
      Object.entries(FILES).map(async ([path, url]) => {
        const name = path.match(/(\w+)(-\d+)?\.ogg$/)![1],
          b = await this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
        this.takes.set(name, [...(this.takes.get(name) ?? []), b]);
      }),
    );
    this.loop('wind').gain.value = 0.1;
    this.fire = this.loop('fire');
  }
  private loop(name: string) {
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    source.buffer = this.takes.get(name)![0];
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(this.out);
    source.start();
    return gain;
  }
  /** Any of them but the last one. */
  private take(name: string) {
    const all = this.takes.get(name);
    if (!all) return null; // not loaded yet
    const was = this.last.get(name) ?? -1;
    let n = Math.floor(Math.random() * (was < 0 ? all.length : all.length - 1)); // looks and sounds must not change seeded runs
    if (was >= 0 && n >= was) n++;
    this.last.set(name, n);
    return all[n];
  }
  /** -1 left, 1 right. In the middle when it is on top of you. */
  private side(p: P2) {
    const me = at(this.w.me),
      x = p.x - me.x,
      z = p.z - me.z;
    return clamp((x * this.right.x + z * this.right.z) / Math.max(4, Math.hypot(x, z)), -1, 1) * 0.8;
  }
  private hear({ id, of, mass, p, r }: Events['sound']) {
    if (this.ctx.state !== 'running') return;
    const loud = loudness(r, flat(p, at(this.w.me)));
    if (loud < 0.01) return;
    const key = id + of[0],
      was = this.lately.get(key),
      { t } = this.w;
    if (was && t - was.t < AGAIN && r < was.r * 1.3) return;
    if (this.lately.size > 200) this.lately.clear();
    this.lately.set(key, { t, r });
    of.forEach((name, i) => this.play(name, loud * (i ? clamp(mass / 150, 0.1, 1) : 1), mass, this.side(p)));
  }
  private play(name: Material | Ground, loud: number, mass: number, side: number) {
    if (this.playing >= MOST) return;
    const { kilos, loud: own } = SETS[name];
    this.start(this.take(name), clamp((kilos / mass) ** 0.2, 0.45, 1.7), loud * own, side);
  }
  button(name: keyof typeof BUTTONS) {
    const { file, rate, loud } = BUTTONS[name];
    if (this.ctx.state === 'running') this.start(this.takes.get(file)?.[0], rate, loud, 0);
  }
  private start(buffer: AudioBuffer | null | undefined, rate: number, loud: number, side: number) {
    if (!buffer) return;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain(),
      pan = this.ctx.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = loud;
    pan.pan.value = side;
    source.connect(gain).connect(pan).connect(this.out);
    this.playing++;
    source.onended = () => this.playing--;
    source.start();
  }
  /** Which way you listen, and the fires in reach. Once a frame. */
  draw() {
    this.right.setFromMatrixColumn(camera.matrixWorld, 0);
    const all = this.w.with('fire').reduce((n, e) => n + (e.fire.on ? loudness(9, flat(at(e), at(this.w.me))) : 0), 0);
    this.fire?.gain.setTargetAtTime(Math.min(1, all), this.ctx.currentTime, 0.15);
  }
}

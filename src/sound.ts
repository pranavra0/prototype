// Plays what the simulation says made a noise. Harder is louder and heavier is deeper. It reads and never changes.
import { camera, THREE } from './engine';
import { clamp } from './math';
import { airAt } from './sim/air';
import { crackle } from './sim/heat';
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
  nothing: { file: 'grab', rate: 0.6, loud: 0.12 }, // there was nothing to do
};
const TAKES: ActionId[] = ['pickup', 'grab', 'enter'],
  PUTS: ActionId[] = ['putdown', 'release', 'load', 'give'];

const FULL = 12, // metres a noise carries that is played as loud as it was recorded
  AGAIN = 0.09, // seconds before the same thing is heard again, unless it hits harder
  MOST = 28; // at once

const FILES = import.meta.glob<string>('./sounds/*.ogg', { eager: true, query: '?url', import: 'default' });

/** How loud something is from there. It fades just as it does for a guard, see hears() in senses.ts. */
const loudness = (r: number, d: number) => (d >= r ? 0 : (1 - d / r) * Math.min(1.6, (r / FULL) ** 0.8));

interface Loop {
  gain: GainNode;
  pan: StereoPannerNode;
}

export class Sounds {
  private ctx = new AudioContext();
  private out = this.ctx.createDynamicsCompressor(); // many at once must not crackle
  private takes = new Map<string, AudioBuffer[]>();
  private last = new Map<string, number>(); // which take was played last
  private lately = new Map<string, { t: number; r: number }>();
  private playing = 0;
  private right = new THREE.Vector3();
  private fire: Loop | null = null;
  private wind: Loop | null = null;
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
    this.fire = this.loop('fire');
    this.wind = this.loop('wind');
  }
  private loop(name: string): Loop {
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain(),
      pan = this.ctx.createStereoPanner();
    source.buffer = this.takes.get(name)![0];
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(pan).connect(this.out);
    source.start();
    return { gain, pan };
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
  /** What goes on all the time: every fire in reach, and the wind, or whatever else moves the air where you are. Once a frame. */
  draw() {
    this.right.setFromMatrixColumn(camera.matrixWorld, 0);
    if (!this.fire || !this.wind) return;
    const { w, ctx } = this,
      me = at(w.me);
    let all = 0,
      side = 0;
    for (const e of w.burning()) {
      const loud = loudness(crackle(e.stuff) * (w.sky.dark ? 1.35 : 1), flat(at(e), me));
      if (!loud) continue;
      all += loud;
      side += loud * this.side(at(e));
    }
    this.fire.gain.gain.setTargetAtTime(Math.min(1.2, all), ctx.currentTime, 0.15);
    this.fire.pan.pan.setTargetAtTime(all ? side / all : 0, ctx.currentTime, 0.15);
    const air = 0.04 + 0.5 * clamp(airAt(w, me).length() / 16, 0, 1);
    this.wind.gain.gain.setTargetAtTime(air, ctx.currentTime, 0.4);
  }
}

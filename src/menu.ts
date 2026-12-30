// The panel for trying things out: another scene, other weather, and anything there is, put wherever you point.
import { FLUIDS } from './sim/matter';
import { SCENES } from './sim/scenes';
import { GROUND, MACHINES, PEOPLE, THINGS } from './sim/spawn';
import type { Sky } from './sim/world';

const KINDS = { Things: THINGS, Machines: MACHINES, People: PEOPLE, Ground: GROUND };
const box = document.getElementById('menu')!,
  seedBox = document.getElementById('seed') as HTMLInputElement;

/** What of the sky can be switched, and how it is when it is. */
const SKY: Record<string, { is(s: Sky): boolean; set(s: Sky, on: boolean): void }> = {
  dark: { is: s => s.dark, set: (s, on) => void (s.dark = on) },
  rain: { is: s => s.rain, set: (s, on) => void (s.rain = on) },
  ice: { is: s => s.ice, set: (s, on) => void (s.ice = on) },
  gale: {
    is: s => Math.hypot(s.gale.x, s.gale.z) > 0.1,
    set: (s, on) => void (s.gale = on ? { x: 7, z: 7 } : { x: 0, z: 0 }),
  },
};

export class Menu {
  brush: string | null = null; // what a click puts there
  private marks: (() => void)[] = []; // each shows whether its button is on
  constructor(
    private sky: () => Sky,
    private now: () => { scene: string; seed: number },
    begin: (scene: string, seed: number) => void,
  ) {
    const row = (title: string) => {
      const d = document.createElement('div');
      d.innerHTML = `<b>${title}</b>`;
      return box.appendChild(d);
    };
    const scenes = row('Scenes'),
      out = row('Outside');
    for (const [key, { name, about }] of Object.entries(SCENES))
      this.button(
        scenes,
        name,
        () => this.now().scene === key,
        () => begin(key, this.now().seed),
      ).title = about;
    for (const [name, { is, set }] of Object.entries(SKY))
      this.button(
        out,
        name,
        () => is(this.sky()),
        () => set(this.sky(), !is(this.sky())),
      );
    for (const [title, all] of Object.entries(KINDS)) {
      const d = row(title);
      for (const name of Object.keys(all)) {
        const b = this.button(
            d,
            name,
            () => this.brush === name,
            () => void (this.brush = this.brush === name ? null : name),
          ),
          what = Object.entries(FLUIDS).find(([f]) => name.endsWith(f));
        if (what) b.style.borderBottomColor = what[1].color;
      }
    }
    seedBox.onchange = () => {
      begin(this.now().scene, Math.abs(Math.floor(Number(seedBox.value))) || 1);
      seedBox.blur();
    };
  }
  private button(to: HTMLElement, name: string, is: () => boolean, act: () => void) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => {
      act();
      b.blur(); // or the space bar would press it again
      this.refresh();
    };
    this.marks.push(() => b.classList.toggle('on', is()));
    return to.appendChild(b);
  }
  get open() {
    return !box.hidden;
  }
  show(on: boolean) {
    box.hidden = !on;
    this.refresh();
  }
  refresh() {
    seedBox.value = String(this.now().seed);
    for (const m of this.marks) m();
  }
}

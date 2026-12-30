// What each kind of thing is made of. A new one only needs a line here, one in make.ts and a model.
import type { Look, Material } from './parts';

interface Matter {
  sound: Material;
  dense?: number; // weight for its size, next to water. Without it is the living, who float or sink by their weight
  grip: number; // how it holds to what it lies on: 0 like ice
  along?: number; // and lengthwise, if that is different. See sliding.ts
  sharp?: boolean; // stays in what it hits. See sharp.ts
  burns?: number; // for so many seconds
}

export const MATTER: Record<Look, Matter> = {
  load: { sound: 'metal', dense: 3, grip: 0.45 },
  log: { sound: 'wood', dense: 0.5, grip: 0.8, along: 0.08, burns: 50 },
  drum: { sound: 'metal', dense: 0.07, grip: 0.35 },
  wheel: { sound: 'cloth', dense: 0.5, grip: 0.9 },
  rope: { sound: 'cloth', dense: 0.8, grip: 0.7, burns: 7 },
  brazier: { sound: 'metal', dense: 2, grip: 0.6, burns: Infinity },
  spear: { sound: 'wood', dense: 0.6, grip: 0.7, sharp: true, burns: 30 },
  person: { sound: 'cloth', grip: 0 },
};

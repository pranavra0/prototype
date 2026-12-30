// Who likes to live where. Everyone but the camps takes the spots at a ruin that suit them best.
import type { Land } from './land';
import type { Site } from './sites';
import type { Spot, Trait } from './spots';
import { WORLD } from './rules';

export type Who = 'camp' | 'raiders' | 'guards';

interface Kind {
  likes: Partial<Record<Trait, number>>; // and dislikes
  least: number; // how good a spot has to be
  many: [number, number]; // how many they are
}

export const KEEPERS: Record<Who, Kind> = {
  camp: { likes: {}, least: 0, many: [3, 6] }, // theirs are chosen in valley.ts
  raiders: { likes: { high: 1.3, narrow: 0.3, covered: 0.3 }, least: 0.4, many: [2, 4] },
  guards: { likes: { closed: 1.3, deep: 0.5, narrow: 0.2 }, least: 0.4, many: [2, 3] },
};

/** A spot somebody lives in. */
export interface Den {
  id: string;
  n: number; // which one of its site
  spot: Spot;
  who: Who;
}

export const suits = (who: Who, s: Spot) =>
  Object.entries(KEEPERS[who].likes).reduce((n, [t, k]) => n + s[t as Trait] * k, 0);

const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** The best spot for each of those who are to live there, with some room between them. */
export function settle(land: Land, site: Site, spots: Spot[]): Den[] {
  const dens: Den[] = [];
  site.folk.forEach((who, j) => {
    let best: Spot | null = null,
      most = KEEPERS[who].least;
    spots.forEach((spot, i) => {
      if (!spot.reach || spot.y < land.level(spot.x, spot.z) + 0.3) return; // they have to get home, and be dry there
      if (Math.hypot(spot.x, spot.z) < WORLD.quiet) return;
      if (dens.some(d => flat(d.spot, spot) < WORLD.between)) return;
      const how = suits(who, spot) + land.hash(site.i, i, site.salt + 500 + j) * 0.35;
      if (how > most) ((most = how), (best = spot));
    });
    if (!best) return;
    dens.push({ id: site.id + '/' + dens.length, n: dens.length, spot: best, who });
  });
  return dens;
}

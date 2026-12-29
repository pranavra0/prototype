// Who moves in where. Everyone who lives here likes certain spots and takes them, and now and then one drives out another.
// It is worked out from the seed and the day, so it goes on whether or not anybody ever comes to look.
import type { Land } from './land';
import type { Who } from './countries';
import type { Site } from './sites';
import type { Spot, Trait } from './spots';
import { WORLD } from './rules';

interface Kind {
  likes: Partial<Record<Trait, number>>; // and dislikes
  least: number; // how good a spot has to be
  might: number; // against the others
  many: [number, number]; // how many they are
}

export const KEEPERS: Record<Who, Kind> = {
  camp: { likes: { covered: 1, closed: 0.6, wet: 0.2, deep: -0.6, high: -0.2 }, least: 0.75, might: 1, many: [2, 4] },
  settlement: { likes: { covered: 1, wet: 1, deep: -0.6, high: -0.4 }, least: 0.7, might: 5, many: [6, 10] },
  raiders: { likes: { high: 1.3, narrow: 0.3, covered: 0.3 }, least: 0.4, might: 2, many: [2, 4] },
  guards: { likes: { closed: 1.3, deep: 0.5, narrow: 0.2 }, least: 0.7, might: 4, many: [2, 4] },
  beast: { likes: { deep: 1.4, high: -1 }, least: 0.55, might: 3, many: [1, 1] },
  little: { likes: { narrow: 0.7, closed: 0.7, covered: 0.3, high: -0.5 }, least: 0.6, might: 1, many: [3, 6] },
};

/** A spot somebody lives in, or would. */
export interface Den {
  id: string;
  n: number; // which one of its site
  spot: Spot;
  over: Spot; // the way past that it looks down on, or itself
  first: Who | null; // who had it at the beginning
}

export const suits = (who: Who, s: Spot) =>
  Object.entries(KEEPERS[who].likes).reduce((n, [t, k]) => n + s[t as Trait] * k, 0);

const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** The best spots for those who are about, with some room between them. A few are left empty, for later. */
export function settle(land: Land, site: Site, spots: Spot[]): Den[] {
  const { country: c } = site,
    h = (n: number) => land.hash(site.i, site.k, site.salt + 500 + n),
    room = site.big ? Math.min(WORLD.dens, 1 + Math.round((site.long / 260) * WORLD.dens)) : 1,
    all: { spot: Spot; who: Who; how: number }[] = [];
  // About one to a country, at one of the big ones in it
  const folk = site.big && c.full > 0.1 && h(3) < WORLD.settled ? [...c.folk, 'settlement' as const] : c.folk;
  folk.forEach((who, j) =>
    spots.forEach((spot, i) => {
      if (!spot.reach || spot.y < land.level(spot.x, spot.z) + 0.3) return; // they have to get home, and be dry there
      if (who === 'beast' && !spot.wide) return;
      const how = suits(who, spot) - KEEPERS[who].least;
      if (how > 0) all.push({ spot, who, how: how + h(1000 + i * 5 + j) * 0.35 + (who === 'settlement' ? 9 : 0) });
    }),
  );
  all.sort((a, b) => b.how - a.how);
  const dens: Den[] = [];
  for (const { spot, who } of all) {
    if (dens.length >= room) break;
    if (dens.some(d => flat(d.spot, spot) < WORLD.between) || Math.hypot(spot.x, spot.z) < WORLD.quiet) continue;
    if (who === 'settlement' && dens.length) continue;
    if (dens.filter(d => d.first === who).length > room / 2) continue; // or it is all the same ones
    const n = dens.length,
      past = spots.filter(s => s !== spot && s.narrow > 0 && s.y < spot.y - 3 && flat(s, spot) < 45);
    dens.push({
      id: site.id + '/' + n,
      n,
      spot,
      over: past.sort((a, b) => flat(a, spot) - flat(b, spot))[0] ?? spot,
      first: who === 'settlement' || h(n) < c.full * (site.big ? 1 : WORLD.small) ? who : null,
    });
  }
  return dens;
}

export interface Change {
  day: number;
  den: Den;
  from: Who | null;
  to: Who | null;
}

/** Who has which spot on a day, and how it came to that. cleared: which day somebody saw to it that one was empty. */
export function keepers(
  land: Land,
  site: Site,
  day: number,
  cleared: ReadonlyMap<string, number>,
): { now: (Who | null)[]; news: Change[] } {
  const { dens, country: c } = site,
    now = dens.map(d => d.first),
    news: Change[] = [],
    out = dens.map(d => cleared.get(d.id) ?? 0);
  if (dens.length === 0) return { now, news };
  const set = (d: number, n: number, to: Who | null) => {
    if (now[n] === to) return;
    news.push({ day: d, den: dens[n], from: now[n], to });
    now[n] = to;
  };
  for (let d = 1; d <= day; d++) {
    for (const den of dens) {
      const { n } = den,
        h = (s: number) => land.hash(site.i * 31 + n, site.k * 17 + d, site.salt + 700 + s);
      if (d > 1 && h(1) < WORLD.turns) {
        const had = now[n],
          might = had ? KEEPERS[had].might : 0,
          fits = (who: Who) => suits(who, den.spot) > KEEPERS[who].least,
          // somebody from next door who is stronger, or whoever comes by
          rival = dens.find(
            o => o.n !== n && now[o.n] && KEEPERS[now[o.n]!].might > might && now[o.n] !== had && fits(now[o.n]!),
          ),
          comer = c.folk[Math.floor(h(2) * c.folk.length)],
          who = rival ? now[rival.n] : h(3) < c.full && fits(comer) && KEEPERS[comer].might > might ? comer : null;
        if (who) {
          set(d, n, who);
          const empty = had && dens.find(o => !now[o.n] && suits(had, o.spot) > KEEPERS[had].least);
          if (empty) set(d, empty.n, had); // those who were there move on
        } else if (had && had !== 'settlement' && h(4) < 0.25) set(d, n, null); // gone, nobody knows why
      }
      if (out[n] === d) set(d, n, null);
    }
  }
  return { now, news };
}

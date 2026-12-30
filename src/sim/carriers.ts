// Who goes out from a camp for what, and who takes something to another one and comes back with some of theirs. Near you they walk
// there and carry it (journeys.ts). Far off it is worked out here when they get there.
import { rnd } from '../math';
import type { Goods, P2, Trek } from './parts';
import { file, replan, spotOf } from './life';
import type { Rec } from './records';
import { atHome } from './asks';
import { greedy, movesIn } from './him';
import { fact, hearth, learn, visit } from './news';
import { RULES, TOWNS } from './rules';
import { countOf, DAILY, fresh, lacks, type Lot, lots, someone, type Side, sideOf, spend } from './sides';
import { between } from './ways';
import { flat, type World } from './world';

export const LIGHT: Goods[] = ['wood', 'fuel', 'food', 'crate', 'rope']; // what one person can carry

/** Those with nothing on their hands. */
export const freeFolk = (w: World, t: Side) =>
  t.folk.filter(id => {
    const a = someone(w, id),
      e = w.entities.get(id),
      r = w.written.get(id);
    if (!a || a.trek || t.ask?.from === id || (t.ask?.kind === 'take' && t.ask.who === id)) return false;
    return e ? e.walker!.out <= 0 && !e.item?.in && !e.walker!.load.length : !!r && !r.tied && !r.load?.length;
  });

/** Who goes out for what, and who takes something to another camp. Somebody always stays, unless they are alone. */
export function sendOut(w: World, t: Side) {
  const l = lots(w, t.home),
    free = freeFolk(w, t);
  t.coming = t.coming.filter(([, until]) => until > w.t);
  const go = (trek: Omit<Trek, 'back' | 'since'>) => setOut(w, free.pop()!, { ...trek, back: false, since: w.t }),
    stays = t.ask && t.folk.includes(t.ask.from) ? 0 : 1, // whoever asks for something is there anyway
    room = () => free.length > 0 && (t.folk.length < 2 || free.length > stays);
  // What is wanted first, then what there is always more of
  const look = [...lacks(t, l).filter(k => DAILY.includes(k)), t.makes].filter(
    (k, i, all) => k && all.indexOf(k) === i,
  ) as Goods[];
  // To others, as long as there is plenty
  for (const kind of LIGHT) {
    let n = countOf(l, kind);
    if (n < TOWNS.much || !room()) continue;
    const others = [...w.sides.values()]
      .filter(
        o =>
          o !== t &&
          !greedy(w, o) &&
          o.folk.length &&
          flat(o.home, t.home) < TOWNS.apart &&
          !o.coming.some(c => c[0] === kind),
      )
      .sort((a, b) => flat(a.home, t.home) - flat(b.home, t.home));
    for (const o of others) {
      if (!lacks(o, lots(w, o.home)).includes(kind)) continue;
      const way = between(w, t, o);
      if (!way || way.length * TOWNS.stage > TOWNS.apart) continue;
      for (let i = 0; i < 2 && n >= TOWNS.much && room(); i++, n--) {
        go({ kind, to: { ...o.home }, via: way.map(p => ({ ...p })), town: o.id });
        w.emit('town', { what: 'sent', town: t.id, kind });
      }
      o.coming.push([kind, w.t + flat(o.home, t.home) / 1.2 + RULES.day * 0.4]);
      break;
    }
  }
  for (const kind of look) {
    const short = TOWNS.most - countOf(l, kind);
    for (let i = 0; i < Math.min(2, short) && room(); i++) {
      const a = rnd(0, 6.283),
        d = rnd(...TOWNS.out);
      for (let k = 0; k < 8; k++) {
        const to = { x: t.home.x + Math.sin(a + k * 0.8) * d, z: t.home.z + Math.cos(a + k * 0.8) * d };
        if (!w.land.firm(to)) continue;
        go({ kind, to, via: [], town: null });
        break;
      }
    }
  }
}

export function setOut(w: World, id: number, trek: Trek) {
  const e = w.entities.get(id),
    r = w.written.get(id);
  if (e?.agent) e.agent.trek = trek;
  else if (r?.agent)
    replan(w, r, () => {
      if (!trek.town || trek.toll || trek.moves || load(w, r, trek)) r.agent!.trek = trek;
    });
}

/** Far off: one of those that lie at home goes along. */
function load(w: World, r: Rec, trek: Trek) {
  const o = lots(w, r.agent!.home).find(o => o.kind === trek.kind);
  if (o) (r.load ??= []).push(spend(w, o));
  return !!o;
}

/** Far off, someone has got to where they were going. */
export function arrived(w: World, r: Rec) {
  const a = r.agent!,
    trek = a.trek!,
    put = (p: P2) => {
      for (const i of r.load ?? []) {
        i.at = [p.x + rnd(-2, 2), p.on === undefined ? 0 : p.on + 0.4, p.z + rnd(-2, 2)];
        i.t = w.t;
        file(w, i);
      }
      delete r.load;
    };
  if (trek.back) {
    if (r.load) w.emit('town', { what: 'brought', town: a.side, kind: trek.kind });
    const own = sideOf(w, a);
    put(own?.home ?? a.home);
    if (own) hearth(w, own, a);
    delete a.trek;
    return;
  }
  const own = sideOf(w, a);
  if (trek.moves && movesIn(w, r)) return void delete a.trek;
  if (trek.town) {
    const o = w.sides.get(trek.town);
    if (o && trek.toll) robbed(w, r, own!, o, trek.kind);
    else if (o && !trek.moves) {
      if (r.load) {
        given(w, own, o, r);
        visit(w, o, a);
      }
      if (r.load) w.emit('town', { what: 'brought', town: o.id, kind: trek.kind });
      put(o.home);
      const swap = theirs(w, own, o, trek.kind);
      if (swap) {
        r.load = [spend(w, swap)];
        trek.kind = swap.kind as Goods;
      }
    }
    const way = o && own && between(w, o, own);
    trek.via = way ? way.map(p => ({ ...p })) : [];
  } else if (own && (trek.kind === own.makes || rnd(0, 1) < (trek.kind === own.none ? TOWNS.scarce : TOWNS.luck))) {
    r.load = [fresh(w, trek.kind, spotOf(r))];
    w.emit('town', { what: 'found', town: own.id, kind: trek.kind });
  } else w.emit('town', { what: 'nothing', town: own?.id ?? '', kind: trek.kind });
  trek.back = true;
  trek.to = { ...(own?.home ?? a.home) };
}

/** Out of sight: they take it, and whoever is at home sees who does. */
function robbed(w: World, r: Rec, own: Side, o: Side, kind: Goods) {
  const loot = lots(w, o.home)
    .filter(l => l.kind === kind)
    .slice(0, 2);
  if (!loot.length) return;
  r.load = loot.map(l => spend(w, l));
  if (!o.folk.some(id => atHome(w, o, id))) return;
  const { home } = o;
  learn(
    w,
    o,
    fact(w, { what: 'took', by: own.id, to: o.id, doer: own.lord ?? r.id, about: loot[0].id, look: kind, p: home }),
  );
}

const given = (w: World, own: Side | undefined, o: Side, r: Rec) =>
  own && learn(w, o, fact(w, { what: 'gave', by: own.id, to: o.id, doer: r.id, about: r.load![0].id, p: o.home }));

/** What there is most of there, for the way back. Not what they brought, and nothing there is enough of at home. */
export function theirs(w: World, own: Side | undefined, o: Side, brought: Goods): Lot | null {
  const l = lots(w, o.home),
    mine = own ? lots(w, own.home) : [],
    kind = LIGHT.filter(k => k !== brought && countOf(l, k) >= 3 && countOf(mine, k) < TOWNS.most).sort(
      (a, b) => countOf(l, b) - countOf(l, a),
    )[0];
  return l.find(x => x.kind === kind) ?? null;
}

// Spots change hands where you can see it as well. Far off it is worked out from the day (keepers.ts). Near you the new ones
// have to walk there, and whoever has it now is still at home.
import { rnd } from '../math';
import { densIn, isTown, moveIn, named, onwards } from './residents';
import { comesFrom, found } from './towns';
import { at, type World } from './world';

/** Every couple of seconds: is anyone left, and does anyone come? */
export function turnover(w: World) {
  if (!w.land.wild) return;
  for (const key of w.live) {
    const [cx, cz] = key.split(',').map(Number);
    for (const l of densIn(w, cx, cz)) {
      const { den, who } = l,
        had = w.held.get(den.id),
        theirs = (id?: string) => id === named(l);
      if (had === undefined) continue;
      if (who === had) {
        if (!who || isTown(who) || w.with('agent').some(e => theirs(e.agent.want?.den) && !e.agent.boss)) continue;
        if ([...w.written.values()].some(r => theirs(r.agent?.want?.den))) continue; // only out
        w.cleared.set(den.id, w.days); // somebody has seen to that
        w.held.set(den.id, null);
        continue;
      }
      w.held.set(den.id, who);
      if (had && !who)
        // they have had enough of it, and go
        for (const e of w.with('agent'))
          if (e.agent.want?.den?.startsWith(den.id + '#') && !e.mind) e.agent.want = onwards(w, at(e), rnd(0, 1));
      const from = who && comesFrom(w, den.spot);
      if (!from) continue;
      const came = moveIn(w, cx, cz, l, from);
      if (isTown(who)) {
        for (const e of came) e.touched = true;
        found(
          w,
          l,
          came.map(e => e.id),
        );
      }
      w.emit('moving', { who, den: den.id });
    }
  }
}

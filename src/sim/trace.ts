// Why things happened, for looking at the lab. Nothing in the game reads this. One thing is only put down to another where the
// game itself knows it: who hit whom, whose fire it was, what someone is cross about. Not because one came after the other.
import type { Entity } from './parts';
import type { World } from './world';

export interface Note {
  t: number;
  who: Entity;
  other: Entity | null;
  kind: string;
  system: 'mind' | 'way' | 'harm' | 'fire' | 'feeling' | 'things';
  say: string;
  from: Note | null; // what it came of
}

const KEPT = 400; // of the latest

export class Trace {
  notes: Note[] = [];
  /** Chains long and mixed enough to be worth a look, by what kind of thing they are. Again and again counts, but is kept once. */
  odd = new Map<string, { chain: Note[]; times: number }>();
  private doing = new Map<number, Note>(); // by who
  private last = new Map<string, Note>(); // by who, kind and other

  constructor(private w: World) {
    w.listeners.push((name, d) => {
      if (name === 'blocked') this.add(d.who, 'blocked', 'way', 'sees it does not go on', this.doing.get(d.who.id));
      if (name === 'gaveUp') this.add(d.who, 'gaveUp', 'way', 'leaves it for now', this.of(d.who, 'blocked'));
      if (name === 'arrived') this.add(d.who, 'arrived', 'way', 'gets there', this.doing.get(d.who.id));
      if (name === 'hurt' && d.by && d.amount > 0.02)
        this.add(d.who, 'hurt', 'harm', `is hurt by ${d.by.name}`, this.aimed(d.by, d.who), d.by);
      if (name === 'died') this.add(d.who, 'died', 'harm', 'dies', this.of(d.who, 'hurt'));
      if (name === 'stolen' && d.from.walker)
        this.add(d.from, 'robbed', 'things', `loses the ${d.item.name} to ${d.by.name}`, this.doing.get(d.by.id), d.by);
      if (name === 'cross')
        this.add(d.who, 'cross', 'feeling', `is cross with ${d.with.name}: ${d.why}`, this.did(d.who, d.with), d.with);
      if (name === 'frightened')
        this.add(d.who, 'afraid', 'feeling', `is afraid of ${d.by.name}`, this.did(d.who, d.by), d.by);
      if (name === 'lit' && d.who.stuff?.by) {
        const { by } = d.who.stuff;
        this.add(by, 'lit', 'fire', `sets the ${d.who.name} alight`, this.doing.get(by.id), d.who);
      }
    });
  }

  /** Call now and then: sees who has turned to something else. */
  look() {
    for (const e of this.w.with('agent')) {
      const { task } = e.agent!,
        was = this.doing.get(e.id);
      if (!task || (was?.kind === task.key && !this.news(e, was))) continue;
      const about = typeof task.about === 'object' ? (task.about as Entity | null) : null,
        from = task.key === 'long' ? this.of(e, 'blocked') : about && this.did(e, about, true);
      this.doing.set(e.id, this.add(e, task.key, 'mind', task.say, from ?? null, about));
    }
  }

  /** Everything it came of, first things first. */
  chain(n: Note | null) {
    const out: Note[] = [];
    for (; n && out.length < 12; n = n.from) out.unshift(n);
    return out;
  }

  /** The latest there is to tell about someone. */
  why(who: Entity) {
    return this.chain(this.doing.get(who.id) ?? null);
  }

  private of = (who: Entity, kind: string, other: Entity | null = null) =>
    this.last.get(`${who.id} ${kind} ${other?.id ?? ''}`) ?? this.last.get(`${who.id} ${kind}`) ?? null;

  /** Going the same way still, but by another road since that one turned out shut. */
  private news(e: Entity, was: Note) {
    return was.kind === 'long' && (this.of(e, 'blocked')?.t ?? 0) > was.t;
  }

  /** What they were up to, if it was about this one. */
  private aimed(by: Entity, who: Entity) {
    const n = this.doing.get(by.id);
    return n?.other === who ? n : null;
  }

  /** The latest this one did to them, or, with felt, what they feel about it. */
  private did(who: Entity, by: Entity, felt = false) {
    let found: Note | null = null;
    for (const kind of felt ? ['cross', 'afraid', 'hurt', 'robbed'] : ['hurt', 'robbed']) {
      const n = this.last.get(`${who.id} ${kind} ${by.id}`);
      if (n && (!found || n.t > found.t)) found = n;
    }
    return found;
  }

  private add(
    who: Entity,
    kind: string,
    system: Note['system'],
    say: string,
    from: Note | null = null,
    other: Entity | null = null,
  ) {
    const n: Note = { t: this.w.t, who, other, kind, system, say, from };
    this.notes.push(n);
    if (this.notes.length > KEPT) this.notes.shift();
    this.last.set(`${who.id} ${kind}`, n);
    if (other) this.last.set(`${who.id} ${kind} ${other.id}`, n);
    const chain = this.chain(n);
    // it has to end in somebody doing something else because of it
    if (system === 'mind' && chain.length > 2 && new Set(chain.map(c => c.system)).size > 1) {
      const key = chain.map(c => c.kind.replace(/\d+$/, '')).join(' > '),
        had = this.odd.get(key);
      if (had) had.times++;
      else this.odd.set(key, { chain, times: 1 });
    }
    return n;
  }
}

export const tell = (chain: Note[]) => chain.map(n => `${n.t.toFixed(0)}s ${n.who.name} ${n.say}`).join(' → ');

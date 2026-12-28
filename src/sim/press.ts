// One press of E: a tap reaches for what is in front of you, holding it uses what is in your hands.
import { RULES } from './rules';

export class Press {
  private since: number | null = null; // when it went down. Null once it has done its one thing
  private meant: string | null = null; // what there was to hold for. A tap then has to wait for the key to come up
  begin(t: number) {
    this.since = t;
    this.meant = null;
  }
  /** Nothing more comes of it until the key goes down again. */
  spend() {
    this.since = null;
  }
  /** How much of the way it has been held, if there is something to hold for. */
  share(t: number) {
    return this.since === null || !this.meant ? 0 : Math.min(1, (t - this.since) / RULES.hold);
  }
  /** What to start this step, if anything. down: the key still is. tap: whether there is something to tap for. hold: what there is to hold for. */
  ask(t: number, down: boolean, tap: boolean, hold: string | null): 'tap' | 'hold' | null {
    if (this.since === null) return null;
    this.meant ??= hold;
    const long = t - this.since > RULES.hold - 1e-6;
    if (down && !long && (this.meant || !tap)) return null;
    this.spend();
    if (down && long) return hold && hold === this.meant ? 'hold' : null; // never something else that came up meanwhile
    return tap ? 'tap' : null;
  }
}

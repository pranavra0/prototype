// Keeps worlds in the browser, one for each seed.
import { type Kept, type Save, VERSION } from './sim/save';

const mine = Math.random(); // this window

const open = () =>
  new Promise<IDBDatabase>((done, fail) => {
    const r = indexedDB.open('worlds', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('rows');
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
  });

const range = (seed: number, kind: string) => IDBKeyRange.bound([seed, kind], [seed, kind, []]); // a list comes after any number or text

const ended = (t: IDBTransaction) =>
  new Promise<void>((done, fail) => {
    t.oncomplete = () => done();
    t.onabort = t.onerror = () => fail(t.error);
  });

export class Storage {
  private constructor(
    private db: IDBDatabase,
    private seed: number,
  ) {}
  static async open(seed: number) {
    return new Storage(await open(), seed);
  }
  /** What was kept of this world, if anything. From here on it belongs to this window. */
  async load(): Promise<Kept | null> {
    const t = this.db.transaction('rows', 'readwrite'),
      s = t.objectStore('rows'),
      head = s.get([this.seed, 'head']),
      recs = s.getAll(range(this.seed, 'rec')),
      water = s.getAll(range(this.seed, 'water'));
    s.put(mine, [this.seed, 'window']);
    await ended(t);
    if (head.result?.version === VERSION) return { head: head.result, recs: recs.result, water: water.result };
    if (head.result) await this.clear(); // made by an older version of the game
    return null;
  }
  /** All of it or none of it. False if another window has this world now. */
  async save({ head, rows, water }: Save) {
    const t = this.db.transaction('rows', 'readwrite'),
      s = t.objectStore('rows');
    let ours = true;
    const who = s.get([this.seed, 'window']);
    who.onsuccess = () => {
      ours = who.result === mine;
      if (!ours) return;
      s.put(head, [this.seed, 'head']);
      for (const [id, r] of rows)
        if (r) s.put(r, [this.seed, 'rec', id]);
        else s.delete([this.seed, 'rec', id]);
      for (const [key, l] of water)
        if (l) s.put([key, l], [this.seed, 'water', key]);
        else s.delete([this.seed, 'water', key]);
    };
    await ended(t);
    return ours;
  }
  async clear() {
    const t = this.db.transaction('rows', 'readwrite');
    for (const kind of ['head', 'rec', 'water']) t.objectStore('rows').delete(range(this.seed, kind));
    await ended(t);
  }
}

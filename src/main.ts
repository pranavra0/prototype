// The player, the camera and the words. The rules are in sim/, the drawing is in view.ts.
import { axis, camera, captured, held, hud, pressed, RAPIER, scene, start as launch, takeLook, THREE } from './engine';
import { hints, learned, used } from './hints';
import {
  clean,
  corners,
  cube,
  dot,
  frame,
  gauge,
  icon,
  pip,
  project,
  rows,
  sky,
  spot,
  towards,
  WEAK,
  word,
} from './hud';
import type { Row } from './hud';
import { clamp, damp } from './math';
import { ACTIONS, available, blocked, interrupt, reachOf, start, type Offer } from './sim/actions';
import { crew } from './sim/bonds';
import { lacking, party, there, tied } from './sim/jobs';
import { inHands, leave, wriggle } from './sim/hands';
import { aimAt, call, job, lookedAt, point, send } from './sim/orders';
import { shove } from './sim/harm';
import { Press } from './sim/press';
import { RULES } from './sim/rules';
import { type Kept, save } from './sim/save';
import { again, outside, riverside, room } from './sim/scenes';
import { Storage } from './storage';
import { update } from './sim/update';
import type { ActionId, Aim, Entity } from './sim/parts';
import { at, flat, speed, type World, heldUp, driver, seat } from './sim/world';
import { errand } from './sim/showing';
import { thoughts } from './labels';
import { Sounds } from './sound';
import { View } from './view';

let w: World,
  view: View,
  sounds: Sounds,
  first: Offer | null = null, // for a tap of E
  second: Offer | null = null, // and for holding it
  refused = -9, // when E last had nothing to do
  showing = false,
  aim: Aim | null = null,
  next: Entity[] = [], // who would be sent there
  calling = -1,
  asking = false, // R is held, to see what everyone is after
  sent: { t: number; aim: Aim } | null = null, // the last tap of G, for as long as it is down
  told: { t: number; aim: Aim; who: Entity[] } | null = null, // the last order, to show that it was heard
  message = { text: '', until: 0 };
const press = new Press();
const cam = { yaw: Math.PI, pitch: 0.3, dist: 6, arm: 6, at: new THREE.Vector3(), fresh: true };
const say = (text: string, secs = 4) => {
  message = { text, until: (w?.t ?? 0) + secs };
};

/** The player only sets an intention and asks for actions, exactly as everybody else does. */
function control() {
  const me = w.me,
    s = me.walker!,
    i = s.want,
    a = axis(),
    look = { x: -Math.sin(cam.yaw), z: -Math.cos(cam.yaw) };
  first = second = null;
  aim = null;
  next = [];
  asking = false;
  const struck = pressed('KeyE');
  if (struck) press.begin(w.t);
  if (w.blackout > 0 || heldUp(me) || seat(me) || s.acting) press.spend();
  if (w.blackout > 0) return;
  if (heldUp(me)) {
    // on somebody's head
    if (pressed('Space')) wriggle(w, me);
    return;
  }
  company(me);
  const ride = seat(me);
  if (ride) {
    if (driver(ride) === me) Object.assign(ride.van!.input, { go: -a.y, turn: -a.x, up: held('Space') });
    i.x = i.z = 0;
    i.careful = false;
    if (struck) {
      leave(w, me);
      sounds.button('put');
    }
    return;
  }
  i.x = a.x * Math.cos(cam.yaw) + a.y * Math.sin(cam.yaw);
  i.z = -a.x * Math.sin(cam.yaw) + a.y * Math.cos(cam.yaw);
  i.face = null;
  i.careful = held('Mouse2', 'KeyC');
  i.hurry = !i.careful && held('ShiftLeft', 'ShiftRight') ? 1 : 0;
  i.jump = s.state === 'up' && s.air < 0.1 && pressed('Space');
  if (s.acting) {
    const t = s.acting;
    i.face = t.point ?? (t.target === inHands(me) ? null : at(t.target));
    if (ACTIONS[t.id].hold && t.t > 0.15 && !held('KeyE')) interrupt(w, me);
    return;
  }
  if (pressed('Mouse')) shove(w, me, look);
  first = available(w, me, look, 'tap')[0] ?? null;
  second = available(w, me, look, 'hold')[0] ?? null;
  if (struck && !first && !second) {
    refused = w.t;
    sounds.button('nothing');
  }
  if (w.t > s.gazeUntil) s.gaze = first ? at(first.target).clone() : null;
  const how = press.ask(w.t, held('KeyE'), !!first, second && `${second.id} ${second.target.id}`),
    chosen = how === 'tap' ? first : how === 'hold' ? second : null;
  if (chosen) start(w, me, chosen.id, chosen.target);
  const mine = inHands(me);
  if (mine && pressed('KeyQ')) start(w, me, mine === s.towing ? 'release' : 'putdown', mine);
}

/** A tap of R calls the one you look straight at, or everybody. G sends as many as it needs where you look, held sends everyone. */
function company(me: Entity) {
  const dir = camera.getWorldDirection(new THREE.Vector3());
  if (pressed('KeyR')) calling = w.t;
  if (calling >= 0 && !held('KeyR')) {
    if (w.t - calling < RULES.hold) for (const e of call(w, me, lookedAt(w, me, camera.position, dir))) view.nod(e);
    calling = -1;
  }
  asking = calling >= 0 && w.t - calling >= RULES.hold;
  const ride = seat(me),
    by = driver(ride);
  if (ride ? by?.agent?.boss !== me : !crew(w, me).length) return; // from the next seat you say where to
  aim = aimAt(w, me, camera.position, dir);
  next = !aim ? [] : ride ? [by!] : party(w, me, aim);
  if (pressed('KeyG') && aim) {
    if (ride) {
      send(w, me, by!, aim);
      told = { t: w.t, aim, who: [by!] };
      sounds.button('send');
    } else {
      sent = { t: w.t, aim };
      told = { t: w.t, aim, who: point(w, me, aim) };
      if (told.who.length) used('send');
      sounds.button(told.who.length ? 'send' : 'nothing');
    }
  }
  if (!held('KeyG')) sent = null;
  if (!ride && sent && w.t - sent.t > RULES.hold) {
    told = { t: w.t, aim: sent.aim, who: [...(told?.who ?? []), ...point(w, me, sent.aim, true)] };
    if (told.who.length) sounds.button('everyone');
    sent = null;
  }
}

const ball = new RAPIER.Ball(0.2),
  noTurn = { x: 0, y: 0, z: 0, w: 1 };
function moveCamera(dt: number) {
  const { dx, dy } = takeLook(),
    inside = seat(w.me);
  cam.yaw -= dx * 0.0024;
  cam.pitch = clamp(cam.pitch + dy * 0.0022, -0.5, 1.4);
  if (pressed('WheelUp')) cam.dist = Math.max(3, cam.dist * 0.88);
  if (pressed('WheelDown')) cam.dist = Math.min(18, cam.dist * 1.13);
  if (inside && speed(inside) > 3 && Math.abs(dx) < 1) {
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(inside.body!.q),
      y = Math.atan2(-f.x, -f.z);
    cam.yaw += Math.atan2(Math.sin(y - cam.yaw), Math.cos(y - cam.yaw)) * Math.min(1, dt * 1.2);
  }
  const p = view.at(w.me),
    eye = new THREE.Vector3(p.x, p.y + (inside ? 1.6 : 1), p.z),
    want = cam.dist * (inside ? 1.7 : 1);
  if (cam.fresh || cam.at.distanceTo(eye) > 15) {
    cam.at.copy(eye);
    cam.arm = want;
    cam.fresh = false;
  }
  cam.at.x = damp(cam.at.x, eye.x, 18, dt);
  cam.at.z = damp(cam.at.z, eye.z, 18, dt);
  cam.at.y = damp(cam.at.y, eye.y, 9, dt);
  const back = new THREE.Vector3(
    Math.sin(cam.yaw) * Math.cos(cam.pitch),
    Math.sin(cam.pitch),
    Math.cos(cam.yaw) * Math.cos(cam.pitch),
  );
  const hits = w.phys.castShape(w.inner(cam.at), noTurn, back, ball, 0, want, true, RAPIER.QueryFilterFlags.ONLY_FIXED),
    room = Math.max(0.8, hits ? hits.time_of_impact : want);
  cam.arm = room < cam.arm ? damp(cam.arm, room, 40, dt) : damp(cam.arm, room, 6, dt);
  camera.position.copy(cam.at).addScaledVector(back, cam.arm);
  const { x, z } = camera.position;
  camera.position.y = Math.max(camera.position.y, w.land.y(x, z) + 0.3, w.land.level(x, z) + 0.25);
  camera.lookAt(cam.at.clone().add(scene.position)); // see centre() in engine.ts
}
/** What an aim takes up on screen. */
const outline = ({ target: t, tree, point: p }: Aim) =>
  t ? framed(t) : tree ? frame({ x: p.x, y: w.land.y(p.x, p.z) + 1.2, z: p.z }, { x: 0.35, y: 1.2, z: 0.35 }) : null;
const framed = (e: Entity) =>
  e.body ? frame(view.at(e), e.body.half, e.body.q) : frame(at(e), { x: 0.4, y: 0.02, z: 0.4 });

/** Why nobody would go, if it is the same for all of them. */
const WHY = { busy: 'all busy', far: 'too far', out: 'all down', held: 'all held', riding: 'all riding' };
/** A refusal shakes its head when you try all the same. */
const shake = (since: number) => (w.t - since < 0.3 ? Math.sin((w.t - since) * 60) * 5 : 0);

/** The keys that would do something now, over what they would do it to. */
function prompts(me: Entity) {
  const s = me.walker!,
    ride = seat(me),
    mine = inHands(me),
    over = new Map<Entity, Row[]>(),
    add = (e: Entity, row: Row) => void over.set(e, [...(over.get(e) ?? []), row]);

  // Someone called by name, until they are given something to do
  const named = crew(w, me).find(e => e.id === s.named),
    box = named && framed(named);
  if (box) corners(box);

  // There: who goes, and what they would do
  const fresh = !!told && told.who.length > 0 && w.t - told.t < 0.9,
    where = sent?.aim ?? (fresh ? told!.aim : aim);
  const idle = !ride && !sent && !fresh && !next.length && aim && crew(w, me).length ? aim : null;
  if (idle) {
    // nobody would go: they are at it already, or cannot
    const gone = there(w, me, idle),
      bare = !idle.target && !idle.tree,
      tried = told && w.t - told.t < 0.9;
    if (!bare || tried) {
      const all = crew(w, me).filter(e => e !== idle.target),
        why = new Set(all.map(e => tied(me, e))),
        row: Row = gone.length
          ? { key: 'G', who: gone, word: 'on it' }
          : { key: 'G', who: all, word: why.size === 1 ? WHY[[...why][0] ?? 'busy'] : 'nobody free', no: true };
      if (!gone.length && why.has('busy')) row.also = { key: 'R', word: 'call back', down: held('KeyR') };
      const b = outline(idle),
        p = b ? { x: b.x + b.w / 2, y: b.y - 6 } : project({ ...idle.point, y: w.land.y(idle.point.x, idle.point.z) });
      if (b) corners(b);
      if (idle.target) add(idle.target, row);
      else if (p && all.length) rows({ x: p.x + (tried && row.no ? shake(told!.t) : 0), y: p.y }, [row]);
    }
  }
  if (where && (sent || fresh || next.length)) {
    const lit = !!sent || fresh,
      who = lit ? told!.who : next,
      bare = !where.target && !where.tree,
      b = outline(where),
      all = !ride && crew(w, me).length > 1;
    if (bare) spot(where.point, (x, z) => w.land.y(x, z), lit);
    else if (b) corners(b, lit);
    if (who.length && (!bare || lit || named || !learned('send'))) {
      const row: Row = {
        key: 'G',
        who,
        word: lit ? '' : job(next[0], where),
        down: held('KeyG'),
        ring: sent && !ride ? (w.t - sent.t) / RULES.hold : lit && who.length > 1 && held('KeyG') ? 1 : all ? 0 : null,
        empty: lit || ride ? 0 : lacking(w, me, where, next),
      };
      if (where.target) add(where.target, row);
      else {
        const { x, z } = where.point,
          p = project({ x, y: w.land.y(x, z), z });
        if (p) rows({ x: p.x, y: (b?.y ?? p.y) - 10 }, [row]);
      }
    }
  }

  // Whoever a call would be for alone
  const one = lookedAt(w, me, camera.position, camera.getWorldDirection(new THREE.Vector3()));
  if (one && !asking && one !== named) add(one, { key: 'R', word: 'call', down: held('KeyR') });

  // Your hands
  const doing = s.acting && ACTIONS[s.acting.id].hold ? s.acting : null;
  if (doing) {
    const l = mine?.liquid,
      full = l ? l.amount / l.capacity : 0;
    add(mine ?? doing.target, {
      key: 'E',
      word: ACTIONS[doing.id].label,
      down: true,
      ring: doing.id === 'transfer' ? 1 - full : full, // how far along it is
    });
  }
  const down = held('KeyE');
  if (first) add(first.target, { key: 'E', word: first.label, down: down && !second });
  if (second) add(second.target, { key: 'E', word: second.label, down, ring: press.share(w.t) });

  if (!ride && !s.acting && s.state === 'up' && !heldUp(me)) nearby(me, add);

  const shownOver = new Set<Entity>();
  for (const [e, list] of over) {
    if (e === mine) {
      // under your feet, so as not to be in the way of what you look at
      const b = framed(me);
      if (b) rows({ x: b.x + b.w / 2, y: b.y + b.h + 8 + list.length * 32 }, list);
      continue;
    }
    const b = framed(e);
    if (!b) continue;
    shownOver.add(e);
    if (e === first?.target || e === second?.target || e === doing?.target) corners(b);
    const tried = list.reduce((t, r) => (r.no ? Math.max(t, r.key === 'G' ? (told?.t ?? -9) : refused) : t), -9);
    rows({ x: b.x + b.w / 2 + shake(tried), y: b.y - 6 }, list);
  }
  if (!ride && !s.acting) usable(me, shownOver);
}

const CLOSE = 5, // metres from which things show that they can be used
  REASONS: Record<string, string> = {
    'hands are full': 'hands full',
    'too heavy': 'too heavy',
    'too big': 'too big',
    'too high': 'too high',
  };
const TAPS = (Object.keys(ACTIONS) as ActionId[]).filter(id => ACTIONS[id].key === 'tap'),
  USES = (Object.keys(ACTIONS) as ActionId[]).filter(id => ACTIONS[id].key === 'tap' || ACTIONS[id].key === 'hold');
/** Things, and people only when they are down: those on their feet would all be marked, all the time. */
const thingsNear = (me: Entity, r: number) =>
  w.near(at(me), r).filter(e => e !== me && !e.item?.in && (!e.walker || e.walker.state === 'down'));

/** What else you could do right here, or why not. */
function nearby(me: Entity, add: (e: Entity, row: Row) => void) {
  const s = me.walker!,
    mine = inHands(me),
    p = at(me),
    look = { x: -Math.sin(cam.yaw), z: -Math.cos(cam.yaw) },
    ahead = (e: Entity) => ((at(e).x - p.x) * look.x + (at(e).z - p.z) * look.z) / (flat(at(e), p) || 1);
  if (mine) {
    const q: Row = {
      key: 'Q',
      word: learned('put') ? '' : mine === s.towing ? 'let go' : 'put down',
      down: held('KeyQ'),
    };
    if (s.load.length) q.also = { key: 'left', word: learned('throw') ? '' : 'throw', down: held('Mouse') };
    add(mine, q);
  } else {
    const hit = w
      .near(p, me.body!.half.x + 2)
      .filter(e => e !== me && e.walker && !seat(e) && !e.item?.in && ahead(e) > 0.5)
      .filter(e => flat(at(e), p) < me.body!.half.x + 0.95 + e.body!.half.x)
      .sort((a, b) => flat(at(a), p) - flat(at(b), p))[0];
    if (hit && !(hit.agent?.boss === me && learned('shove')))
      add(hit, { key: 'left', word: 'shove', down: held('Mouse') });
  }
  if (first) return;
  const no = thingsNear(me, 4)
    .filter(e => e !== mine && e !== second?.target && ahead(e) > 0.3)
    .sort((a, b) => flat(at(a), p) - flat(at(b), p))
    .flatMap(e => {
      const id = TAPS.find(id => REASONS[blocked(w, me, id, e) ?? ''] && reachOf(w, me, id, e) <= ACTIONS[id].range);
      return id ? [{ e, why: REASONS[blocked(w, me, id, e)!] }] : [];
    })[0];
  if (no) add(no.e, { key: 'E', word: no.why, no: true });
}

/** A mark on whatever would be of use if you went up to it. */
function usable(me: Entity, shown: Set<Entity>) {
  const p = at(me);
  let left = 6; // more would only be noise
  for (const e of thingsNear(me, CLOSE + 2).sort((a, b) => flat(at(a), p) - flat(at(b), p))) {
    if (!left) return;
    if (shown.has(e) || e === inHands(me)) continue;
    let d = 99;
    for (const id of USES) {
      const why = blocked(w, me, id, e);
      if (!why || why === 'too far') d = Math.min(d, reachOf(w, me, id, e));
    }
    if (d > CLOSE) continue;
    const { x, y, z } = view.at(e),
      half = e.body!.half;
    // of something long, the end nearest to you
    const near = new THREE.Vector3(p.x, y, p.z)
      .sub(new THREE.Vector3(x, y, z))
      .applyQuaternion(e.body!.q.clone().invert());
    near.clamp(half.clone().multiplyScalar(-0.8), half.clone().multiplyScalar(0.8)).applyQuaternion(e.body!.q);
    const s = project({ x: x + near.x, y: y + near.y + 0.1, z: z + near.z });
    if (!s) continue;
    pip(s, 1 - d / CLOSE);
    left--;
  }
}

const was = new Map<number, number>(); // how strong each was shown to be, to see it go
let shown = 0;
/** You and whoever is with you, in the corner. As full as they are strong, and what they are at below them. */
function people(me: Entity) {
  const y = innerHeight - 56,
    dt = Math.min(0.1, Math.max(0, w.t - shown)),
    face = (e: Entity, x: number, y: number, size: number) => {
      const k = e.walker!.strength / e.walker!.whole,
        old = Math.max(k, (was.get(e.id) ?? k) - dt * 0.25);
      was.set(e.id, old);
      cube(e, x, y, size, old);
    };
  shown = w.t;
  face(me, 23, y, 36);
  let x = 76;
  const van = seat(me)?.van;
  if (van) {
    if (van.fuel > 0 || w.t % 0.8 < 0.5) gauge(x, y, 36, van.fuel, '#d9534a');
    if (van.fuel <= 0 && w.t % 0.8 < 0.5) corners({ x: x - 6, y: y - 6, w: 19, h: 48 }, true);
    icon({ look: 'fuel' } as Entity, x + 3.5, y - 8);
    x += 22;
    if (!van.wheels) {
      gauge(x, y, 36, van.charge, '#ffab3d');
      x += 22;
    }
    x += 8;
  }
  const all = crew(w, me),
    busy = (e: Entity) => !!e.agent!.order && e.agent!.order.job?.why !== 'habit',
    matters = (e: Entity) => busy(e) || !!tied(me, e) || e.id === me.walker!.named || weak(e),
    weak = (e: Entity) => e.walker!.strength < e.walker!.whole * WEAK,
    many = all.length > 10,
    seen = many ? all.filter(matters).slice(0, 10) : all,
    rest = all.length - seen.length;
  for (const e of seen) {
    const size = Math.round(clamp(12 + e.body!.half.x * 24, 16, 28)),
      why = tied(me, e), // cannot be sent: faded, and below them why
      at_it = busy(e) && (!why || why === 'busy'),
      top = y + 36 - size - (at_it || why ? 14 : 0);
    hud.globalAlpha = why ? 0.45 : 1;
    face(e, x, top, size);
    hud.globalAlpha = 1;
    if (why && why !== 'busy') word(why, x + size / 2, y + 40, 'center', 11);
    if (at_it) icon(errand(e) ?? (e.agent.order!.tree ? 'tree' : e.agent.order!.target), x + size / 2, y + 36);
    if (e.id === me.walker!.named) corners({ x: x - 7, y: top - 7, w: size + 14, h: size + 14 });
    x += Math.max(size, 22) + 10;
  }
  if (rest) {
    const some = all.filter(e => !seen.includes(e)).slice(0, 3);
    some.forEach((e, i) => cube(e, x + i * 9, y + 16 - i * 3, 18));
    word(String(rest), x + some.length * 9 + 18, y + 31);
  }
  for (const id of was.keys()) if (!w.entities.has(id)) was.delete(id);
}

/** While you ask what everyone is after: the time of day, and where you left your vehicle. */
function around(me: Entity) {
  const c = w.clock,
    night = c > RULES.night && c < RULES.dawn;
  if (!w.still) {
    const k = night
      ? (c - RULES.night) / (RULES.dawn - RULES.night)
      : ((c + 1 - RULES.dawn) % 1) / (1 - RULES.dawn + RULES.night);
    sky(innerWidth - 66, 66, k, night);
    word(`day ${w.days}`, innerWidth - 66, 88, 'center', 13);
  }
  const { van } = w,
    d = van && !van.dead ? flat(at(van), at(me)) : 0;
  if (d > 12) towards({ ...at(van!), y: at(van!).y + 1.5 }, van!, `${Math.round(d)} m`);
}
const ask = new URLSearchParams(location.search),
  seed = Number(ask.get('seed')) || 1,
  indoors = ask.get('scene') === 'room',
  playing = ask.get('scene') === 'river'; // neither is kept
const link = document.getElementById('scene') as HTMLAnchorElement;
link.href = indoors ? './' : './?scene=room';
link.textContent = indoors ? 'Go outside' : 'Go to the room';
const river = document.getElementById('river') as HTMLAnchorElement;
river.href = playing ? './' : './?scene=river';
river.textContent = playing ? 'Back to your world' : 'Play by a river';
// The country is kept in the browser: every half a minute, and when you look away.
let storage: Storage | null = null,
  savedAt = 0;
async function keep() {
  if (!storage) return;
  savedAt = w.t;
  const s = save(w);
  try {
    if (await storage.save(s)) return;
    storage = null;
    say('This world is open in another window, so it is no longer saved here', 20);
  } catch {
    for (const [id] of s.rows) w.dirty.add(id); // next time, then
    for (const [key] of s.water) w.dirtyWater.add(key);
    say('Could not save');
  }
}
document.addEventListener('visibilitychange', () => document.hidden && void keep());
addEventListener('pagehide', () => void keep());
const restart = document.getElementById('again') as HTMLAnchorElement;
restart.hidden = indoors || playing;
restart.onclick = async e => {
  e.preventDefault();
  if (!confirm('Start this world over? Everything you did in it is lost.')) return;
  storage = null;
  await (await Storage.open(seed)).clear();
  location.reload();
};
launch({
  async init(phys) {
    let kept: Kept | null = null;
    if (!indoors && !playing)
      try {
        storage = await Storage.open(seed);
        kept = await storage.load();
      } catch {
        storage = null;
        say('This browser does not keep worlds, so nothing is saved', 10);
      }
    w = indoors
      ? room(phys, RAPIER, seed)
      : playing
        ? riverside(phys, RAPIER, seed)
        : kept
          ? again(phys, RAPIER, kept)
          : outside(phys, RAPIER, seed);
    savedAt = w.t;
    view = new View(w);
    sounds = new Sounds(w);
    if (import.meta.env.DEV)
      (((window as any).world = w), ((window as any).sounds = sounds), ((window as any).cam = cam));
    w.listeners.push((name, d) => {
      if (name === 'say') say(d.text);
      if (name === 'passedOut') say('You passed out', 5);
      if (name === 'woke') say('That was not a crate');
      if (name === 'lost' && seat(w.me)) say('Cargo fell off', 2);
    });
  },
  update(dt) {
    if (import.meta.env.DEV && pressed('KeyT')) showing = !showing;
    update(w, dt, control);
    if (w.t - savedAt > 30) void keep();
  },
  draw(dt) {
    view.asking = asking;
    view.draw(dt);
    moveCamera(dt);
    sounds.draw();
  },
  hud() {
    const me = w.me,
      W = innerWidth,
      H = innerHeight;
    clean();
    if (showing) thoughts(w);
    document.getElementById('start')!.hidden = captured();
    if (captured() && w.blackout <= 0) {
      if (!seat(me)) dot();
      prompts(me);
      hints(w);
      if (asking) around(me);
    }
    people(me);
    const goal = w.with('zone').find(z => z.zone.wanted);
    if (goal) {
      const sample = w.with('goods')[0];
      if (sample) icon(sample, W / 2 - 34, 36);
      word(`${goal.zone.have} / ${goal.zone.total}`, W / 2 - 16, 36, 'left', 16);
    }
    if (message.until > w.t) word(message.text, W / 2, 64, 'center', 15);
    if (w.blackout > 0) {
      hud.fillStyle = `rgba(0,0,0,${clamp((2.5 - w.blackout) * 1.2, 0, 1)})`;
      hud.fillRect(0, 0, W, H);
    }
  },
});

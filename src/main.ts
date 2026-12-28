// The player, the camera and the words. The rules are in sim/, the drawing is in view.ts.
import { axis, camera, captured, held, hud, pressed, RAPIER, scene, start as launch, takeLook, THREE } from './engine';
import { clamp, damp } from './math';
import { ACTIONS, available, interrupt, start, type Offer } from './sim/actions';
import { crew } from './sim/bonds';
import { party } from './sim/jobs';
import { inHands, leave, wriggle } from './sim/hands';
import { aimAt, call, job, lookedAt, point, send } from './sim/orders';
import { shove } from './sim/harm';
import { Press } from './sim/press';
import { RULES } from './sim/rules';
import { type Kept, save } from './sim/save';
import { again, outside, riverside, room } from './sim/scenes';
import { Storage } from './storage';
import { update } from './sim/update';
import type { Aim, Entity } from './sim/parts';
import { at, flat, speed, type World, heldUp, driver, seat } from './sim/world';
import { label, thoughts } from './labels';
import { View } from './view';

let w: World,
  view: View,
  first: Offer | null = null, // for a tap of E
  second: Offer | null = null, // and for holding it
  showing = false,
  aim: Aim | null = null,
  next: Entity[] = [], // who would be sent there
  calling = -1,
  sent: { t: number; aim: Aim } | null = null, // the last tap of G, for as long as it is down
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
    if (struck) leave(w, me);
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
    if (w.t - calling < 0.3) call(w, me, lookedAt(w, me, camera.position, dir));
    calling = -1;
  }
  const ride = seat(me),
    by = driver(ride);
  if (ride ? by?.agent?.boss !== me : !crew(w, me).length) return; // from the next seat you say where to
  aim = aimAt(w, me, camera.position, dir);
  next = !aim ? [] : ride ? [by!] : party(w, me, aim);
  if (pressed('KeyG') && aim) {
    if (ride) send(w, me, by!, aim);
    else {
      sent = { t: w.t, aim };
      point(w, me, aim);
    }
  }
  if (!held('KeyG')) sent = null;
  if (!ride && sent && w.t - sent.t > RULES.hold) {
    point(w, me, sent.aim, true);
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
    if (import.meta.env.DEV) (((window as any).world = w), ((window as any).cam = cam));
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
    view.draw(dt);
    moveCamera(dt);
  },
  hud() {
    const me = w.me,
      s = me.walker!,
      c = w.clock,
      H = innerHeight,
      W = innerWidth,
      van = seat(me)?.van,
      lines: string[] = [];
    if (showing) thoughts(w);
    link.parentElement!.style.display = captured() ? 'none' : '';
    if (first) lines.push('E  ' + first.label);
    if (second) lines.push('hold E  ' + second.label);
    if (lines.length) {
      const t = (first ?? second)!.target,
        own = t === inHands(me),
        p = own ? view.at(me) : view.at(t);
      label({ x: p.x, y: p.y + (own ? 1 : t.van ? 1.8 : (t.body?.half.y ?? 0) + 0.3), z: p.z }, lines);
    }
    if (aim && next.length) {
      const t = aim.target,
        p = t ? view.at(t) : { ...aim.point, y: w.land.y(aim.point.x, aim.point.z) };
      if (t !== first?.target && t !== second?.target)
        label({ x: p.x, y: p.y + (t?.body?.half.y ?? 0) + 0.4, z: p.z }, [
          `G  ${next[0].name}${next.length > 1 ? ` and ${next.length - 1} more` : ''}: ${job(next[0], aim)}`,
        ]);
    }
    if (captured() && !seat(me)) {
      hud.fillStyle = 'rgba(34,37,44,.5)';
      hud.fillRect(W / 2 - 2, H / 2 - 2, 4, 4);
    }
    const goal = w.with('zone').find(z => z.zone.wanted);
    const bar = (x: number, y: number, name: string, k: number, color: string) => {
      hud.fillStyle = 'rgba(255,255,255,.85)';
      hud.fillRect(x, y, 170, 20);
      hud.fillStyle = color;
      hud.fillRect(x, y, 170 * clamp(k, 0, 1), 20);
      hud.fillStyle = '#22252c';
      hud.font = '13px system-ui';
      hud.textAlign = 'left';
      hud.fillText(name, x + 7, y + 15);
    };
    bar(20, 20, 'strength', s.strength, s.strength < 0.3 ? '#e08078' : '#9cc58f');
    if (van) {
      bar(20, 46, van.fuel > 0 ? 'fuel' : 'no fuel', van.fuel, '#e0a068');
      if (!van.wheels) bar(20, 72, 'burst', van.charge, '#a9bfe0');
    }
    const box = (text: string, x: number, y: number, align: CanvasTextAlign) => {
      hud.font = '14px system-ui';
      const wide = hud.measureText(text).width + 16;
      hud.fillStyle = 'rgba(255,255,255,.85)';
      hud.fillRect(align === 'right' ? x - wide : align === 'center' ? x - wide / 2 : x, y, wide, 24);
      hud.fillStyle = '#22252c';
      hud.textAlign = 'left';
      hud.fillText(text, (align === 'right' ? x - wide : align === 'center' ? x - wide / 2 : x) + 8, y + 17);
    };
    if (!w.still)
      box(
        `day ${w.days}, ${c < 0.12 ? 'morning' : c < 0.45 ? 'day' : c < RULES.dusk ? 'afternoon' : c < RULES.night ? 'getting dark' : c < RULES.dawn ? 'night' : 'dawn'}`,
        W - 20,
        20,
        'right',
      );
    const d = w.van ? flat(at(w.van), at(me)) : 0;
    if (!seat(me) && d > 25) box(`${w.van!.name} ${Math.round(d)} m`, W - 20, 48, 'right');
    const mine = crew(w, me);
    if (mine.length)
      box(
        `with you: ${mine.map(e => e.name + (e.agent.order && e.agent.order.job?.why !== 'habit' ? ' (busy)' : '')).join(', ')}`.slice(
          0,
          90,
        ),
        W - 20,
        76,
        'right',
      );
    if (goal) box(`${goal.name}: ${goal.zone.have} of ${goal.zone.total} crates`, W / 2, 50, 'center');
    if (message.until > w.t) box(message.text, W / 2, 20, 'center');
    box(
      !captured()
        ? 'Click to start. WASD, Shift run, right mouse careful, Space jump, left mouse throw or shove, E take, hold E use, Q put down, R call, G send'
        : seat(me)
          ? driver(seat(me)) === me
            ? 'WASD drive   Space burst   E get out'
            : 'E get out   G say where to'
          : 'Shift run   right mouse careful   left mouse throw or shove   Q put down   R call   G send',
      20,
      H - 44,
      'left',
    );
    if (w.blackout > 0) {
      hud.fillStyle = `rgba(0,0,0,${clamp((2.5 - w.blackout) * 1.2, 0, 1)})`;
      hud.fillRect(0, 0, W, H);
    }
  },
});

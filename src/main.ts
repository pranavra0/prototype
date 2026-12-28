// The player, the camera and the words. The rules are in sim/, the drawing is in view.ts.
import { axis, camera, captured, held, hud, pressed, RAPIER, start as launch, takeLook, THREE } from './engine';
import { clamp, damp } from './math';
import { ACTIONS, available, interrupt, start, type Offer } from './sim/actions';
import { inHands, leave } from './sim/hands';
import { shove } from './sim/harm';
import { RULES } from './sim/rules';
import { outside, room } from './sim/scenes';
import { update } from './sim/update';
import { at, flat, speed, type World } from './sim/world';
import { label, thoughts } from './labels';
import { View } from './view';

let w: World,
  view: View,
  first: Offer | null = null,
  second: Offer | null = null,
  showing = false,
  message = { text: '', until: 0 };
const cam = { yaw: Math.PI, pitch: 0.3, dist: 6, arm: 6, at: new THREE.Vector3(), fresh: true };
const say = (text: string, secs = 4) => {
  message = { text, until: w.t + secs };
};

/** The player only sets an intention and asks for actions, exactly as everybody else does. */
function control() {
  const me = w.me,
    s = me.walker!,
    i = s.want,
    a = axis(),
    look = { x: -Math.sin(cam.yaw), z: -Math.cos(cam.yaw) };
  first = second = null;
  if (w.blackout > 0) return;
  if (me.inside) {
    const v = me.inside.van!.input;
    v.go = -a.y;
    v.turn = -a.x;
    v.up = held('Space');
    i.x = i.z = 0;
    i.careful = false;
    if (pressed('KeyE')) leave(w, me);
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
    if (ACTIONS[t.id].hold && t.t > 0.15 && !held('KeyF')) interrupt(w, me);
    return;
  }
  if (pressed('Mouse')) shove(w, me, look);
  first = available(w, me, look, 'E')[0] ?? null;
  second = available(w, me, look, 'F')[0] ?? null;
  if (w.t > s.gazeUntil) s.gaze = first ? at(first.target).clone() : null;
  if (first && pressed('KeyE')) start(w, me, first.id, first.target);
  else if (second && pressed('KeyF')) start(w, me, second.id, second.target);
  const mine = inHands(me);
  if (mine && pressed('KeyQ')) start(w, me, mine.cart ? 'release' : 'putdown', mine);
}

const ball = new RAPIER.Ball(0.2),
  noTurn = { x: 0, y: 0, z: 0, w: 1 };
function moveCamera(dt: number) {
  const { dx, dy } = takeLook(),
    inside = w.me.inside;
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
    aim = new THREE.Vector3(p.x, p.y + (inside ? 1.6 : 0.8), p.z),
    want = cam.dist * (inside ? 1.7 : 1);
  if (cam.fresh || cam.at.distanceTo(aim) > 15) {
    cam.at.copy(aim);
    cam.arm = want;
    cam.fresh = false;
  }
  cam.at.x = damp(cam.at.x, aim.x, 18, dt);
  cam.at.z = damp(cam.at.z, aim.z, 18, dt);
  cam.at.y = damp(cam.at.y, aim.y, 9, dt);
  const back = new THREE.Vector3(
    Math.sin(cam.yaw) * Math.cos(cam.pitch),
    Math.sin(cam.pitch),
    Math.cos(cam.yaw) * Math.cos(cam.pitch),
  );
  const hits = w.phys.castShape(cam.at, noTurn, back, ball, 0, want, true, RAPIER.QueryFilterFlags.ONLY_FIXED),
    room = Math.max(0.8, hits ? hits.time_of_impact : want);
  cam.arm = room < cam.arm ? damp(cam.arm, room, 40, dt) : damp(cam.arm, room, 6, dt);
  camera.position.copy(cam.at).addScaledVector(back, cam.arm);
  camera.position.y = Math.max(camera.position.y, w.land.y(camera.position.x, camera.position.z) + 0.3);
  camera.lookAt(cam.at);
}
const ask = new URLSearchParams(location.search),
  seed = Number(ask.get('seed')) || 1,
  indoors = ask.get('scene') === 'room';
const link = document.getElementById('scene') as HTMLAnchorElement;
link.href = indoors ? './' : './?scene=room';
link.textContent = indoors ? 'Go outside' : 'Go to the room';
launch({
  init(phys) {
    w = indoors ? room(phys, RAPIER, seed) : outside(phys, RAPIER, seed);
    view = new View(w);
    if (import.meta.env.DEV) (((window as any).world = w), ((window as any).cam = cam));
    w.listeners.push((name, d) => {
      if (name === 'found') say(`Reached the ${d.name}. Places found: ${w.found.size}`);
      if (name === 'say') say(d.text);
      if (name === 'passedOut') say('You passed out', 5);
      if (name === 'woke') say('That was not a crate');
      if (name === 'lost' && w.me.inside) say('Cargo fell off', 2);
      if (name === 'cross' && d.with === w.me && d.who.agent) say(`${d.who.name} is cross with you for ${d.why}`);
    });
  },
  update(dt) {
    if (pressed('KeyT')) showing = !showing;
    update(w, dt, control);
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
      van = w.van.van!,
      lines: string[] = [];
    if (showing) thoughts(w);
    link.style.display = captured() ? 'none' : 'block';
    if (first) lines.push('E  ' + first.label);
    if (second) lines.push('F  ' + second.label);
    if (lines.length) {
      const t = (first ?? second)!.target,
        own = t === inHands(me),
        p = own ? view.at(me) : view.at(t);
      label({ x: p.x, y: p.y + (own ? 1 : t.van ? 1.8 : (t.body?.half.y ?? 0) + 0.3), z: p.z }, lines);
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
    if (me.inside) {
      bar(20, 46, van.fuel > 0 ? 'fuel' : 'no fuel', van.fuel, '#e0a068');
      bar(20, 72, 'burst', van.charge, '#a9bfe0');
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
    const d = flat(at(w.van), at(me));
    if (!me.inside && d > 25) box(`van ${Math.round(d)} m`, W - 20, 48, 'right');
    if (goal) box(`${goal.name}: ${goal.zone.have} of ${goal.zone.total} crates`, W / 2, 50, 'center');
    if (message.until > w.t) box(message.text, W / 2, 20, 'center');
    box(
      !captured()
        ? 'Click to start. WASD move, Shift run, right mouse careful, Space jump, left mouse throw or shove, E, F, Q put down, T thoughts'
        : me.inside
          ? 'WASD drive   Space burst   E get out   T thoughts'
          : 'Shift run   right mouse careful   left mouse throw or shove   Q put down   T thoughts',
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

// The player, the camera and the words. The rules are in sim/, the drawing is in view.ts.
import {
  axis,
  camera,
  capture,
  captured,
  empty,
  held,
  hud,
  pressed,
  RAPIER,
  start as launch,
  takeLook,
  THREE,
} from './engine';
import {
  arrow,
  badge,
  clean,
  corners,
  cube,
  dot,
  frame,
  ghost,
  icon,
  line,
  path,
  pip,
  project,
  rows,
  spot,
  strength,
  word,
} from './hud';
import type { Frame, Row } from './hud';
import { clamp, damp, lerp } from './math';
import { ACTIONS, available, blocked, handy, type Offer, reachOf, type Sight, start } from './sim/actions';
import { after, stepOf, takes } from './sim/chains';
import { burden, canLift, inHands, might, wriggle } from './sim/hands';
import { shove } from './sim/harm';
import { crew, on, tied } from './sim/jobs';
import { setOut } from './sim/journey';
import { fit } from './sim/lashing';
import { aimAt, call, job, lookedAt, restFor } from './sim/orders';
import type { ActionId, Aim, Entity, Job, Rest, Step } from './sim/parts';
import { Press } from './sim/press';
import { RULES } from './sim/rules';
import {
  attend,
  by,
  count,
  done,
  hush,
  listen,
  listeners,
  means,
  matters,
  mention,
  next as nextTo,
  plans,
  point,
  says,
  told as toldTo,
  unsay,
} from './sim/talk';
import { update } from './sim/update';
import { at, flat, heldUp, weak, type World, yawQ } from './sim/world';
import { Sounds } from './sound';
import { View } from './view';

let w: World,
  view: View,
  first: Offer | null = null, // for a tap of E
  second: Offer | null = null, // and for holding it
  refused = -9, // when E last had nothing to do
  aim: Aim | null = null,
  next: Entity[] = [], // who would be sent there
  rest: Rest | null = null, // how what they carry would lie there
  restAt = 0, // and when that is worked out again
  calling = -1,
  talk: { t: number; aim: Aim | null; x: number; y: number; open: boolean } | null = null, // while G is down: where the pointer is, and what a tap is for
  drawn = 0, // how far the camera is drawn back to talk
  told: { t: number; aim: Aim | null; who: Entity[] } | null = null, // the last order, to show that it was heard
  failed: { t: number; step: Step; why: string }[] = [], // what they could not do, for a moment
  faces: (Frame & { e: Entity })[] = [], // those with you in the corner, to point at
  start1: Frame | null = null; // where the first step of what you say is shown: pointing at its number is as good
const press = new Press(),
  saying = new Press(), // the same with the pointer, while you make a plan
  sounds = new Sounds();
const cam = { yaw: Math.PI, pitch: 0.3, dist: 6, arm: 6, at: new THREE.Vector3(), fresh: true };

/** The player only sets an intention and asks for actions, exactly as everybody else does. */
function control() {
  const me = w.me,
    s = me.walker!,
    i = s.want,
    a = axis(),
    look = sight();
  first = second = null;
  aim = null;
  next = [];
  const struck = pressed('KeyE');
  if (struck) press.begin(w.t);
  if (heldUp(me) || s.acting) press.spend();
  if (heldUp(me) || !captured()) {
    talk = null;
    hush(me);
  }
  if (heldUp(me)) {
    // on somebody's head
    if (pressed('Space')) wriggle(w, me);
    return;
  }
  company(me);
  i.x = a.x * Math.cos(cam.yaw) + a.y * Math.sin(cam.yaw);
  i.z = -a.x * Math.sin(cam.yaw) + a.y * Math.cos(cam.yaw);
  i.face = null;
  i.careful = held('KeyC') || (!talk && held('Mouse2'));
  i.hurry = !i.careful && held('ShiftLeft', 'ShiftRight') ? 1 : 0;
  i.jump = s.state === 'up' && s.air < 0.1 && pressed('Space');
  if (s.acting) {
    const t = s.acting;
    i.face = t.point ?? (t.target === inHands(me) ? null : at(t.target));
    return;
  }
  if (talk) return press.spend();
  if (pressed('Mouse')) shove(w, me, look);
  first = handy(w, me, look);
  second = available(w, me, look, 'hold')[0] ?? null;
  if (struck && !first && !second) {
    refused = w.t;
    sounds.button('nothing');
  }
  if (w.t > s.gazeUntil) s.gaze = first ? at(first.target).clone() : null;
  const how = press.ask(w.t, held('KeyE'), !!first, second && `${second.id} ${second.target.id}`),
    chosen = how === 'tap' ? first : how === 'hold' ? second : null;
  if (chosen) start(w, me, chosen.id, chosen.target, chosen.point);
}

/** Which way you look, and what is there within reach. */
function sight(): Sight {
  const me = w.me,
    dir = camera.getWorldDirection(new THREE.Vector3()),
    hit = w.phys.castRay(w.ray(camera.position, dir), cam.arm + 5, true, undefined, undefined, undefined, me.body.rb),
    rb = hit?.collider.parent(),
    spot = hit && dir.multiplyScalar(hit.timeOfImpact).add(camera.position),
    thing = (rb && w.near(at(me), 8).find(e => e.body.rb.handle === rb.handle)) ?? null;
  return {
    x: -Math.sin(cam.yaw),
    z: -Math.cos(cam.yaw),
    thing,
    spot: thing && spot ? { x: spot.x, z: spot.z, on: spot.y } : undefined,
  };
}

/** Which way the pointer points, or the middle of the picture. */
function pointing() {
  const p = talk;
  if (!p) return camera.getWorldDirection(new THREE.Vector3());
  return new THREE.Vector3((p.x / innerWidth) * 2 - 1, 1 - (p.y / innerHeight) * 2, 0.5)
    .unproject(camera)
    .sub(camera.position)
    .normalize();
}

/** Whether the pointer is there. */
const upon = (f: Frame | null | undefined) =>
  !!f && !!talk?.open && talk.x > f.x && talk.x < f.x + f.w && talk.y > f.y && talk.y < f.y + f.h;

/** Whom a call would be for alone: the one pointed at, or the one picked to be told something. */
function called(me: Entity) {
  const one = faces.find(upon)?.e ?? lookedAt(w, me, camera.position, pointing());
  return one ?? (talk?.open ? (listeners(w, me).find(e => e.id === me.walker!.named) ?? null) : null);
}

/** A tap of R calls the one you look straight at, or everybody. A tap of G sends one more of those with you where you look.
 *  Holding it is making a plan: see talk.ts. */
function company(me: Entity) {
  if (pressed('KeyR')) calling = w.t;
  if (calling >= 0 && !held('KeyR')) {
    if (w.t - calling < RULES.hold) {
      const one = called(me),
        told = !!one && listeners(w, me).includes(one);
      for (const e of call(w, me, one)) view.nod(e);
      if (told) listen(me); // what they were to do is off
    }
    calling = -1;
  }
  if (!crew(w, me).length) {
    talk = null;
    return hush(me);
  }
  const face = faces.find(upon)?.e;
  aim = face
    ? { target: face, point: at(face) }
    : me.telling?.steps.length && upon(start1 && { ...start1, w: start1.h })
      ? me.telling.steps[0]
      : aimAt(w, me, camera.position, pointing(), e => matters(w, me, e));
  if (!talk && pressed('KeyG')) talk = { t: w.t, aim, x: innerWidth / 2, y: innerHeight / 2, open: false };
  if (!talk) {
    const { who } = aim ? nextTo(w, me, aim) : { who: null };
    next = who ? [who] : [];
    return;
  }
  const click = pressed('Mouse');
  if (!talk.open && (click || w.t - talk.t > RULES.hold)) {
    talk.open = true;
    listen(me);
  }
  if (talk.open) {
    if (click) saying.begin(w.t);
    const how = saying.ask(w.t, held('Mouse'), true, aim && means(w, me, aim, true));
    if (how) sounds.button(aim && mention(w, me, aim, how === 'hold') ? 'send' : 'nothing');
    if (pressed('Mouse2')) sounds.button(unsay(me) ? 'put' : 'nothing');
    for (const [code, by] of [
      ['WheelUp', 1],
      ['WheelDown', -1],
    ] as const)
      if (pressed(code)) count(w, me, by);
    attend(w, me);
  }
  if (held('KeyG')) return;
  if (talk.open) {
    const who = done(w, me);
    told = who.length ? { t: w.t, aim: null, who } : null;
    if (who.length) sounds.button('everyone');
  } else if (talk.aim) {
    told = { t: w.t, aim: talk.aim, who: point(w, me, talk.aim) };
    sounds.button(told.who.length ? 'send' : 'nothing');
  }
  talk = null;
}

const ball = new RAPIER.Ball(0.2),
  noTurn = { x: 0, y: 0, z: 0, w: 1 };
function moveCamera(dt: number) {
  const { dx, dy } = takeLook();
  let turn = dx,
    tilt = dy;
  if (talk) {
    // The pointer moves, and takes the picture along at the edge of it
    const x = clamp(talk.x + dx, 20, innerWidth - 20),
      y = clamp(talk.y + dy, 20, innerHeight - 20);
    turn = talk.x + dx - x;
    tilt = talk.y + dy - y;
    talk.x = x;
    talk.y = y;
  }
  drawn = damp(drawn, talk?.open ? 1 : 0, 8, dt);
  cam.yaw -= turn * 0.0024;
  cam.pitch = clamp(cam.pitch + tilt * 0.0022, -0.5, 1.4);
  if (pressed('WheelUp')) cam.dist = Math.max(3, cam.dist * 0.88);
  if (pressed('WheelDown')) cam.dist = Math.min(18, cam.dist * 1.13);
  const p = view.at(w.me),
    eye = new THREE.Vector3(p.x, p.y + 1, p.z),
    pitch = lerp(cam.pitch, Math.max(cam.pitch, 0.55), drawn),
    want = lerp(cam.dist, Math.max(cam.dist * 1.3, 10), drawn);
  if (cam.fresh || cam.at.distanceTo(eye) > 15) {
    cam.at.copy(eye);
    cam.arm = want;
    cam.fresh = false;
  }
  cam.at.x = damp(cam.at.x, eye.x, 18, dt);
  cam.at.z = damp(cam.at.z, eye.z, 18, dt);
  cam.at.y = damp(cam.at.y, eye.y, 9, dt);
  const back = new THREE.Vector3(
    Math.sin(cam.yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(cam.yaw) * Math.cos(pitch),
  );
  const hits = w.phys.castShape(cam.at, noTurn, back, ball, 0, want, true, RAPIER.QueryFilterFlags.ONLY_FIXED),
    room = Math.max(0.8, hits ? hits.time_of_impact : want);
  cam.arm = room < cam.arm ? damp(cam.arm, room, 40, dt) : damp(cam.arm, room, 6, dt);
  camera.position.copy(cam.at).addScaledVector(back, cam.arm);
  const { x, z } = camera.position;
  camera.position.y = Math.max(camera.position.y, w.land.y(x, z) + 0.3, w.land.level(x, z) + 0.25);
  camera.lookAt(cam.at);
}
/** What an aim takes up on screen. */
const outline = ({ target }: Aim) => target && framed(target);
const framed = (e: Entity) => frame(view.at(e), e.body.half, e.body.q);

/** A refusal shakes its head when you try all the same. */
const shake = (since: number) => (w.t - since < 0.3 ? Math.sin((w.t - since) * 60) * 5 : 0);

/** Where a step is. */
const stand = ({ target: t, point: p }: Aim) =>
  t && !t.dead && !t.item?.in ? { ...at(t) } : { x: p.x, y: w.land.y(p.x, p.z), z: p.z };

/** Those of yours who pull at that, or are on their way to, and you if you do. */
const pullers = (me: Entity, t: Entity | null) =>
  t ? [...new Set([...crew(w, me).filter(e => e.agent.order?.target === t), ...(t.grips ?? [])])] : [];

/** Under something too heavy for any one of them: how far they get with it between them. */
function bar(t: Entity, who: Entity[], next: Entity | null = null) {
  const b = framed(t);
  if (!b || t.walker || who.some(e => canLift(e, t))) return;
  strength(
    b.x + b.w / 2,
    b.y + b.h + 8,
    who.map(e => ({ e, k: might(e) / burden(t) })),
    next,
  );
}

/** Over a step, or where it is. */
function over(s: Aim) {
  const b = outline(s),
    p = b ? { x: b.x + b.w / 2, y: b.y - 6 } : project(stand(s));
  return p && p.x > 0 && p.x < innerWidth && p.y > 0 && p.y < innerHeight ? { x: p.x, y: b ? p.y : p.y - 12 } : null;
}

/** What someone was told, from where they are to the end of it. */
function plan(job: Job, faint = false) {
  const who = on(w, w.me, job);
  steps(job.steps!, job.ring ? 0 : (job.at ?? 0), !!job.ring, who, null, faint);
}

/** Every step from one on, each with its number, and arrows from whoever does it to the last. held: what they begin with. */
function steps(all: Step[], from: number, ring: boolean, who: Entity[], held: Entity | null, faint = false) {
  const left = all.slice(from),
    places = left.map(stand),
    boxes: (Frame | null)[] = [];
  if (!left.length) return boxes;
  if (who.length) path([at(who[0]), places[0]], false, faint);
  path(places, ring, faint);
  left.forEach((s, i) => {
    const has = after(all.slice(0, from + i), held),
      p = over(s);
    if (!s.target) spot(s.point, (x, z) => w.land.y(x, z));
    if (s.kind && s.target && !s.target.dead) bar(s.target, [...new Set([...who, ...(s.target.grips ?? [])])]);
    const what = who.length ? job(w, who, s, has) : '';
    boxes.push(
      p && badge(String(from + i + 1), i || !ring ? what : what + ', and again', p.x, p.y, faint ? 'faint' : undefined),
    );
  });
  return boxes;
}

/** What they could not do, and why. */
function failures() {
  failed = failed.filter(f => w.t - f.t < 4);
  for (const { step, why } of failed) {
    const p = over(step);
    if (p) badge('×', why, p.x, p.y, 'no');
  }
}

/** While you make a plan: who listens, what you said, and what pointing there would add. */
function talking(me: Entity) {
  const t = me.telling!,
    who = listeners(w, me),
    has = by(w, me),
    how = aim && means(w, me, aim),
    other = aim && means(w, me, aim, true) && says(w, me, aim, true),
    from = t.ring ? 0 : (t.group?.at ?? 0);
  for (const job of plans(w, me)) if (job !== t.group) plan(job, true);
  for (const e of who) {
    const b = framed(e);
    if (b) pip({ x: b.x + b.w / 2, y: b.y - 9 }, 1, true);
  }
  start1 = steps(t.steps, from, t.ring, who, by(w, me, 0))[0] ?? null;
  if (from) start1 = null;
  if (aim && (how || other)) {
    const s = how && how !== 'who' ? says(w, me, aim)! : { ...aim },
      b = outline(aim),
      heavy = has && s.put && !aim.target && !canLift(me, has) ? has : null;
    if (heavy && w.t > restAt) {
      restAt = w.t + 0.12; // often enough
      rest = restFor(w, heavy, aim);
    }
    if (b) corners(b, true);
    else if (heavy && rest) ghost({ ...rest, y: rest.y + heavy.body.half.y }, yawQ(rest.yaw), heavy.body.half, true);
    else spot(aim.point, (x, z) => w.land.y(x, z), true);
    if (how === 'more') {
      const last = t.steps.at(-1);
      path([last ? stand(last) : at(who[0]), stand(aim)], false, true);
      if (s.kind) bar(aim.target!, who);
    }
    const p = over(aim) ?? { x: talk!.x, y: talk!.y - 14 };
    if (how)
      badge(
        how === 'more' ? String(t.steps.length + 1) : how === 'ring' ? '↻' : '?',
        how === 'who' ? 'tell them' : how === 'ring' ? 'and again' : job(w, who, s, has),
        p.x,
        p.y,
        'lit',
      );
    if (other)
      rows({ x: p.x, y: p.y - (how ? 30 : 0) }, [
        { key: 'left', word: job(w, who, other, has), down: held('Mouse'), ring: saying.share(w.t) },
      ]);
  }
  word(
    'click or hold: add     right click: take back     wheel: how many     R: call back     let go: off they go',
    innerWidth / 2,
    innerHeight - 24,
    'center',
    13,
  );
  arrow(talk!.x, talk!.y, who.length, who[0]);
}

/** The keys that would do something now, over what they would do it to. */
function prompts(me: Entity) {
  const s = me.walker!,
    mine = inHands(me),
    over = new Map<Entity, Row[]>(),
    add = (e: Entity, row: Row) => void over.set(e, [...(over.get(e) ?? []), row]);

  // Someone called by name, until they are given something to do
  const named = crew(w, me).find(e => e.id === s.named),
    box = named && framed(named);
  if (box) corners(box);

  // There: everyone with you would go
  const fresh = !!told && w.t - told.t < 0.9,
    lit = fresh && told!.who.length > 0,
    where = lit ? told!.aim : aim,
    who = lit ? told!.who : next;
  if (where) {
    const bare = !where.target,
      b = outline(where),
      { x, z } = where.point,
      p = b ? { x: b.x + b.w / 2, y: b.y - 6 } : project({ x, y: w.land.y(x, z), z });
    let row: Row | null = null;
    if (who.length) {
      if (bare) spot(where.point, (x, z) => w.land.y(x, z), lit);
      else if (b) corners(b, lit);
      const at = pullers(me, where.target),
        has = inHands(who[0]),
        first = stepOf(w, where, takes(has) ? has : null);
      if (!bare || lit || named)
        row = { key: 'G', who, word: lit ? '' : job(w, [...who, ...at], first, has), down: held('KeyG') };
      if (first.kind || at.length) bar(where.target!, [...at, ...who], lit ? null : who[0]);
    } else if (fresh && nextTo(w, me, where).with) row = { key: 'G', word: 'on it already', no: true };
    else if (fresh) {
      const r: Row = { key: 'R', word: 'call back', down: held('KeyR') };
      row = { key: 'G', word: 'nobody is free', no: true, also: r };
    }
    if (row && where.target) add(where.target, row);
    else if (row && p) rows({ x: p.x + (row.no ? shake(told!.t) : 0), y: p.y - (bare ? 10 : 0) }, [row]);
  }

  // Whoever a call would be for alone, and what they were told, from one thing to the next
  const one = lookedAt(w, me, camera.position, pointing()),
    said =
      (one?.agent?.boss === me && toldTo(one)) || (lit && !where && toldTo(told!.who[0])) || (named && toldTo(named));
  if (said) plan(said);
  if (one && one !== named) add(one, { key: 'R', word: 'call', down: held('KeyR') });

  // Your hands
  const down = held('KeyE');
  if (first) {
    add(first.target, { key: 'E', word: first.label, down: down && !second });
    if (first.id === 'set' && first.point) {
      const { x, z, on } = first.point,
        { pos, q } = fit(mine!, first.target, { x, y: on ?? at(first.target).y, z });
      ghost(pos, q, mine!.body.half, true);
    }
  }
  if (second) add(second.target, { key: 'E', word: second.label, down, ring: press.share(w.t) });

  if (!s.acting && s.state === 'up' && !heldUp(me)) nearby(me, add);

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
    if (e === first?.target || e === second?.target) corners(b);
    const tried = list.reduce((t, r) => (r.no ? Math.max(t, r.key === 'G' ? (told?.t ?? -9) : refused) : t), -9);
    rows({ x: b.x + b.w / 2 + shake(tried), y: b.y - 6 }, list);
  }
  if (!s.acting) usable(me, shownOver);
}

const CLOSE = 5, // metres from which things show that they can be used
  REASONS: Record<string, string> = {
    'hands full': 'hands full',
    'too heavy': 'too heavy',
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
    if (s.load.length) add(mine, { key: 'left', word: 'throw', down: held('Mouse') });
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
  let left = 4; // more would only be noise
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
      half = e.body.half;
    // of something long, the end nearest to you
    const near = new THREE.Vector3(p.x, y, p.z)
      .sub(new THREE.Vector3(x, y, z))
      .applyQuaternion(e.body.q.clone().invert());
    near.clamp(half.clone().multiplyScalar(-0.8), half.clone().multiplyScalar(0.8)).applyQuaternion(e.body.q);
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
  faces = [];
  face(me, 23, y, 36);
  let x = 76;
  // Those with you first, then each group with what it is at
  const all = crew(w, me),
    groups = new Map<Job | null, Entity[]>([[null, []]]),
    listening = me.telling && new Set(listeners(w, me));
  for (const e of all) {
    const job = toldTo(e);
    groups.set(job, [...(groups.get(job) ?? []), e]);
  }
  for (const [job, list] of groups) {
    if (!list.length) continue;
    const from = x,
      left = job ? (job.ring ? job.steps! : job.steps!.slice(job.at ?? 0)) : [],
      why = (e: Entity) => {
        const t = tied(me, e);
        return t === 'busy' ? null : t;
      };
    // Little ones are many: a few of them, and a number
    const seen =
      list.length > 6
        ? list.sort((a, b) => +!!listening?.has(b) - +!!listening?.has(a) || +weak(b) - +weak(a)).slice(0, 4)
        : list;
    for (const e of seen) {
      const size = Math.round(clamp(12 + e.body.half.x * 24, 16, 28)),
        top = y + 36 - size - (job || why(e) ? 16 : 0);
      hud.globalAlpha = why(e) || (listening && !listening.has(e)) ? 0.4 : 1;
      face(e, x, top, size);
      hud.globalAlpha = 1;
      faces.push({ e, x: x - 4, y: top - 4, w: size + 8, h: size + 8 });
      if (why(e) && !job) word(why(e)!, x + size / 2, y + 40, 'center', 11);
      if (e.id === me.walker!.named) corners({ x: x - 7, y: top - 7, w: size + 14, h: size + 14 });
      x += size + 9;
    }
    if (list.length > seen.length) {
      const lit = listening ? list.filter(e => listening.has(e)).length : 0;
      word(
        lit && lit < list.length ? `${lit} / ${list.length}` : String(list.length),
        x,
        y + (job ? 18 : 34),
        'left',
        15,
      );
      x += lit && lit < list.length ? 46 : 24;
    }
    if (job) {
      // What is left of their plan, from left to right
      const some = left.slice(0, 5);
      x = Math.max(x, from + some.length * 30 + (left.length > some.length ? 26 : 0));
      line(from - 2, x - 7, y + 26);
      some.forEach((s, i) => {
        icon(s.target, from + 10 + i * 30, y + 44);
        if (i) word('›', from - 5 + i * 30, y + 43, 'center', 13);
      });
      if (left.length > some.length)
        word('+' + (left.length - some.length), from + some.length * 30, y + 44, 'left', 12);
    }
    x += 18;
  }
  for (const id of was.keys()) if (!w.entities.has(id)) was.delete(id);
}

const ask = new URLSearchParams(location.search);
let seed = Number(ask.get('seed')) || 1 + Math.floor(Math.random() * 9999);

/** Leaves whatever there was, and sets out there. */
function begin(n: number) {
  seed = n;
  history.replaceState(null, '', `?seed=${seed}`);
  view?.close();
  w = setOut(empty(), RAPIER, seed);
  view = new View(w);
  sounds.follow(w);
  talk = told = rest = first = second = null;
  failed = [];
  faces = [];
  next = [];
  was.clear();
  calling = refused = -9;
  shown = restAt = 0;
  cam.fresh = true;
  if (import.meta.env.DEV) Object.assign(window, { world: w, sounds, cam, begin });
  w.listeners.push((name, d) => {
    if (name === 'failed' && d.by === w.me && !failed.some(f => f.step === d.step))
      failed.push({ t: w.t, step: d.step, why: d.why });
  });
}
document.getElementById('start')!.onclick = capture;

launch({
  init: () => begin(seed),
  update: dt => update(w, dt, control),
  draw(dt) {
    if (pressed('Backspace')) begin(seed);
    if (pressed('KeyN')) begin(seed + 1);
    view.draw(dt);
    moveCamera(dt);
    view.above(dt);
    sounds.draw();
  },
  hud() {
    const me = w.me;
    clean();
    document.getElementById('start')!.hidden = captured();
    if (captured()) {
      if (!talk?.open) dot();
      if (talk?.open && me.telling) talking(me);
      else prompts(me);
      failures();
    }
    people(me);
  },
});

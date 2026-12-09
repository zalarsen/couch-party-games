'use strict';

// Blitz Track: a silly free-for-all track meet. Phones are LEFT / RIGHT feet plus one
// ACTION button; the TV runs the meet, CPUs fill empty lanes.

const $ = id => document.getElementById(id);
const canvas = $('stage');
const ctx = canvas.getContext('2d');
const ui = $('ui');
const MIN_LANES = 5;
const MAX_ATHLETES = 8;
const CPU_NAMES = ['TURBO GRAN', 'SIR SPRINTS', 'LIL NOODLE', 'BIG STEVE', 'CAPT. CALVES', 'MX. ZOOM', 'DJ HAMSTRING', 'SPEEDY PETE', 'THE CHEETO', 'COACH NAP'];

const players = new Map();   // pad id -> {id, name, kind, athlete, joinedAt}
const padState = new Map();  // pad id -> previous button bitmask
const keyQueue = [];
const keysDown = new Set();
let screen = 'lobby';
let meetLength = localStorage.getItem('track-meet') === 'full' ? 'full' : 'quick';
let cpuLevel = Object.hasOwn(CPU_LEVELS, localStorage.getItem('track-cpu')) ? localStorage.getItem('track-cpu') : 'normal';
T.cpu = CPU_LEVELS[cpuLevel];
let program = [];
let eventIndex = 0;
let athletes = [];
let paused = false;
let demo = false;
let screenT = 0;
let idleT = 0;
let lastRank = [];
let readySet = new Set();
let pendingJoins = [];
let last = performance.now();
let uiDirty = true;
let scale = 1;
let renderKey = '';

T.buzz = (a, pattern) => {
  if (a?.human && a.padIndex >= 1000) window.couchJoinstick?.haptic?.(a.padIndex, pattern);
};

// ---------------------------------------------------------------- athletes

function makeAthlete(i, {name, human = false, id, padIndex}) {
  return {
    id: id ?? 'cpu' + i, name, human, padIndex, lane: i, bib: String(i + 1),
    color: LANE_COLORS[i % LANE_COLORS.length], skin: SKINS[Math.floor(Math.random() * SKINS.length)],
    hair: HAIR[Math.floor(Math.random() * HAIR.length)], skill: human ? 1 : rand(...T.cpu.skill), points: 0, golds: 0,
    stats: {stumbles: 0, fouls: 0, faceplants: 0, hurdles: 0, splashes: 0, pecks: 0, taunts: 0, falseStarts: 0},
    inp: {feet: [], act: false}, x: 0, v: 0, h: 0, cycle: 0,
    shoes: human && padIndex >= 1000 ? window.couchJoinstick?.profile?.(padIndex)?.accent : undefined,
  };
}

function cpuName(used) {
  const free = CPU_NAMES.filter(n => !used.has(n));
  return pick(free.length ? free : CPU_NAMES);
}

function humanPlayers() {
  return [...players.values()].sort((p, q) => p.joinedAt - q.joinedAt);
}

function lobbyAthletes() {
  const list = humanPlayers();
  return list.map((p, i) => {
    if (!p.athlete || p.athlete.lane !== i) {
      const old = p.athlete;
      p.athlete = makeAthlete(i, {name: p.name, human: true, id: p.id, padIndex: p.padIndex});
      if (old) Object.assign(p.athlete, {skin: old.skin, hair: old.hair, x: old.x});
      else resetAthlete(p.athlete, rand(4, 20));
    }
    p.athlete.name = p.name;
    return p.athlete;
  });
}

// ---------------------------------------------------------------- input

const KEY_SETS = [
  {id: 'kb1', name: 'KEYS', left: 'KeyA', right: 'KeyD', act: 'KeyW', taunt: 'KeyS'},
  {id: 'kb2', name: 'ARROWS', left: 'ArrowLeft', right: 'ArrowRight', act: 'ArrowUp', taunt: 'ArrowDown'},
];

document.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  Sound.start();
  const set = KEY_SETS.find(k => [k.left, k.right, k.act, k.taunt].includes(event.code));
  if (set) {
    event.preventDefault();
    if (!event.repeat) keyQueue.push({id: set.id, name: set.name, code: event.code, set});
    keysDown.add(event.code);
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    if (event.target.closest?.('button, a')) return;
    event.preventDefault();
    keyQueue.push({global: 'start'});
  } else if (event.code === 'KeyM') keyQueue.push({global: 'toggle'});
  else if (event.code === 'KeyC') keyQueue.push({global: 'cpu'});
  else if (event.code === 'KeyP' || event.code === 'Escape') keyQueue.push({global: 'pause'});
});
document.addEventListener('keyup', event => keysDown.delete(event.code));
document.addEventListener('pointerdown', () => Sound.start());

function readInputs() {
  const frame = new Map();
  const get = (id, extra) => {
    if (!frame.has(id)) frame.set(id, {id, feet: [], act: false, taunt: false, start: false, toggle: false, any: false, ...extra});
    return frame.get(id);
  };
  const pads = [];
  try { pads.push(...gameControllerInputs()); } catch {}
  const live = new Set();
  for (const pad of pads) {
    if (!pad) continue;
    const phone = pad.index >= 1000;
    const id = String(pad.index);
    live.add(id);
    let down = 0;
    for (let b = 0; b < 16; b++) if (pad.buttons[b]?.pressed) down |= 1 << b;
    if (pad.inputCanceled) down = 0;
    const prev = padState.get(id) ?? down;
    padState.set(id, down);
    const press = mask => Boolean(down & ~prev & mask);
    const leftMask = phone ? 1 << 2 : (1 << 2) | (1 << 4) | (1 << 6);
    const rightMask = phone ? 1 << 1 : (1 << 1) | (1 << 5) | (1 << 7);
    const inp = get(id, {phone, padIndex: pad.index});
    const l = press(leftMask);
    const r = press(rightMask);
    if (l && r) inp.feet.push(3);
    else if (l) inp.feet.push(1);
    else if (r) inp.feet.push(2);
    inp.act = press(1);
    inp.held = Boolean(down & 1);
    inp.taunt = press(1 << 3);
    inp.start = press(1 << 9);
    inp.toggle = phone ? press(1 << 5) : press(1 << 8);
    inp.any = Boolean(down & ~prev);
  }
  for (const id of padState.keys()) if (!live.has(id)) padState.delete(id);
  const globals = [];
  for (const k of keyQueue.splice(0)) {
    if (k.global) { globals.push(k.global); continue; }
    const inp = get(k.id, {keyboard: true, name: k.name});
    if (k.code === k.set.left) inp.feet.push(1);
    if (k.code === k.set.right) inp.feet.push(2);
    if (k.code === k.set.act) inp.act = true;
    if (k.code === k.set.taunt) inp.taunt = true;
    inp.any = true;
  }
  for (const set of KEY_SETS) if (players.has(set.id)) live.add(set.id);
  return {frame, live, globals};
}

function padName(inp) {
  if (inp.keyboard) return inp.name;
  if (inp.phone) return (window.couchJoinstick?.label(inp.padIndex) || 'PHONE').toUpperCase().slice(0, 12);
  return 'PAD ' + (inp.padIndex + 1);
}

function join(inp) {
  if (players.size >= MAX_ATHLETES) return null;
  const player = {id: inp.id, name: padName(inp), kind: inp.keyboard ? 'keys' : inp.phone ? 'phone' : 'pad', padIndex: inp.padIndex ?? -1, joinedAt: performance.now()};
  players.set(inp.id, player);
  Sound.play('tada');
  if (screen === 'lobby') T.athletes = lobbyAthletes();
  else pendingJoins.push(player);
  uiDirty = true;
  return player;
}

// ---------------------------------------------------------------- meet flow

function toLobby() {
  screen = 'lobby';
  demo = false;
  paused = false;
  screenT = 0;
  idleT = 0;
  pendingJoins = [];
  for (const p of players.values()) p.athlete = null;
  T.event = null;
  T.twist = null;
  T.view = {L: -2, R: 36};
  T.athletes = lobbyAthletes();
  uiDirty = true;
}

function startMeet(asDemo = false) {
  demo = asDemo;
  const humans = asDemo ? [] : humanPlayers();
  const used = new Set();
  athletes = humans.map((p, i) => {
    const a = makeAthlete(i, {name: p.name, human: true, id: p.id, padIndex: p.padIndex});
    if (p.athlete) Object.assign(a, {skin: p.athlete.skin, hair: p.athlete.hair});
    p.athlete = a;
    return a;
  });
  const total = Math.max(humans.length, asDemo ? 6 : MIN_LANES);
  for (let i = athletes.length; i < total; i++) {
    const name = cpuName(used);
    used.add(name);
    athletes.push(makeAthlete(i, {name}));
  }
  program = meetProgram(asDemo ? 'quick' : meetLength);
  eventIndex = 0;
  pendingJoins = [];
  T.athletes = athletes;
  toIntro();
}

function applyJoins() {
  for (const p of pendingJoins.splice(0)) {
    if (!players.has(p.id)) continue;
    const cpu = athletes.find(a => !a.human);
    if (cpu) {
      // A late joiner takes over a CPU lane, points and all.
      Object.assign(cpu, {human: true, id: p.id, padIndex: p.padIndex, name: p.name});
      p.athlete = cpu;
    } else if (athletes.length < MAX_ATHLETES) {
      const a = makeAthlete(athletes.length, {name: p.name, human: true, id: p.id, padIndex: p.padIndex});
      athletes.push(a);
      p.athlete = a;
    }
  }
  T.athletes = athletes;
}

function toIntro() {
  applyJoins();
  const id = program[eventIndex];
  const event = EVENTS[id];
  T.event = event;
  T.twist = rollTwist(event, eventIndex);
  T.view = {L: -2, R: 36};
  for (const a of athletes) resetAthlete(a, rand(26, 33));
  readySet = new Set();
  screen = 'intro';
  screenT = 0;
  paused = false;
  uiDirty = true;
  Sound.play('fanfare');
}

function toLive() {
  screen = 'live';
  screenT = 0;
  T.fx = [];
  T.shouts = [];
  T.s = T.event.init();
  startCountdown(true);
  uiDirty = true;
}

function finishEvent() {
  const ranked = T.event.rank();
  const mult = T.event.finale ? 2 : 1;
  let place = 0;
  ranked.forEach((r, i) => {
    if (i === 0 || r.value !== ranked[i - 1].value) place = i;
    r.place = place + 1;
    r.points = PLACE_POINTS[place] * mult;
    r.a.points += r.points;
    if (r.place === 1) r.a.golds++;
    T.buzz(r.a, r.place === 1 ? [60, 40, 60, 40, 160] : 40);
  });
  lastRank = ranked;
  screen = 'results';
  screenT = 0;
  readySet = new Set();
  uiDirty = true;
  Sound.play(ranked[0]?.a.human ? 'fanfare' : 'tada');
  for (const r of ranked) {
    r.a.cheer = r.place <= 3 ? 30 : 0;
    r.a.sad = r.place > 3 ? 30 : 0;
  }
}

function nextFromResults() {
  if (eventIndex + 1 < program.length) {
    eventIndex++;
    toIntro();
  } else toPodium();
}

function toPodium() {
  screen = 'podium';
  screenT = 0;
  T.event = null;
  T.twist = null;
  uiDirty = true;
  Sound.play('fanfare');
  setTimeout(() => Sound.play('roar'), 600);
  for (const a of standings().slice(0, 1)) T.buzz(a, [80, 40, 80, 40, 200]);
}

function standings() {
  return [...athletes].sort((p, q) => q.points - p.points || q.golds - p.golds);
}

function rematch() {
  if (demo) return toLobby();
  for (const p of players.values()) p.athlete = null;
  startMeet(false);
}

function togglePause() {
  if (screen !== 'live' || demo) return;
  paused = !paused;
  uiDirty = true;
  Sound.play('whistle');
}

function quitToLobby() {
  toLobby();
}

// ---------------------------------------------------------------- per-frame

function update(dt) {
  const {frame, live, globals} = readInputs();
  // Drop players whose pad is gone (phones keep their seat while the relay reserves it).
  for (const [id, p] of players) {
    if (live.has(id)) continue;
    const reserved = p.kind === 'phone' && window.couchJoinstick?.reserved?.(p.padIndex);
    if (!reserved && screen === 'lobby') {
      players.delete(id);
      uiDirty = true;
      T.athletes = lobbyAthletes();
    }
  }
  for (const p of players.values()) {
    if (p.athlete) p.athlete.cpuControl = !live.has(p.id);
    if (p.kind === 'phone' && live.has(p.id)) {
      const name = (window.couchJoinstick?.label(p.padIndex) || p.name).toUpperCase().slice(0, 12);
      if (name !== p.name) {
        p.name = name;
        if (p.athlete) p.athlete.name = name;
        uiDirty = true;
      }
    }
  }
  let anyHuman = false;
  for (const inp of frame.values()) {
    let player = players.get(inp.id);
    if (!player) {
      if (inp.act || inp.feet.length || inp.start || inp.taunt) {
        if (demo) { toLobby(); }
        player = join(inp);
        if (!player) continue;
        if (screen === 'lobby') continue;
      } else continue;
    }
    if (inp.any) anyHuman = true;
    handlePlayer(player, inp);
  }
  for (const g of globals) {
    if (demo) { toLobby(); continue; }
    if (g === 'start') startPressed(null);
    if (g === 'toggle' && screen === 'lobby') toggleMeet();
    if (g === 'cpu' && (screen === 'lobby' || paused)) cycleCpu();
    if (g === 'pause') togglePause();
  }
  if (paused) return;
  screenT += dt;
  T.now = (T.now ?? 0) + dt;
  idleT = anyHuman ? 0 : idleT + dt;
  switch (screen) {
    case 'lobby':
      lobbyStep(dt);
      if (players.size === 0 && idleT > 25) startMeet(true);
      break;
    case 'intro': {
      const humans = athletes.filter(a => a.human && !a.cpuControl);
      const limit = demo ? 4.5 : eventIndex === 0 ? 14 : 10;
      if (screenT > limit || (screenT > 2.5 && humans.length && humans.every(a => readySet.has(a.id)))) toLive();
      lobbyStep(dt, true);
      break;
    }
    case 'live':
      for (const a of athletes) {
        if (!a.human || a.cpuControl) {
          a.inp = {feet: [], act: false, cpu: true};
          T.event.cpu(a, dt, a.inp, T.s);
        }
      }
      tickCountdown(dt);
      T.event.update(dt, T.s);
      for (const a of athletes) a.inp = {feet: [], act: false};
      if (T.event.over(T.s)) finishEvent();
      Sound.crowd(T.hype);
      break;
    case 'results': {
      const humans = athletes.filter(a => a.human && !a.cpuControl);
      if (screenT > (demo ? 6 : 14) || (screenT > 2 && humans.length && humans.every(a => readySet.has(a.id)))) nextFromResults();
      celebrate(dt);
      break;
    }
    case 'podium':
      celebrate(dt);
      if (demo && screenT > 9) toLobby();
      break;
  }
  stepFx(dt);
  if (screen !== 'live') Sound.crowd(screen === 'podium' ? .8 : .15);
}

function handlePlayer(player, inp) {
  const a = player.athlete;
  if (inp.start) startPressed(player);
  if (inp.toggle && screen === 'lobby') toggleMeet();
  if (paused) return;
  if (inp.taunt && screen === 'lobby') {
    cycleCpu();
    return;
  }
  if (inp.taunt && a && (screen === 'live' || screen === 'lobby' || screen === 'intro' || screen === 'results' || screen === 'podium')) taunt(a);
  if (!a) return;
  if (screen === 'live') {
    a.inp.feet.push(...inp.feet);
    a.inp.act ||= inp.act;
  } else if (screen === 'lobby' || screen === 'intro') {
    for (const foot of inp.feet) warmStep(a, foot);
    if (inp.act) {
      if (screen === 'intro' && !readySet.has(a.id)) {
        readySet.add(a.id);
        Sound.play('ding');
        say(a, 'READY!', '#d4fa87', 30);
        uiDirty = true;
      } else if (a.air <= 0) {
        a.air = a.airMax = .45;
        Sound.play('jump');
      }
    }
  } else if (screen === 'results') {
    if (inp.act && !readySet.has(a.id)) {
      readySet.add(a.id);
      Sound.play('ding');
      uiDirty = true;
    }
  }
}

function startPressed(player) {
  Sound.start();
  if (screen === 'lobby') startMeet(false);
  else if (screen === 'intro') toLive();
  else if (screen === 'live') togglePause();
  else if (screen === 'results') nextFromResults();
  else if (screen === 'podium' && screenT > 2) rematch();
}

function cycleCpu(to) {
  const ids = Object.keys(CPU_LEVELS);
  cpuLevel = to ?? ids[(ids.indexOf(cpuLevel) + 1) % ids.length];
  localStorage.setItem('track-cpu', cpuLevel);
  T.cpu = CPU_LEVELS[cpuLevel];
  // Re-roll CPUs already in a meet so the change takes effect right away.
  for (const a of athletes) if (!a.human) a.skill = rand(...T.cpu.skill);
  Sound.play('tick');
  uiDirty = true;
}

function toggleMeet() {
  meetLength = meetLength === 'quick' ? 'full' : 'quick';
  localStorage.setItem('track-meet', meetLength);
  Sound.play('tick');
  uiDirty = true;
}

// Warm-up: in the lobby and intro, feet jog your athlete around and ACTION hops.
function warmStep(a, foot) {
  if (a.stun > 0) return;
  if (foot !== 3 && foot === a.lastFoot) {
    stumble(a, pick(['OOPS', 'LEFT, RIGHT!', 'ALTERNATE!']));
    return;
  }
  a.lastFoot = foot === 3 ? 1 : foot;
  a.v += (11 - a.v) * .12;
  if (Math.random() < .3) Sound.play('step');
}

function lobbyStep(dt, intro = false) {
  for (const a of T.athletes) {
    if (!intro && !a.human && !a.cpuControl) continue;
    if (intro && (!a.human || a.cpuControl)) {
      // CPUs bounce on the spot during the briefing.
      a.v = 0;
      a.cycle += dt * 6;
    }
    a.stun = Math.max(0, a.stun - dt);
    a.tumble = Math.max(0, a.tumble - dt);
    a.flex = Math.max(0, a.flex - dt);
    a.v -= a.v * 1.2 * dt;
    a.x += a.v * dt;
    a.cycle += a.v * dt * 1.55;
    if (a.x > 36) a.x -= intro ? 11 : 38;
    if (a.air > 0) {
      a.air = Math.max(0, a.air - dt);
      a.h = Math.sin(Math.PI * (1 - a.air / a.airMax)) * 1.1;
    } else a.h = 0;
  }
}

function celebrate(dt) {
  for (const a of athletes) {
    a.flex = Math.max(0, a.flex - dt);
    a.v = 0;
    a.cycle += dt * 4;
  }
}

// ---------------------------------------------------------------- drawing

function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale * devicePixelRatio, 0, 0, scale * devicePixelRatio, 0, 0);
  const shake = T.shake > 0 ? [rand(-T.shake, T.shake), rand(-T.shake, T.shake)] : [0, 0];
  ctx.translate(...shake);
  T.scene = makeScene();
  const sc = T.scene;
  Art.stadium(ctx, sc.L * sc.ppm, T.now ?? 0, Math.max(T.hype, screen === 'podium' ? .9 : .15));
  if (screen === 'live' || screen === 'results') {
    T.event.draw(ctx, sc, T.s);
    drawFx(ctx, sc);
    if (screen === 'live') drawHud(sc);
  } else if (screen === 'podium') {
    drawPodium();
  } else {
    Art.lanes(ctx, sc, {markEvery: 0});
    for (let lane = 0; lane < sc.n; lane++) {
      const a = T.athletes.find(o => o.lane === lane);
      if (!a) {
        ctx.font = `italic 800 ${Math.round(sc.laneH * .38)}px ${FONT}`;
        ctx.fillStyle = 'rgba(255,255,255,.25)';
        ctx.textBaseline = 'middle';
        ctx.fillText(screen === 'lobby' ? 'OPEN LANE · CPU WILL RUN' : '', 60, sc.ground(lane) - sc.laneH * .3);
        continue;
      }
      let pose = poseFor(a);
      if (screen === 'intro' && (!a.human || a.cpuControl)) pose = {...pose, mode: 'jog', cycle: a.cycle};
      if (screen === 'intro' && readySet.has(a.id) && a.v < .6 && !a.flex) pose = {...pose, mode: 'cheer'};
      const {px} = drawAthlete(ctx, sc, a, pose);
      nameTag(ctx, sc, a, px, screen === 'intro' && readySet.has(a.id) ? '✓ READY' : '');
    }
    drawFx(ctx, sc);
  }
  drawShouts(ctx);
  if (screen === 'live' && !T.go) {
    const text = countdownText();
    if (text) Art.shout(ctx, W / 2, 640, text, text === 'SET…' ? '#ffd23f' : '#fff', 140, 1, -.03);
  }
}

function drawHud(sc) {
  const ev = T.event;
  ctx.fillStyle = 'rgba(18,13,31,.82)';
  ctx.beginPath();
  ctx.roundRect(28, 24, 640, 92, 14);
  ctx.fill();
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = '#d4fa87';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`EVENT ${eventIndex + 1} OF ${program.length} · ${ev.kicker}`, 48, 56);
  ctx.font = `italic 900 48px ${FONT}`;
  ctx.fillStyle = '#fff1d7';
  ctx.fillText(ev.name.toUpperCase(), 46, 102);
  const right = [];
  if (ev.status) right.push(ev.status(T.s));
  else if (T.go) right.push(T.goTime.toFixed(1) + ' s');
  if (T.twist) right.push(T.twist.name);
  if (right.length) {
    ctx.font = `italic 900 40px ${FONT}`;
    const widths = right.map(t => ctx.measureText(t).width + 40);
    let x = W - 28;
    right.forEach((t, i) => {
      const w = widths[i];
      x -= w;
      ctx.fillStyle = i === 1 ? T.twist.color : 'rgba(18,13,31,.82)';
      ctx.beginPath();
      ctx.roundRect(x, 34, w, 66, 12);
      ctx.fill();
      ctx.fillStyle = i === 1 ? '#120d1f' : '#fff1d7';
      ctx.fillText(t, x + 20, 82);
      x -= 12;
    });
  }
  // Bottom chips: every athlete, their colour and how they are doing.
  const order = [...athletes].sort((p, q) => q.points - p.points || p.lane - q.lane);
  const chipW = Math.min(300, (W - 56 - (order.length - 1) * 10) / order.length);
  order.forEach((a, i) => {
    const x = 28 + i * (chipW + 10);
    const y = 958;
    ctx.fillStyle = 'rgba(18,13,31,.85)';
    ctx.beginPath();
    ctx.roundRect(x, y, chipW, 96, 12);
    ctx.fill();
    ctx.fillStyle = a.color;
    ctx.fillRect(x, y + 10, 8, 76);
    ctx.font = `800 26px ${FONT}`;
    ctx.fillStyle = '#fff1d7';
    ctx.fillText(fit(a.name + (a.human ? '' : ' · CPU') + (a.cpuControl && a.human ? ' (AFK)' : ''), chipW - 30), x + 20, y + 36);
    ctx.font = `italic 900 34px ${FONT}`;
    ctx.fillStyle = a.color;
    ctx.fillText(ev.readout(a), x + 20, y + 76);
    ctx.font = `800 20px ${FONT}`;
    ctx.fillStyle = 'rgba(255,241,215,.6)';
    ctx.textAlign = 'right';
    ctx.fillText(a.points + ' PTS', x + chipW - 12, y + 76);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.fillRect(x + 20, y + 84, chipW - 34, 5);
    ctx.fillStyle = a.color;
    ctx.fillRect(x + 20, y + 84, (chipW - 34) * ev.progress(a), 5);
  });
}

function fit(text, width) {
  if (ctx.measureText(text).width <= width) return text;
  while (text.length > 1 && ctx.measureText(text + '…').width > width) text = text.slice(0, -1);
  return text + '…';
}

function drawPodium() {
  const sc = T.scene;
  ctx.fillStyle = '#3f8f4a';
  ctx.fillRect(0, 400, W, H - 400);
  const order = standings();
  const blocks = [[0, 960, 300], [1, 700, 220], [2, 1220, 160]];
  for (const [rank, x, hgt] of blocks) {
    const a = order[rank];
    if (!a) continue;
    const top = 900 - hgt;
    ctx.fillStyle = ['#ffd23f', '#d9dde4', '#e0975a'][rank];
    ctx.beginPath();
    ctx.roundRect(x - 120, top, 240, hgt, 10);
    ctx.fill();
    ctx.font = `italic 900 90px ${FONT}`;
    ctx.fillStyle = 'rgba(18,13,31,.6)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(rank + 1), x, top + hgt / 2 + 10);
    ctx.textAlign = 'left';
    const jump = Math.abs(Math.sin((T.now ?? 0) * 5 + rank)) * (rank === 0 ? 30 : 14);
    Art.athlete(ctx, x, top - jump, 1.8, a, {mode: a.flex > 0 ? 'flex' : 'cheer', face: 'happy', t: T.now, big: 1, legs: 1, cycle: a.cycle});
    Art.label(ctx, x, top + 30, a.name, '#120d1f', {size: 30, bg: 'rgba(255,255,255,.85)'});
  }
  const spots = [520, 1400, 400, 1520, 280];
  order.slice(3).forEach((a, i) => {
    Art.athlete(ctx, spots[i] ?? 160, 960, 1.1, a, {mode: a.flex > 0 ? 'flex' : 'sad', face: 'sad', t: T.now, cycle: a.cycle});
    Art.label(ctx, spots[i] ?? 160, 990, a.name, a.color, {size: 22});
  });
  // Confetti.
  for (let i = 0; i < 90; i++) {
    const x = (hash(i) * W + (T.now ?? 0) * 40 * (hash(i + 9) - .5)) % W;
    const y = ((hash(i + 3) * H + (T.now ?? 0) * (120 + hash(i + 5) * 120)) % (H + 40)) - 20;
    ctx.fillStyle = LANE_COLORS[i % 8];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((T.now ?? 0) * 3 + i);
    ctx.fillRect(-6, -3, 12, 6);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- DOM overlays

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, onclick, className = '') {
  const b = el('button', className, text);
  b.type = 'button';
  b.onclick = () => { Sound.start(); onclick(); };
  return b;
}

function renderUi() {
  const key = [screen, paused, demo, meetLength, cpuLevel, players.size, [...players.values()].map(p => p.name).join(), readySet.size, eventIndex,
    window.couchJoinstick?.code ?? ''].join('|');
  if (!uiDirty && key === renderKey) return;
  uiDirty = false;
  renderKey = key;
  ui.replaceChildren();
  ui.dataset.screen = screen;
  if (screen === 'lobby') ui.append(lobbyUi());
  if (screen === 'intro') ui.append(introUi());
  if (screen === 'results') ui.append(resultsUi());
  if (screen === 'podium') ui.append(podiumUi());
  if (demo) ui.append(el('div', 'demo-banner', 'CPU DEMO · Tap JOIN on a phone or press A / D to play'));
  if (paused) {
    const box = el('div', 'pause');
    box.append(el('h2', '', 'PAUSED'), el('p', '', 'Any phone can tap Resume.'),
      button('Resume', togglePause, 'primary'), button(`CPUs: ${T.cpu.name} ▸`, () => cycleCpu()), button('Quit to lobby', quitToLobby));
    const all = el('a', 'button-link', 'All games');
    all.href = '../';
    box.append(all);
    ui.append(box);
  }
}

function lobbyUi() {
  const root = el('div', 'lobby');
  const brand = el('div', 'brand');
  const h1 = el('h1');
  h1.append('BLITZ ', el('em', '', 'TRACK'));
  brand.append(h1, el('p', 'tagline', 'The silliest track meet on the couch. 1–8 athletes, every lane filled.'));
  root.append(brand);
  const invite = window.couchJoinstick?.invite?.();
  const join = el('div', 'join-card');
  if (invite) {
    if (invite.qrImage) {
      const img = el('img');
      img.src = invite.qrImage;
      img.alt = 'QR code to join on your phone';
      join.append(img);
    }
    const text = el('div');
    text.append(el('small', '', 'JOIN ON YOUR PHONE'), el('strong', 'code', invite.code));
    if (invite.inviteUrl) text.append(el('span', 'url', invite.inviteUrl.replace(/^https?:\/\//, '').replace(/\?.*$/, '')));
    text.append(el('span', '', 'Scan, then tap JOIN.'));
    join.append(text);
  } else {
    const text = el('div');
    text.append(el('small', '', 'NO PHONE ROOM YET'), el('span', '', 'Open a room from the Couch Party lobby, or play on the keyboard below.'));
    join.append(text);
  }
  root.append(join);
  const bottom = el('div', 'lobby-bottom');
  const how = el('div', 'how');
  for (const [k, v] of [['LEFT + RIGHT', 'Run. Alternate feet, same foot twice and you trip.'], ['ACTION', 'Jump, dive, throw. The button tells you which.'], ['HONK', 'Show off for the crowd. Costs you a step.']]) {
    const row = el('div', 'how-row');
    row.append(el('b', '', k), el('span', '', v));
    how.append(row);
  }
  bottom.append(how);
  const start = el('div', 'start-card');
  const length = el('div', 'meet-toggle');
  for (const [id, label, detail] of [['quick', 'Quick meet', '4 events · ~5 min'], ['full', 'Full meet', '7 events · ~9 min']]) {
    const b = button('', () => { if (meetLength !== id) toggleMeet(); }, meetLength === id ? 'on' : '');
    b.append(el('strong', '', label), el('small', '', detail));
    b.setAttribute('aria-pressed', String(meetLength === id));
    length.append(b);
  }
  const cpus = el('div', 'cpu-toggle');
  cpus.append(el('span', '', 'CPUs'));
  for (const level of Object.values(CPU_LEVELS)) {
    const b = button(level.name, () => cycleCpu(level.id), cpuLevel === level.id ? 'on' : '');
    b.setAttribute('aria-pressed', String(cpuLevel === level.id));
    cpus.append(b);
  }
  const count = players.size;
  start.append(length, cpus,
    button(count ? `Start meet · ${count} athlete${count > 1 ? 's' : ''}` : 'Watch a CPU demo', () => count ? startMeet(false) : startMeet(true), 'primary big'),
    el('p', 'small', count ? `${Math.max(0, MIN_LANES - count)} CPU${MIN_LANES - count === 1 ? '' : 's'} fill the other lanes. Any phone can tap START.` : 'Keyboard: A / D run, W action, S honk. Arrows for player 2. C changes CPUs, Enter starts.'));
  bottom.append(start);
  root.append(bottom);
  return root;
}

function introUi() {
  const ev = T.event;
  const root = el('div', 'intro');
  const card = el('div', 'intro-card');
  card.append(el('small', 'kicker', `EVENT ${eventIndex + 1} OF ${program.length} · ${ev.kicker}`), el('h2', '', ev.name));
  const list = el('ol', 'how-list');
  for (const line of ev.how) list.append(el('li', '', line));
  card.append(list);
  if (T.twist) {
    const twist = el('div', 'twist');
    twist.style.setProperty('--twist', T.twist.color);
    twist.append(el('small', '', ev.finale ? 'FINALE TWIST' : 'TWIST'), el('strong', '', T.twist.name), el('span', '', T.twist.text));
    card.append(twist);
  } else if (eventIndex > 0) {
    const twist = el('div', 'twist none');
    twist.append(el('small', '', 'TWIST'), el('strong', '', 'NONE. SUSPICIOUS.'), el('span', '', 'A normal event. Enjoy it while it lasts.'));
    card.append(twist);
  }
  const humans = athletes.filter(a => a.human);
  const ready = el('div', 'ready-row');
  if (humans.length) {
    for (const a of humans) {
      const chip = el('span', readySet.has(a.id) ? 'chip on' : 'chip', (readySet.has(a.id) ? '✓ ' : '') + a.name);
      chip.style.setProperty('--c', a.color);
      ready.append(chip);
    }
    ready.append(el('em', '', 'Tap ACTION when you’re ready. Practise running now!'));
  }
  card.append(ready, button('Go!', toLive, 'primary'));
  root.append(card);
  return root;
}

function resultsUi() {
  const ev = T.event;
  const root = el('div', 'results');
  const left = el('section', 'panel');
  left.append(el('small', 'kicker', `EVENT ${eventIndex + 1} OF ${program.length}${ev.finale ? ' · DOUBLE POINTS' : ''}`), el('h2', '', ev.name + ' results'));
  const list = el('ol', 'rank');
  for (const r of lastRank) {
    const li = el('li', r.place <= 3 ? 'medal m' + r.place : '');
    li.style.setProperty('--c', r.a.color);
    li.append(el('b', 'place', r.place <= 3 ? ['🥇', '🥈', '🥉'][r.place - 1] : ordinal(r.place)), el('span', 'name', r.a.name),
      el('span', 'res', r.text), el('strong', 'pts', '+' + r.points));
    list.append(li);
  }
  left.append(list);
  const right = el('section', 'panel');
  right.append(el('small', 'kicker', 'MEET STANDINGS'), el('h2', '', eventIndex + 1 < program.length ? 'Overall' : 'Final standings'));
  const table = el('ol', 'standings');
  const order = standings();
  const top = Math.max(1, order[0]?.points ?? 1);
  for (const a of order) {
    const li = el('li');
    li.style.setProperty('--c', a.color);
    li.style.setProperty('--w', (a.points / top * 100).toFixed(1) + '%');
    li.append(el('span', 'name', a.name + (a.human ? '' : ' · CPU')), el('strong', '', a.points));
    table.append(li);
  }
  right.append(table);
  const next = el('p', 'next');
  next.textContent = eventIndex + 1 < program.length ? `Next up: ${EVENTS[program[eventIndex + 1]].name}. Tap ACTION when ready.` : 'Medal ceremony next!';
  right.append(next, button(eventIndex + 1 < program.length ? 'Next event' : 'Medal ceremony', nextFromResults, 'primary'));
  root.append(left, right);
  return root;
}

function podiumUi() {
  const order = standings();
  const root = el('div', 'podium');
  const head = el('div', 'champ');
  head.append(el('small', 'kicker', 'MEET CHAMPION'), el('h2', '', order[0]?.name ?? '—'), el('p', '', `${order[0]?.points ?? 0} points · ${order[0]?.golds ?? 0} gold${order[0]?.golds === 1 ? '' : 's'}`));
  root.append(head);
  const awards = el('div', 'awards');
  const defs = [
    ['stumbles', 'Two Left Feet', n => `${n} trip${n > 1 ? 's' : ''}`],
    ['fouls', 'Red Flag Collector', n => `${n} fouls`],
    ['faceplants', 'Faceplant Champion', n => `${n} faceplants`],
    ['pecks', 'Goose Food', n => `pecked ${n}×`],
    ['splashes', 'Splash Zone', n => `${n} splashes`],
    ['hurdles', 'Hurdle Destroyer', n => `${n} hurdles flattened`],
    ['taunts', 'Biggest Show-off', n => `${n} honks`],
    ['crowd', 'Nacho Assassin', n => `${n} into the crowd`],
    ['blimps', 'Blimp Popper', n => `${n} blimp${n > 1 ? 's' : ''}`],
    ['falseStarts', 'Too Eager', n => `${n} false start${n > 1 ? 's' : ''}`],
  ];
  const found = [];
  for (const [key, title, text] of defs) {
    const best = [...athletes].sort((p, q) => (q.stats[key] ?? 0) - (p.stats[key] ?? 0))[0];
    const n = best?.stats[key] ?? 0;
    if (n > 0) found.push({title, who: best, text: text(n), human: best.human});
  }
  found.sort((p, q) => q.human - p.human);
  for (const f of found.slice(0, 4)) {
    const card = el('div', 'award');
    card.style.setProperty('--c', f.who.color);
    card.append(el('small', '', f.title), el('strong', '', f.who.name), el('span', '', f.text));
    awards.append(card);
  }
  root.append(awards);
  const table = el('ol', 'final-table');
  order.forEach((a, i) => {
    const li = el('li');
    li.style.setProperty('--c', a.color);
    li.append(el('b', '', ordinal(i + 1)), el('span', '', a.name), el('strong', '', a.points));
    table.append(li);
  });
  root.append(table);
  const buttons = el('div', 'buttons');
  buttons.append(button('Rematch', rematch, 'primary'), button('Change players', toLobby));
  if (window.couchJoinstick?.backToLobby) buttons.append(button('Next game', () => window.couchJoinstick.backToLobby()));
  const link = el('a', 'button-link', 'All games');
  link.href = '../';
  buttons.append(link);
  root.append(buttons, el('p', 'small', 'Phones: START for a rematch.'));
  return root;
}

// ---------------------------------------------------------------- phones

function describePhones() {
  const out = {};
  for (const p of players.values()) {
    if (p.kind !== 'phone') continue;
    const a = p.athlete;
    const d = {screen, name: p.name, color: a?.color ?? '#d4fa87', feet: false, action: null, hot: false, taunt: true, start: null, toggle: null, note: '', title: ''};
    if (screen === 'lobby') {
      d.title = 'Warm up!';
      d.feet = true;
      d.action = 'HOP';
      d.start = 'START MEET';
      d.toggle = meetLength === 'quick' ? 'Quick meet ▸' : 'Full meet ▸';
      d.honk = `CPUs: ${T.cpu.name} ▸`;
      d.note = 'Mash LEFT / RIGHT to jog on the TV. Alternate feet!';
    } else if (!a) {
      d.title = 'You’re in!';
      d.note = 'You join at the next event.';
    } else if (screen === 'intro') {
      d.title = T.event.name;
      d.feet = true;
      d.action = readySet.has(a.id) ? null : 'READY';
      d.hot = !readySet.has(a.id);
      d.note = readySet.has(a.id) ? 'Ready! Practise your running.' : T.event.how[0];
      d.start = 'GO NOW';
    } else if (screen === 'live') {
      d.title = T.event.name;
      if (paused) {
        d.note = 'Paused';
        d.start = 'RESUME';
      } else {
        const info = T.event.phone(a, T.s);
        Object.assign(d, {feet: info.feet, action: info.action, hot: Boolean(info.hot), note: info.note ?? '', footLabel: info.footLabel});
        if (!T.go && T.falseStarts) d.note = 'Wait for GO… or false start!';
        d.start = 'PAUSE';
      }
      d.place = livePlace(a);
    } else if (screen === 'results') {
      const r = lastRank.find(x => x.a === a);
      d.title = r ? `${ordinal(r.place)} · +${r.points} pts` : 'Results';
      d.note = `Total: ${a.points} pts · ${ordinal(standings().indexOf(a) + 1)} overall`;
      d.action = readySet.has(a.id) ? null : 'READY';
      d.hot = !readySet.has(a.id);
      d.start = 'NEXT';
    } else if (screen === 'podium') {
      const place = standings().indexOf(a) + 1;
      d.title = place === 1 ? 'CHAMPION!' : `${ordinal(place)} place`;
      d.note = `${a.points} points. HONK at your friends.`;
      d.start = 'REMATCH';
    }
    out[p.padIndex] = d;
  }
  out._default = {screen: 'join', title: 'Blitz Track', note: players.size >= MAX_ATHLETES ? 'All 8 lanes are full.' : 'Tap JOIN to grab a lane.',
    join: players.size < MAX_ATHLETES};
  return out;
}

function livePlace(a) {
  if (!T.event || T.event.kind !== 'race') return '';
  const order = [...athletes].sort((p, q) => (q.done - p.done) || (p.done ? (p.result - q.result) : q.x - p.x));
  return ordinal(order.indexOf(a) + 1);
}

window.couchJoinstick?.describe(describePhones);

// ---------------------------------------------------------------- loop and layout

function resize() {
  const w = innerWidth;
  const h = innerHeight;
  scale = Math.min(w / W, h / H);
  canvas.width = Math.round(W * scale * devicePixelRatio);
  canvas.height = Math.round(H * scale * devicePixelRatio);
  canvas.style.width = W * scale + 'px';
  canvas.style.height = H * scale + 'px';
  const left = (w - W * scale) / 2;
  const top = (h - H * scale) / 2;
  canvas.style.left = ui.style.left = left + 'px';
  canvas.style.top = ui.style.top = top + 'px';
  ui.style.transform = `scale(${scale})`;
}
addEventListener('resize', resize);
resize();

$('sound').onclick = () => {
  const on = Sound.toggle();
  $('sound').setAttribute('aria-pressed', String(on));
  $('sound').textContent = on ? 'Sound on' : 'Sound off';
};
$('sound').setAttribute('aria-pressed', String(Sound.on));
$('sound').textContent = Sound.on ? 'Sound on' : 'Sound off';

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  update(dt);
  renderUi();
  draw();
  requestAnimationFrame(frame);
}

toLobby();
if (new URLSearchParams(location.search).has('demo')) startMeet(true);
requestAnimationFrame(frame);

// Test hook for automated checks.
window.blitzTrack = {
  get screen() { return screen; }, T, players, startMeet, toLobby, toLive, finishEvent, nextFromResults,
  setProgram(list) { program = list; eventIndex = 0; toIntro(); },
};

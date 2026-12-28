'use strict';

// Blitz Alpine: a silly winter games meet on one shared slope. sim.js owns the rules, art.js the
// drawing; this file owns players, phones, screens and the meet.

const $ = id => document.getElementById(id);
const canvas = $('stage');
const ctx = canvas.getContext('2d');
// Named so Player 1's phone menu (joinstick-host.js) opens for the lobby, pause and podium, but
// leaves the controller up during the briefing and the scores.
const ui = $('hud');
const MIN_SKIERS = 5;
const MAX_SKIERS = 8;
const PROGRAM = ['downhill', 'avalanche'];
const CPU_NAMES = ['POWDER PAM', 'SIR SLALOM', 'BIG STEVE', 'TURBO GRAN', 'APRÈS KEITH', 'MOGUL MIKE', 'LIL FONDUE', 'DJ FROSTBITE', 'COACH NAP', 'HELGA SEND-IT'];
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n] ?? 'th');

const players = new Map();   // input id -> {id, name, kind, padIndex, seat, joinedAt}
const padState = new Map();  // pad id -> previous button bitmask
const keyQueue = [];
const keysDown = new Set();
let screen = 'lobby';        // lobby, intro, live, results, podium
let cpuLevel = Object.hasOwn(Alpine.CPU_LEVELS, localStorage.getItem('alpine-cpu')) ? localStorage.getItem('alpine-cpu') : 'normal';
let team = [];               // everyone in the meet: name, colour, points, stats
let sim = null;              // the race, or the practice slope behind the lobby and briefing
let eventIndex = 0;
let paused = false;
let demo = false;
let screenT = 0;
let idleT = 0;
let now = 0;
let lastRank = [];
let readySet = new Set();
let pendingJoins = [];
let uiDirty = true;
let renderKey = '';
let scale = 1;
let last = performance.now();
let fx = [];
let shouts = [];
let holes = [];
let trails = new Map();
let shake = 0;
let offset = 0;              // slides the slope sideways to clear the briefing card

const buzz = (a, pattern) => {
  if (a?.human && a.padIndex >= 1000) window.couchJoinstick?.haptic?.(a.padIndex, pattern);
};

// ---------------------------------------------------------------- people

function makeSkier(lane, {name, human = false, id, padIndex = -1}) {
  return {id: id ?? 'cpu' + lane, name, human, padIndex, lane, color: COLORS[lane % 8], skin: pick(SKINS), skill: Math.random(), points: 0, golds: 0, stats: {}};
}

function cpuName(used) {
  const free = CPU_NAMES.filter(n => !used.has(n));
  const name = pick(free.length ? free : CPU_NAMES);
  used.add(name);
  return name;
}

const humansInOrder = () => [...players.values()].sort((p, q) => p.joinedAt - q.joinedAt);
const memberOf = id => team.find(a => a.id === id);
const away = a => a.human && a.away;

function fillTeam(asDemo) {
  const old = team;
  team = (asDemo ? [] : humansInOrder()).map((p, i) => {
    const a = makeSkier(i, {name: p.name, human: true, id: p.id, padIndex: p.padIndex});
    a.skin = old.find(o => o.id === p.id)?.skin ?? a.skin;
    return a;
  });
  const used = new Set();
  const total = Math.max(team.length, asDemo ? 6 : MIN_SKIERS);
  while (team.length < total) team.push(makeSkier(team.length, {name: cpuName(used)}));
}

// The lobby and briefing slope: no finish, no avalanche, endless room to practise.
function practise(list) {
  resetView();
  sim = Alpine.create('downhill', list.map(a => ({id: a.id, human: a.human, skill: a.skill})), {seed: Math.random() * 1e9, cpu: cpuLevel, practice: true});
}

function lobbyTeam() {
  const humans = humansInOrder();
  const old = team;
  team = humans.map((p, i) => Object.assign(makeSkier(i, {name: p.name, human: true, id: p.id, padIndex: p.padIndex}), {skin: old.find(o => o.id === p.id)?.skin ?? pick(SKINS)}));
  if (!team.length) for (let i = 0; i < 4; i++) team.push(makeSkier(i, {name: CPU_NAMES[i]}));
  practise(team);
}

function resetView() {
  fx = [];
  shouts = [];
  holes = [];
  trails = new Map();
  shake = 0;
}

// ---------------------------------------------------------------- input

const KEY_SETS = [
  {id: 'kb1', name: 'KEYS', left: 'KeyA', right: 'KeyD', act: 'KeyW', yodel: 'KeyS'},
  {id: 'kb2', name: 'ARROWS', left: 'ArrowLeft', right: 'ArrowRight', act: 'ArrowUp', yodel: 'ArrowDown'},
];

document.addEventListener('keydown', event => {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  Sound.start();
  const set = KEY_SETS.find(k => [k.left, k.right, k.act, k.yodel].includes(event.code));
  if (set) {
    event.preventDefault();
    if (!event.repeat) keyQueue.push({set, code: event.code});
    keysDown.add(event.code);
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    if (event.target.closest?.('button, a')) return;
    event.preventDefault();
    if (!event.repeat) keyQueue.push({global: 'start'});
  } else if (event.code === 'KeyC') keyQueue.push({global: 'cpu'});
  else if (event.code === 'KeyP' || event.code === 'Escape') keyQueue.push({global: 'pause'});
});
document.addEventListener('keyup', event => keysDown.delete(event.code));
addEventListener('blur', () => keysDown.clear());
document.addEventListener('pointerdown', () => Sound.start());

function readInputs() {
  const frame = new Map();
  const live = new Set();
  const pads = [];
  try { pads.push(...gameControllerInputs()); } catch {}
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
    const stick = phone ? 0 : pad.axes[0] ?? 0;
    frame.set(id, {
      id, phone, padIndex: pad.index,
      left: Boolean(down & (phone ? 1 << 2 : 1 << 14 | 1 << 4 | 1 << 6)) || stick < -.4,
      right: Boolean(down & (phone ? 1 << 1 : 1 << 15 | 1 << 5 | 1 << 7)) || stick > .4,
      act: Boolean(down & 1), actPress: press(1), yodel: press(1 << 3), start: press(1 << 9), cpu: press(phone ? 1 << 5 : 1 << 8),
      any: Boolean(down & ~prev),
    });
  }
  for (const id of padState.keys()) if (!live.has(id)) padState.delete(id);
  const globals = [];
  for (const set of KEY_SETS) {
    if (players.has(set.id)) live.add(set.id);
    frame.set(set.id, {id: set.id, keyboard: true, name: set.name, left: keysDown.has(set.left), right: keysDown.has(set.right), act: keysDown.has(set.act)});
  }
  for (const k of keyQueue.splice(0)) {
    if (k.global) { globals.push(k.global); continue; }
    const inp = frame.get(k.set.id);
    inp.any = true;
    if (k.code === k.set.act) inp.act = inp.actPress = true;
    if (k.code === k.set.yodel) inp.yodel = true;
  }
  return {frame, live, globals};
}

function padName(inp) {
  if (inp.keyboard) return inp.name;
  if (inp.phone) return (window.couchJoinstick?.label(inp.padIndex) || 'PHONE').toUpperCase().slice(0, 12);
  return 'PAD ' + (inp.padIndex + 1);
}

function join(inp) {
  if (players.size >= MAX_SKIERS) return null;
  const player = {id: inp.id, name: padName(inp), kind: inp.keyboard ? 'keys' : inp.phone ? 'phone' : 'pad', padIndex: inp.padIndex ?? -1, joinedAt: performance.now()};
  players.set(inp.id, player);
  Sound.play('tada');
  if (screen === 'lobby') lobbyTeam();
  else pendingJoins.push(player);
  uiDirty = true;
  return player;
}

// ---------------------------------------------------------------- meet flow

function show(next) {
  screen = next;
  screenT = 0;
  paused = false;
  readySet = new Set();
  uiDirty = true;
}

function toLobby() {
  demo = false;
  idleT = 0;
  pendingJoins = [];
  lobbyTeam();
  show('lobby');
}

function startMeet(asDemo = false) {
  demo = asDemo;
  pendingJoins = [];
  fillTeam(asDemo);
  eventIndex = 0;
  toIntro();
}

// Late joiners take over a CPU, points and all, or an empty spot.
function applyJoins() {
  for (const p of pendingJoins.splice(0)) {
    if (!players.has(p.id)) continue;
    const cpu = team.find(a => !a.human);
    if (cpu) Object.assign(cpu, {human: true, id: p.id, padIndex: p.padIndex, name: p.name});
    else if (team.length < MAX_SKIERS) team.push(makeSkier(team.length, {name: p.name, human: true, id: p.id, padIndex: p.padIndex}));
  }
}

const eventNow = () => Alpine.EVENTS[PROGRAM[eventIndex]];

function toIntro() {
  applyJoins();
  practise(team);
  show('intro');
  Sound.play('fanfare');
}

function toLive() {
  resetView();
  sim = Alpine.create(PROGRAM[eventIndex], team.map(a => ({id: a.id, human: a.human, skill: a.skill})), {seed: Math.random() * 1e9, cpu: cpuLevel});
  show('live');
}

function finishEvent() {
  lastRank = Alpine.award(Alpine.rank(sim), sim.event.mult).map(r => ({...r, a: memberOf(r.p.id)}));
  for (const r of lastRank) {
    r.a.points += r.points;
    if (r.place === 1) r.a.golds++;
    for (const [key, n] of Object.entries(r.p.stats)) r.a.stats[key] = (r.a.stats[key] ?? 0) + n;
    buzz(r.a, r.place === 1 ? [60, 40, 60, 40, 160] : 40);
  }
  show('results');
  Sound.play(lastRank[0].a.human ? 'fanfare' : 'tada');
}

function nextFromResults() {
  if (eventIndex + 1 < PROGRAM.length) {
    eventIndex++;
    toIntro();
  } else {
    resetView();
    show('podium');
    Sound.play('fanfare');
    setTimeout(() => Sound.play('roar'), 600);
    buzz(standings()[0], [80, 40, 80, 40, 200]);
  }
}

const standings = () => [...team].sort((p, q) => q.points - p.points || q.golds - p.golds);

function togglePause() {
  if (screen !== 'live' || demo) return;
  paused = !paused;
  uiDirty = true;
  Sound.play('whistle');
}

function cycleCpu(to) {
  const ids = Object.keys(Alpine.CPU_LEVELS);
  cpuLevel = to ?? ids[(ids.indexOf(cpuLevel) + 1) % ids.length];
  localStorage.setItem('alpine-cpu', cpuLevel);
  if (sim) sim.cpu = Alpine.CPU_LEVELS[cpuLevel];
  Sound.play('tick');
  uiDirty = true;
}

function startPressed() {
  Sound.start();
  if (screen === 'lobby') startMeet(players.size === 0);
  else if (screen === 'intro') toLive();
  else if (screen === 'live') togglePause();
  else if (screen === 'results') nextFromResults();
  else if (screen === 'podium' && screenT > 2) demo ? toLobby() : startMeet(false);
}

// ---------------------------------------------------------------- per-frame

function update(dt) {
  const {frame, live, globals} = readInputs();
  for (const [id, p] of players) {
    const a = memberOf(id);
    if (a) a.away = !live.has(id);
    if (!live.has(id)) {
      // Phones keep their seat while the relay reserves it.
      if (screen === 'lobby' && !(p.kind === 'phone' && window.couchJoinstick?.reserved?.(p.padIndex))) {
        players.delete(id);
        lobbyTeam();
        uiDirty = true;
      }
    } else if (p.kind === 'phone') {
      const name = (window.couchJoinstick?.label(p.padIndex) || p.name).toUpperCase().slice(0, 12);
      if (name !== p.name) {
        p.name = name;
        if (a) a.name = name;
        uiDirty = true;
      }
    }
  }
  let anyHuman = false;
  for (const inp of frame.values()) {
    if (inp.any) anyHuman = true;
    if (!players.has(inp.id)) {
      // Phones that came along from the party lobby are in straight away; anything else presses a button.
      if (!inp.any && !(inp.phone && screen === 'lobby' && players.size < MAX_SKIERS)) continue;
      if (demo) toLobby();
      join(inp);
      continue; // The press that joins does nothing else.
    }
    handlePlayer(inp);
  }
  for (const g of globals) {
    if (demo) { toLobby(); continue; }
    if (g === 'start') startPressed();
    if (g === 'cpu' && (screen === 'lobby' || paused)) cycleCpu();
    if (g === 'pause') togglePause();
  }
  if (paused) return;
  screenT += dt;
  now += dt;
  idleT = anyHuman ? 0 : idleT + dt;
  const waitingFor = team.filter(a => a.human && !a.away);
  const allReady = waitingFor.length && waitingFor.every(a => readySet.has(a.id));
  if (screen === 'lobby' && players.size === 0 && idleT > 25) startMeet(true);
  if (screen === 'intro' && (screenT > (demo ? 4.5 : 16) || (screenT > 1.5 && allReady))) toLive();
  if (screen === 'results' && (screenT > (demo ? 6 : 16) || (screenT > 1.5 && allReady))) nextFromResults();
  if (screen === 'podium' && demo && screenT > 9) toLobby();
  if (screen === 'lobby' || screen === 'intro' || screen === 'live') {
    for (const p of sim.skiers) p.cpuControl = Boolean(memberOf(p.id)?.away);
    if (screen === 'live' && !sim.go && Math.ceil(-sim.t) !== Math.ceil(-(sim.t + dt))) Sound.play('beep', sim.t + dt >= 0);
    Alpine.step(sim, dt);
    readEvents();
    leaveTrails();
    const lead = screen === 'live' && sim.event.id === 'avalanche' ? closest() : 99;
    if (screen === 'live' && sim.go) Sound.music(dt, lead < 90 ? 150 + Alpine.clamp(16 - lead, 0, 12) * 7 : 132);
    if (screen === 'live' && sim.over) finishEvent();
  }
  stepFx(dt);
  Sound.crowd(screen === 'podium' ? .8 : screen === 'live' && sim.firstDone !== null ? .7 : .1);
}

// How near the avalanche is to the nearest human, for the music and the phones.
function closest() {
  const list = sim.skiers.filter(p => Alpine.active(p) && p.human && !p.cpuControl);
  return list.length ? Math.min(...list.map(p => p.y - sim.front)) : 99;
}

function handlePlayer(inp) {
  if (inp.start) { startPressed(); return; }
  if (inp.cpu && (screen === 'lobby' || paused)) cycleCpu();
  const a = memberOf(inp.id);
  if (paused || !a) return;
  if (inp.actPress && (screen === 'intro' || screen === 'results') && !readySet.has(a.id)) {
    readySet.add(a.id);
    Sound.play('ding');
    uiDirty = true;
  }
  if (screen === 'results' || screen === 'podium') {
    if (inp.yodel) { a.cheer = now + 1; Sound.play('yodel', a.lane); }
    return;
  }
  const p = sim.skiers.find(o => o.id === inp.id);
  if (!p) return;
  p.in.left = inp.left;
  p.in.right = inp.right;
  p.in.act = inp.act;
  p.in.yodel ||= Boolean(inp.yodel);
}

// ---------------------------------------------------------------- effects

function say(p, text, color = '#fff', size = 34) {
  fx.push({kind: 'text', x: p.x, y: p.y - 3.6, vy: p.buried ? 6 : p.v * .75, text, color, size, life: 1.1, max: 1.1});
}

function puff(x, y, color, count = 12, speed = 7) {
  for (let i = 0; i < count; i++) fx.push({kind: 'dot', x, y, vx: rand(-speed, speed), vy: rand(-speed, speed), color, life: rand(.3, .8), max: .8, r: rand(4, 12)});
}

function shout(text, color = '#fff', size = 120, life = 1.2) {
  shouts.push({text, color, size, life, max: life});
}

function stepFx(dt) {
  for (const f of fx) {
    f.life -= dt;
    f.x += (f.vx ?? 0) * dt;
    f.y += f.vy * dt;
  }
  fx = fx.filter(f => f.life > 0);
  for (const s of shouts) s.life -= dt;
  shouts = shouts.filter(s => s.life > 0);
  shake = Math.max(0, shake - dt * 34);
  for (const o of sim?.things ?? []) if (o.shake) o.shake = Math.max(0, o.shake - dt);
}

function readEvents() {
  const loud = screen === 'live';
  const play = (name, arg) => { if (loud || Math.random() < .25) Sound.play(name, arg); };
  for (const e of sim.events.splice(0)) {
    const p = e.p, a = p && memberOf(p.id);
    if (e.type === 'go') shout('GO!', '#8fe3ff', 200, .9);
    if (!a) continue;
    if (e.type === 'crash') {
      say(p, pick(['BONK!', 'TIMBER!', 'OOF!', 'HELLO TREE', 'NOPE']), '#ffd23f', 40);
      puff(p.x, p.y, '#fff', 18);
      holes.push({x: p.x, y: p.y + .8, a: rand(-.6, .6)});
      if (holes.length > 40) holes.shift();
      if (loud && a.human) shake = Math.max(shake, 7);
      play('thud');
      buzz(a, [70, 40, 90]);
    } else if (e.type === 'snowman') {
      say(p, pick(['SORRY, FROSTY', 'POOF!', 'HE HAD A FAMILY']), '#fff');
      puff(e.x, e.y, '#fff', 24, 9);
      play('poof');
      buzz(a, 50);
    } else if (e.type === 'jump') {
      say(p, pick(['WHEEE!', 'BIG AIR!', 'YEET!']), '#ffd23f');
      play('boing');
      buzz(a, 30);
    } else if (e.type === 'land') {
      puff(p.x, p.y, '#fff', 8, 4);
      play('crunch');
      buzz(a, 35);
    } else if (e.type === 'ice') {
      say(p, 'ZOOM!', '#7fdcff');
      play('whoosh');
    } else if (e.type === 'bump') {
      const other = memberOf(e.other.id);
      say(e.other, e.hard ? 'SHOVED!' : 'BUMP', a.color, e.hard ? 40 : 26);
      puff((p.x + e.other.x) / 2, p.y, '#fff', e.hard ? 12 : 5, 5);
      play('bonk');
      buzz(a, 25);
      buzz(other, e.hard ? 80 : 35);
    } else if (e.type === 'yodel') {
      say(p, 'YODEL-AY-HEE-HOO!', a.color, 40);
      if (loud || a.human) Sound.play('yodel', a.lane);
      if (loud && sim.event.id === 'avalanche') {
        shout('THE MOUNTAIN HEARD ' + a.name, a.color, 64, 1.3);
        shake = 16;
        Sound.play('rumble');
        for (const o of sim.skiers) if (Alpine.active(o)) buzz(memberOf(o.id), 90);
      }
    } else if (e.type === 'rescue') {
      say(p, pick(['GOOD DOG!', 'TAXI!', 'WOOF!']), '#fff');
      play('woof');
      buzz(a, [30, 30, 30]);
    } else if (e.type === 'buried') {
      shout(a.name + ' IS BURIED', a.color, 84, 1.3);
      puff(p.x, p.y, '#fff', 30, 12);
      shake = 14;
      Sound.play('rumble');
      if (a.human) Sound.play('trombone');
      buzz(a, [200, 60, 200]);
    } else if (e.type === 'throw') play('swing');
    else if (e.type === 'splat') {
      say(p, 'SPLAT!', memberOf(e.by.id).color, 40);
      puff(p.x, p.y, '#fff', 14);
      play('splat');
      buzz(a, 90);
      buzz(memberOf(e.by.id), 40);
    } else if (e.type === 'finish') {
      const place = Alpine.livePlace(sim, p);
      say(p, ordinal(place) + '!', '#ffd23f', 54);
      if (place === 1) { shout(a.name + ' WINS!', a.color, 130, 1.8); Sound.play('roar'); }
      Sound.play('ding');
      buzz(a, [60, 40, 60]);
    }
  }
}

function leaveTrails() {
  for (const p of sim.skiers) {
    if (!trails.has(p.id)) trails.set(p.id, []);
    const list = trails.get(p.id);
    const end = list.at(-1);
    const off = p.air > 0 || p.buried || p.rescue > 0 || p.crash > 0;
    if (off) { if (end) list.push(null); } else if (!end || Math.hypot(end.x - p.x, end.y - p.y) > .7) list.push({x: p.x, y: p.y});
    if (off && list.length > 1 && !list.at(-2)) list.pop();
    while (list.length > 90) list.shift();
  }
}

// ---------------------------------------------------------------- drawing

function draw() {
  ctx.setTransform(scale * devicePixelRatio, 0, 0, scale * devicePixelRatio, 0, 0);
  if (screen === 'podium') { drawPodium(); return; }
  if (shake > 0) ctx.translate(rand(-shake, shake), rand(-shake, shake));
  offset += ((screen === 'intro' ? 430 : 0) - offset) * .12;
  const X = x => W / 2 + offset + x * PPM;
  const Y = y => (y - sim.cam) * PPM;
  const racing = sim.event.id === 'downhill' && !sim.practice;
  Art.slope(ctx, sim.cam, offset, racing ? sim.event.length : undefined);

  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(110,135,210,.42)';
  for (const list of trails.values()) for (const side of [-.42, .42]) {
    ctx.beginPath();
    let pen = false;
    for (const q of list) {
      if (!q) { pen = false; continue; }
      if (pen) ctx.lineTo(X(q.x + side), Y(q.y)); else ctx.moveTo(X(q.x + side), Y(q.y));
      pen = true;
    }
    ctx.stroke();
  }
  // Skier-shaped holes.
  ctx.fillStyle = 'rgba(88,112,190,.6)';
  for (const h of holes) {
    ctx.save();
    ctx.translate(X(h.x), Y(h.y));
    ctx.rotate(h.a);
    ctx.beginPath();
    ctx.arc(0, -22, 11, 0, Math.PI * 2);
    ctx.roundRect(-11, -14, 22, 32, 8);
    ctx.roundRect(-32, -10, 64, 9, 4);
    ctx.roundRect(-14, 14, 9, 28, 4);
    ctx.roundRect(5, 14, 9, 28, 4);
    ctx.fill();
    ctx.restore();
  }
  for (const o of sim.things) if (!o.gone) {
    if (o.kind === 'ramp') Art.ramp(ctx, X(o.x), Y(o.y), o.r * PPM);
    if (o.kind === 'ice') Art.ice(ctx, X(o.x), Y(o.y), o.r * PPM);
  }

  const live = screen === 'live';
  const standing = [...Art.forest(sim.cam), ...sim.things.filter(o => !o.gone && (o.kind === 'tree' || o.kind === 'snowman')),
    ...sim.skiers.filter(p => !p.buried).map(p => ({kind: 'skier', p, y: p.y}))].sort((a, b) => a.y - b.y);
  for (const o of standing) {
    if (o.kind === 'pine') Art.tree(ctx, X(o.x), Y(o.y), o.s, o.look);
    else if (o.kind === 'tree') Art.tree(ctx, X(o.x), Y(o.y), .82, o.look, o.shake);
    else if (o.kind === 'snowman') Art.snowman(ctx, X(o.x), Y(o.y), .8);
    else if (o.kind === 'sign') Art.sign(ctx, X(o.x), Y(o.y), o.text);
    else drawSkier(o.p, X, Y);
  }
  if (racing) drawFinish(X, Y);

  if (live && sim.event.id === 'avalanche') {
    Art.avalanche(ctx, Y(sim.front), now, Alpine.clamp(sim.surge / 5, 0, 1));
    for (const p of sim.skiers) if (p.buried) {
      const a = memberOf(p.id), y = Y(sim.front) + Math.sin(now * 6 + a.lane) * 6 - 6;
      Art.skier(ctx, X(p.x), y, .82, a, {t: now, skis: false, happy: p.ballCool > 1.2});
      if (p.ballCool <= 0) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#8fa4dc'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(p.x) + 30, y - 24, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      Art.label(ctx, X(p.x), y + 20, a.name, a.color, {size: 18});
    }
    for (const b of sim.balls) {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = memberOf(b.by.id).color;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(X(b.x), Y(b.y), 17, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
  for (const f of fx) {
    if (f.kind === 'text') Art.shout(ctx, X(f.x), Y(f.y), f.text, f.color, f.size, f.life * 3);
    else {
      ctx.globalAlpha = Math.min(1, f.life * 2.5);
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(X(f.x), Y(f.y), f.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  Art.snow(ctx, now);
  // Dusk.
  ctx.fillStyle = 'rgba(58,38,120,.13)';
  ctx.fillRect(-20, -20, W + 40, H + 40);
  for (const s of shouts) {
    const t = 1 - s.life / s.max;
    Art.shout(ctx, W / 2, 300, s.text, s.color, s.size * (t < .12 ? .4 + t * 5 : 1 + (t - .12) * .08), s.life * 3, -.03);
  }
  if (live) {
    drawHud();
    if (!sim.go) Art.shout(ctx, W / 2, 560, String(Math.max(1, Math.ceil(-sim.t))), '#fff', 260 - (Math.ceil(-sim.t) + sim.t) * 90, 1, -.03);
  }
}

function drawSkier(p, X, Y) {
  const a = memberOf(p.id);
  if (!a) return;
  const x = X(p.x), y = Y(p.y);
  if (y < -160 || y > H + 160) return;
  const lift = p.air > 0 ? Math.sin(Math.PI * (1 - p.air / p.airMax)) * 95 : 0;
  ctx.fillStyle = 'rgba(40,50,110,.25)';
  ctx.beginPath(); ctx.ellipse(x + 6, y + 8, 34 - lift * .1, 11, 0, 0, Math.PI * 2); ctx.fill();
  if (p.draft > .5 || p.boost > 0 || p.blast > .3) {
    ctx.strokeStyle = p.boost > 0 ? 'rgba(80,205,255,.9)' : 'rgba(95,125,225,.55)';
    ctx.lineWidth = 5;
    for (const dx of [-34, 0, 34]) { ctx.beginPath(); ctx.moveTo(x + dx, y - 100 - Math.abs(dx) * .3); ctx.lineTo(x + dx, y - 150 - rand(0, 26)); ctx.stroke(); }
  }
  if (p.rescue > 0) {
    Art.skier(ctx, x + 40, y, .8, a, {tumble: 0, t: now, skis: false, happy: true});
    Art.dog(ctx, x - 14, y + 8, 1, now);
  } else {
    if (p.safe > 0 && Math.floor(now * 12) % 2) ctx.globalAlpha = .5;
    Art.skier(ctx, x, y - lift, 1.12, a, {angle: p.angle, tuck: p.tuck && !lift, brake: p.brake, tumble: p.crash, t: now, speed: p.v, happy: lift > 20 || p.done || p.yodelT > 0});
    ctx.globalAlpha = 1;
  }
  Art.label(ctx, x, y + 54, a.name, a.color, {size: 20});
}

function drawFinish(X, Y) {
  const m = Alpine.middle(sim.event.length), y = Y(sim.event.length);
  if (y > H + 260 || y < -100) return;
  const l = X(m - Alpine.HALF), r = X(m + Alpine.HALF);
  ctx.fillStyle = '#ff6b5e';
  ctx.fillRect(l - 14, y - 200, 22, 210);
  ctx.fillRect(r - 8, y - 200, 22, 210);
  ctx.globalAlpha = .92;
  ctx.fillStyle = INK;
  ctx.fillRect(l - 14, y - 220, r - l + 28, 74);
  ctx.globalAlpha = 1;
  Art.shout(ctx, (l + r) / 2, y - 182, 'FINISH · HOT CHOCOLATE THIS WAY', '#8fe3ff', 52);
}

// The columns beside the run are forest, so the scoreboard sits there and never hides a skier.
function drawHud() {
  const ev = sim.event;
  ctx.fillStyle = 'rgba(18,13,31,.84)';
  ctx.beginPath(); ctx.roundRect(24, 24, 330, 118, 14); ctx.fill();
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = '#8fe3ff';
  ctx.fillText(ev.mult > 1 ? 'FINALE · DOUBLE POINTS' : `EVENT ${eventIndex + 1} OF ${PROGRAM.length}`, 42, 54);
  ctx.font = `italic 900 42px ${FONT}`;
  ctx.fillStyle = '#fff1d7';
  ctx.fillText(ev.name.toUpperCase(), 40, 94);
  ctx.font = `800 26px ${FONT}`;
  ctx.fillStyle = '#d0baca';
  const left = sim.skiers.filter(p => !p.buried).length;
  ctx.fillText(ev.id === 'avalanche' ? `${left} STILL SKIING · ${Math.max(0, sim.t).toFixed(0)} s` : `${Math.max(0, sim.t).toFixed(1)} s`, 42, 128);
  const order = [...sim.skiers].sort((p, q) => Alpine.livePlace(sim, p) - Alpine.livePlace(sim, q));
  order.forEach((p, i) => {
    const a = memberOf(p.id), y = 158 + i * 72;
    ctx.fillStyle = 'rgba(18,13,31,.84)';
    ctx.beginPath(); ctx.roundRect(24, y, 270, 64, 12); ctx.fill();
    ctx.globalAlpha = p.buried ? .6 : 1;
    ctx.fillStyle = a.color;
    ctx.fillRect(24, y + 8, 7, 48);
    ctx.font = `italic 900 40px ${FONT}`;
    ctx.fillText(String(i + 1), 42, y + 46);
    ctx.font = `800 24px ${FONT}`;
    ctx.fillStyle = '#fff1d7';
    ctx.fillText(fit(a.name, 195), 76, y + 28);
    ctx.font = `700 19px ${FONT}`;
    ctx.fillStyle = 'rgba(255,241,215,.65)';
    const state = p.buried ? 'BURIED · SNOWBALLS' : p.done ? p.time.toFixed(2) + ' s' : p.rescue > 0 ? 'DOG TAXI' : p.crash > 0 ? 'IN THE SNOW' : a.away ? 'AWAY' : a.human ? '' : 'CPU';
    ctx.fillText([state, a.points ? a.points + ' PTS' : ''].filter(Boolean).join(' · '), 76, y + 51);
    if (ev.length < Infinity) {
      ctx.fillStyle = a.color;
      ctx.fillRect(31, y + 58, 256 * Alpine.clamp(p.y / ev.length, 0, 1), 4);
    }
    ctx.globalAlpha = 1;
  });
}

function fit(text, width) {
  if (ctx.measureText(text).width <= width) return text;
  while (text.length > 1 && ctx.measureText(text + '…').width > width) text = text.slice(0, -1);
  return text + '…';
}

function drawPodium() {
  const sky = ctx.createLinearGradient(0, 0, 0, 760);
  sky.addColorStop(0, '#2a1d5c');
  sky.addColorStop(1, '#e98fb0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#6f78bd';
  ctx.beginPath(); ctx.moveTo(0, 700); ctx.lineTo(380, 330); ctx.lineTo(720, 660); ctx.lineTo(1150, 260); ctx.lineTo(1560, 640); ctx.lineTo(1920, 420); ctx.lineTo(1920, 1080); ctx.lineTo(0, 1080); ctx.fill();
  ctx.fillStyle = '#eef3ff';
  for (const [x, y, w] of [[380, 330, 80], [1150, 260, 95]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + w * .93); ctx.lineTo(x + w * .2, y + w * .7); ctx.lineTo(x - w * .3, y + w); ctx.lineTo(x - w, y + w * .97); ctx.fill(); }
  ctx.fillRect(0, 790, W, 300);
  for (let i = 0; i < 16; i++) Art.tree(ctx, i * 130 + hash(i) * 60 - 20, 800 + hash(i + 4) * 16, .8 + hash(i + 2) * .4, hash(i + 1));
  const order = standings();
  for (const [rank, x, h] of [[0, 960, 290], [1, 700, 210], [2, 1220, 150]]) {
    const a = order[rank];
    if (!a) continue;
    const y0 = 900 - h;
    ctx.fillStyle = ['#ffd23f', '#d9dde4', '#e0975a'][rank];
    ctx.beginPath(); ctx.roundRect(x - 120, y0, 240, h, 10); ctx.fill();
    ctx.font = `italic 900 90px ${FONT}`;
    ctx.fillStyle = 'rgba(18,13,31,.6)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(rank + 1), x, y0 + h / 2 + 24);
    ctx.textAlign = 'left';
    const jump = Math.abs(Math.sin(now * 5 + rank)) * (a.cheer > now ? 60 : rank ? 12 : 28);
    Art.skier(ctx, x, y0 - 8 - jump, 1.7, a, {t: now, skis: false, happy: true, speed: 4});
    Art.label(ctx, x, y0 + 30, a.name, INK, {size: 30, bg: 'rgba(255,255,255,.85)'});
  }
  order.slice(3).forEach((a, i) => {
    const x = [520, 1400, 1520, 400, 1640][i];
    Art.skier(ctx, x, 912 - (a.cheer > now ? Math.abs(Math.sin(now * 9)) * 40 : 0), 1.05, a, {t: now, skis: false, happy: a.cheer > now});
    Art.label(ctx, x, 942, a.name, a.color, {size: 22});
  });
  Art.snow(ctx, now);
  for (let i = 0; i < 80; i++) {
    ctx.save();
    ctx.translate((hash(i) * W + now * 40 * (hash(i + 9) - .5) + W) % W, (hash(i + 3) * H + now * (120 + hash(i + 5) * 120)) % (H + 40) - 20);
    ctx.rotate(now * 3 + i);
    ctx.fillStyle = COLORS[i % 8];
    ctx.fillRect(-7, -3, 14, 7);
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

function allGames() {
  const link = el('a', 'button-link', 'All games');
  link.href = '../';
  return link;
}

function renderUi() {
  const key = [screen, paused, demo, cpuLevel, [...players.values()].map(p => p.name).join(), readySet.size, eventIndex, window.couchJoinstick?.code ?? ''].join('|');
  if (!uiDirty && key === renderKey) return;
  uiDirty = false;
  renderKey = key;
  ui.replaceChildren();
  ui.dataset.screen = screen;
  const build = {lobby: lobbyUi, intro: introUi, results: resultsUi, podium: podiumUi}[screen];
  if (build) ui.append(build());
  if (demo) ui.append(el('div', 'demo-banner', 'CPU DEMO · Tap JOIN on a phone or press A / D to play'));
  if (paused) {
    const box = el('div', 'pause paused');
    box.append(el('h2', '', 'PAUSED'), el('p', '', 'Any phone can tap Resume.'), button('Resume', togglePause, 'primary'),
      button(`CPUs: ${Alpine.CPU_LEVELS[cpuLevel].name} ▸`, () => cycleCpu()), button('Quit to lobby', toLobby), allGames());
    ui.append(box);
  }
}

function lobbyUi() {
  const root = el('div', 'lobby');
  const brand = el('div', 'brand');
  const h1 = el('h1');
  h1.append('BLITZ ', el('em', '', 'ALPINE'));
  brand.append(h1, el('p', 'tagline', 'One mountain. Everybody at once. The mountain is hungry.'));
  const joinCard = el('div', 'join-card');
  const invite = window.couchJoinstick?.invite?.();
  const text = el('div');
  if (invite) {
    if (invite.qrImage) {
      const img = el('img');
      img.src = invite.qrImage;
      img.alt = 'QR code to join on your phone';
      joinCard.append(img);
    }
    text.append(el('small', '', 'JOIN ON YOUR PHONE'), el('strong', 'code', invite.code));
    if (invite.inviteUrl) text.append(el('span', 'url', invite.inviteUrl.replace(/^https?:\/\//, '').replace(/\?.*$/, '')));
    text.append(el('span', '', 'Scan and you’re on the slope.'));
  } else text.append(el('small', '', 'NO PHONE ROOM YET'), el('span', '', 'Open a room from the Couch Party lobby, or play on the keyboard below.'));
  joinCard.append(text);
  const bottom = el('div', 'lobby-bottom');
  const how = el('div', 'how');
  for (const [k, v] of [['LEFT / RIGHT', 'Hold to carve. Hold both to brake.'], ['TUCK', 'Hold for speed. You barely turn, and you shove harder.'], ['YODEL', 'Annoys the avalanche. That is everybody’s problem.']]) {
    const row = el('div', 'how-row');
    row.append(el('b', '', k), el('span', '', v));
    how.append(row);
  }
  const start = el('div', 'start-card');
  const cpus = el('div', 'cpu-toggle');
  cpus.append(el('span', '', 'CPUs'));
  for (const level of Object.values(Alpine.CPU_LEVELS)) {
    const b = button(level.name, () => cycleCpu(level.id), cpuLevel === level.id ? 'on' : '');
    b.setAttribute('aria-label', `${level.name} CPUs`);
    b.setAttribute('aria-pressed', String(cpuLevel === level.id));
    cpus.append(b);
  }
  const count = players.size, fill = Math.max(0, MIN_SKIERS - count);
  start.append(cpus, button(count ? `Start meet · ${count} skier${count > 1 ? 's' : ''}` : 'Watch a CPU demo', () => startMeet(!count), 'primary big'),
    el('p', 'small', count ? `${fill ? `${fill} CPU${fill === 1 ? '' : 's'} fill the slope. ` : ''}Any phone can tap START.` : 'Keyboard: A / D steer, W tuck, S yodel. Arrows for player 2. C changes CPUs, Enter starts.'));
  bottom.append(how, start);
  root.append(brand, joinCard, bottom);
  return root;
}

function introUi() {
  const ev = eventNow();
  const root = el('div', 'intro');
  const card = el('div', 'intro-card');
  card.append(el('small', 'kicker', `EVENT ${eventIndex + 1} OF ${PROGRAM.length} · ${ev.kicker}`), el('h2', '', ev.name));
  const list = el('ol', 'how-list');
  for (const line of ev.how) list.append(el('li', '', line));
  const ready = el('div', 'ready-row');
  for (const a of team.filter(a => a.human)) {
    const chip = el('span', readySet.has(a.id) ? 'chip on' : 'chip', (readySet.has(a.id) ? '✓ ' : '') + a.name);
    chip.style.setProperty('--c', a.color);
    ready.append(chip);
  }
  if (ready.children.length) ready.append(el('em', '', 'Practise on the right, then tap READY.'));
  card.append(list, ready, button('Start race', toLive, 'primary'));
  root.append(card);
  return root;
}

function resultsUi() {
  const ev = eventNow(), more = eventIndex + 1 < PROGRAM.length;
  const root = el('div', 'scores');
  const left = el('section', 'panel');
  left.append(el('small', 'kicker', `EVENT ${eventIndex + 1} OF ${PROGRAM.length}${ev.mult > 1 ? ' · DOUBLE POINTS' : ''}`), el('h2', '', ev.name + ' results'));
  const list = el('ol', 'rank');
  for (const r of lastRank) {
    const li = el('li', 'm' + r.place);
    li.style.setProperty('--c', r.a.color);
    li.append(el('b', 'place', ['🥇', '🥈', '🥉'][r.place - 1] ?? ordinal(r.place)), el('span', 'name', r.a.name), el('span', 'res', r.text), el('strong', 'pts', '+' + r.points));
    list.append(li);
  }
  left.append(list);
  const right = el('section', 'panel');
  right.append(el('small', 'kicker', 'MEET STANDINGS'), el('h2', '', more ? 'Overall' : 'Final standings'));
  const table = el('ol', 'standings');
  const order = standings(), best = Math.max(1, order[0].points);
  for (const a of order) {
    const li = el('li');
    li.style.setProperty('--c', a.color);
    li.style.setProperty('--w', (a.points / best * 100).toFixed(1) + '%');
    li.append(el('span', 'name', a.name + (a.human ? '' : ' · CPU')), el('strong', '', a.points));
    table.append(li);
  }
  right.append(table, el('p', 'next', more ? `Next up: ${Alpine.EVENTS[PROGRAM[eventIndex + 1]].name}. Tap READY.` : 'Medal ceremony next!'),
    button(more ? 'Next event' : 'Medal ceremony', nextFromResults, 'primary'));
  root.append(left, right);
  return root;
}

const AWARDS = [
  ['trees', 'Tree Hugger', n => `${n} tree${n > 1 ? 's' : ''} hugged`],
  ['yodels', 'Loudest Yodel', n => `${n} yodel${n > 1 ? 's' : ''}`],
  ['shoves', 'Slope Bully', n => `${n} shove${n > 1 ? 's' : ''}`],
  ['snowmen', 'Enemy of Snowmen', n => `${n} flattened`],
  ['hits', 'Snowball Sniper', n => `${n} hit${n > 1 ? 's' : ''} from the avalanche`],
  ['rescues', 'Dog Taxi VIP', n => `${n} ride${n > 1 ? 's' : ''}`],
  ['air', 'Frequent Flyer', n => `${n} jump${n > 1 ? 's' : ''}`],
];

function podiumUi() {
  const order = standings(), champ = order[0];
  const root = el('div', 'podium overlay');
  const head = el('div', 'champ');
  head.append(el('small', 'kicker', 'MOUNTAIN CHAMPION'), el('h2', '', champ.name), el('p', '', `${champ.points} points · ${champ.golds} gold${champ.golds === 1 ? '' : 's'}`));
  const awards = el('div', 'awards');
  const found = AWARDS.map(([key, title, text]) => {
    const who = [...team].sort((p, q) => (q.stats[key] ?? 0) - (p.stats[key] ?? 0))[0];
    return {title, who, n: who.stats[key] ?? 0, text};
  }).filter(f => f.n > 0).sort((p, q) => q.who.human - p.who.human);
  for (const f of found.slice(0, 4)) {
    const card = el('div', 'award');
    card.style.setProperty('--c', f.who.color);
    card.append(el('small', '', f.title), el('strong', '', f.who.name), el('span', '', f.text(f.n)));
    awards.append(card);
  }
  const table = el('ol', 'final-table');
  order.forEach((a, i) => {
    const li = el('li');
    li.style.setProperty('--c', a.color);
    li.append(el('b', '', ordinal(i + 1)), el('span', '', a.name), el('strong', '', a.points));
    table.append(li);
  });
  const buttons = el('div', 'buttons');
  buttons.append(button('Rematch', () => startMeet(demo), 'primary'), button('Change players', toLobby));
  if (window.couchJoinstick?.backToLobby) buttons.append(button('Next game', () => window.couchJoinstick.backToLobby()));
  buttons.append(allGames());
  root.append(head, awards, table, buttons, el('p', 'small', 'Phones: START for a rematch.'));
  return root;
}

// ---------------------------------------------------------------- phones

function describePhones() {
  const out = {};
  for (const p of players.values()) {
    if (p.kind !== 'phone') continue;
    const a = memberOf(p.id);
    const d = {screen, color: a?.color ?? '#8fe3ff', title: '', note: '', place: '', steer: false, action: null, hot: false, yodel: false, danger: false, start: null, extra: null};
    const s = a && sim?.skiers.find(o => o.id === p.id);
    if (screen === 'lobby') {
      Object.assign(d, {title: 'Warm up!', note: 'Hold a side to carve. Hold TUCK to go fast.', steer: true, action: 'TUCK', yodel: true, start: 'START MEET', extra: `CPUs: ${Alpine.CPU_LEVELS[cpuLevel].name} ▸`});
    } else if (!s) Object.assign(d, {title: 'You’re in!', note: 'You join at the next event.'});
    else if (screen === 'intro') {
      const ready = readySet.has(a.id);
      Object.assign(d, {title: eventNow().name, note: ready ? 'Ready! Keep practising.' : eventNow().how[0], steer: true, action: ready ? 'TUCK' : 'READY', hot: !ready, yodel: true, start: 'GO NOW'});
    } else if (screen === 'live' && paused) Object.assign(d, {title: eventNow().name, note: 'Paused', start: 'RESUME', extra: `CPUs: ${Alpine.CPU_LEVELS[cpuLevel].name} ▸`});
    else if (screen === 'live') {
      const finale = sim.event.id === 'avalanche';
      Object.assign(d, {title: sim.event.name, start: 'PAUSE', place: ordinal(Alpine.livePlace(sim, s)), steer: true, action: 'TUCK', yodel: s.yodelCool <= 0});
      if (!sim.go) d.note = 'Get ready…';
      else if (s.buried) Object.assign(d, {title: 'Buried!', note: 'Ride the avalanche. Line up and throw!', action: 'THROW', hot: s.ballCool <= 0, yodel: false});
      else if (s.done) Object.assign(d, {title: `${ordinal(Alpine.livePlace(sim, s))} place!`, note: s.time.toFixed(2) + ' s', steer: false, action: null});
      else if (s.rescue > 0) d.note = 'The dog has got you.';
      else if (s.crash > 0) d.note = 'Face full of snow. Up you get!';
      else if (finale && s.y - sim.front < 8) Object.assign(d, {note: 'RUN! It’s right behind you!', danger: true});
      else d.note = finale ? 'YODEL to make the avalanche surge.' : 'Hold both sides to brake.';
    } else if (screen === 'results') {
      const r = lastRank.find(x => x.a === a), ready = readySet.has(a.id);
      Object.assign(d, {title: r ? `${ordinal(r.place)} · +${r.points} pts` : 'Results', note: `Total: ${a.points} pts · ${ordinal(standings().indexOf(a) + 1)} overall`, action: ready ? null : 'READY', hot: !ready, yodel: true, start: 'NEXT'});
    } else if (screen === 'podium') {
      const place = standings().indexOf(a) + 1;
      Object.assign(d, {title: place === 1 ? 'CHAMPION!' : `${ordinal(place)} place`, note: `${a.points} points. Yodel at your friends.`, yodel: true, start: 'REMATCH'});
    }
    out[p.padIndex] = d;
  }
  const room = players.size < MAX_SKIERS;
  out._default = {screen: 'join', title: 'Blitz Alpine', note: room ? 'Tap JOIN to hit the slope.' : 'The slope is full (8 skiers).', join: room};
  return out;
}

window.couchJoinstick?.describe(describePhones);

// ---------------------------------------------------------------- loop and layout

function resize() {
  scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.width = Math.round(W * scale * devicePixelRatio);
  canvas.height = Math.round(H * scale * devicePixelRatio);
  canvas.style.width = W * scale + 'px';
  canvas.style.height = H * scale + 'px';
  canvas.style.left = ui.style.left = (innerWidth - W * scale) / 2 + 'px';
  canvas.style.top = ui.style.top = (innerHeight - H * scale) / 2 + 'px';
  ui.style.transform = `scale(${scale})`;
}
addEventListener('resize', resize);
resize();

function paintSound() {
  $('sound').setAttribute('aria-pressed', String(Sound.on));
  $('sound').textContent = Sound.on ? 'Sound on' : 'Sound off';
}
$('sound').onclick = () => { Sound.toggle(); paintSound(); };
paintSound();

function frame(time) {
  const dt = Math.min(.05, (time - last) / 1000);
  last = time;
  update(dt);
  renderUi();
  draw();
  requestAnimationFrame(frame);
}

toLobby();
if (new URLSearchParams(location.search).has('demo')) startMeet(true);
requestAnimationFrame(frame);

// Test hook for automated checks.
window.blitzAlpine = {
  get screen() { return screen; }, get sim() { return sim; }, get team() { return team; }, get rank() { return lastRank; },
  players, startMeet, toLobby, toLive, nextFromResults, setEvent(i) { eventIndex = i; toIntro(); },
};

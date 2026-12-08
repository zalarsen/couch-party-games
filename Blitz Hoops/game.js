'use strict';

const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const colors = ['#ff826f', '#72e6de'];
const names = ['HOT DOGS', 'TURBO TOADS'];
const basket = [854, 106];
const center = 250;
const three = 222;
const dunkRange = 55;
const shotTiers = [
  {name: 'CLOSE',   maxRange: 112,      center: .49, green: .092, amber: .215, odds: [.98, .74, .33]},
  {name: 'MIDRANGE', maxRange: 205,     center: .57, green: .065, amber: .175, odds: [.91, .56, .22]},
  {name: 'LONG',    maxRange: 275,      center: .65, green: .043, amber: .127, odds: [.77, .39, .12]},
  {name: 'DEEP',    maxRange: 385,      center: .75, green: .024, amber: .083, odds: [.54, .22, .055]},
  {name: 'HEAVE',   maxRange: Infinity, center: .85, green: .018, amber: .056, odds: [.28, .095, .02]}
];
const releaseNames = ['GREEN', 'AMBER', 'RED'];
const maxCharge = 1.25;
const possessionTime = 12;
const periodTime = 28;
const injuryReplayTime = 1.65;
const recoveryBrief = 3;
const recoveryPreview = 2;
const recoveryAnswerStart = recoveryBrief + recoveryPreview;
const recoveryWindow = 4.5;
const recoveryActions = [[0, 'ICE'], [1, 'TAPE'], [3, 'STRETCH']];
const freeThrowStart = 1.8;
const freeThrowSpeed = 1.17;
const freeThrowWindow = .065;
const benchCheer = [0, 0];
const cpuArchetypes = [
  ['Sharpshooter', 68, 94, 49, 58, 71],
  ['Rim Runner', 83, 53, 94, 67, 61],
  ['Lockdown', 70, 54, 67, 95, 61],
  ['Playmaker', 79, 67, 58, 66, 95],
  ['Speedster', 96, 61, 73, 58, 68],
  ['Two-Way', 74, 77, 62, 86, 67],
  ['Slasher', 89, 51, 88, 58, 73],
  ['Floor General', 61, 79, 57, 71, 91]
];
const chaosAbilities = [
  {id: 'rocket', name: 'Rocket Shoes', text: 'Race around 45% faster for 3 seconds.'},
  {id: 'sniper', name: 'Hot Hand', text: 'Your next shot gets a green release and better odds. Lasts 4 seconds.'},
  {id: 'magnet', name: 'Ball Magnet', text: 'Scoop up a loose ball from 85 steps away for 4 seconds.'},
  {id: 'bubble', name: 'Bubble Wrap', text: 'Steals and blocks cannot touch you for 3 seconds.'},
  {id: 'freeze', name: 'Brain Freeze', text: 'Slow opponents within 100 steps for 2 seconds.'},
  {id: 'spring', name: 'Pogo Legs', text: 'Dunk from farther out with better finishing for 4 seconds.'},
  {id: 'medic', name: 'Snack Break', text: 'Clear your injury and restore stamina instantly.'},
  {id: 'swap', name: 'Switcheroo', text: 'Swap places with your nearest teammate.'},
  {id: 'blackout', name: 'Disco Fog', text: 'Opponents within 150 steps have worse shot odds for 3 seconds.'},
  {id: 'dish', name: 'Express Pass', text: 'Your passes fly twice as fast and cannot be intercepted for 4 seconds.'},
  {id: 'clock', name: 'Clock Goblin', text: 'Add 5 seconds to your team’s shot clock, up to 17.'},
  {id: 'quake', name: 'Stomp', text: 'Push opponents within 85 steps away and slow them briefly.'},
  {id: 'pick', name: 'Sticky Fingers', text: 'Take an unprotected ball from an opponent within 55 steps.'},
  {id: 'giant', name: 'Noodle Arms', text: 'Block from farther away and grab bigger rebounds for 4 seconds.'}
];
let ruleset = 'basic';
let chaosUnlocked = false;
try { chaosUnlocked = localStorage.getItem('hoops-chaos-unlocked') === '1'; } catch {}
// Keyboard fallback: one extra player who joins with J, like a phone tapping Join.
const keys = new Set();
const tapped = new Set(); // keys pressed and released between two frames still count once
const keyButtons = [['KeyJ'], ['KeyK'], ['KeyL'], ['KeyI'], null, ['KeyQ', 'KeyE'], null, null, null, ['Enter']];
const keyCodes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyJ', 'KeyK', 'KeyL', 'KeyI', 'KeyQ', 'KeyE', 'Enter'];
let keyboardActive = false;
function keyboardPad() {
  if (!keyboardActive) return null;
  const held = code => keys.has(code) || tapped.has(code);
  const axis = (plus, minus) => Number(plus.some(held)) - Number(minus.some(held));
  const pad = {
    connected: true, source: 'joinstick', index: 'keyboard',
    axes: [axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']), axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp'])],
    buttons: keyButtons.map(codes => ({pressed: !!codes?.some(held)}))
  };
  tapped.clear();
  return pad;
}
const firstNames = ['Jalen', 'Drew', 'Kai', 'Micah', 'Avery', 'Cruz', 'Jules', 'Nico', 'Jordan', 'Remy', 'Sasha', 'Tate'];
const lastNames = ['Banks', 'Cross', 'Fox', 'Grant', 'King', 'Knight', 'Lane', 'Price', 'Reed', 'Rivers', 'Stone', 'Wells'];
const attributes = ['Speed', 'Shooting', 'Finishing', 'Defense', 'Passing'];
const controls = new Map();
const pads = new Map();
const empty = {x: 0, y: 0, down: [], press: [], release: []};
const players = Array.from({length: 6}, (_, i) => ({side: Math.floor(i / 3), slot: i % 3}));
const score = [0, 0];
const particles = [];
const replayFrames = [];
const highlights = [];
const fouls = [0, 0];
const referee = {x: 480, y: 435};
const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
let sequence, draft, periodResult, replaySample = 0;
let mode = 'lobby', quarter = 1, time = periodTime, shotClock = possessionTime, side = 0;
let difficulty = 1, possessionAge = 0, inbound = 0, callTime = 0;
let owner, flight, loose, assist, audio;

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rim = team => ({x: basket[team], y: center});
const team = which => players.filter(p => p.side === which);
function isThree(p) {
  const depth = (basket[p.side] - p.x) * (p.side ? -1 : 1);
  const width = Math.abs(p.y - center);
  return width >= 188 || depth >= Math.sqrt(three * three - width * width);
}
const humans = () => [...pads.values()];
const nearest = (point, candidates) => candidates.reduce((best, p) =>
  !best || distance(p, point) < distance(best, point) ? p : best, null);

function tone(notes) {
  if (audio?.state !== 'running') return;
  notes.forEach((frequency, i) => playGameTone(audio, frequency, .12, 'triangle', .095, i * .067));
}

function call(message, duration = 1.1) {
  $('call').textContent = message;
  $('call').hidden = false;
  $('status').textContent = message;
  callTime = duration;
}

function layout(which, tip = false) {
  replayFrames.length = 0;
  replaySample = 0;
  players.forEach(p => {
    const attack = p.side ? -1 : 1;
    const offense = p.side === which;
    p.x = 480 + attack * (offense ? (p.slot ? 22 : -65) : (p.slot ? -72 : -8));
    p.y = p.slot ? center + (p.slot === 1 ? -112 : 112) : center + (offense ? 0 : 36);
    Object.assign(p, {vx: 0, vy: 0, charge: 0, jump: 0, swipe: 0, ready: 0, request: 0, energy: 1});
  });
  side = which;
  owner = team(which).find(p => p.human) || team(which)[0];
  if (owner.slot) {
    const guard = team(which)[0];
    [guard.x, owner.x] = [owner.x, guard.x];
    [guard.y, owner.y] = [owner.y, guard.y];
  }
  flight = loose = assist = null;
  shotClock = possessionTime;
  possessionAge = 0;
  inbound = tip ? .9 : .63;
}

function assignPlayers() {
  players.forEach(p => { p.human = p.phoneSeat = null; });
  humans().forEach((human, index) => {
    human.number = index + 1;
    const slot = team(human.side).find(p => !p.human);
    if (slot) {
      if (!human.practice || human.practice.avatar.side !== human.side) resetPractice(human, slot);
      slot.human = human;
      slot.phoneSeat = human;
    }
  });
  renderPracticeRoster();
}

function notifyPhone(profile, text) {
  if (profile) profile.notice = {text, until: performance.now() + 1500};
}

function controlPhase(profile, player = players.find(p => p.human === profile)) {
  if (mode === 'lobby') return 'warmup';
  if (mode === 'end') return 'lobby';
  if (mode === 'draft') return profile === draftCaptain(draft.side) ? 'draft' : 'draftWait';
  if (mode === 'pause') return 'paused';
  if (sequence?.kind === 'halftime') return 'halftime';
  if (sequence?.kind === 'recovery') {
    if (sequence.player !== player) return 'recoveryWait';
    if (sequence.age < recoveryBrief) return 'recoveryBrief';
    return sequence.age < recoveryAnswerStart ? 'recoveryPreview' : 'recovery';
  }
  if (sequence?.kind === 'free-throw') {
    return sequence.shooter === player && sequence.result === null ? 'freeThrow' : 'freeThrowWait';
  }
  if (sequence || inbound) return 'stoppage';
  if (owner === player && player) return 'ball';
  if (!owner && flight?.type !== 'pass') return 'loose';
  return player?.side === side ? 'offense' : 'defense';
}

function safePhoneInput(profile, buttons, phase) {
  const previous = profile.rawButtons || buttons;
  if (profile.phase !== phase) {
    const carryTurbo = ['ball', 'offense', 'defense', 'loose'].includes(profile.phase)
      && ['ball', 'offense', 'defense', 'loose'].includes(phase);
    profile.blocked = buttons.map((held, i) => held && previous[i] && !(i === 1 && carryTurbo));
    const player = players.find(p => p.human === profile);
    if (player) player.charge = 0;
    if (profile.practice) profile.practice.avatar.charge = 0;
    profile.phase = phase;
  }
  profile.rawButtons = buttons;
  return buttons.map((held, i) => {
    if (!held && profile.blocked) profile.blocked[i] = false;
    return held && !profile.blocked?.[i];
  });
}

function switchSide(human) {
  if (humans().filter(p => p.side !== human.side).length < 3) human.side = 1 - human.side;
  assignPlayers();
  layout(0);
}

function menuAction() {
  if (!['lobby', 'end', 'pause'].includes(mode)) return;
  if (!audio && window.AudioContext) audio = new AudioContext();
  audio?.resume().catch(() => {});
  if (mode === 'pause') {
    resumePlay();
    return;
  }
  for (const [index, profile] of pads) {
    if (!profile.online) pads.delete(index);
  }
  score.fill(0);
  fouls.fill(0);
  for (const profile of humans()) profile.notice = null;
  assignPlayers();
  for (const p of players) p.cpu = p.ability = null;
  const available = [...chaosAbilities];
  for (let i = available.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }
  if (ruleset === 'chaos') {
    for (const p of players.filter(p => p.human)) p.ability = available.pop();
  }
  const pool = createProspects();
  for (const prospect of pool) prospect.ability = ruleset === 'chaos' ? available.pop() : null;
  if (ruleset === 'basic') {
    for (const p of players.filter(p => !p.human)) p.cpu = pool.pop();
    draft = null;
    beginMatch();
    return;
  }
  draft = {pool, side: 0, index: 0, direction: null};
  const captain = humans()[0];
  nextDraftPick(captain?.side ?? 0);
}

function createProspects() {
  const first = [...firstNames], last = [...lastNames];
  const take = list => list.splice(Math.floor(Math.random() * list.length), 1)[0];
  return cpuArchetypes.map(([role, ...ratings]) => {
    const surname = take(last);
    const values = ratings.map(rating => rating + Math.floor(Math.random() * 9) - 4);
    const [speed, shooting, finishing, defense, passing] = values;
    return {name: `${take(first)} ${surname}`, surname, role, values, speed, shooting, finishing, defense, passing};
  });
}

function draftCaptain(which) {
  return team(which).find(p => p.human)?.human;
}

function openDraftSlot(which) {
  return team(which).find(p => !p.human && !p.phoneSeat && !p.cpu);
}

function nextDraftPick(preferred) {
  const picking = [preferred, 1 - preferred].find(which => openDraftSlot(which) && draftCaptain(which));
  if (picking !== undefined) {
    draft.side = picking;
    draft.index = 0;
    draft.direction = null;
    mode = 'draft';
    overlay('CPU DRAFT', `${draftCaptain(picking).identity?.name || `P${draftCaptain(picking).number}`} picks for ${names[picking]}`, '');
    renderDraft();
    $('title').focus({preventScroll: true});
    return;
  }
  for (const p of players) {
    if (!p.human && !p.cpu) {
      const index = Math.floor(Math.random() * draft.pool.length);
      p.cpu = draft.pool.splice(index, 1)[0];
      p.ability ||= p.cpu.ability;
    }
  }
  draft = null;
  beginMatch();
}

function pickCPU(index) {
  if (mode !== 'draft' || !draft.pool[index]) return;
  const slot = openDraftSlot(draft.side);
  if (!slot) return;
  slot.cpu = draft.pool.splice(index, 1)[0];
  slot.ability = slot.cpu.ability;
  notifyPhone(draftCaptain(draft.side), `Drafted ${slot.cpu.name} · ${slot.ability.name}`);
  tone([392, 587]);
  nextDraftPick(1 - draft.side);
}

function browseDraft(direction) {
  const cards = [...$('draft-pool').children];
  const next = couchGrid.next(cards, draft.index, direction);
  if (next === draft.index) return;
  draft.index = next;
  updateDraftSelection();
}

function updateDraftSelection() {
  const cards = [...$('draft-pool').children];
  cards.forEach((card, i) => { card.dataset.selected = i === draft.index; });
  cards[draft.index]?.scrollIntoView({block: 'nearest'});
}

function renderDraft() {
  $('draft-rosters').textContent = [0, 1].map(which => {
    const roster = team(which).map(p => {
      const name = p.human ? p.human.identity?.name || `P${p.human.number}` : p.cpu?.name || 'Open';
      return p.ability ? `${name} (${p.ability.name})` : name;
    });
    return `${names[which]} · ${roster.join(' / ')}`;
  }).join('  |  ');
  const cards = draft.pool.map((prospect, i) => {
    const card = gameElement('button');
    const title = gameElement('strong', {text: prospect.name});
    const role = gameElement('small', {text: prospect.role});
    const ratings = gameElement('small', {
      className: 'rating-line', text: attributes.map((name, j) => `${name} ${prospect.values[j]}`).join(' · '),
    });
    const strongest = attributes[prospect.values.indexOf(Math.max(...prospect.values))];
    const weakest = attributes[prospect.values.indexOf(Math.min(...prospect.values))];
    const traits = gameElement('small', {text: `Best: ${strongest} · Weakest: ${weakest}`});
    const ability = gameElement('small', {className: 'draft-ability', text: `${prospect.ability.name} · ${prospect.ability.text}`});
    card.append(title, role, ratings, traits, ability);
    card.addEventListener('click', () => pickCPU(i));
    card.addEventListener('focus', () => {
      draft.index = i;
      updateDraftSelection();
    });
    return card;
  });
  $('draft-pool').replaceChildren(...cards);
  updateDraftSelection();
}

function cancelDraft() {
  if (mode !== 'draft') return;
  draft = null;
  mode = 'lobby';
  assignPlayers();
  overlay('TIP-OFF', '3-on-3 · Four 28-second quarters', 'TIP OFF');
}

function beginMatch() {
  score.fill(0);
  fouls.fill(0);
  benchCheer.fill(0);
  replayFrames.length = highlights.length = 0;
  sequence = null;
  quarter = 1;
  periodResult = null;
  time = periodTime;
  particles.length = 0;
  for (const p of players) {
    Object.assign(p, {fatigue: 0, injury: 0, injuryCooldown: 0, powerTime: 0, powerCooldown: 0, chilled: 0});
    const human = p.human || p.phoneSeat;
    p.statsLabel = human ? human.identity?.name || `P${human.number}` : p.cpu.name;
    if (human) human.notice = null;
    p.stats = {points: 0, fieldGoals: 0, shots: 0, threes: 0, threeAttempts: 0,
      freeThrows: 0, freeThrowAttempts: 0, rebounds: 0, assists: 0, steals: 0, blocks: 0, fouls: 0};
  }
  layout(0, true);
  call('TIP-OFF!');
  tone([392, 587, 784]);
  resumePlay();
}

function resumePlay() {
  mode = 'live';
  $('overlay').hidden = true;
  canvas.focus({preventScroll: true});
  $('warmup-panel').hidden = true;
  $('pause').disabled = false;
  $('skip-show').hidden = sequence?.kind !== 'halftime';
}

function overlay(title, intro, button) {
  $('title').textContent = title;
  $('intro').textContent = intro;
  $('start').textContent = button;
  $('overlay').hidden = mode === 'lobby';
  $('warmup-panel').hidden = mode !== 'lobby';
  $('lobby').hidden = mode === 'pause' || mode === 'draft';
  $('draft').hidden = mode !== 'draft';
  $('start').hidden = mode === 'draft';
  $('change-mode').hidden = mode !== 'end';
  $('box-score').hidden = mode !== 'end';
  if (mode !== 'end') {
    $('awards').hidden = $('next-game').hidden = true;
    $('title').style.color = '';
  }
  $('overlay').scrollTop = 0;
  $('pause').disabled = true;
  if (mode === 'draft') $('status').textContent = 'CHAOS · ' + intro;
}

function togglePause() {
  if (mode === 'pause') menuAction();
  else if (mode === 'live') {
    mode = 'pause';
    $('skip-show').hidden = true;
    overlay('TIMEOUT', 'Game paused', 'RESUME');
  }
}

function readInputs() {
  controls.clear();
  const phones = [...(window.couchJoinstick?.sample() || [])];
  const keyboardInput = keyboardPad();
  if (keyboardInput) phones.push(keyboardInput);
  const seen = new Set();
  const now = performance.now();
  for (const pad of phones) {
    if (!pad?.connected || pad.source !== 'joinstick') continue;
    seen.add(pad.index);
    let profile = pads.get(pad.index);
    const buttons = [0, 1, 2, 3, 5, 9].map(i => !!pad.buttons[i]?.pressed);
    if (profile && !profile.online) {
      profile.online = true;
      profile.last = buttons;
      if (mode === 'lobby' || mode === 'end') assignPlayers();
      else {
        const player = players.find(p => p.phoneSeat === profile);
        if (player) {
          player.human = profile;
          player.charge = 0;
          player.cpu = null;
        }
        if (mode === 'draft') nextDraftPick(draft.side);
      }
    }
    if (!profile && buttons[0] && (mode === 'lobby' || mode === 'end')) {
      const red = humans().filter(p => !p.side).length;
      const blue = humans().length - red;
      if (red + blue < 6) {
        profile = {side: red <= blue ? 0 : 1, last: buttons, online: true,
          identity: pad.index === 'keyboard' ? {name: 'Keyboard'} : window.couchJoinstick?.profile?.(pad.index)};
        pads.set(pad.index, profile);
        assignPlayers();
      }
    }
    if (!profile) continue;
    const identity = window.couchJoinstick?.profile?.(pad.index);
    if (identity && (profile.identity?.name !== identity.name || profile.identity?.accent !== identity.accent)) {
      profile.identity = identity;
      if (mode === 'lobby') renderPracticeRoster();
    }
    if (pad.resetInputs) {
      const player = players.find(p => p.human === profile);
      if (player) {
        player.charge = player.request = 0;
        player.vx = player.vy = 0;
      }
      if (profile.practice) {
        profile.practice.avatar.charge = 0;
        profile.practice.armed = false;
      }
      profile.phase = null;
      profile.rawButtons = buttons;
      profile.last = [];
      continue;
    }
    const phase = controlPhase(profile);
    const safe = safePhoneInput(profile, buttons, phase);
    const state = input(pad.axes[0] || 0, pad.axes[1] || 0, safe, profile.last);
    profile.last = safe;
    controls.set(profile, state);
    if (mode === 'lobby' || mode === 'end') {
      if (state.press[3]) {
        if (mode === 'end') returnToLobby();
        else if (profile === humans()[0] && chaosUnlocked) selectRuleset(ruleset === 'basic' ? 'chaos' : 'basic');
      }
      if (state.press[4]) switchSide(profile);
      if (state.press[5]) menuAction();
      if (state.press[2] && mode !== 'live') {
        pads.delete(pad.index);
        assignPlayers();
      }
    } else if (mode === 'draft') {
      if (profile !== draftCaptain(draft.side)) continue;
      const direction = couchGrid.direction(state.x, state.y);
      if (direction && direction !== draft.direction) browseDraft(direction);
      draft.direction = direction;
      if (state.press[2] || state.press[3]) {
        draft.index = (draft.index + (state.press[3] ? 1 : -1) + draft.pool.length) % draft.pool.length;
        updateDraftSelection();
      }
      if (state.press[1]) cancelDraft();
      else if (state.press[0]) pickCPU(draft.index);
    } else if (state.press[5]) {
      if (mode === 'live' && sequence?.kind === 'halftime') skipHalftime();
      else togglePause();
    }
  }
  for (const [index, profile] of pads) {
    if (seen.has(index)) continue;
    const activeMatch = mode !== 'lobby' && mode !== 'end';
    const reserved = window.couchJoinstick?.reserved?.(index) !== false;
    const retain = reserved && (activeMatch || profile.online || now - profile.lostAt < 60_000);
    if (retain && !profile.online) continue;
    if (retain) {
      profile.online = false;
      profile.lostAt = now;
      profile.last = [];
    } else pads.delete(index);
    if (mode === 'live' || mode === 'pause' || mode === 'draft') {
      const player = players.find(p => p.human === profile || p.phoneSeat === profile);
      if (player) {
        player.human = null;
        if (!retain) player.phoneSeat = null;
        player.charge = player.request = 0;
        player.vx = player.vy = 0;
        if (mode === 'draft') nextDraftPick(draft.side);
      }
    } else assignPlayers();
  }
}

function describePhoneControls() {
  const inLobby = mode === 'lobby' || mode === 'end';
  const labels = {_default: {mode: inLobby ? humans().length < 6 ? 'join' : 'full' : 'wait'}};
  for (const [index, profile] of pads) {
    const player = players.find(p => p.human === profile);
    const phase = controlPhase(profile, player);
    labels[index] = {player: profile.identity?.name || `P${profile.number}`, team: names[profile.side], mode: phase};
    labels[index].accent = profile.identity?.accent;
    labels[index].notice = profile.notice?.until > performance.now() ? profile.notice.text : null;
    if (mode === 'draft' && phase === 'draft') {
      const prospect = draft.pool[draft.index];
      labels[index].prospect = {name: prospect.name, role: prospect.role, ratings: prospect.values,
        ability: prospect.ability, position: draft.index + 1, total: draft.pool.length};
    }
    if (phase.startsWith('recovery')) {
      labels[index].progress = sequence.step;
      labels[index].seconds = Math.ceil(Math.max(0, recoveryAnswerStart + recoveryWindow - sequence.age));
    }
    if (phase === 'freeThrow') labels[index].getReady = Math.ceil(Math.max(0, freeThrowStart - sequence.age));
    if (inLobby) {
      labels[index].ruleset = ruleset;
      labels[index].canSelectMode = mode === 'lobby' && profile === humans()[0] && chaosUnlocked;
      labels[index].final = mode === 'end';
      if (mode === 'end' && player?.stats) labels[index].result = {
        points: player.stats.points, rebounds: player.stats.rebounds, assists: player.stats.assists
      };
    }
    if (ruleset === 'chaos' && player?.ability) {
      labels[index].ability = {name: player.ability.name, text: player.ability.text,
        seconds: Math.ceil(player.powerCooldown || 0),
        ready: mode === 'live' && !sequence && !inbound && time > 0};
    }
  }
  return labels;
}

function input(x, y, down, previous) {
  const magnitude = Math.hypot(x, y);
  const scale = magnitude > .2 ? 1 / Math.max(1, magnitude) : 0;
  return {
    x: x * scale, y: y * scale, down,
    press: down.map((value, i) => value && !previous[i]),
    release: previous.map((value, i) => value && !down[i])
  };
}

function gainBall(p) {
  if (p.side !== side) {
    shotClock = possessionTime;
    possessionAge = 0;
  }
  side = p.side;
  owner = p;
  flight = loose = assist = null;
  p.charge = 0;
  p.ready = Math.max(p.ready, .22);
}

function pass(p, state) {
  const mates = team(p.side).filter(q => q !== p);
  const aimed = Math.hypot(state.x, state.y) > .25;
  const value = q => {
    const d = distance(p, q);
    const dot = ((q.x - p.x) * state.x + (q.y - p.y) * state.y) / Math.max(1, d);
    return (aimed ? dot * 240 : 0) + q.request * 120 - d * .25
      + Math.min(75, distance(q, nearest(q, team(1 - p.side))));
  };
  const [a, b] = mates;
  const target = value(a) >= value(b) ? a : b;
  const express = powered(p, 'dish');
  const duration = clamp(distance(p, target) / (760 + ((p.cpu?.passing ?? 72) - 72) * 6), .12, .45);
  flight = {type: 'pass', p, target, x: p.x, y: p.y, age: 0, duration: express ? duration / 2 : duration, express};
  owner = null;
  p.charge = 0;
  tone([330]);
}

function selectRuleset(next) {
  if (mode !== 'lobby' || !['basic', 'chaos'].includes(next) || (next === 'chaos' && !chaosUnlocked)) return;
  ruleset = next;
  $('mode-basic').setAttribute('aria-pressed', String(next === 'basic'));
  $('mode-chaos').setAttribute('aria-pressed', String(next === 'chaos'));
  $('warmup-start').textContent = next === 'basic' ? 'TIP OFF' : 'DRAFT & TIP OFF';
  $('mode-description').textContent = next === 'basic'
    ? 'Classic 3-on-3. Jump straight in with CPU teammates.'
    : 'Draft CPU teammates. Everyone gets a unique power. Recharge during live play.';
}

function showChaosLock() {
  $('mode-chaos').disabled = !chaosUnlocked;
  $('chaos-note').textContent = chaosUnlocked ? 'Draft your team · unleash unique powers' : 'Unlocks after your first full game';
}

function renderJoinCard() {
  const room = window.couchJoinstick;
  const code = room?.code, qr = room?.qrImage;
  $('join-card').hidden = !code;
  if (!code) return;
  if ($('join-code').textContent !== code) $('join-code').textContent = code;
  if (qr && $('join-qr').getAttribute('src') !== qr) $('join-qr').src = qr;
  $('join-qr').hidden = !qr;
}

function returnToLobby() {
  if (mode !== 'end') return;
  for (const profile of humans()) profile.notice = null;
  mode = 'lobby';
  sequence = null;
  layout(0);
  assignPlayers();
  overlay('TIP-OFF', 'Choose a mode and warm up.', 'TIP OFF');
}

function powered(p, id) {
  return ruleset === 'chaos' && p.ability?.id === id && p.powerTime > 0;
}

function activateAbility(p) {
  if (ruleset !== 'chaos' || mode !== 'live' || sequence || inbound || time <= 0 || !p.ability) return false;
  if (p.powerCooldown > 0) {
    notifyPhone(p.human, `Power ready in ${Math.ceil(p.powerCooldown)}s`);
    return false;
  }
  const opponent = owner?.side !== p.side ? owner : null;
  const id = p.ability.id;
  if (id === 'clock' && side !== p.side) {
    notifyPhone(p.human, 'Clock Goblin needs your team to have the ball');
    return false;
  }
  if (id === 'pick' && (!opponent || distance(p, opponent) > 55 || powered(opponent, 'bubble'))) {
    notifyPhone(p.human, 'Get closer to an unprotected opponent with the ball');
    return false;
  }
  p.powerCooldown = 18;
  p.powerTime = ['sniper', 'magnet', 'spring', 'dish', 'giant'].includes(id) ? 4 : 3;
  switch (id) {
    case 'medic':
      p.injury = p.fatigue = 0;
      p.energy = 1;
      break;
    case 'swap': {
      const mate = nearest(p, team(p.side).filter(q => q !== p));
      [p.x, mate.x] = [mate.x, p.x];
      [p.y, mate.y] = [mate.y, p.y];
      break;
    }
    case 'freeze':
      for (const enemy of team(1 - p.side)) if (distance(p, enemy) <= 100) enemy.chilled = 2;
      break;
    case 'quake':
      for (const enemy of team(1 - p.side)) {
        const d = distance(p, enemy);
        if (d > 85) continue;
        const angle = d ? Math.atan2(enemy.y - p.y, enemy.x - p.x) : (p.side ? Math.PI : 0);
        enemy.x = clamp(enemy.x + Math.cos(angle) * 55, 77, 883);
        enemy.y = clamp(enemy.y + Math.sin(angle) * 55, 54, 446);
        enemy.chilled = 1;
      }
      break;
    case 'clock':
      shotClock = Math.min(17, shotClock + 5);
      break;
    case 'pick':
      opponent.charge = 0;
      gainBall(p);
      p.stats.steals++;
      break;
  }
  notifyPhone(p.human, `${p.ability.name} activated`);
  burst(p, colors[p.side]);
  call(`${p.statsLabel} · ${p.ability.name.toUpperCase()}`, .85);
  tone([330, 660, 880]);
  return true;
}

function cpuWantsAbility(p) {
  switch (p.ability?.id) {
    case 'sniper':
    case 'spring': return owner === p && (p.charge > 0 || distance(p, rim(p.side)) < 110);
    case 'clock': return side === p.side && shotClock < 5;
    case 'medic': return p.fatigue > .3 || p.injury > 0;
    case 'magnet': return Boolean(loose);
    case 'giant': return Boolean(loose || flight?.type === 'shot');
    case 'pick': return owner && owner.side !== p.side && distance(p, owner) <= 55;
    case 'dish': return owner === p && team(p.side).some(q => q !== p && q.request > 0);
    case 'bubble': return owner === p && distance(p, nearest(p, team(1 - p.side))) < 45;
    case 'freeze':
    case 'blackout':
    case 'quake': return owner?.side !== p.side && owner && distance(p, owner) < 85;
    default: return owner === p && possessionAge > 2;
  }
}

function resetPractice(profile, player) {
  profile.practice = {
    avatar: {...player, x: profile.side ? 290 : 670, y: 130 + player.slot * 120,
      human: profile, charge: 0, jump: 0, vx: 0, vy: 0, energy: 1, fatigue: 0, injury: 0, swipe: 0, ability: null, powerTime: 0},
    attempts: 0, makes: 0, flight: null, cooldown: 0, armed: false, feedback: 'Try a shot'
  };
}

function renderPracticeRoster() {
  const cards = [];
  for (const which of [0, 1]) {
    const panel = gameElement('div', {className: which ? 'warmup-team cool-roster' : 'warmup-team hot-roster'});
    panel.append(gameElement('h3', {text: names[which]}));
    for (let slot = 0; slot < 3; slot++) {
      const human = humans().filter(p => p.side === which)[slot];
      const row = gameElement('div', {className: 'warmup-seat'});
      if (human) {
        const practice = human.practice;
        row.style.borderLeft = `3px solid ${human.identity?.accent || colors[which]}`;
        row.append(gameElement('b', {text: `P${human.number} · ${human.identity?.name || 'Phone player'}`}));
        row.append(gameElement('small', {text: human.online
          ? `${practice.makes}/${practice.attempts} made · ${practice.feedback}` : 'Phone offline · reconnect to return'}));
      } else {
        row.className += ' open-seat';
        row.append(gameElement('b', {text: 'CPU'}), gameElement('small', {text: 'Tap Join to take this spot'}));
      }
      panel.append(row);
    }
    cards.push(panel);
  }
  $('roster').replaceChildren(...cards);
  $('status').textContent = humans().length ? 'WARM-UP · HOLD PRACTICE SHOT, LET GO IN THE GREEN · P1 TAPS TIP OFF' : 'TAP JOIN ON YOUR PHONE';
  const joined = humans().filter(p => p.online).length;
  $('warmup-count').textContent = joined ? `${joined}/6 PLAYERS JOINED · CPUS FILL THE REST` : 'NOBODY YET · CPUS PLAY EVERY SPOT';
}

function updatePractice(dt) {
  for (const profile of humans()) {
    const warmup = profile.practice;
    if (!warmup) continue;
    const p = warmup.avatar;
    p.human = profile;
    p.slot = players.find(player => player.human === profile)?.slot ?? p.slot;
    p.jump = Math.max(0, p.jump - dt);
    warmup.cooldown = Math.max(0, warmup.cooldown - dt);
    const state = controls.get(profile) || empty;
    if (!profile.online) {
      p.charge = 0;
      p.vx = p.vy = 0;
      warmup.armed = false;
    } else {
      if (!state.down[0]) warmup.armed = true;
      const speed = (state.down[1] ? 233 : 170) * (p.charge ? .45 : 1);
      p.vx = state.x * speed;
      p.vy = state.y * speed;
      p.x = clamp(p.x + p.vx * dt, 77, 883);
      p.y = clamp(p.y + p.vy * dt, 54, 446);
      if (!warmup.flight && !warmup.cooldown && warmup.armed) {
        if (state.down[0]) p.charge = Math.min(maxCharge, p.charge + dt);
        else if (state.release[0] && p.charge) {
          warmup.flight = shotAttempt(p, false, false);
          warmup.attempts++;
          warmup.feedback = warmup.flight.dunk ? 'Dunk attempt' : `${warmup.flight.tier.name} · ${releaseNames[warmup.flight.grade]}`;
          p.charge = 0;
          if (warmup.flight.dunk) p.jump = .36;
          tone([470]);
          renderPracticeRoster();
        }
      }
    }
    if (!warmup.flight) continue;
    warmup.flight.age += dt;
    if (warmup.flight.age < warmup.flight.duration) continue;
    if (warmup.flight.made) {
      warmup.makes++;
      burst(rim(p.side), colors[p.side]);
      tone([440, 554, 740]);
    }
    warmup.feedback += warmup.flight.made ? ' · MADE' : ' · MISSED';
    warmup.flight = null;
    warmup.cooldown = .35;
    renderPracticeRoster();
  }
}

function drawPractice(now) {
  ctx.drawImage(court, 0, 0);
  basket.forEach(drawRim);
  rect(ctx, '#23172edb', 290, 50, 380, 43);
  lettering(ctx, 'WARM-UP · EVERYONE GETS A BALL', 480, 67, 16, '#fff1d6');
  lettering(ctx, 'HOT DOGS →     ← TURBO TOADS', 480, 84, 10, '#ffc267');
  if (!humans().length) {
    rect(ctx, '#23172eee', 272, 192, 416, 100);
    lettering(ctx, 'SCAN IN. SHOOT AROUND.', 480, 225, 25, '#ffc267');
    lettering(ctx, 'TAP JOIN ON YOUR PHONE · CPUS FILL EMPTY SPOTS', 480, 264, 12, '#fff1d6');
  }
  for (const profile of humans().sort((a, b) => a.practice.avatar.y - b.practice.avatar.y)) {
    const warmup = profile.practice;
    const p = warmup.avatar;
    drawPlayer(p, now, !warmup.flight && !warmup.cooldown && profile.online);
    if (warmup.flight) drawBall(ballPosition(warmup.flight));
    else if (!warmup.cooldown && profile.online) drawBall({x: p.x + (p.side ? -13 : 13), y: p.y + 4, z: p.charge ? 17 : 7});
    if (!profile.online) lettering(ctx, 'OFFLINE', p.x, p.y + 28, 10, '#ffc267');
  }
  for (const bit of particles) rect(ctx, bit.color, bit.x, bit.y, 4, 4);
}

function shotTier(range) {
  return shotTiers.find(tier => range <= tier.maxRange);
}

function releaseGrade(charge, tier) {
  const error = Math.abs(charge - tier.center);
  if (error <= tier.green) return 0;
  return error <= tier.amber ? 1 : 2;
}

function cpuReleaseGrade(shooter) {
  const rating = ((shooter.cpu?.shooting ?? 72) - 72) / 145;
  const roll = Math.random();
  if (roll < clamp([.14, .28, .46][difficulty] + rating, .03, .82)) return 0;
  return roll < clamp([.62, .8, .92][difficulty] + rating * .65, .3, .98) ? 1 : 2;
}

function dunkOdds(shooter, goal) {
  const defenders = team(1 - shooter.side);
  const crowd = defenders.filter(p => distance(p, goal) < 40 || distance(p, shooter) < 28);
  if (!crowd.length) return .99;
  const rimProtector = crowd.some(p => distance(p, goal) < 34 && !isBehind(p, shooter));
  const defense = Math.max(...crowd.map(p => p.cpu?.defense ?? 72));
  const finishing = shooter.cpu?.finishing ?? 72;
  return clamp((rimProtector ? .54 : .73) - (crowd.length - 1) * .11 + (finishing - defense) * .004, .22, .85);
}

function shotAttempt(p, cpu, contested = true) {
  const target = rim(p.side);
  const range = distance(p, target);
  const dunk = range <= (powered(p, 'spring') ? 90 : dunkRange);
  const tier = shotTier(range);
  const grade = dunk || powered(p, 'sniper') ? 0 : cpu ? cpuReleaseGrade(p) : releaseGrade(p.charge, tier);
  const pressure = contested ? distance(p, nearest(p, team(1 - p.side))) : Infinity;
  const chance = dunk ? contested ? dunkOdds(p, target) : .99 : tier.odds[grade] * (pressure < 35 ? .72 : 1);
  const boost = powered(p, 'sniper') ? .14 : powered(p, 'spring') && dunk ? .24 : 0;
  const fog = contested && team(1 - p.side).some(q => powered(q, 'blackout') && distance(p, q) < 150) ? .55 : 1;
  const made = Math.random() < clamp((chance + boost) * fog, 0, .99);
  const end = made ? target : {x: target.x + (p.side ? 1 : -1) * (28 + Math.random() * 42),
    y: clamp(center + (Math.random() - .5) * 190, 65, 435)};
  return {type: 'shot', p, x: p.x, y: p.y, end, points: isThree(p) ? 3 : 2, dunk, made, grade, tier,
    age: 0, duration: dunk ? made ? .32 : .52 : clamp(.42 + range / 660, .49, 1.12)};
}

function shot(p, cpu = false) {
  const target = rim(p.side);
  const range = distance(p, target);
  const points = isThree(p) ? 3 : 2;
  const dunk = range <= (powered(p, 'spring') ? 90 : dunkRange);
  const contact = team(1 - p.side).find(q =>
    distance(p, q) < 25 && (q.swipe > 0 || (q.jump > 0 && isBehind(q, p))));
  if (contact && !powered(p, 'bubble')) {
    whistle('SHOOTING FOUL', contact, p, points);
    return;
  }
  const attempt = shotAttempt(p, cpu);
  const {grade, tier} = attempt;
  p.stats.shots++;
  if (points === 3) p.stats.threeAttempts++;
  const passer = assist?.receiver === p && possessionAge <= assist.expiresAfter
    ? assist.passer : null;
  assist = null;
  flight = {...attempt, passer, protected: powered(p, 'bubble')};
  notifyPhone(p.human, attempt.dunk ? 'Dunk attempt' : `${tier.name} · ${releaseNames[grade]} release`);
  if (powered(p, 'sniper')) p.powerTime = 0;
  owner = null;
  p.charge = 0;
  if (dunk) p.jump = .36;
  if (!cpu && !dunk) call(`${tier.name} · ${releaseNames[grade]} RELEASE`, .62);
  tone(dunk ? [175, 112] : [470]);
}

function action(p, state, dt) {
  if (state.press[4]) activateAbility(p);
  if (owner === p) {
    if (state.press[3]) pass(p, state);
    else if (state.down[0] && (p.charge || p.ready <= 0)) p.charge = Math.min(p.charge + dt, maxCharge);
    else if (state.release[0] && p.charge) shot(p);
  } else if (owner?.side === p.side) {
    if (state.press[3]) p.request = 1.5;
  } else {
    if (state.press[0] && p.ready <= 0) jump(p);
    if (state.press[2] && p.ready <= 0) swipe(p);
  }
}

function jump(p) {
  p.jump = .35;
  p.ready = .67;
}

function isBehind(defender, attacker) {
  return (attacker.x - defender.x) * (attacker.side ? -1 : 1) > 8;
}

function swipe(p) {
  p.swipe = .24;
  p.ready = .82;
  if (!owner || owner.side === p.side || distance(owner, p) >= 27 || powered(owner, 'bubble')) return;
  if (owner.charge >= .26) {
    whistle('SHOOTING FOUL', p, owner, isThree(owner) ? 3 : 2);
  } else if (isBehind(p, owner) && distance(p, owner) < 23) {
    whistle('REACH-IN FOUL', p, owner);
  } else if (owner.ready <= 0) {
    owner.charge = 0;
    gainBall(p);
    p.stats.steals++;
    p.ready = .4;
    call('PICKPOCKET!');
    tone([200, 420]);
  }
}

function simulateCPU(p, dt) {
  if (ruleset === 'chaos' && p.powerCooldown <= 0 && cpuWantsAbility(p)) activateAbility(p);
  const goal = rim(p.side);
  const attack = p.side ? -1 : 1;
  const pace = [118, 143, 166][difficulty] + ((p.cpu?.speed ?? 75) - 75) * 1.12;
  const defense = (p.cpu?.defense ?? 70) / 70;
  let target;
  if (owner === p) {
    const range = distance(p, goal);
    const request = team(p.side).find(q => q !== p && q.request > 0 && distance(p, q) < 350);
    const defender = nearest(p, team(1 - p.side));
    if (p.ready <= 0 && request && !p.charge) {
      const d = Math.max(1, distance(p, request));
      pass(p, {x: (request.x - p.x) / d, y: (request.y - p.y) / d});
      return;
    }
    if (p.ready <= 0 && (p.charge || range < 75 || (range < 250 && shotClock < 8 && distance(p, defender) > 39) || shotClock < 1.3)) {
      p.charge += dt;
      if (p.charge >= .61) shot(p, true);
    }
    target = {x: goal.x - attack * 32, y: center + Math.sin(possessionAge * 1.9) * 75};
  } else if (loose) {
    target = loose;
  } else if (flight?.type === 'shot') {
    target = {x: flight.end.x - attack * (12 + p.slot * 16), y: flight.end.y + (p.slot - 1) * 28};
  } else if (p.side === side) {
    const ball = owner || flight?.target;
    const lane = (p.slot === 0 || (p.slot === 1 && ball?.slot === 0)) ? -1 : 1;
    target = {x: clamp((ball?.x ?? 480) + attack * 110, 150, 810),
      y: center + lane * (127 + Math.sin(possessionAge * 2 + p.slot) * 30)};
  } else {
    const opponent = team(side)[p.slot];
    const ball = owner || flight?.target;
    const chase = ball && p === nearest(ball, team(p.side).filter(q => !q.human));
    const mark = chase ? ball : opponent;
    target = {x: mark.x + attack * (chase ? -21 : -39), y: mark.y + (chase ? 0 : 8)};
    if (owner && chase && p.ready <= 0 && distance(p, owner) < 26 && possessionAge > 1) {
      if (owner.charge > .44) {
        if (Math.random() < dt * [1.4, 2.6, 4.1][difficulty] * defense) jump(p);
      } else if (Math.random() < dt * [.16, .33, .62][difficulty] * defense) swipe(p);
    }
  }
  const d = Math.max(10, distance(p, target));
  const speed = (p.charge ? pace * .36 : owner === p ? pace + 22 : pace) * mobility(p);
  p.vx = (target.x - p.x) / d * speed;
  p.vy = (target.y - p.y) / d * speed;
}

function ballPosition(f) {
  const t = clamp(f.age / f.duration, 0, 1);
  const end = f.end || f.target;
  if (f.dunk && !f.made && t > .62) {
    const goal = rim(f.p.side);
    const bounce = (t - .62) / .38;
    return {x: goal.x + (end.x - goal.x) * bounce, y: goal.y + (end.y - goal.y) * bounce,
      z: 13 * Math.sin(bounce * Math.PI)};
  }
  const landing = f.dunk && !f.made ? rim(f.p.side) : end;
  const travel = f.dunk && !f.made ? t / .62 : t;
  return {x: f.x + (landing.x - f.x) * travel, y: f.y + (landing.y - f.y) * travel,
    z: Math.sin(Math.PI * travel) * (f.type === 'pass' ? 18 : f.dunk ? 40 : 87)};
}

function advanceBall(dt) {
  if (loose) {
    if (time <= 0) return;
    loose.age += dt;
    const seekers = players.filter(p => distance(p, loose) < (powered(p, 'magnet') ? 85 : powered(p, 'giant') ? 42 : 19));
    const p = nearest(loose, seekers.length ? seekers : players);
    if (seekers.length || loose.age > 2) {
      const changed = side !== p.side;
      gainBall(p);
      p.stats.rebounds++;
      if (!changed) shotClock = Math.max(shotClock, 6);
      call(changed ? 'DEFENSIVE BOARD' : 'OFFENSIVE BOARD', .63);
    }
    return;
  }
  if (!flight) return;
  const f = flight;
  f.age += dt;
  const point = ballPosition(f);
  if (f.type === 'pass') {
    const defender = nearest(point, team(1 - f.p.side));
    if (!f.express && f.age > .08 && distance(point, defender) < (defender.swipe ? 24 : 12)) {
      gainBall(defender);
      defender.stats.steals++;
      call('INTERCEPTED!');
    } else if (f.age >= f.duration) {
      gainBall(f.target);
      assist = {passer: f.p, receiver: f.target, expiresAfter: possessionAge + 2.5};
    }
    return;
  }

  const blocker = team(1 - f.p.side).find(p =>
    !f.protected && p.jump > 0 && f.age < .19
    && distance(p, f) < (powered(p, 'giant') ? 80 : 43) + ((p.cpu?.defense ?? 72) - 72) * .35 && distance(p, point) < (powered(p, 'giant') ? 80 : 46));
  if (blocker) {
    if (time === 0) periodResult = 'SHOT BLOCKED';
    blocker.stats.blocks++;
    benchCheer[blocker.side] = 1.35;
    loose = {x: clamp(point.x + (f.p.side ? 26 : -26), 75, 885), y: point.y, age: 0};
    flight = null;
    saveHighlight('REJECTED!', point, 1, sceneSnapshot(point));
    call('REJECTED!');
    tone([164, 120]);
    return;
  }
  if (f.age < f.duration) return;
  flight = null;
  if (!f.made) {
    if (time === 0) periodResult = 'OFF THE RIM';
    loose = {...f.end, age: 0};
    notifyPhone(f.p.human || f.p.phoneSeat, f.dunk ? 'Dunk rimmed out' : 'Shot missed');
    call(f.dunk ? 'DUNK RIMMED OUT' : 'OFF THE RIM', .66);
    tone([175]);
    return;
  }
  notifyPhone(f.p.human || f.p.phoneSeat, `BUCKET · +${f.points}`);
  score[f.p.side] += f.points;
  f.p.stats.points += f.points;
  benchCheer[f.p.side] = f.dunk ? 2.3 : f.points === 3 ? 1.9 : 1.25;
  f.p.stats.fieldGoals++;
  if (f.points === 3) f.p.stats.threes++;
  if (f.passer) f.passer.stats.assists++;
  const goal = rim(f.p.side);
  const atHorn = time === 0;
  const title = atHorn ? 'BUZZER BEATER!' : f.dunk ? 'SLAM DUNK!' : f.points === 3 ? 'FROM DOWNTOWN!' : 'BUCKET!';
  burst(goal, colors[f.p.side]);
  call(title);
  tone(f.dunk ? [210, 380, 690] : [440, 554, 740]);
  const feature = atHorn || f.dunk || f.points === 3;
  const clip = saveHighlight(title, goal, feature ? 3 : 2, sceneSnapshot(point));
  if (feature) sequence = {kind: 'replay', age: 0, duration: atHorn ? 2.3 : 1.65, clip, scoringSide: f.p.side, atHorn};
  else afterBasket(f.p.side);
}

function afterBasket(scoringSide) {
  if (time > 0) {
    layout(1 - scoringSide);
    if (callTime <= 0) $('status').textContent = names[side] + ' POSSESSION';
  }
}

function finish() {
  mode = 'end';
  const winner = score[0] > score[1] ? 0 : 1;
  const unlocking = !chaosUnlocked;
  chaosUnlocked = true;
  try { localStorage.setItem('hoops-chaos-unlocked', '1'); } catch {}
  showChaosLock();
  showBoxScore();
  overlay(`${names[winner]} WIN`, `${names[0]} ${score[0]} – ${score[1]} ${names[1]}${unlocking ? ' · Chaos mode unlocked' : ''}`, 'REMATCH');
  showAwards();
  $('next-game').hidden = typeof window.couchJoinstick?.backToLobby !== 'function';
  $('title').style.color = colors[winner];
  $('status').textContent = names[winner] + ' WIN';
}

function showAwards() {
  const pick = value => {
    const people = players.filter(p => (p.human || p.phoneSeat) && value(p) > 0);
    const pool = people.length ? people : players;
    const best = pool.reduce((a, b) => value(b) > value(a) ? b : a);
    return value(best) > 0 ? best : null;
  };
  const awards = [
    ['PLAYER OF THE GAME', pick(p => p.stats.points * 3 + p.stats.rebounds * 2 + p.stats.assists * 2 + p.stats.steals * 3 + p.stats.blocks * 3),
      p => `${p.stats.points} pts · ${p.stats.rebounds} reb · ${p.stats.assists} ast`],
    ['SHARPSHOOTER', pick(p => p.stats.threes), p => `${p.stats.threes}–${p.stats.threeAttempts} from three`],
    ['LOCKDOWN', pick(p => p.stats.steals + p.stats.blocks), p => `${p.stats.steals} stl · ${p.stats.blocks} blk`]
  ].filter(([, p]) => p);
  $('awards').replaceChildren(...awards.map(([title, p, detail]) => {
    const item = gameElement('li');
    const name = gameElement('span', {text: p.statsLabel});
    name.style.color = colors[p.side];
    item.append(gameElement('b', {text: title}), name, gameElement('small', {text: detail(p)}));
    return item;
  }));
  $('awards').hidden = !awards.length;
}

function showBoxScore() {
  const rows = $('box-score').querySelectorAll('tbody tr:not(:first-child)');
  players.forEach((p, i) => {
    const stat = p.stats;
    const values = [p.statsLabel, stat.points, `${stat.fieldGoals}–${stat.shots}`,
      `${stat.threes}–${stat.threeAttempts}`, `${stat.freeThrows}–${stat.freeThrowAttempts}`,
      stat.rebounds, stat.assists, stat.steals, stat.blocks, stat.fouls];
    rows[i].replaceChildren(...gameTableCells(values));
  });
}

function nextPeriod() {
  if (quarter === 2) {
    const clips = [...highlights].sort((a, b) => b.priority - a.priority).slice(0, 3).reverse();
    sequence = {kind: 'halftime', age: 0, clips, duration: 3.4 + clips.length * 2};
    $('skip-show').hidden = false;
    call('HALFTIME', 1);
    tone([262, 330, 392, 523, 659]);
    return;
  }
  startNextQuarter();
}

function startNextQuarter() {
  if (quarter >= 4 && score[0] !== score[1]) {
    finish();
    tone([296, 392, 587]);
    return;
  }
  quarter++;
  periodResult = null;
  time = periodTime;
  layout((quarter - 1) % 2, true);
  call(quarter >= 5 ? `OVERTIME ${quarter - 4}` : quarter === 3 ? 'SECOND HALF' : `QUARTER ${quarter}`);
  tone([370, 555]);
}

function mobility(p) {
  return (1 - (p.fatigue || 0) * .24) * (p.injury > 0 ? .72 : 1) * (p.chilled > 0 ? .55 : 1) * (powered(p, 'rocket') ? 1.45 : 1);
}

function updateCondition(p, dt, sprinting) {
  const exertion = Math.min(1, Math.hypot(p.vx, p.vy) / 165);
  p.fatigue = clamp(p.fatigue + dt * (.0034 + .008 * exertion + (sprinting ? .018 : 0)), 0, 1);
  p.injury = Math.max(0, p.injury - dt);
  p.injuryCooldown = Math.max(0, p.injuryCooldown - dt);
}

function checkContact(a, b, approach) {
  if (a.side === b.side || approach < 215) return;
  const eligible = p => p.fatigue >= .34 && p.injuryCooldown <= 0;
  const player = eligible(a) && (!eligible(b) || a.fatigue > b.fatigue) ? a : eligible(b) ? b : null;
  if (!player) return;
  player.injury = 5;
  player.injuryCooldown = 15;
  const clip = refereeClip('INJURY TIMEOUT', player, side, player);
  sequence = {kind: 'injury', age: 0, duration: injuryReplayTime + 1.25, clip, player};
  if (owner) owner.charge = 0;
  call(`INJURY TIMEOUT · ${player.statsLabel}`, 1.2);
  tone([1150, 940]);
}

function update(dt) {
  if (callTime > 0 && (callTime -= dt) <= 0) {
    $('call').hidden = true;
    if (mode === 'live' && !sequence) $('status').textContent = names[side] + ' POSSESSION';
  }
  for (const bit of particles) {
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 140 * dt;
    bit.life -= dt;
  }
  while (particles[0]?.life <= 0) particles.shift();
  if (mode === 'lobby') {
    renderJoinCard();
    updatePractice(dt);
    return;
  }
  if (mode !== 'live') return;
  for (const teamIndex of [0, 1]) benchCheer[teamIndex] = Math.max(0, benchCheer[teamIndex] - dt);
  if (sequence) {
    advanceSequence(dt);
    return;
  }
  if (inbound > 0) {
    inbound = Math.max(0, inbound - dt);
    return;
  }

  const wasLive = time > 0;
  time = Math.max(0, time - dt);
  if (wasLive && time === 0) {
    tone([196, 196, 147]);
    if (flight?.type === 'shot') call('SHOT AT THE HORN', 1.2);
  }
  possessionAge += dt;
  if (time > 0 && flight?.type !== 'shot' && !loose) {
    const previousSeconds = Math.ceil(shotClock);
    shotClock = Math.max(0, shotClock - dt);
    if (shotClock === 0) {
      const receivingSide = 1 - side;
      const point = currentBall(0) || referee;
      const clip = refereeClip('SHOT CLOCK VIOLATION', point, receivingSide);
      layout(receivingSide);
      sequence = {kind: 'violation', age: 0, duration: 1.2, clip};
      call('SHOT CLOCK VIOLATION', sequence.duration);
      tone([940, 166, 126]);
      return;
    }
    const seconds = Math.ceil(shotClock);
    if (seconds <= 3 && seconds < previousSeconds) tone([520]);
  }
  if (time > 0) {
    for (const p of players) {
      for (const timer of ['ready', 'jump', 'swipe', 'request', 'powerTime', 'powerCooldown', 'chilled']) p[timer] = Math.max(0, p[timer] - dt);
      let sprinting = false;
      if (p.human) {
        const state = controls.get(p.human) || empty;
        action(p, state, dt);
        sprinting = state.down[1] && p.energy > .06 && Math.hypot(state.x, state.y) > .2 && !p.charge && !p.injury;
        const recharge = .33 - .16 * p.fatigue;
        p.energy = clamp(p.energy + (sprinting ? -.52 : recharge) * dt, 0, 1);
        const speed = (sprinting ? 233 : 170) * (p.charge ? .45 : 1) * (p.swipe ? .68 : 1) * mobility(p);
        p.vx = state.x * speed;
        p.vy = state.y * speed;
      } else simulateCPU(p, dt);
      if (sequence) return;
      updateCondition(p, dt, sprinting);
    }
    for (const p of players) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const [i, a] of players.entries()) {
      for (const b of players.slice(i + 1)) {
        const dx = a.x - b.x, dy = a.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d >= 23) continue;
        const approach = -((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / d;
        checkContact(a, b, approach);
        const push = (23 - d) * .32 / d;
        a.x += dx * push; a.y += dy * push;
        b.x -= dx * push; b.y -= dy * push;
        if (sequence) return;
      }
    }
    for (const p of players) {
      p.x = clamp(p.x, 77, 883);
      p.y = clamp(p.y, 54, 446);
    }
  }
  if (time === 0 && flight?.type !== 'shot') {
    sequence = {kind: 'period-break', age: 0, duration: 1.35, scene: sceneSnapshot()};
    call(periodResult || 'END OF PERIOD', 1.35);
    return;
  }
  const ball = currentBall(0);
  const tracked = ball || referee;
  const targetX = clamp(tracked.x, 105, 855);
  referee.x += clamp(targetX - referee.x, -145 * dt, 145 * dt);
  const targetY = 449;
  referee.y += clamp(targetY - referee.y, -85 * dt, 85 * dt);
  replaySample += dt;
  if (replaySample >= 1 / 24) {
    replaySample %= 1 / 24;
    replayFrames.push(sceneSnapshot(ball));
    if (replayFrames.length > 32) replayFrames.shift();
  }
  advanceBall(dt);
}

function sceneSnapshot(ball = currentBall(0)) {
  return {
    players: players.map(p => ({...p, hasBall: p === owner})),
    ref: {...referee},
    bench: [...benchCheer],
    ball
  };
}

function saveHighlight(title, focus, priority, last) {
  const clip = {title, focus: {x: focus.x, y: focus.y}, priority, frames: [...replayFrames, last]};
  if (quarter <= 2) {
    highlights.push(clip);
    if (highlights.length > 8) {
      const lowest = Math.min(...highlights.map(item => item.priority));
      highlights.splice(highlights.findIndex(item => item.priority === lowest), 1);
    }
  }
  return clip;
}

function whistle(title, defender, shooter, throws = 0) {
  fouls[defender.side]++;
  defender.stats.fouls++;
  assist = null;
  shooter.charge = 0;
  const clip = refereeClip(title, shooter, shooter.side);
  sequence = {kind: 'foul', age: 0, duration: 1.65, clip, shooter, throws, clock: shotClock};
  const ruling = throws ? `${throws} FREE THROWS` : `${names[shooter.side]} KEEP THE BALL`;
  call(`${title} · ${ruling}`, 1.65);
  tone([1150, 940]);
}

function refereeClip(title, point, receivingSide, focus = referee) {
  referee.x = clamp(point.x + (receivingSide ? 36 : -36), 90, 870);
  referee.y = clamp(point.y + (point.y > center ? -46 : 46), 70, 423);
  const scene = sceneSnapshot();
  scene.ref.receivingSide = receivingSide;
  return saveHighlight(title, focus, 2, scene);
}

function skipHalftime() {
  if (mode !== 'live' || sequence?.kind !== 'halftime') return;
  sequence = null;
  $('skip-show').hidden = true;
  for (const p of players) {
    p.fatigue = Math.max(0, p.fatigue - .32);
    p.injury = 0;
  }
  startNextQuarter();
}

function advanceSequence(dt) {
  const active = sequence;
  const previousAge = active.age;
  active.age += dt;
  if (active.kind === 'injury' && previousAge < injuryReplayTime && active.age >= injuryReplayTime) {
    call(`REFEREE · ${names[side]} KEEP THE BALL`, active.duration - active.age);
  }
  if (active.kind === 'halftime') {
    if (active.age >= active.duration) skipHalftime();
    return;
  }
  if (active.kind === 'free-throw') {
    advanceFreeThrow(active);
    return;
  }
  if (active.kind === 'recovery') {
    advanceRecovery(active);
    return;
  }
  if (active.age < active.duration) return;
  sequence = null;
  if (active.kind === 'period-break' || (active.kind === 'replay' && active.atHorn)) {
    nextPeriod();
  } else if (active.kind === 'injury') {
    if (active.player.human?.online) startRecovery(active.player);
    else finishRecovery();
  } else if (active.kind === 'violation') {
    $('status').textContent = names[side] + ' POSSESSION';
  } else if (active.kind === 'replay') {
    afterBasket(active.scoringSide);
  } else if (active.throws) {
    sequence = {kind: 'free-throw', age: 0, shooter: active.shooter, remaining: active.throws,
      total: active.throws, result: null};
    announceFreeThrow(sequence);
  } else if (time > 0) {
    layout(active.shooter.side);
    shotClock = Math.max(7, active.clock);
    $('status').textContent = names[side] + ' POSSESSION';
  }
}

function startRecovery(player) {
  const order = [...recoveryActions];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  sequence = {kind: 'recovery', player, order, age: 0, step: 0, mistakeUntil: 0};
  call(`${player.statsLabel} · INJURY RECOVERY`, 1);
}

function finishRecovery(completed = 0) {
  const player = sequence?.player;
  notifyPhone(player?.human || player?.phoneSeat, completed === 3 ? 'RECOVERED · back to the court'
    : `Recovery ended · ${completed}/3 correct · play continues`);
  sequence = null;
  call(completed ? `PLAY ON · RECOVERY ${completed}/3` : 'PLAY ON', .85);
  tone([555, 740]);
}

function advanceRecovery(active) {
  const {player, order} = active;
  if (!player.human?.online || active.age >= recoveryAnswerStart + recoveryWindow) {
    finishRecovery(active.step);
    return;
  }
  if (active.age < recoveryBrief) {
    if (controls.get(player.human)?.press[0]) active.age = recoveryBrief;
    return;
  }
  if (active.age < recoveryAnswerStart) return;
  const pressed = controls.get(player.human)?.press;
  const tapped = recoveryActions.filter(([button]) => pressed?.[button]);
  if (!tapped.length) return;
  if (tapped.length === 1 && tapped[0] === order[active.step]) {
    active.step++;
    notifyPhone(player.human, `${active.step}/3 correct · recovering faster`);
    player.injury = Math.max(0, player.injury - 1.25);
    if (active.step === order.length) finishRecovery(active.step);
    else tone([430 + 100 * active.step]);
  } else {
    notifyPhone(player.human, 'Wrong button · try again · 0.45s lost');
    active.age += .45;
    active.mistakeUntil = active.age + .3;
    tone([200]);
  }
}

function announceFreeThrow(active) {
  const number = active.total - active.remaining + 1;
  call(`FREE THROW ${number} OF ${active.total}`, .85);
}

function freeThrowNeedle(age) {
  if (age < freeThrowStart) return 0;
  const cycle = ((age - freeThrowStart) * freeThrowSpeed) % 2;
  return 1 - Math.abs(1 - cycle);
}

function advanceFreeThrow(active) {
  const {shooter} = active;
  if (active.result === null) {
    const pressed = controls.get(shooter.human)?.press[0];
    if (pressed && active.age < freeThrowStart) notifyPhone(shooter.human, 'Get ready · wait for the shared meter');
    const timed = shooter.human && pressed && active.age >= freeThrowStart;
    const automatic = active.age >= freeThrowStart + (shooter.human ? 2.4 : .67);
    if (!timed && !automatic) return;
    const needle = freeThrowNeedle(active.age);
    active.result = timed ? Math.abs(needle - .5) <= freeThrowWindow
      : !shooter.human && Math.random() < clamp([.56, .64, .72][difficulty] + ((shooter.cpu?.shooting ?? 72) - 72) / 190, .28, .9);
    active.age = 0;
    tone([470]);
    return;
  }
  if (active.age >= .57 && !active.counted) {
    active.counted = true;
    notifyPhone(shooter.human || shooter.phoneSeat, active.result ? 'Free throw good · +1' : 'Free throw missed');
    shooter.stats.freeThrowAttempts++;
    if (active.result) {
      score[shooter.side]++;
      shooter.stats.freeThrows++;
      shooter.stats.points++;
    }
    call(active.result ? 'FREE THROW GOOD · +1' : 'FREE THROW MISSED', .7);
    tone(active.result ? [440, 554, 740] : [175]);
  }
  if (active.age < 1.24) return;
  if (--active.remaining > 0) {
    Object.assign(active, {age: 0, result: null, counted: false});
    announceFreeThrow(active);
  } else {
    sequence = null;
    if (time > 0) {
      layout(1 - shooter.side);
      $('status').textContent = names[side] + ' POSSESSION';
    }
  }
}

function rect(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function circle(c, x, y, radius, fill, stroke) {
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.stroke();
  }
}

function lettering(c, words, x, y, size, color) {
  c.fillStyle = color;
  c.font = `bold ${size}px Menlo, monospace`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(words, x, y);
}

const court = document.createElement('canvas');
court.width = 960;
court.height = 500;

function paintCourt() {
  const c = court.getContext('2d');
  rect(c, '#1d1726', 0, 0, 960, 500);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 93; col++) {
      const shade = (row * 37 + col * 17 + row * col * 7) % 13;
      if (shade > 3) {
        const color = ['#574053', '#876372', '#382e47', '#a47766'][shade % 4];
        rect(c, color, col * 10 + 15 + row * 3, 5 + row * 9, 5, 4);
        rect(c, color, col * 10 + 15 + row * 3, 470 + row * 9, 5, 4);
      }
    }
  }
  rect(c, '#6c4245', 51, 36, 858, 434);
  for (let row = 0; row < 27; row++) {
    const y = 40 + row * 15.6;
    for (let x = 62; x < 898;) {
      const w = Math.min(898 - x, Math.max(35, 148 - (row * 43 + x * 17) % 100));
      const light = (x * 9 + row * 19) % 8;
      rect(c, `hsl(29 55% ${52 + light * 2}%)`, x, y, w, 15.6);
      rect(c, '#6f38252b', x, y, w, 1);
      rect(c, '#6f382528', x, y, 1, 15.6);
      rect(c, '#fdd19735', x + 5, y + 6, Math.max(0, w - 18), 1);
      x += w;
    }
  }
  const line = '#fff0cae0';
  c.lineWidth = 2.5;
  c.strokeStyle = line;
  c.strokeRect(62, 41, 836, 418);
  rect(c, line, 479, 41, 2, 418);
  circle(c, 480, center, 52, '#843749', line);
  lettering(c, 'ϟ', 480, center + 1, 58, '#ffd58d');

  for (const [i, x] of basket.entries()) {
    const sign = i ? 1 : -1;
    const base = i ? 62 : 898;
    const key = base + sign * 155;
    rect(c, i ? '#963f49' : '#257d80', Math.min(base, key), center - 60, 155, 120);
    c.strokeStyle = line;
    c.strokeRect(Math.min(base, key), center - 60, 155, 120);
    circle(c, key, center, 59, null, line);
    const theta = Math.asin(188 / three);
    const corner = x + sign * Math.sqrt(three * three - 188 * 188);
    c.beginPath();
    c.moveTo(base, center - 188);
    c.lineTo(corner, center - 188);
    if (i) c.arc(x, center, three, -theta, theta);
    else c.arc(x, center, three, Math.PI + theta, Math.PI - theta, true);
    c.lineTo(base, center + 188);
    c.stroke();
    c.save();
    c.translate(base - sign * 29, center);
    c.rotate(sign * Math.PI / 2);
    lettering(c, names[1 - i], 0, 0, 16, '#ffebc6');
    c.restore();
  }
  lettering(c, 'HOT DOGS  →', 245, 28, 12, colors[0]);
  lettering(c, '←  TURBO TOADS', 714, 28, 12, colors[1]);
  lettering(c, 'BLITZ HOOPS', 480, 477, 12, '#ffc267');
}

function drawRim(x, i) {
  rect(ctx, '#352336', x + (i ? -19 : 11), center - 31, 8, 62);
  rect(ctx, '#fbf0e3', x + (i ? -15 : 12), center - 28, 3, 56);
  circle(ctx, x, center, 10, '#482d3a77', '#fff3d3');
  circle(ctx, x, center, 8, null, '#f4733d');
}

function burst(point, color) {
  for (let i = 0; i < 30; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 45 + Math.random() * 150;
    particles.push({x: point.x, y: point.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: .7, color: i % 3 ? color : '#ffe083'});
  }
}

function drawPlayer(p, now, hasBall = p === owner) {
  const {x, y} = p;
  const raised = Math.sin((p.jump / .36) * Math.PI) * 13;
  const pace = Math.hypot(p.vx, p.vy);
  const stride = pace > 20 ? Math.sin(now * .026 + p.slot) * 4 : 0;
  const top = y - raised;
  circle(ctx, x, y + 5, 13, '#25142660');
  if (p.powerTime > 0 && ruleset === 'chaos') {
    ctx.lineWidth = powered(p, 'bubble') ? 3 : 1;
    circle(ctx, x, top, powered(p, 'bubble') ? 23 : 18, '#fff0aa16', powered(p, 'blackout') ? '#ce9eff' : '#ffe59a');
  }
  if (p.chilled > 0) lettering(ctx, 'ICE', x, top + 30, 9, '#94eaf8');
  if (p.human || hasBall) {
    ctx.lineWidth = 2;
    circle(ctx, x, y + 2, 16, null, hasBall ? '#fff3bc' : colors[p.side]);
  }
  if (p.swipe) {
    ctx.strokeStyle = '#fff0aa';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 22, -.5, 2.5);
    ctx.stroke();
  }
  rect(ctx, '#312436', x - 11, top - 8, 22, 18);
  rect(ctx, '#ffeee2', x - 8, top + 6 + stride, 5, 6);
  rect(ctx, '#ffeee2', x + 3, top + 6 - stride, 5, 6);
  rect(ctx, colors[p.side], x - 10, top - 7, 20, 13);
  const identity = p.human?.identity;
  rect(ctx, identity?.accent || '#fff8d1', x - 9, top + 3, 18, 2);
  const skin = ['#c77c55', '#9c563f', '#e9ad7a'][p.slot];
  circle(ctx, x, top - 9, 6, skin, '#392435');
  rect(ctx, '#352539', x - 5, top - 15, 10, 3);
  if (p.human) {
    rect(ctx, '#2b1c30', x - 14, top - 37, 28, 15);
    lettering(ctx, identity?.name || `P${p.human.number}`, x, top - 29, 11, identity?.accent || colors[p.side]);
    rect(ctx, '#443045', x - 13, top - 21, 26, 2);
    rect(ctx, colors[p.side], x - 13, top - 21, 26 * p.energy, 2);
  }
  if (!p.human && p.cpu && (mode === 'live' || mode === 'pause')) {
    lettering(ctx, p.cpu.surname.toUpperCase(), x, top - 23, 9, '#ffefd8');
  }
  if (p.human || p.fatigue > .6 || p.injury > 0) {
    const restY = y + 16;
    rect(ctx, '#382638', x - 13, restY, 26, 4);
    rect(ctx, p.fatigue > .66 ? '#ff876b' : '#ffda87', x - 12, restY + 1, 24 * (1 - (p.fatigue || 0)), 2);
  }
  if (p.injury > 0) {
    rect(ctx, '#49243a', x + 10, top - 20, 13, 13);
    rect(ctx, '#ffd5ca', x + 15, top - 18, 3, 9);
    rect(ctx, '#ffd5ca', x + 12, top - 15, 9, 3);
  }
  if (ruleset === 'chaos' && p.ability && (mode === 'live' || mode === 'pause')) {
    lettering(ctx, p.powerTime > 0 ? p.ability.name.toUpperCase() : p.powerCooldown > 0
      ? `${Math.ceil(p.powerCooldown)}s` : 'POWER READY', x, top + 29, 9, '#ffe59a');
  }
  if (p.request) lettering(ctx, 'PASS!', x, top - 46, 12, '#fff0aa');
  if (p.charge && p.human) {
    const range = distance(p, rim(p.side));
    if (range <= dunkRange) {
      rect(ctx, '#27182e', x - 21, top - 52, 42, 13);
      lettering(ctx, 'DUNK', x, top - 45, 11, '#ffc267');
    } else {
      const tier = shotTier(range);
      const width = 88;
      const left = x - width / 2;
      const meterY = top < 65 ? top + 34 : top - 47;
      rect(ctx, '#27182e', left - 2, meterY - 17, width + 4, 26);
      lettering(ctx, tier.name, x, meterY - 9, 10, '#fff1d6');
      rect(ctx, '#a45351', left, meterY, width, 6);
      rect(ctx, '#ffc267', left + width * (tier.center - tier.amber) / maxCharge, meterY, width * 2 * tier.amber / maxCharge, 6);
      rect(ctx, '#9cfa8a', left + width * (tier.center - tier.green) / maxCharge, meterY, width * 2 * tier.green / maxCharge, 6);
      const needle = left + width * p.charge / maxCharge;
      rect(ctx, '#fff6de', needle - 1, meterY - 3, 2, 3);
      rect(ctx, '#fff6de', needle - 1, meterY + 6, 2, 3);
    }
  }
}

function currentBall(now) {
  let point = loose;
  if (flight) point = ballPosition(flight);
  if (owner) {
    const attack = owner.side ? -1 : 1;
    point = {x: owner.x + attack * 13, y: owner.y + 4,
      z: owner.charge ? 17 : 3 + Math.abs(Math.sin(now * .019)) * 9};
  }
  return point;
}

function drawBall(point) {
  if (!point) return;
  const z = point.z || 0;
  circle(ctx, point.x, point.y, 6, '#42203d6e');
  circle(ctx, point.x, point.y - z, 6.7, '#ff9844', '#5c2d34');
  rect(ctx, '#773b36', point.x - 5, point.y - z - 1, 10, 1.4);
  rect(ctx, '#773b36', point.x - 1, point.y - z - 5, 1.4, 10);
}

function drawBench(now, cheering) {
  for (const side of [0, 1]) {
    const start = side ? 622 : 190;
    rect(ctx, '#3c293e', start - 15, 477, 164, 17);
    rect(ctx, colors[side], start - 15, 492, 164, 2);
    const loud = cheering[side] > 0;
    for (let seat = 0; seat < 5; seat++) {
      const x = start + seat * 33;
      const hop = loud ? reducedMotion?.matches ? 4 : 3 + Math.abs(Math.sin(now * .018 - seat * .63)) * 8 : 0;
      const y = 483 - hop;
      rect(ctx, '#211827', x - 9, y - 6, 18, 14);
      rect(ctx, colors[side], x - 8, y - 6, 16, 10);
      const skin = ['#c77c55', '#9c563f', '#e9ad7a'][seat % 3];
      circle(ctx, x, y - 9, 5, skin, '#392435');
      if (loud) {
        rect(ctx, skin, x - 13, y - 14, 4, 12);
        rect(ctx, skin, x + 9, y - 14, 4, 12);
      }
    }
  }
}

function drawRef({x, y}) {
  circle(ctx, x, y + 4, 11, '#25142670');
  rect(ctx, '#242134', x - 9, y - 6, 18, 18);
  for (let i = -6; i <= 6; i += 4) rect(ctx, '#fff4df', x + i, y - 6, 2, 11);
  circle(ctx, x, y - 9, 5, '#c78760', '#392435');
}

function drawScene(now, scene) {
  ctx.drawImage(court, 0, 0);
  basket.forEach(drawRim);
  drawBench(now, scene?.bench || benchCheer);
  drawRef(scene?.ref || referee);
  for (const p of [...(scene?.players || players)].sort((a, b) => a.y - b.y)) {
    drawPlayer(p, now, scene ? p.hasBall : p === owner);
  }
  drawBall(scene ? scene.ball : currentBall(now));
}

function caption(title, subtitle) {
  rect(ctx, '#23172eee', 0, 388, 960, 112);
  rect(ctx, '#ffc267', 0, 388, 960, 3);
  lettering(ctx, title, 480, 424, 30, '#fff1d6');
  lettering(ctx, subtitle, 480, 463, 17, '#ffc267');
}

function showClip(clip, age, duration, label) {
  const progress = clamp(age / duration, 0, 1);
  const index = reducedMotion?.matches ? clip.frames.length - 1 : Math.floor(progress * (clip.frames.length - 1));
  const scene = clip.frames[index];
  ctx.save();
  if (!reducedMotion?.matches) {
    const zoom = 1 + .55 * Math.sin(Math.min(1, age / .36) * Math.PI / 2);
    const x = clamp(clip.focus.x, 480 / zoom, 960 - 480 / zoom);
    const y = clamp(clip.focus.y, 250 / zoom, 500 - 250 / zoom);
    ctx.translate(480 - x * zoom, 250 - y * zoom);
    ctx.scale(zoom, zoom);
  }
  drawScene(age * 700, scene);
  ctx.restore();
  caption(clip.title, label);
}

function showReferee(clip, age, ruling, gesture) {
  const scene = clip.frames.at(-1);
  const {x, y, receivingSide} = scene.ref;
  const direction = receivingSide === 1 ? -1 : 1;
  const motion = !reducedMotion?.matches;
  const arrival = motion ? Math.min(1, age / .3) : 1;
  const zoom = 1 + 5.3 * (1 - (1 - arrival) ** 3);
  const pose = motion ? clamp((age - .22) / .28, 0, 1) : 1;
  rect(ctx, '#25182e', 0, 0, 960, 500);
  ctx.save();
  ctx.translate(480, 192);
  ctx.scale(zoom, zoom);
  ctx.translate(-x, -y);
  ctx.drawImage(court, 0, 0);
  rect(ctx, '#24163386', x - 500, y - 300, 1000, 600);
  circle(ctx, x, y, 23, '#ffdc9a36', '#ffe1a4');
  rect(ctx, '#21182a', x - 6, y + 5, 4, 12);
  rect(ctx, '#21182a', x + 2, y + 5, 4, 12);
  drawRef(scene.ref);
  rect(ctx, '#3b2931', x - 2, y - 8, 4, 2);
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d3986c';
  ctx.beginPath();
  ctx.moveTo(x - direction * 8, y - 3);
  ctx.lineTo(x - direction * (8 + 5 * (1 - pose)), y + 5 - 7 * (1 - pose));
  ctx.lineTo(x - direction * (8 + 4 * (1 - pose)), y + 9 - 17 * (1 - pose));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + direction * 8, y - 3);
  if (gesture === 'shooting') {
    ctx.lineTo(x + direction * (13 + 2 * pose), y + 5 - 24 * pose);
  } else if (gesture === 'injury') {
    ctx.lineTo(x + direction * (9 - 8 * pose), y + 6 - 17 * pose);
  } else {
    ctx.lineTo(x + direction * (10 + 12 * pose), y + 8 - 12 * pose);
  }
  ctx.stroke();
  if (pose > .8 && gesture === 'possession') {
    lettering(ctx, direction === 1 ? '→' : '←', x + direction * 28, y - 5, 11, colors[receivingSide]);
  }
  ctx.restore();
  caption(clip.title, ruling);
}

function drawHalftime(active) {
  const {age, clips, duration} = active;
  const highlight = Math.floor((age - 1.7) / 2);
  if (highlight >= 0 && highlight < clips.length) {
    showClip(clips[highlight], (age - 1.7) % 2, 2, `FIRST-HALF HIGHLIGHTS  ·  ${highlight + 1} / ${clips.length}`);
    return;
  }
  ctx.drawImage(court, 0, 0);
  rect(ctx, '#1c1125eb', 0, 0, 960, 500);
  for (let i = 0; i < 12; i++) {
    const sway = reducedMotion?.matches ? 0 : Math.sin(age * 2 + i * .45) * 15;
    rect(ctx, i % 2 ? '#ff826f27' : '#72e6de25', i * 87 - 22 + sway, 48, 38, 404);
  }
  lettering(ctx, 'BLITZ HOOPS', 480, 95, 22, '#ffc267');
  lettering(ctx, 'HALFTIME SHOW', 480, 150, 59, '#fff1d6');
  lettering(ctx, names[0], 255, 236, 24, colors[0]);
  lettering(ctx, names[1], 705, 236, 24, colors[1]);
  lettering(ctx, score[0], 255, 305, 63, colors[0]);
  lettering(ctx, score[1], 705, 305, 63, colors[1]);
  lettering(ctx, `${fouls[0]} FOULS`, 255, 372, 19, '#fff1d6');
  lettering(ctx, `${fouls[1]} FOULS`, 705, 372, 19, '#fff1d6');
  lettering(ctx, age < 1.7 && clips.length ? 'FIRST-HALF HIGHLIGHTS' : `SECOND HALF IN ${Math.ceil(duration - age)}`,
    480, 442, 17, '#ffc267');
}

function drawFreeThrow(active, now) {
  const {shooter, age, result, total, remaining} = active;
  const goal = rim(shooter.side);
  const direction = shooter.side ? -1 : 1;
  const shooterX = shooter.side ? 217 : 743;
  const progress = result === null ? 0 : clamp(age / .57, 0, 1);
  const ball = {
    x: shooterX + (goal.x - shooterX) * progress,
    y: center + (result === false ? progress * 19 : 0),
    z: Math.sin(progress * Math.PI) * 68 + (1 - progress) * 10
  };
  const lineup = players.filter(p => p !== shooter).map((p, i) => ({
    ...p, x: shooterX + direction * (24 + (i % 3) * 29), y: center + (i < 3 ? -75 : 75),
    vx: 0, vy: 0, jump: 0, swipe: 0, charge: 0, request: 0
  }));
  lineup.push({...shooter, x: shooterX, y: center, vx: 0, vy: 0, jump: 0, swipe: 0, charge: 0, request: 0});
  drawScene(now, {players: lineup, ref: {x: goal.x - direction * 31, y: 360}, ball});
  const hint = result === null
    ? shooter.human ? age < freeThrowStart ? 'GET READY · WATCH THE SHARED METER' : 'TAP FREE THROW IN THE GREEN' : 'CPU AT THE LINE'
    : age < .57 ? names[shooter.side] : result ? 'GOOD · +1 POINT' : 'MISSED';
  caption(`FREE THROW ${total - remaining + 1} / ${total}`, hint);
  if (result === null) {
    const width = 210, left = shooterX - width / 2;
    const needle = freeThrowNeedle(age);
    rect(ctx, '#23172e', left - 4, 160, width + 8, 23);
    rect(ctx, '#a45351', left, 164, width, 15);
    rect(ctx, '#9cfa8a', left + width * (.5 - freeThrowWindow), 164, width * 2 * freeThrowWindow, 15);
    rect(ctx, '#fff6de', left + width * needle - 2, 162, 4, 19);
  }
}

function drawRecovery(active, now) {
  drawScene(now);
  rect(ctx, '#1c1125e9', 0, 0, 960, 500);
  const briefing = active.age < recoveryBrief;
  const preview = active.age >= recoveryBrief && active.age < recoveryAnswerStart;
  const remaining = Math.max(0, recoveryAnswerStart + recoveryWindow - active.age);
  lettering(ctx, `${active.player.statsLabel} · INJURY TIMEOUT`, 480, 101, 21, '#ffc267');
  lettering(ctx, 'QUICK RECOVERY', 480, 150, 49, '#fff1d6');
  for (const [i, [, label]] of active.order.entries()) {
    const x = 197 + i * 192;
    const done = i < active.step;
    rect(ctx, done ? '#265750' : '#473049', x, 209, 182, 78);
    lettering(ctx, preview || done ? label : '?', x + 91, 249, 27, done ? '#a3ffe8' : '#fff1d6');
  }
  if (!briefing && !preview) {
    rect(ctx, '#473049', 197, 309, 566, 8);
    rect(ctx, '#ffc267', 197, 309, 566 * clamp(remaining / recoveryWindow, 0, 1), 8);
  }
  const hint = briefing ? 'READ YOUR PHONE · TAP READY TO START' : preview ? 'MEMORIZE THIS ORDER ON THE SHARED SCREEN' : active.age < active.mistakeUntil ? 'WRONG BUTTON · TRY AGAIN'
    : `REPEAT IT ON YOUR PHONE · ${active.step}/3 · ${remaining.toFixed(1)}s`;
  lettering(ctx, hint, 480, 358, 20, '#fff1d6');
  lettering(ctx, 'EACH CORRECT TAP SHORTENS THE INJURY', 480, 400, 15, '#ffc267');
}

function draw(now) {
  const active = sequence;
  if (mode === 'lobby') drawPractice(now);
  else if (active?.kind === 'halftime') drawHalftime(active);
  else if (active?.kind === 'replay') showClip(active.clip, active.age, active.duration, 'INSTANT REPLAY');
  else if (active?.kind === 'period-break') {
    drawScene(now, active.scene);
    caption(periodResult || 'END OF PERIOD', `${names[0]} ${score[0]}  ·  ${score[1]} ${names[1]}`);
  } else if (active?.kind === 'injury') {
    if (active.age < injuryReplayTime) {
      showClip(active.clip, active.age, injuryReplayTime, 'INSTANT REPLAY');
    } else {
      showReferee(active.clip, active.age - injuryReplayTime,
        `${active.player.statsLabel} STAYS IN · ${names[side]} BALL`, 'injury');
    }
  } else if (active?.kind === 'foul' || active?.kind === 'violation') {
    const ruling = active.kind === 'violation' ? `${names[side]} BALL`
      : active.throws ? `${active.throws} FREE THROWS AWARDED` : 'SIDE OUT · OFFENSE KEEPS THE BALL';
    showReferee(active.clip, active.age, ruling, active.throws ? 'shooting' : 'possession');
  } else if (active?.kind === 'recovery') drawRecovery(active, now);
  else if (active?.kind === 'free-throw') drawFreeThrow(active, now);
  else {
    drawScene(now);
    for (const bit of particles) rect(ctx, bit.color, bit.x, bit.y, 4, 4);
    if (inbound > 0 && mode === 'live') lettering(ctx, 'INBOUND', 480, 433, 14, '#fff2c7');
  }
  if (time === 0 && mode === 'live' && active?.kind !== 'halftime') {
    rect(ctx, '#ff786d', 0, 0, 960, 4);
    rect(ctx, '#ff786d', 0, 496, 960, 4);
  }
  for (let i = 0; i < score.length; i++) {
    updateGameText($('score' + i), String(score[i]).padStart(2, '0'));
    updateGameText($('fouls' + i), `${fouls[i]} ${fouls[i] === 1 ? 'FOUL' : 'FOULS'}`);
  }
  updateGameText($('period'), mode === 'lobby' ? 'WARM-UP' : active?.kind === 'halftime' ? 'HALF' : quarter >= 5 ? `OT${quarter - 4}` : 'Q' + quarter);
  updateGameText($('clock'), mode === 'lobby' ? '—' : time > 0 && time < 5 ? (Math.ceil(time * 10) / 10).toFixed(1)
    : '0:' + String(Math.ceil(time)).padStart(2, '0'));
  const clockRunning = mode === 'live' && !active && !inbound && time > 0 && flight?.type !== 'shot' && !loose;
  const expired = active?.kind === 'violation';
  const timerState = expired || (clockRunning && shotClock <= 5) ? 'urgent' : clockRunning ? 'running' : 'stopped';
  const shotTimer = $('shot-timer');
  if (shotTimer.dataset.state !== timerState) shotTimer.dataset.state = timerState;
  updateGameText($('shot-clock'), mode === 'lobby' ? '—' : expired ? '0.0'
    : shotClock <= 5 ? (Math.ceil(shotClock * 10) / 10).toFixed(1) : Math.ceil(shotClock));
}

$('start').addEventListener('click', menuAction);
$('warmup-start').addEventListener('click', menuAction);
$('mode-basic').addEventListener('click', () => selectRuleset('basic'));
$('mode-chaos').addEventListener('click', () => selectRuleset('chaos'));
$('change-mode').addEventListener('click', returnToLobby);
$('next-game').addEventListener('click', () => window.couchJoinstick?.backToLobby?.());
$('draft-back').addEventListener('click', cancelDraft);
$('pause').addEventListener('click', togglePause);
$('skip-show').addEventListener('click', skipHalftime);
$('difficulty').addEventListener('click', () => {
  difficulty = (difficulty + 1) % 3;
  $('difficulty').textContent = 'CPU · ' + ['ROOKIE', 'NORMAL', 'HARD'][difficulty];
});
window.addEventListener('keydown', event => {
  if (keyCodes.includes(event.code) && !event.metaKey && !event.ctrlKey && !event.altKey
    && !(event.code === 'Enter' && event.target instanceof HTMLButtonElement)) {
    keys.add(event.code);
    tapped.add(event.code);
    keyboardActive = true;
    event.preventDefault();
  }
  if (event.code !== 'Escape' || event.repeat) return;
  if (mode === 'draft') cancelDraft();
  else togglePause();
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  if (mode === 'live') togglePause();
});

const warmupPanel = $('warmup-panel');
warmupPanel.append($('lobby'));
selectRuleset('basic');
showChaosLock();
window.couchJoinstick?.describe(describePhoneControls);
paintCourt();
assignPlayers();
layout(0);
let previous = performance.now();
function frame(now) {
  const dt = clamp((now - previous) / 1000, 0, .035);
  previous = now;
  readInputs();
  update(dt);
  draw(now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

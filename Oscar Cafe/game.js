import {createCafeController} from './controller.js';

const {createCafe, readCheckpoint, menu, shifts, upgrades, goal, stations, prepStation, medals, whiskStrokes, measureTolerance} = globalThis.oscarCafe;
const $ = id => document.getElementById(id);
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};
const relay = window.couchJoinstick;
const saveKey = 'couch-oscar-cafe-v1';
let saved;
try {
  saved = readCheckpoint(JSON.parse(localStorage.getItem(saveKey)));
} catch {
  // Private browsing can disable storage. The current campaign can still be played.
}
let cafe = createCafe(saved ?? {});
if (saved?.completed) cafe.state.phase = 'final';
let mode = null;
let connected = new Set();
const seats = [null, null];
const colors = window.couchProfiles.colors;
const phoneCoats = new Map();
const sharedCoats = new Map();

function coat(player) {
  const shared = mode === 'practice';
  const profile = shared ? null : relay?.profile(seats[player]);
  const choice = shared ? sharedCoats.get(player) : phoneCoats.get(seats[player]);
  return {choice: choice ?? '', automatic: profile?.color ?? (player ? 'orange' : 'pink')};
}
let waiting = false;
let manualPause = false;
let campaign;
let lastSave = 0;
let receiptTimer;
const isPaused = () => waiting || manualPause;
const instructions = $('instructions');
const stationNames = Object.fromEntries(Object.entries(stations).map(([id, station]) => [id, station.name]));
let audio;
let sound = false;
let noticeKey;
let lastTime = performance.now();
const practice = [0, 1].map(player => createCafeController($('practice-' + player), command => handle(player, command)));

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function save() {
  if (cafe.state.training) return;
  lastSave = performance.now();
  try {
    localStorage.setItem(saveKey, JSON.stringify(cafe.snapshot()));
  } catch {
    // Saved progress is optional for the live game.
  }
}

function chime(adoption = false) {
  if (!sound || audio?.state !== 'running') return;
  const now = audio.currentTime;
  (adoption ? [523, 659, 784] : [660, 880]).forEach((tone, i) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const start = now + i * .08;
    osc.type = 'sine';
    osc.frequency.value = tone;
    gain.gain.setValueAtTime(.035, start);
    gain.gain.exponentialRampToValueAtTime(.001, start + .18);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + .18);
  });
}

$('sound').onclick = async () => {
  if (sound) sound = false;
  else {
    try {
      audio ??= new AudioContext();
      await audio.resume();
      sound = true;
      chime();
    } catch {
      sound = false;
    }
  }
  $('sound').textContent = sound ? 'Sound on' : 'Sound off';
  $('sound').setAttribute('aria-pressed', sound);
};

function label(player) {
  return (mode !== 'practice' && relay?.label(seats[player])) || 'Player ' + (player + 1);
}

function start(nextMode, training = false) {
  if (training) {
    campaign = cafe;
    cafe = createCafe({}, Math.random, true);
  }
  mode = nextMode;
  cafe.start();
  lastTime = performance.now();
  render();
}

function handle(player, command) {
  if (!command) return;
  if (command.action === 'coat') {
    if (!['lobby', 'active', 'shop'].includes(cafe.state.phase)) return;
    const {value} = command;
    if (value !== '' && (typeof value !== 'string' || !Object.hasOwn(colors, value))) return;
    const shared = mode === 'practice';
    const overrides = shared ? sharedCoats : phoneCoats;
    const slot = shared ? player : seats[player];
    if (value) overrides.set(slot, value);
    else overrides.delete(slot);
    render();
    return;
  }
  if (isPaused() || !cafe.task(player, command) || command.action === 'move') return;
  if (['buy', 'next', 'adopt', 'serve'].includes(command.action)) save();
  if (command.action === 'adopt' || command.action === 'serve') {
    chime(command.action === 'adopt');
    const flash = $('floor-flash');
    flash.textContent = command.action === 'adopt' ? '♥  Forever home!' : '✓  Order served';
    flash.classList.add('show');
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => flash.classList.remove('show'), 1800);
  }
  render();
}

function setPause(value) {
  if (value) cafe.stopSteering();
  manualPause = value;
  lastTime = performance.now();
  render();
}

$('pause').onclick = () => setPause(!manualPause);
$('help').onclick = () => {
  instructions.dataset.resume = String(!manualPause);
  if (cafe.state.phase === 'active') setPause(true);
  instructions.showModal();
};
instructions.addEventListener('close', () => {
  if (instructions.dataset.resume === 'true') setPause(false);
});
window.addEventListener('pagehide', save);

function describe(ids = seats) {
  const {phase, hands, orders, cats, crew, day, upgradeLevels, cash, training, dishes} = cafe.state;
  const info = {phase: 'spectator', note: mode === 'practice' ? 'This shift uses the shared-screen controls.'
    : 'The café has two seats. Waiting for a spot to open.'};
  return Object.fromEntries([['_default', info], ...ids.flatMap((id, player) => id === null ? [] : [[id, {
    phase: isPaused() ? 'paused' : phase,
    name: label(player),
    note: waiting ? 'Waiting for the other controller. Your shift is paused.'
      : manualPause ? 'The shared screen paused the shift.' : phase === 'final' || phase === 'trained'
        ? 'See the shared screen for your results.' : 'Wait for the host to open the café.',
    color: coat(player),
    station: crew[player].station,
    nearby: phase === 'active' && !crew[player].station ? cafe.nearby(player) : null,
    destination: crew[player].destination,
    stationNames: day >= 2 ? stationNames : Object.fromEntries(Object.entries(stationNames).filter(([id]) => id !== 'dining')),
    handoff: !!(hands[player] &&
      (hands[player].status === 'ready' || prepStation(menu[hands[player].recipe].kind) !== crew[player].station) &&
      crew[player].station && crew[player].station === crew[1 - player].station && !hands[1 - player]),
    dishes: crew[player].station === 'dining' ? dishes : undefined,
    training,
    day, cash: phase === 'shop' ? cash : undefined,
    held: hands[player] ? {
      id: hands[player].id, icon: menu[hands[player].recipe].icon,
      recipe: menu[hands[player].recipe].name, kind: menu[hands[player].recipe].kind,
      prep: prepStation(menu[hands[player].recipe].kind),
      ingredients: menu[hands[player].recipe].ingredients, status: hands[player].status,
      pattern: hands[player].pattern, step: hands[player].step, errors: hands[player].errors,
      attempt: hands[player].attempt, lastMiss: hands[player].lastMiss,
      ...(menu[hands[player].recipe].kind === 'whisk' ? {strokes: whiskStrokes} : {}),
      ...(menu[hands[player].recipe].kind === 'measure' ? {tolerance: measureTolerance} : {}),
    } : null,
    orders: hands[player] || crew[player].station !== 'tickets' ? [] : orders.filter(order => order.status === 'new').map(order => ({
      id: order.id, icon: menu[order.recipe].icon, name: menu[order.recipe].name,
    })),
    cats: hands[player] || crew[player].station !== 'fosters' ? [] : cats.map(cat => ({
      id: cat.id, name: cat.name, coat: cat.coat, trust: cat.trust, adopt: cafe.canAdopt(cat),
      hungry: cat.food < 48, bored: cat.joy < 48,
      feed: cafe.canCare(cat, 'feed', cafe.state.time), play: cafe.canCare(cat, 'play', cafe.state.time),
    })),
    shop: phase === 'shop' ? upgrades.map(({name, costs, effects, describe}, id) => {
      const level = upgradeLevels[id];
      return {id, name, level, max: costs.length, cost: costs[level], unlocked: level <= day,
        current: level ? describe(effects[level]) : '', next: level < costs.length ? describe(effects[level + 1]) : ''};
    }) : undefined,
  }]])]);
}

relay?.describe(() => mode === 'practice'
  ? {_default: {phase: 'spectator', note: 'This shift uses the shared-screen controls.'}} : describe());
relay?.onCafeMessage?.((id, command) => {
  const player = seats.indexOf(id);
  if (player >= 0 && connected.has(id) &&
    (mode === 'phones' || (!mode && command?.action === 'coat'))) handle(player, command);
});

function actionButton(title, fn, primary = false) {
  const node = element('button', title, 'cafe-button' + (primary ? ' primary' : ''));
  node.type = 'button';
  node.onclick = fn;
  return node;
}

const localMode = () => relay && seats.every(id => connected.has(id)) ? 'phones' : 'practice';
function paintNotice() {
  const {phase, day, stats, note, training, resume} = cafe.state;
  const paired = seats.filter(id => connected.has(id)).length;
  const key = JSON.stringify([phase, day, note, paired, waiting, manualPause, training]);
  if (noticeKey === key) return;
  noticeKey = key;
  const text = element('div');
  const row = element('div', '', 'notice-actions');
  $('notice').classList.toggle('opening', phase === 'lobby');
  if (phase === 'lobby') {
    text.append(element('strong', relay ? paired + ' of 2 phones connected' : 'Your table is ready'),
      element('p', relay ? 'Use the joystick to walk around, then interact at a station.'
        : 'Pair two phones from All games, or play with both controllers on this screen.'));
    const title = resume ? 'Resume campaign' : day ? 'Continue campaign' : 'Start campaign';
    const ready = localMode() === 'phones';
    row.append(actionButton(ready ? title : title + ' on this screen', () => start(localMode()), true),
      actionButton(relay && !ready ? 'Learn on this screen' : 'Learn the café', () => start(localMode(), true)));
  } else if (isPaused()) {
    text.append(element('strong', waiting ? 'Waiting for a player' : 'Shift paused'),
      element('p', waiting ? 'Reconnect a phone to continue, or switch both controls to this screen.'
        : 'The clock and orders are on hold.'));
    if (waiting) row.append(actionButton('Use shared-screen controls', () => {
      mode = 'practice';
      waiting = false;
      setPause(false);
    }));
    else row.append(actionButton('Resume shift', () => setPause(false), true));
  } else if (phase === 'active' && training) {
    const cue = !stats.served ? 'Claim an espresso, make it at the bar, then serve it.'
      : 'Feed and play with a foster until it’s ready to adopt.';
    text.append(element('strong', 'Training · ' + Number(Boolean(stats.served)) + ' drink · ' +
      Number(Boolean(stats.adoptions)) + ' adoption'), element('p', cue));
    row.append(actionButton('End training', returnFromTraining));
  } else if (phase === 'active') {
    text.append(element('p', note));
  } else {
    $('notice').hidden = true;
    return;
  }
  $('notice').hidden = false;
  $('notice').replaceChildren(text, row);
}

function returnFromTraining() {
  cafe = campaign ?? createCafe();
  campaign = undefined;
  mode = null;
  waiting = manualPause = false;
  render();
}

let reportKey;
function paintReport() {
  const {phase, day, stats, adopted, served, history, cash, training} = cafe.state;
  const report = $('report');
  report.hidden = !['shop', 'final', 'trained'].includes(phase) || isPaused();
  if (report.hidden) return;
  const key = JSON.stringify([phase, day, cash, training, stats, adopted, history]);
  if (key === reportKey) return;
  reportKey = key;
  const title = element('h2', phase === 'trained' ? 'You’re ready to open!' : phase === 'shop' ? 'Shift complete'
    : adopted.length >= goal ? 'The neighborhood’s favorite café' : 'Campaign complete');
  title.id = 'report-title';
  const body = element('div', '', 'report-body');
  const banner = element('span', phase === 'shop' ? shifts[day][0] : 'Oscar’s Cat Cafe', 'report-label');
  report.replaceChildren(banner, title, body);
  if (phase === 'trained') {
    body.append(element('p', 'You served your first drink and matched a foster with a home. Training leaves your campaign as you found it.'),
      actionButton('Back to the lobby', returnFromTraining, true));
    return;
  }
  const tile = (value, label) => {
    const item = element('div');
    item.append(element('strong', value), element('small', label));
    return item;
  };
  const summary = element('div', '', 'report-stats');
  if (phase === 'shop') {
    summary.append(tile('$' + stats.earned, 'Shift earnings'), tile(String(stats.served), 'Orders served'),
      tile(String(stats.adoptions), 'Cats adopted'), tile(String(stats.missed), 'Orders missed'));
    const objectives = element('ul', '', 'medal-list');
    for (const objective of medals(day, stats)) {
      const item = element('li', (objective.done ? '★ ' : '☆ ') + objective.label);
      item.classList.toggle('earned', objective.done);
      objectives.append(item);
    }
    const next = ' Next on the menu: ' + menu[day + 1].name + '.';
    body.append(summary, objectives,
      element('p', (stats.bonus ? 'Shift goal bonus: $8. ' : '') + 'Buy upgrades or open the next shift from either controller.' + next));
  } else {
    const stars = history.reduce((total, item) => total + item.stars, 0);
    summary.append(tile(String(served), 'Orders served'), tile(adopted.length + ' / ' + goal, 'Forever homes'),
      tile('$' + cash, 'Café funds'));
    if (history.length) summary.append(tile(stars + ' / ' + history.length * 3, 'Shift stars'));
    body.append(summary);
    if (adopted.length) body.append(element('p', 'Found a home: ' + adopted.join(', ')));
    body.append(actionButton('Play a new campaign', () => {
      cafe = createCafe();
      mode = null;
      save();
      render();
    }, true));
  }
}

const floorStations = Object.entries(stations).map(([id, station]) => {
  const marker = element('span', station.name, 'floor-station');
  marker.style.left = station.x + '%';
  marker.style.top = (id === 'fosters' ? 63 : id === 'dining' ? 79 : 23) + '%';
  $('floor-stations').append(marker);
  return [id, marker];
});
const actors = [0, 1].map(player => {
  const pawn = element('div', '', 'floor-worker worker-' + player);
  const badge = element('span', String(player + 1), 'worker-number');
  const ns = 'http://www.w3.org/2000/svg';
  const sprite = document.createElementNS(ns, 'svg');
  sprite.setAttribute('viewBox', '0 0 80 104');
  sprite.setAttribute('aria-hidden', 'true');
  const art = document.createElementNS(ns, 'use');
  art.setAttribute('href', 'staff.svg#staff');
  sprite.append(art);
  const carried = element('span', '', 'carried');
  pawn.append(badge, sprite, carried);
  $('floor-crew').append(pawn);
  return {pawn, carried};
});
let floorRoster = '';
const lastPositions = [];
function paintFloor(state) {
  for (const [id, marker] of floorStations) {
    marker.hidden = id === 'dining' && state.day < 2;
    marker.classList.toggle('occupied', state.crew.some(worker => worker.station === id) && state.phase === 'active');
    marker.classList.toggle('nearby', state.phase === 'active' &&
      state.crew.some((worker, player) => !worker.station && cafe.nearby(player) === id));
  }
  state.crew.forEach((worker, player) => {
    const {pawn, carried} = actors[player];
    pawn.style.left = (worker.x + (player === 0 ? -2.5 : 2.5)) + '%';
    pawn.style.top = worker.y + (player === 0 ? 0 : 4) + '%';
    pawn.style.setProperty('--face', worker.facing ?? 1);
    const color = coat(player);
    pawn.style.setProperty('--cat-fur', colors[color.choice || color.automatic][1]);
    const position = worker.x + '/' + worker.y;
    pawn.classList.toggle('walking', state.phase === 'active' && !isPaused() && lastPositions[player] !== position);
    lastPositions[player] = position;
    const stop = stations[worker.station ?? worker.destination];
    pawn.setAttribute('aria-label', label(player) + (stop ? ' · ' + stop.name : ''));
    const held = state.hands[player];
    setText(carried, held ? (held.status === 'ready' ? menu[held.recipe].icon : '🧾') : '');
  });
  const key = JSON.stringify([state.orders.map(order => [order.id, order.recipe]), state.cats.map(cat => [cat.id, cafe.canAdopt(cat)])]);
  if (key === floorRoster) return;
  floorRoster = key;
  const animal = (className, coat, caption) => {
    const token = element('div', '', className + ' ' + coat);
    const sprite = document.createElement('img');
    sprite.src = 'cat.svg';
    sprite.alt = '';
    token.append(sprite, element('span', caption));
    return token;
  };
  $('floor-guests').replaceChildren(...state.orders.map(order => animal('floor-guest', ['ginger','plum','cream'][order.id % 3],
    menu[order.recipe].icon)));
  $('floor-fosters').replaceChildren(...state.cats.map(cat => animal('floor-foster', cat.coat,
    cat.name + (cafe.canAdopt(cat) ? ' ♥' : ''))));
}

let boardsKey;
let goalsKey;
let playersKey;
function render() {
  const {phase, day, time, cash, adopted, orders, cats, stats, dishes, history, training} = cafe.state;
  const [name, duration, , target] = shifts[day];
  const remaining = phase === 'shop' || phase === 'final' ? 0 : Math.max(0, Math.ceil(duration - time));
  $('shift').textContent = (day + 1) + ' / ' + shifts.length;
  $('clock').textContent = training ? 'Untimed' : Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
  $('clock').closest('div').classList.toggle('urgent', phase === 'active' && !training && remaining <= 15);
  setText($('floor-dishes'), dishes ? '🍽 ' + dishes : '');
  $('pause').hidden = phase !== 'active';
  $('pause').textContent = manualPause ? 'Resume' : 'Pause';
  const stampsKey = JSON.stringify([day, phase, history]);
  if ($('stamps').dataset.key !== stampsKey) {
    $('stamps').dataset.key = stampsKey;
    $('stamps').replaceChildren(...shifts.map(([title], index) => {
      const stars = history.find(item => item.day === index)?.stars;
      const tag = element('span', stars === undefined ? index + 1 : '★'.repeat(stars) + '☆'.repeat(3 - stars),
        index === day ? 'current' : '');
      tag.title = title + (stars === undefined ? '' : ' · ' + stars + ' of 3 stars');
      tag.setAttribute('aria-label', tag.title);
      return tag;
    }));
  }
  setText($('clock-label'), training ? 'Training' : phase === 'shop' || phase === 'final' ? 'Closed' : name);
  $('cash').textContent = '$' + cash;
  $('homes').textContent = adopted.length + ' / ' + goal;
  setText($('sales'), training ? 'Training orders' : 'Earnings · $' + (stats?.earned ?? 0) + ' / $' + target);
  const goals = !training && ['lobby', 'active'].includes(phase)
    ? medals(day, stats ?? {earned: 0, served: 0, adoptions: 0, flawless: 0}) : [];
  const nextGoals = JSON.stringify(goals);
  if (goalsKey !== nextGoals) {
    goalsKey = nextGoals;
    $('shift-goals').hidden = !goals.length;
    const title = element('strong', 'Shift goals');
    $('shift-goals').replaceChildren(title, ...goals.map(item => element(
      'span', (item.done ? '★ ' : '☆ ') + item.label, item.done ? 'earned' : '')));
  }
  paintNotice();
  paintReport();
  paintFloor(cafe.state);

  const nextBoard = JSON.stringify([
    orders.map(order => [order.id, order.status, order.player, Math.ceil(order.expires - time), label(order.player)]),
    cats.map(cat => [cat.id, Math.floor(cat.food), Math.floor(cat.joy), cat.trust, cafe.canAdopt(cat)]),
  ]);
  if (boardsKey !== nextBoard) paintBoards(orders, cats, training, time);
  boardsKey = nextBoard;
  const statuses = seats.map((id, player) => label(player) + ' · ' +
    (mode === 'practice' ? 'Shared screen' : connected.has(id) ? 'Connected' : 'Waiting for phone'));
  if (playersKey !== statuses.join('|')) {
    playersKey = statuses.join('|');
    $('players').replaceChildren(...statuses.map(status => element('span', status)));
  }
  $('practice').hidden = mode !== 'practice' || !['active', 'shop'].includes(phase);
  document.querySelector('.stage').classList.toggle('with-practice', !$('practice').hidden);
  if (!$('practice').hidden) {
    const items = describe(['practice-0', 'practice-1']);
    practice.forEach((panel, player) => panel.update({
      ...items['practice-' + player], name: 'Player ' + (player + 1),
    }));
  }
}

function paintBoards(orders, cats, training, time) {
  const tickets = orders.map(order => {
    const recipe = menu[order.recipe];
    const row = element('article', '', 'ticket');
    const body = element('div');
    const meter = document.createElement('meter');
    meter.max = training ? 1 : order.patience;
    meter.value = training ? 1 : Math.max(0, Math.ceil(order.expires - time));
    meter.classList.toggle('urgent', !training && order.expires - time <= 8);
    meter.setAttribute('aria-label', recipe.name + ' patience');
    body.append(element('strong', recipe.name), meter);
    row.append(element('span', recipe.icon), body, element('small',
      order.status === 'new' ? 'Open ticket' : (order.status === 'ready' ? 'Ready · ' : 'Preparing · ') + label(order.player)));
    return row;
  });
  $('orders').replaceChildren(...(tickets.length ? tickets : [element('p', 'No orders waiting.')]));

  const fosters = cats.map(cat => {
    const row = element('article', '', 'cat ' + cat.coat);
    const art = document.createElement('img');
    art.src = 'cat.svg';
    art.alt = '';
    const body = element('div');
    const title = element('strong', cat.name + ' ');
    if (cafe.canAdopt(cat)) title.append(element('small', 'Ready to adopt', 'ready'));
    const stats = element('dl');
    for (const [label, value] of [['Fullness', Math.floor(cat.food) + '%'],
      ['Happiness', Math.floor(cat.joy) + '%'], ['Trust', cat.trust + ' / 3']]) {
      const item = element('div');
      item.append(element('dt', label), element('dd', value));
      stats.append(item);
    }
    body.append(title, stats);
    row.append(art, body);
    return row;
  });
  $('cats').replaceChildren(...(fosters.length ? fosters : [element('p', cafe.state.day < shifts.length - 1 ? 'New fosters arrive next shift.' : 'Every foster has found a home.')]));

}

function step() {
  const now = performance.now();
  const elapsed = Math.min(.25, (now - lastTime) / 1000);
  lastTime = now;
  // The relay still publishes the spectator state while both controls share the screen.
  const pads = relay?.sample() ?? [];
  if (mode !== 'practice') {
    connected = new Set(pads.map(pad => pad.index));
    for (const id of connected) {
      if (seats.includes(id)) continue;
      const vacant = seats.findIndex(seat => seat === null || !connected.has(seat));
      if (vacant >= 0) {
        phoneCoats.delete(seats[vacant]);
        seats[vacant] = id;
      }
    }
    const wasWaiting = waiting;
    waiting = mode === 'phones' && ['active', 'shop'].includes(cafe.state.phase) &&
      seats.some(id => !connected.has(id));
    if (waiting && !wasWaiting) cafe.stopSteering();
  }
  const before = cafe.state.phase;
  if (!isPaused()) cafe.tick(elapsed);
  if (before !== cafe.state.phase || (cafe.state.phase === 'active' && now - lastSave >= 5000)) save();
  render();
}

render();
setInterval(step, 50);

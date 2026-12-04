import {createCafeController} from './controller.js';

const {createCafe, menu, shifts, upgrades, goal, stations, prepStation} = globalThis.oscarCafe;
const $ = id => document.getElementById(id);
const relay = window.couchJoinstick;
const saveKey = 'couch-oscar-cafe-v1';
let saved;
try {
  saved = JSON.parse(localStorage.getItem(saveKey));
} catch {
  // Private browsing can disable storage. The current campaign can still be played.
}
let cafe = createCafe(saved ?? {});
if (saved?.completed) cafe.state.phase = 'final';
let mode = null;
let connected = new Set();
const seats = [null, null];
let paused = false;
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

function start(nextMode) {
  mode = nextMode;
  cafe.start();
  lastTime = performance.now();
  render();
}

function handle(player, command) {
  if (paused || !command || !cafe.task(player, command)) return;
  if (command.action === 'buy') save();
  if (command.action === 'adopt' || command.action === 'serve') chime(command.action === 'adopt');
  render();
}

function describe(ids = seats) {
  const {phase, hands, orders, cats, day, upgrades: owned, cash} = cafe.state;
  const info = {phase: 'spectator', note: mode === 'practice' ? 'This shift uses the shared-screen controls.'
    : 'The café has two seats. Waiting for a spot to open.'};
  return Object.fromEntries([['_default', info], ...ids.flatMap((id, player) => id === null ? [] : [[id, {
    phase: paused ? 'paused' : phase,
    name: label(player),
    note: paused ? 'Shift paused. Waiting for both phones to reconnect.'
      : phase === 'final' ? 'Campaign complete! See the shared screen for your results.'
        : 'Wait for the host to open the café on the shared screen.',
    station: cafe.state.crew[player].station,
    destination: cafe.state.crew[player].destination,
    stationNames: Object.fromEntries(Object.entries(stations).map(([id, station]) => [id, station.name])),
    day, cash: phase === 'shop' ? cash : undefined,
    held: hands[player] ? {
      id: hands[player].id, icon: menu[hands[player].recipe].icon,
      recipe: menu[hands[player].recipe].name, kind: menu[hands[player].recipe].kind,
      prep: prepStation(menu[hands[player].recipe].kind),
      ingredients: menu[hands[player].recipe].ingredients, status: hands[player].status,
      pattern: hands[player].pattern, step: hands[player].step, errors: hands[player].errors,
      attempt: hands[player].attempt,
    } : null,
    orders: hands[player] ? [] : orders.filter(order => order.status === 'new').map(order => ({
      id: order.id, icon: menu[order.recipe].icon, name: menu[order.recipe].name,
    })),
    cats: hands[player] ? [] : cats.map(cat => ({
      id: cat.id, name: cat.name, adopt: cafe.canAdopt(cat),
      feed: cafe.canCare(cat, 'feed', cafe.state.time), play: cafe.canCare(cat, 'play', cafe.state.time),
    })),
    shop: phase === 'shop' ? upgrades.map(([name, cost, description], id) => ({
      id, name, cost, description, owned: owned.includes(id),
    })) : undefined,
  }]])]);
}

relay?.describe(() => mode === 'practice'
  ? {_default: {phase: 'spectator', note: 'This shift uses the shared-screen controls.'}} : describe());
relay?.onCafeMessage?.((id, command) => {
  const player = seats.indexOf(id);
  if (mode === 'phones' && player >= 0 && connected.has(id)) handle(player, command);
});

function paintNotice() {
  const {phase, day, stats, note, adopted, served} = cafe.state;
  const paired = seats.filter(id => connected.has(id)).length;
  const key = JSON.stringify([phase, day, note, paired, paused]);
  if (noticeKey === key) return;
  noticeKey = key;
  const text = element('div');
  const row = element('div', '', 'notice-actions');
  const button = (title, fn) => {
    const node = element('button', title, 'cafe-button');
    node.type = 'button';
    node.onclick = fn;
    row.append(node);
  };
  if (phase === 'lobby') {
    text.append(element('strong', relay ? paired + ' of 2 phones connected' : 'Play on the shared screen or pair two phones'),
      element('p', relay ? 'Use your phones to walk between stations. Open when both players are ready.' : 'Start a phone room from All games, pair two phones, then select Oscar’s Cat Cafe.'));
    if (relay && paired === 2) button('Open café', () => start('phones'));
    else button('Practice on this screen', () => start('practice'));
  } else if (paused) {
    text.append(element('strong', 'Shift paused'), element('p', 'Waiting for both phones. The clock will resume when they reconnect.'));
  } else if (phase === 'shop') {
    const unlock = day < 2 ? ' Next shift unlocks ' + menu[day + 1].name + '.' : '';
    text.append(element('strong', 'Shift complete · ' + stats.served + ' served · ' + stats.adoptions + ' adopted'),
      element('p', note + unlock + ' Pick upgrades or open the next shift on your controller.'));
  } else if (phase === 'final') {
    text.append(element('strong', adopted.length >= goal ? 'You reached the adoption goal!' : 'Five shifts complete'),
      element('p', served + ' orders served · ' + adopted.length + ' forever homes' + (adopted.length ? ' · ' + adopted.join(', ') : '')));
    button('New campaign', () => {
      cafe = createCafe();
      mode = null;
      save();
      render();
    });
  } else text.append(element('p', note));
  $('notice').replaceChildren(text, row);
}

const floorStations = Object.entries(stations).map(([id, station]) => {
  const marker = element('span', station.name, 'floor-station');
  marker.style.left = station.x + '%';
  marker.style.top = (id === 'fosters' ? 63 : 23) + '%';
  $('floor-stations').append(marker);
  return [id, marker];
});
const actors = [0, 1].map(player => {
  const pawn = element('div', '', 'floor-worker worker-' + player);
  const badge = element('span', String(player + 1), 'worker-number');
  const sprite = document.createElement('img');
  sprite.src = 'staff.svg';
  sprite.alt = '';
  const carried = element('span', '', 'carried');
  pawn.append(badge, sprite, carried);
  $('floor-crew').append(pawn);
  return {pawn, carried};
});
let floorRoster = '';
function paintFloor(state) {
  for (const [id, marker] of floorStations) {
    marker.classList.toggle('occupied', state.crew.some(worker => worker.station === id) && state.phase === 'active');
  }
  state.crew.forEach((worker, player) => {
    const {pawn, carried} = actors[player];
    pawn.style.left = (worker.x + (player === 0 ? -2.5 : 2.5)) + '%';
    pawn.style.top = worker.y + (player === 0 ? 0 : 4) + '%';
    pawn.style.setProperty('--face', worker.facing ?? 1);
    pawn.classList.toggle('walking', state.phase === 'active' && !paused && worker.station === null);
    pawn.setAttribute('aria-label', label(player) + ' · ' + (worker.station ? stations[worker.station].name
      : 'Walking to ' + stations[worker.destination].name));
    const held = state.hands[player];
    carried.textContent = held ? (held.status === 'ready' ? menu[held.recipe].icon : '🧾') : '';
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

function render() {
  const {phase, day, time, cash, adopted, orders, cats, stats} = cafe.state;
  const [name, duration, , target] = shifts[day];
  const remaining = phase === 'shop' || phase === 'final' ? 0 : Math.max(0, Math.ceil(duration - time));
  $('shift').textContent = (day + 1) + ' / ' + shifts.length;
  $('clock').textContent = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
  $('clock-label').textContent = phase === 'shop' || phase === 'final' ? 'Closed' : name;
  $('cash').textContent = '$' + cash;
  $('homes').textContent = adopted.length + ' / ' + goal;
  $('sales').textContent = 'Shift goal · $' + (stats?.earned ?? 0) + ' / $' + target;
  paintNotice();
  paintFloor(cafe.state);

  const tickets = orders.map(order => {
    const recipe = menu[order.recipe];
    const row = element('article', '', 'ticket');
    const body = element('div');
    const meter = document.createElement('meter');
    meter.max = order.patience;
    meter.value = Math.max(0, Math.ceil(order.expires - time));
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
  $('cats').replaceChildren(...(fosters.length ? fosters : [element('p', 'Every foster has found a home.')]));
  $('players').replaceChildren(...seats.map((id, player) => element('span', label(player) + ' · ' +
    (mode === 'practice' ? 'Shared screen' : connected.has(id) ? 'Connected' : 'Waiting for phone'))));
  $('practice').hidden = mode !== 'practice' || phase === 'final' || phase === 'lobby';
  document.querySelector('.stage').classList.toggle('with-practice', !$('practice').hidden);
  if (!$('practice').hidden) {
    const items = describe(['practice-0', 'practice-1']);
    practice.forEach((panel, player) => panel.update({
      ...items['practice-' + player], name: 'Player ' + (player + 1),
    }));
  }
}

function step() {
  const now = performance.now();
  const elapsed = Math.min(.25, (now - lastTime) / 1000);
  lastTime = now;
  if (mode !== 'practice') {
    connected = new Set(relay?.sample().map(pad => pad.index) ?? []);
    for (const id of connected) {
      if (seats.includes(id)) continue;
      const vacant = seats.findIndex(seat => seat === null || !connected.has(seat));
      if (vacant >= 0) seats[vacant] = id;
    }
    paused = mode === 'phones' && ['active', 'shop'].includes(cafe.state.phase) &&
      seats.some(id => !connected.has(id));
  }
  const before = cafe.state.phase;
  if (!paused) cafe.tick(elapsed);
  if (before !== cafe.state.phase) save();
  render();
}

render();
setInterval(step, 100);

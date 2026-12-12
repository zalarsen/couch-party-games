import {createCafeController, recipeArt} from './controller.js';
import {createCheckpointStore, slotCount} from './checkpoint.js';
import {storyChapters, epilogue, beatFor, honorGuests} from './story.js';
import {cafeArt, cafeProps} from './cafe-art.js';
import {createCafeAudio} from './audio.js';
import {floatText, burst, banner, countdown} from './fx.js';
import {createFloor} from './floor.js';

const {whackWindow, coins, createCafe, readCheckpoint, menu, shifts, shiftFor, chapterFor, shopItems, recipeIds, goal, stations, workFor, medals, partyGoals, tableLimit, adoptionReward, coatFor, baseCampaignSeconds, orbitPeriod, balanceWeights, signalNames, trailMaps,
  expansionRecipe, fosterTrait, kneadWindow, stackPeriod, stackTolerance, decor, achievements, difficulties, difficultyOrder, renovationsAt, unlocksAt,
  availability, stationOpen, decorOpen, tierDay, upgrades, chapters, sandbox, totalShifts} = globalThis.oscarCafe;
const godMode = () => sandbox(cafe.state.pace);
const difficultyIcons = {relaxed: '☕', standard: '🐾', expert: '🔥', god: '👑'};
const presetNames = ['Oscar’s Corner', 'The Purring Bean', 'Whisk & Whiskers', 'Paws for Coffee', 'The Cozy Kettle', 'Nap Time Café'];
// Save names: plain text, no control characters, at most 24 characters.
const cleanName = text => String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
const saveLabel = (slot, name) => name || 'Save ' + (slot + 1);
let renameDraft = '';
const $ = id => document.getElementById(id);
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};
const relay = window.couchJoinstick;
const colors = window.couchProfiles.colors;
const sharedCoats = [null, null];
// Hats are earned with achievements and remembered per barista name on this screen.
const hats = [
  {id: 'bow', name: 'Bow', icon: '🎀', need: 1}, {id: 'flower', name: 'Flower', icon: '🌸', need: 3},
  {id: 'cap', name: 'Cap', icon: '🧢', need: 5}, {id: 'berry', name: 'Berry clip', icon: '🍓', need: 7},
  {id: 'tophat', name: 'Top hat', icon: '🎩', need: 9}, {id: 'mortar', name: 'Scholar', icon: '🎓', need: 11},
  {id: 'pumpkin', name: 'Pumpkin', icon: '🎃', need: 13}, {id: 'crown', name: 'Crown', icon: '👑', need: 16},
];
const hatStore = 'couch-oscar-cafe-hats';
const sharedHats = ['', ''];
function readHats() {
  try {
    return JSON.parse(localStorage.getItem(hatStore)) ?? {};
  } catch {
    return {};
  }
}
const hatsEarned = () => (cafe.state.training && campaign ? campaign.state : cafe.state).achievements?.length ?? 0;
function hatFor(player) {
  const shared = mode === 'practice' || !relay;
  const chosen = shared ? sharedHats[player] : readHats()[label(player)] ?? '';
  const hat = hats.find(item => item.id === chosen);
  return hat && hat.need <= hatsEarned() ? hat : null;
}
const fallbackCoats = ['pink', 'orange', 'teal', 'violet'];
const phoneCoats = new Map();
function coat(player) {
  const shared = mode === 'practice' || !relay;
  const profile = shared ? null : relay.profile(seats[player]);
  return {choice: (shared ? sharedCoats[player] : phoneCoats.get(seats[player])) ?? '',
    automatic: profile?.color ?? fallbackCoats[player] ?? 'pink'};
}
// Three save slots, each with its own local copy and cookie backup. The slot played last opens first.
const stores = Array.from({length: slotCount}, (_, slot) => createCheckpointStore({
  normalize: readCheckpoint, document, location, getStorage: () => window.localStorage, slot,
}));
const lastSlotKey = 'couch-oscar-cafe-slot';
function readLastSlot() {
  try {
    const slot = Number(localStorage.getItem(lastSlotKey));
    return Number.isInteger(slot) && slot >= 0 && slot < slotCount ? slot : 0;
  } catch {
    return 0;
  }
}
let activeSlot = readLastSlot();
let checkpoints = stores[activeSlot];
// A slot is in use once a difficulty has been picked for it (or it holds an older save).
let slotUsed = false;
let titleView = 'main';
let pendingDelete = null;
let slotSummaries = [];
function openSlot(slot) {
  activeSlot = slot;
  checkpoints = stores[slot];
  try {
    localStorage.setItem(lastSlotKey, String(slot));
  } catch {
    // Remembering the slot is a convenience.
  }
  const {save: saved, limited} = checkpoints.load();
  slotUsed = Number.isInteger(saved?.day);
  const next = createCafe(slotUsed ? saved : {pace: 'standard'});
  if (saved?.completed) next.state.phase = 'final';
  if (limited) setText($('save-status'), 'Recovered a compact cookie backup. Some in-shift details may restart.');
  return next;
}
let cafe = openSlot(activeSlot);
let mode = null;
let connected = new Set();
// Seats 0 and 1 run the campaign. Party shifts use up to four.
const seats = [null, null, null, null];
const activeSeats = () => seats.slice(0, cafe.state.crewSize ?? 2);
const pairedPhones = () => relay ? seats.filter(id => id !== null && connected.has(id)).length : 0;
const localPads = [null, null];
const lastButtons = [{}, {}];
let gamepads = [];
let waiting = false;
let manualPause = false;
let campaign;
let lastSave = 0;
let receiptTimer;
let countdownEnd = 0;
let stopCountdown = () => {};
const countingDown = () => performance.now() < countdownEnd;
const isPaused = () => waiting || manualPause || countingDown();
const shell = document.querySelector('.cafe');
const stage = shell.querySelector('.stage');
const screenButton = $('fullscreen');
const floor = shell.querySelector('.floor');
function buzz(player, pattern) {
  if (mode !== 'phones' || !relay?.haptic) return;
  const id = seats[player];
  if (id !== null && id !== undefined) relay.haptic(id, pattern);
}
function buzzAll(pattern) {
  activeSeats().forEach((_, player) => buzz(player, pattern));
}
let fitOnly = false;

function paintFullscreen() {
  const native = document.fullscreenElement === shell;
  const expanded = native || fitOnly;
  shell.classList.toggle('fit-only', fitOnly);
  screenButton.textContent = native ? 'Exit fullscreen' : fitOnly ? 'Exit fit view' : 'Fullscreen';
  screenButton.setAttribute('aria-pressed', String(expanded));
}

screenButton.addEventListener('click', async () => {
  screenButton.disabled = true;
  try {
    if (document.fullscreenElement === shell) await document.exitFullscreen();
    else if (fitOnly) fitOnly = false;
    else if (document.fullscreenEnabled && shell.requestFullscreen) {
      try {
        await shell.requestFullscreen();
      } catch {
        fitOnly = true;
      }
    } else fitOnly = true;
  } finally {
    screenButton.disabled = false;
    paintFullscreen();
    screenButton.focus({preventScroll: true});
  }
});
document.addEventListener('fullscreenchange', paintFullscreen);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !fitOnly || shell.querySelector('dialog[open]')) return;
  fitOnly = false;
  paintFullscreen();
});
const instructions = $('instructions');
const journal = $('journal');
let journalPage = 'journey';
let mapChapter = null;
const stationNames = Object.fromEntries(Object.entries(stations).map(([id, station]) => [id, station.name]));
const audio = createCafeAudio($('sound'));
let readyOven;
let noticeKey;
let lastTime = performance.now();
const practice = [0, 1].map(player => createCafeController($('practice-' + player), command => handle(player, command)));

function element(tag, text = '', className = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function catArt(coat) {
  const file = coat === 'plum' || coat === 'cream' ? 'cat-' + coat + '.svg' : 'cat.svg';
  return new URL(file, document.baseURI).pathname + new URL(import.meta.url).search;
}

function save() {
  if (cafe.state.training || cafe.state.party || !slotUsed) return;
  lastSave = performance.now();
  const status = checkpoints.save(cafe.snapshot());
  const message = status === 'conflict' ? 'Another tab saved this campaign. Reload here to resume that save.'
    : status === 'unavailable' ? 'This browser blocked saving. Keep this tab open to continue.'
      : status === 'limited' ? 'This browser can only save a compact cookie backup. The current shift may restart.' : '';
  setText($('save-status'), message);
}

function saveOnExit() {
  if (mode && ['active', 'shop', 'final'].includes(cafe.state.phase)) save();
}

function label(player) {
  return (mode !== 'practice' && relay?.label(seats[player])) ||
    (mode === 'practice' && localPads[player] !== null ? 'Gamepad ' : 'Player ') + (player + 1);
}

function start(nextMode, training = false) {
  audio.unlock();
  if (training) {
    campaign = cafe;
    cafe = createCafe({}, Math.random, true);
  }
  mode = nextMode;
  cafe.start();
  save();
  lastTime = performance.now();
  render();
}

function handle(player, command) {
  if (command?.action === 'coat') {
    if (command.value !== '' && (typeof command.value !== 'string' || !Object.hasOwn(colors, command.value))) return;
    if (mode === 'practice' || !relay) sharedCoats[player] = command.value;
    else phoneCoats.set(seats[player], command.value);
    render();
    return;
  }
  if (command?.action === 'hat') {
    const hat = hats.find(item => item.id === command.value);
    if (command.value !== '' && (!hat || hat.need > hatsEarned())) return;
    if (mode === 'practice' || !relay) sharedHats[player] = command.value;
    else {
      const stored = readHats();
      stored[label(player)] = command.value;
      try {
        localStorage.setItem(hatStore, JSON.stringify(stored));
      } catch {
        // Hats are only cosmetic.
      }
    }
    render();
    return;
  }
  if (isPaused() || !command) return;
  if (command.action === 'peek') {
    showPeek(player, command);
    return;
  }
  const held = cafe.state.hands[player];
  const before = held && {id: held.id, step: held.step, stage: held.stage, status: held.status, errors: held.errors};
  const servedId = command.action === 'serve' ? held?.id : undefined;
  const work = held && workFor(held);
  const brewCenter = work?.kind === 'brew' ? held.pattern?.[held.step] : undefined;
  if (!cafe.task(player, command)) return;
  if (['buy', 'decor', 'next', 'adopt', 'serve', 'endless', 'sync', 'signal'].includes(command.action)) save();
  const after = cafe.state.hands[player];
  if (before && after?.id === before.id && command.action !== 'travel') {
    if (after.errors > before.errors || (after.lastMiss && ['orbit', 'signal', 'brew', 'fizz', 'measure', 'balance', 'trail', 'decorate', 'ingredient', 'pack', 'pour', 'knead', 'stack'].includes(command.action))) {
      audio.play('miss');
      buzz(player, [55, 45, 55]);
      floorView.emote(player, missWords[work?.kind] ?? 'Oops!', 'miss');
    } else if (after.step !== before.step || after.stage !== before.stage || after.status !== before.status) {
      const done = after.status === 'ready' || after.stage !== before.stage;
      audio.play(done ? 'star' : 'step', done ? .7 : 1);
      buzz(player, done ? [25, 40, 25] : 18);
      const rating = timingRating(work, before.step, command, brewCenter);
      floorView.emote(player, done ? (after.status === 'ready' ? 'Order up!' : 'Next step!') : rating.text, rating.kind);
      if (done) burst(floor, cafe.state.crew[player].x, cafe.state.crew[player].y - 12, '✦', 6);
    }
  }
  if (servedId !== undefined) floorView.guestServed(servedId);
  if (['feed', 'play', 'adopt'].includes(command.action)) floorView.fosterCared(command.target, command.action);
  if (command.action === 'claim') {
    audio.play('ticket');
    buzz(player, 14);
  }
  if (command.action === 'buy' || command.action === 'decor') audio.play('buy');
  if (command.action === 'next') audio.play('page');
  if (command.action === 'feed') audio.play('tap');
  if (command.action === 'serve') {
    audio.play('cup');
    buzz(player, [20, 40, 70]);
  }
  if (command.action === 'clear') audio.play('cup', .65);
  if (command.action === 'play') audio.play('purr');
  if (['pour', 'measure', 'brew'].includes(command.action) && !cafe.state.hands[player]?.lastMiss) audio.play('pour');
  if (command.action === 'adopt') {
    audio.play('home');
    buzz(player, [30, 30, 30, 30, 120]);
    burst(floor, stations.fosters.x, 70, '♥', 8);
  }
  if (command.action === 'adopt' || command.action === 'serve') {
    const flash = $('floor-flash');
    flash.textContent = command.action === 'adopt' ? '♥  Forever home!' : '✓  Order served';
    flash.classList.add('show');
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => flash.classList.remove('show'), 1800);
  }
  render();
}

// Live minigame progress from a phone, drawn over that barista on the floor. Never touches the simulation.
function showPeek(player, {target, value}) {
  const held = cafe.state.hands[player];
  if (!held || held.id !== target || !value || typeof value.kind !== 'string' || value.kind.length > 12) return;
  const unit = number => Number.isFinite(number) && number >= -.05 && number <= 1.05;
  const tiles = (list, size) => Array.isArray(list) && list.length <= size && list.every(cell => Number.isInteger(cell) && cell >= 0 && cell < size);
  const clean = {kind: value.kind};
  if (Array.isArray(value.zone) && value.zone.length === 2 && value.zone.every(unit)) clean.zone = value.zone;
  if (unit(value.fill)) clean.fill = value.fill;
  if (Number.isFinite(value.run) && value.run > 100 && value.run < 10000) {
    clean.run = value.run;
    clean.loop = value.loop === true;
    clean.bounce = value.bounce === true;
    clean.offset = Number.isFinite(value.offset) ? Math.max(0, Math.min(value.run, value.offset)) : 0;
  }
  if (tiles(value.cells, 9)) clean.cells = value.cells;
  if (tiles(value.path, 16) && tiles(value.walls, 16) && Number.isInteger(value.end)) {
    Object.assign(clean, {path: value.path, walls: value.walls, end: value.end, icon: typeof value.icon === 'string' ? value.icon.slice(0, 4) : ''});
  }
  if (typeof value.marks === 'string') clean.marks = value.marks.slice(0, 24);
  floorView.peek(player, clean);
}

const partyName = menu => ({pastry: 'Pastry party', arcade: 'Arcade party'})[menu];
const missWords = {whack: 'Missed them!', sort: 'Mis-sorted!', change: 'Wrong change!', slide: 'Stuck!', pour: 'Spilled!', fizz: 'Fizzled!', brew: 'Too bitter!', measure: 'Not quite!', decorate: 'Smudged!',
  orbit: 'Missed it!', balance: 'Tipped!', trail: 'Lost the trail!', signal: 'Wrong signal!', pack: 'Wrong slot!',
  knead: 'Too slow!', stack: 'Wobbly!'};
const timingCenters = {pour: () => 945, fizz: step => [530, 930, 1240][step]};
// How close a timing minigame landed: "Perfect!" for the middle of the window.
function timingRating(work, step, command, brewCenter) {
  const elapsed = command.value?.elapsed;
  if (work && Number.isFinite(elapsed) && ['pour', 'fizz', 'brew'].includes(work.kind)) {
    const center = work.kind === 'brew' ? brewCenter : timingCenters[work.kind](step);
    if (Number.isFinite(center) && Math.abs(elapsed - center) <= 70) return {text: 'Perfect!', kind: 'great'};
    return {text: work.kind === 'pour' ? 'Nice pour!' : 'Nice!', kind: 'good'};
  }
  return {text: ['Nice!', 'Got it!', 'Yes!'][(step ?? 0) % 3], kind: 'good'};
}

function setPause(value) {
  manualPause = value;
  lastTime = performance.now();
  render();
}

$('pause').onclick = () => setPause(!manualPause);
function showBook(dialog) {
  dialog.dataset.resume = String(!manualPause);
  if (cafe.state.phase === 'active') setPause(true);
  dialog.showModal();
}
$('help').onclick = () => showBook(instructions);
$('journal-open').onclick = () => {
  paintJournal();
  showBook(journal);
};
for (const dialog of [instructions, journal]) {
  dialog.addEventListener('close', () => {
    if (dialog.dataset.resume === 'true') setPause(false);
  });
}
// The header button opens the save files on the title screen.
$('saves-open').onclick = () => {
  if (cafe.state.phase !== 'lobby' || cafe.state.training) return;
  audio.play('tap');
  setTitleView('slots');
};

journal.querySelector('.journal-nav').addEventListener('click', event => {
  const button = event.target.closest('button[data-page]');
  if (!button) return;
  journalPage = button.dataset.page;
  paintJournal();
  journal.scrollTop = 0;
});
window.addEventListener('pagehide', saveOnExit);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveOnExit();
});

function teamRequest(player) {
  const order = cafe.state.hands[player];
  if (order?.status !== 'prep') return;
  const work = workFor(order);
  if (!work.partner) return;
  return {order, work, seconds: cafe.chargeRemaining(order)};
}

const sharedReferences = new Set(['recipe', 'decorate']);

function hud(player) {
  const {phase, day, time, stats, training, party, crewSize, cash} = cafe.state;
  const fur = colors[coat(player).choice || coat(player).automatic]?.[1];
  const base = {seat: player + 1, fur, name: label(player), hat: hatFor(player)?.icon ?? ''};
  if (phase !== 'active' || !stats) return {...base, cash: ['lobby', 'shop'].includes(phase) ? cash : undefined};
  const goals = training ? [] : party ? partyGoals(crewSize, stats, cafe.state.partyMenu) : medals(day, stats, cafe.state.pace);
  const remaining = Math.max(0, Math.ceil(shiftFor(day)[1] - time));
  return {...base, clock: training ? null : remaining, earned: stats.earned,
    stars: goals.filter(item => item.done).length, goals: goals.map(item => [item.label, item.done])};
}

function describe(ids = activeSeats()) {
  const {phase, hands, orders, cats, crew, day, upgrades: owned, cash, training, dishes} = cafe.state;
  const oven = orders.find(order => order.status === 'oven');
  const requests = crew.map((_, player) => teamRequest(player));
  const previewDay = day + Number(phase === 'shop' || (phase === 'lobby' && cafe.state.resume?.phase === 'shop'));
  const intro = ['lobby', 'shop'].includes(phase)
    ? shiftPreview(previewDay, owned, previewDay === chapterFor(previewDay).start) : undefined;
  const currentChapter = chapterFor(day);
  const closingStory = phase === 'shop' && day === currentChapter.end - 1 ? storyChapters[currentChapter.index]
    : phase === 'final' ? epilogue : phase === 'shop' ? beatFor(day, cafe.state.adopted) : undefined;
  const info = {phase: 'spectator', note: mode === 'practice' ? 'This shift uses the shared-screen controls.'
    : cafe.state.party ? 'This party shift is full. Jump in on the next one.'
      : 'The story campaign has two seats. With 3 or 4 phones, start a Party shift on the shared screen.'};
  return Object.fromEntries([['_default', info], ...ids.flatMap((id, player) => {
    if (id === null) return [];
    const order = hands[player];
    const work = order && workFor(order);
    const sharedReference = mode === 'phones' && sharedReferences.has(work?.kind);
    const request = requests[player];
    const assist = requests.find((request, owner) => owner !== player && request);
    const trail = work?.kind === 'trail' ? trailMaps[order.id % trailMaps.length] : undefined;
    return [[id, fitForPhone({
      phase: isPaused() ? 'paused' : phase === 'results' ? 'trained' : phase,
      name: label(player),
      color: coat(player),
      hat: hatFor(player)?.id ?? '',
      hats: hats.map(({id, name, icon, need}) => ({id, name, icon, need, locked: need > hatsEarned()})),
      note: countingDown() ? 'Get ready… the café opens in a moment.'
        : waiting ? 'Waiting for the other controller. Your shift is paused.'
        : manualPause ? 'The shared screen paused the shift.' : phase === 'final' || phase === 'trained' || phase === 'results'
          ? 'See the shared screen for your results.' : 'Wait for the host to open the café.',
      station: crew[player].station,
      destination: crew[player].destination,
      stationNames: Object.fromEntries(Object.entries(stationNames).filter(([id]) => stationOpen(id, day))),
      handoff: !!(hands[player] &&
        (hands[player].status === 'ready' || workFor(hands[player]).station !== crew[player].station) &&
        crew[player].station && crew.some((other, index) => index !== player && other.station === crew[player].station && !hands[index])),
      dishes: crew[player].station === 'dining' ? dishes : undefined,
      training, shift: intro ?? (phase === 'active' && day >= 5 ? {rule: shiftFor(day)[4].briefing} : undefined),
      day, cash: phase === 'shop' ? cash : undefined,
      closingStory: closingStory && {title: closingStory.title, speaker: closingStory.speaker, lines: closingStory.closing ?? closingStory.lines, beat: closingStory.beat === true},
      held: order ? {
        id: order.id, icon: menu[order.recipe].icon,
        recipe: menu[order.recipe].name, kind: work.kind,
        prep: work.station, stageLabel: work.label,
        stage: order.stage ?? 0, stages: menu[order.recipe].stages?.length ?? 1,
        ingredients: work.ingredients, status: order.status,
        sharedReference,
        pattern: work.kind === 'signal' ? undefined : sharedReference ? Array(order.pattern.length).fill(null) : order.pattern,
        step: order.step, errors: order.errors, steps: order.pattern.length,
        attempt: order.attempt, lastMiss: order.lastMiss,
        patience: training ? 1 : Math.max(0, Math.min(1, (order.expires - cafe.state.time) / order.patience)),
        partner: work.partner, seconds: request?.seconds,
        signals: work.kind === 'signal' ? signalNames : undefined,
        orbitPeriod: work.kind === 'orbit' ? orbitPeriod : undefined,
        weights: work.kind === 'balance' ? balanceWeights : undefined,
        trail: trail ? {start: trail.path[0], end: trail.path.at(-1), walls: trail.walls} : undefined,
        kneadWindow: work.kind === 'knead' ? kneadWindow : undefined,
        whackWindow: work.kind === 'whack' ? whackWindow : undefined,
        coins: work.kind === 'change' ? coins : undefined,
        stackPeriod: work.kind === 'stack' ? stackPeriod : undefined,
        stackTolerance: work.kind === 'stack' ? (training ? .4 : stackTolerance[order.step]) : undefined,
        vip: order.vip === true,
      } : null,
      assist: assist && {
        id: assist.order.id, recipe: menu[assist.order.recipe].name, icon: menu[assist.order.recipe].icon,
        kind: assist.work.kind, station: assist.work.partner, ownerStation: assist.work.station,
        ownerReady: crew[assist.order.player]?.station === assist.work.station, seconds: assist.seconds,
        attempt: assist.order.attempt, step: assist.order.step,
        clue: assist.work.kind === 'signal' && assist.seconds > 0
          ? assist.order.pattern.map(symbol => signalNames[symbol]) : undefined,
      },
      orders: hands[player] || crew[player].station !== 'tickets' ? [] : orders.filter(order => order.status === 'new').map(order => ({
        id: order.id, icon: menu[order.recipe].icon, name: menu[order.recipe].name,
        steps: menu[order.recipe].stages?.length ?? 1, value: menu[order.recipe].value,
        patience: training ? 1 : Math.max(0, Math.min(1, (order.expires - cafe.state.time) / order.patience)),
        seconds: training || godMode() ? null : Math.max(0, Math.ceil(order.expires - cafe.state.time)),
        vip: order.vip === true,
        tag: order.honor ? 'Guest of honor' : order.visitor ? order.visitor + ' is visiting' : undefined,
      })),
      guide: nextStop(player)?.station ?? null,
      coach: coachFor(player),
      noFostersNote: day >= shifts.length ? 'Check back next shift for more fosters.' : undefined,
      cats: hands[player] || crew[player].station !== 'fosters' ? [] : cats.map(cat => ({
        id: cat.id, name: cat.name, coat: cat.coat, trust: cat.trust, adopt: cafe.canAdopt(cat),
        food: Math.round(cat.food), joy: Math.round(cat.joy),
        adoptionFee: adoptionReward(day, owned) + (fosterTrait(cat.id).fee ?? 0),
        trait: (({name, icon, blurb}) => ({name, icon, blurb}))(fosterTrait(cat.id)),
        hungry: cat.food < 48, bored: cat.joy < 48,
        feed: cafe.canCare(cat, 'feed', cafe.state.time), play: cafe.canCare(cat, 'play', cafe.state.time),
      })),
      oven: crew[player].station === 'kitchen' && oven && (!hands[player] || workFor(hands[player]).kind === 'bake') ? {
        id: oven.id, name: menu[oven.recipe].name, seconds: Math.max(0, Math.ceil(oven.bakeAt - cafe.state.time)),
        overdone: cafe.state.time > oven.bakeAt + 8,
      } : undefined,
      shop: phase === 'shop' ? shopItems(day, owned, godMode()).map(({id, name, level, max, cost, description, installed, category, locked, requirement}) =>
        ({id, name, level, max, cost, description, installed, category, locked, requirement})) : undefined,
      // Decor that is open now, plus the next chapter's piece as a teaser.
      decor: phase === 'shop' ? decor.filter(piece => godMode() || piece.chapter <= chapterFor(day + 1).index + 1).map(piece => ({
        id: piece.id, name: piece.name, icon: piece.icon, cost: piece.cost, owned: cafe.state.decor.includes(piece.id), locked: !decorOpen(piece, day, godMode()),
        requirement: decorOpen(piece, day, godMode()) ? undefined : 'Opens in chapter ' + (piece.chapter + 1) + '.'})) : undefined,
      unlocks: phase === 'shop' ? unlocksAt(day + 1).map(({icon, name, detail}) => ({icon, name, detail})) : undefined,
      menu: menuOptions(true).map(({id, label, detail, primary, disabled, input, value}) => ({id, label, detail, primary, disabled, input, value})),
      canPause: mode === 'phones' && phase === 'active' && !training && !waiting && !countingDown(),
      paused: manualPause,
      hud: hud(player),
    })]];
  })]);
}

// The relay drops a phone whose message passes 8 KB, so trim the optional extras of a big
// between-shift screen (story text first) until it fits with room to spare.
const phoneBudget = 6800;
function fitForPhone(info) {
  const size = () => JSON.stringify(info).length;
  if (size() <= phoneBudget) return info;
  const trims = [
    () => info.shift?.story && (info.shift = {...info.shift, story: undefined}),
    () => info.unlocks && (info.unlocks = info.unlocks.slice(0, 4).map(({icon, name}) => ({icon, name, detail: ''}))),
    () => info.shift?.nextMenu && (info.shift = {...info.shift, nextMenu: undefined}),
    () => info.decor && (info.decor = info.decor.filter(piece => !piece.locked)),
    () => info.shop && (info.shop = info.shop.map(item => item.locked ? {...item, description: '', installed: ''} : {...item, installed: ''})),
    () => info.closingStory && (info.closingStory = {...info.closingStory, lines: info.closingStory.lines.slice(0, 1)}),
    () => info.hats && (info.hats = info.hats.filter(hat => !hat.locked)),
  ];
  for (const trim of trims) {
    trim();
    if (size() <= phoneBudget) break;
  }
  return info;
}

relay?.describe(() => mode === 'practice'
  ? {_default: {phase: 'spectator', note: 'This shift uses the shared-screen controls.'}} : describe());
relay?.onCafeMessage?.((id, command) => {
  const player = seats.indexOf(id);
  if (player < 0 || !connected.has(id)) return;
  if (command?.action === 'rename' && typeof command.value === 'string') {
    if (titleView === 'rename' && cafe.state.phase === 'lobby') renameSave(command.value);
    return;
  }
  if (command?.action === 'menu' && typeof command.value === 'string') {
    if (menuOptions(true).some(option => option.id === command.value && !option.disabled)) {
      audio.unlock();
      chooseMenu(command.value);
    }
    return;
  }
  if (command?.action === 'pause') {
    if (mode === 'phones' && cafe.state.phase === 'active' && !waiting && !countingDown()) setPause(!manualPause);
    return;
  }
  if (!mode && command?.action === 'endless' && cafe.state.phase === 'final' && localMode() === 'phones') {
    openEndless('phones');
  } else if (mode === 'phones' || (!mode && ['coat', 'hat'].includes(command?.action))) handle(player, command);
});

function actionButton(title, fn, primary = false) {
  const node = element('button', title, 'cafe-button' + (primary ? ' primary' : ''));
  node.type = 'button';
  node.onclick = fn;
  return node;
}

const localMode = () => relay && seats.slice(0, 2).every(id => connected.has(id)) ? 'phones' : 'practice';

function startParty(menuStyle = 'rush') {
  const size = Math.min(4, pairedPhones());
  if (size < 2) return;
  audio.unlock();
  if (!cafe.state.party) campaign = cafe;
  // Seat the connected phones first so a party of three never waits on an empty seat.
  const phones = seats.filter(id => id !== null && connected.has(id));
  seats.splice(0, seats.length, ...phones, ...Array(4 - phones.length).fill(null));
  cafe = createCafe({}, Math.random, false, {crewSize: size, party: true, partyMenu: menuStyle});
  mode = 'phones';
  waiting = manualPause = false;
  cafe.start();
  lastTime = performance.now();
  render();
}

function leaveParty() {
  cafe = campaign ?? createCafe({pace: 'cozy'});
  campaign = undefined;
  mode = null;
  waiting = manualPause = false;
  render();
}
function shiftPreview(day, owned, includeStory = false) {
  const [headline, , , , meta] = shiftFor(day);
  const chapter = chapterFor(day);
  const scene = storyChapters[chapter.index];
  return {number: day + 1, chapter: chapter.name, headline, brief: meta.briefing,
    story: includeStory && scene ? {title: scene.title, speaker: scene.speaker, lines: scene.opening} : undefined,
    nextMenu: recipeIds(day, owned).map(id => ({name: menu[id].name, icon: menu[id].icon})),
    endless: day >= shifts.length};
}

function openEndless(nextMode = mode || localMode()) {
  audio.unlock();
  mode = nextMode;
  waiting = manualPause = false;
  lastTime = performance.now();
  handle(0, {action: 'endless'});
}

function paintNotice() {
  const {phase, day, stats, note, training, resume} = cafe.state;
  const paired = seats.slice(0, 2).filter(id => connected.has(id)).length;
  const phones = pairedPhones();
  const key = JSON.stringify([phase, day, note, paired, phones, waiting, manualPause, training, gamepads.length, countingDown()]);
  if (noticeKey === key) return;
  noticeKey = key;
  const text = element('div');
  const row = element('div', '', 'notice-actions');
  $('notice').classList.toggle('opening', phase === 'lobby');
  if (phase === 'lobby') {
    text.append(element('strong', relay ? phones + (phones === 1 ? ' phone' : ' phones') + ' connected' : 'Your table is ready'),
      element('p', relay ? paired === 2 ? 'Walk and act on your phones. Watch the café floor and recipe cues here.'
        : 'Connect both phones before starting a phone-controlled shift.'
        : gamepads.length ? gamepads.length + ' gamepad' + (gamepads.length === 1 ? '' : 's') + ' detected. Use the stick to move.'
          : 'Pair phones from All games, or use gamepads and shared-screen controls here.'));
    const title = day >= shifts.length ? 'Resume open café' : resume ? 'Resume campaign' : day ? 'Continue campaign' : 'Start campaign';
    const ready = localMode() === 'phones';
    if (relay) {
      const phones = actionButton(title + ' with phones', () => start('phones'), true);
      phones.disabled = !ready;
      row.append(phones, actionButton(title + ' without phones', () => start('practice')));
    } else {
      const pair = element('a', 'Pair phones', 'cafe-button primary');
      pair.href = new URL('#phone-room', shell.querySelector('.top>a').href);
      row.append(pair, actionButton(title + ' on this screen', () => start('practice')));
    }
    const party = actionButton(phones >= 2 ? 'Party shift · ' + Math.min(4, phones) + ' players' : 'Party shift · needs 2–4 phones', () => startParty('rush'), !ready && phones >= 2);
    party.disabled = phones < 2;
    party.title = 'One 3-minute rush for 2 to 4 phones. It does not touch your campaign save.';
    const pastry = actionButton('Pastry party', () => startParty('pastry'));
    pastry.disabled = phones < 2;
    pastry.title = 'A 3-minute dessert rush: knead, stack and bake. It does not touch your campaign save.';
    const arcade = actionButton('Arcade party', () => startParty('arcade'));
    arcade.disabled = phones < 2;
    arcade.title = 'A 3-minute rush of new minigames: whack, sort, slide and make change. It does not touch your campaign save.';
    row.append(party, pastry, arcade, actionButton(relay && !ready ? 'Learn on this screen' : 'Learn the café', () => start(localMode(), true)));
  } else if (isPaused() && !countingDown()) {
    $('notice').hidden = true;
    return;
  } else if (phase === 'active' && training) {
    const cue = !stats.served ? 'Claim an espresso, make it at the bar, then serve it.'
      : 'Feed and play with a foster until it’s ready to adopt.';
    text.append(element('strong', 'Training · ' + Number(Boolean(stats.served)) + ' drink · ' +
      Number(Boolean(stats.adoptions)) + ' adoption'), element('p', cue));
    row.append(actionButton('End training', returnFromTraining));
  } else if (phase === 'active' && countingDown()) {
    text.append(element('p', 'Get ready…'));
  } else if (phase === 'active') {
    text.append(element('p', note));
  } else {
    $('notice').hidden = true;
    return;
  }
  $('notice').hidden = false;
  $('notice').replaceChildren(text, row);
}

// The pause card over the floor. Waiting for a phone uses the same card.
let pauseKey;
function paintPause() {
  const screen = $('pause-screen');
  const {phase, party, training} = cafe.state;
  const show = phase === 'active' && isPaused() && !countingDown();
  screen.hidden = !show;
  if (!show) {
    pauseKey = undefined;
    return;
  }
  const paired = seats.slice(0, 2).filter(id => connected.has(id)).length;
  const key = JSON.stringify([waiting, manualPause, mode, paired, party, training, $('sound').getAttribute('aria-pressed')]);
  if (key === pauseKey) return;
  const hadFocus = screen.contains(document.activeElement);
  pauseKey = key;
  const card = element('div', '', 'pause-card');
  const title = element('h2', waiting ? 'Waiting for a barista' : 'Paused');
  title.id = 'pause-title';
  card.append(element('p', party ? 'Party shift' : training ? 'Training' : shiftFor(cafe.state.day)[0], 'pause-kicker'), title,
    element('p', waiting ? 'A phone lost its connection. Rejoin with the same code and the shift picks up where it stopped.'
      : 'The clock and every guest are on hold.', 'pause-detail'));
  const menuList = element('div', '', 'pause-menu');
  const option = (label, detail, fn, primary = false) => {
    const button = element('button', '', 'title-option' + (primary ? ' primary' : ''));
    button.type = 'button';
    button.append(element('strong', label), element('small', detail));
    button.onclick = () => {
      audio.play('tap');
      fn();
    };
    menuList.append(button);
    return button;
  };
  if (waiting) {
    if (!party) option('Use shared-screen controls', 'Keep playing here with gamepads or on-screen pads', () => {
      mode = 'practice';
      waiting = false;
      setPause(false);
    }, true);
  } else {
    option('Resume shift', 'Back to work', () => setPause(false), true);
    if (mode === 'practice' && paired === 2) option('Use phone controllers', 'Both phones are connected', () => {
      mode = 'phones';
      setPause(false);
    });
  }
  option('How to play', 'Stations, orders and fosters', () => $('help').click());
  if (!party && !training) option('Café journal', 'Story, recipes and forever homes', () => $('journal-open').click());
  option('Sound · ' + ($('sound').getAttribute('aria-pressed') === 'true' ? 'On' : 'Off'), 'Music and effects', () => {
    $('sound').click();
    pauseKey = undefined;
    paintPause();
  });
  option(party ? 'End party shift' : training ? 'End training' : 'Save and leave shift',
    party ? 'Back to the café menu' : training ? 'Back to the café menu' : 'Resume this shift from the title screen', leaveShift);
  card.append(menuList);
  screen.replaceChildren(card);
  if (hadFocus || gamepads.length || document.activeElement === document.body) {
    menuList.querySelector('.primary, button')?.focus({preventScroll: true});
  }
}

function leaveShift() {
  const {party, training} = cafe.state;
  stopCountdown();
  if (party) return leaveParty();
  if (training) return returnFromTraining();
  save();
  const restored = readCheckpoint(cafe.snapshot());
  cafe = createCafe(Number.isInteger(restored.day) ? restored : {pace: cafe.state.pace});
  mode = null;
  waiting = manualPause = false;
  floorView.clear();
  render();
}

// The title screen: the menu, the crew joining on their phones, and the next shift.
function storyTitle() {
  const {day, resume} = cafe.state;
  return day >= shifts.length ? 'Open café' : resume ? 'Resume story' : day ? 'Continue story' : 'Start story';
}

function menuOptions(forPhone = false) {
  const {phase, training, day, resume} = cafe.state;
  const phones = pairedPhones();
  const previewDay = day + Number(resume?.phase === 'shop');
  if (phase === 'results') {
    return [
      {id: 'again', label: 'Play again', detail: partyName(cafe.state.partyMenu) ? 'Another ' + partyName(cafe.state.partyMenu).toLowerCase() : 'Another 3-minute rush', primary: true, disabled: phones < 2},
      {id: 'campaign', label: 'Back to the café', detail: 'Story and menu'},
      ...(relay?.backToLobby ? [{id: 'lobby', label: 'Pick another game', detail: 'Back to the plaza'}] : []),
    ];
  }
  if (phase === 'trained') return [{id: 'trained', label: 'Back to the café', detail: 'Ready for your first shift', primary: true}];
  if (phase !== 'lobby' || training) return [];
  const ready = localMode() === 'phones';
  const level = difficulties[cafe.state.pace];
  if (titleView === 'slots') {
    return [...slotSummaries.map((slot, index) => slot ? {
      id: 'slot-' + index, label: saveLabel(index, slot.name) + ' · ' + (slot.done ? 'After Hours' : 'Chapter ' + (slot.chapter + 1) + ', shift ' + slot.shift),
      detail: (slot.name ? 'Save ' + (index + 1) + ' · ' : '') + difficulties[slot.pace].name + ' · ' +
        (difficulties[slot.pace].sandbox ? 'sandbox' : slot.stars + '★ · ' + slot.homes + ' homes') + ' · ' + playTime(slot.playSeconds),
      primary: index === activeSlot && slotUsed, slot: index,
    } : {id: 'slot-' + index, label: 'Save ' + (index + 1) + ' · Empty', detail: 'Start a new campaign here', slot: index, primary: index === activeSlot && !slotUsed}),
    ...(slotSummaries.some(Boolean) ? [{id: 'delete', label: 'Delete a save…', detail: 'Asks before deleting anything'}] : []),
    {id: 'back', label: 'Back', detail: 'To the café menu'}];
  }
  if (titleView === 'new') {
    return [...[...difficultyOrder, 'god'].map(id => ({id: 'diff-' + id, label: difficulties[id].name, detail: difficulties[id].blurb, primary: id === 'standard', difficulty: id})),
      {id: 'back', label: 'Back', detail: 'Pick a different save slot'}];
  }
  if (titleView === 'difficulty') {
    const others = difficultyOrder.filter(id => id !== cafe.state.pace);
    return [...others.map(id => ({id: 'set-' + id, label: 'Switch to ' + difficulties[id].name, detail: difficulties[id].blurb, difficulty: id})),
      {id: 'back', label: 'Keep ' + level.name, detail: 'Change it again any time from the café menu', primary: true}];
  }
  if (titleView === 'rename') {
    return [{id: 'rename-text', label: 'Type a name', detail: 'Up to 24 letters', input: true, value: cafe.state.name ?? ''},
      ...presetNames.filter(name => name !== cafe.state.name).slice(0, 4).map((name, index) => ({id: 'name-' + presetNames.indexOf(name), label: name, detail: 'Use this name'})),
      ...(cafe.state.name ? [{id: 'name-clear', label: 'Save ' + (activeSlot + 1), detail: 'Go back to the plain slot name'}] : []),
      {id: 'back', label: 'Back', detail: 'Keep ' + saveLabel(activeSlot, cafe.state.name), primary: true}];
  }
  if (titleView === 'jump') {
    const current = chapterFor(Math.min(day, totalShifts)).index;
    return [...chapters.map(([name], index) => ({id: 'jump-' + index, label: name,
      detail: (index === chapters.length - 1 ? 'Rotating events' : 'Chapter ' + (index + 1)) + ' · ' + (index === current ? 'you are here' : 'shift ' + (index * 4 + 1)),
      primary: index === current})),
      {id: 'back', label: 'Back', detail: 'Stay on shift ' + (day + 1)}];
  }
  if (titleView === 'delete') {
    return [...slotSummaries.flatMap((slot, index) => slot ? [{id: 'del-' + index, label: 'Delete save ' + (index + 1),
      detail: (slot.done ? 'After Hours' : 'Chapter ' + (slot.chapter + 1) + ', shift ' + slot.shift) + ' · ' + playTime(slot.playSeconds) + ' played', slot: index}] : []),
      {id: 'back', label: 'Back', detail: 'Keep every save', primary: true}];
  }
  if (titleView === 'confirm' && pendingDelete !== null) {
    return [{id: 'back', label: 'Keep save ' + (pendingDelete + 1), detail: 'Nothing is deleted', primary: true},
      {id: 'del-yes', label: 'Delete save ' + (pendingDelete + 1) + ' for good', detail: 'Its café, cats and stars can’t be recovered'}];
  }
  const where = previewDay >= shifts.length ? 'Rotating events' : 'Shift ' + (previewDay + 1) + ' · ' + shiftFor(previewDay)[0];
  const options = [];
  if (!slotUsed) {
    options.push({id: 'new', label: 'New campaign', detail: 'Save ' + (activeSlot + 1) + ' · pick a difficulty', primary: true});
  } else {
    if (relay) {
      options.push({id: 'story', label: storyTitle(), detail: ready ? where : 'Connect two phones to play the story',
        primary: ready, disabled: !ready});
    }
    if (!forPhone) {
      options.push({id: 'screen', label: relay ? 'Play on this screen' : storyTitle(),
        detail: relay ? 'Gamepads or on-screen controls' : where, primary: !relay});
    }
  }
  options.push({id: 'slots', label: 'Save files', detail: saveLabel(activeSlot, slotUsed ? cafe.state.name : '') + (slotUsed ? ' · ' + level.name : ' · empty') + ' · switch, start or delete'});
  if (slotUsed) options.push({id: 'rename', label: 'Rename save', detail: saveLabel(activeSlot, cafe.state.name) + ' · type a name or pick one'});
  if (slotUsed && godMode()) options.push({id: 'jump', label: 'Pick a chapter', detail: 'God mode · jump to any chapter'});
  if (slotUsed) options.push({id: 'map', label: 'Chapter map', detail: previewDay >= shifts.length ? 'Every chapter complete'
    : 'Chapter ' + (chapterFor(previewDay).index + 1) + ' of ' + (chapters.length - 1) + ' · ' + chapterFor(previewDay).name});
  options.push({id: 'party', label: 'Party shift', detail: phones >= 2 ? '3-minute rush · ' + Math.min(4, phones) + ' players'
    : 'A 3-minute rush for 2 to 4 phones', primary: slotUsed && !ready && phones >= 2 && !!relay, disabled: phones < 2});
  options.push({id: 'pastry-party', label: 'Pastry party', detail: phones >= 2 ? 'Knead, stack and bake · ' + Math.min(4, phones) + ' players'
    : 'A dessert rush for 2 to 4 phones', disabled: phones < 2});
  options.push({id: 'arcade-party', label: 'Arcade party', detail: phones >= 2 ? 'Whack, sort, slide and make change · ' + Math.min(4, phones) + ' players'
    : 'A minigame rush for 2 to 4 phones', disabled: phones < 2});
  options.push({id: 'learn', label: 'Learn the café', detail: 'A short, untimed tutorial'});
  if (!forPhone) options.push({id: 'journal', label: 'Café journal', detail: 'Story, recipes and forever homes'});
  if (slotUsed && !godMode()) {
    options.push({id: 'difficulty', label: 'Difficulty · ' + level.name, detail: 'Saved with this save file · change it any time'});
  }
  return options;
}

function slotThumb(summary) {
  const thumb = element('span', '', 'slot-thumb' + (summary ? '' : ' empty'));
  thumb.setAttribute('aria-hidden', 'true');
  if (!summary) {
    thumb.textContent = '+';
    return thumb;
  }
  thumb.innerHTML = cafeArt;
  thumb.dataset.reno = summary.renovations.join(' ');
  thumb.dataset.props = cafeProps(summary.upgrades).join(' ');
  return thumb;
}

function playTime(seconds = 0) {
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? minutes + ' min' : Math.floor(minutes / 60) + ' h ' + String(minutes % 60).padStart(2, '0') + ' min';
}

function summarize(save) {
  const day = save.day;
  const chapter = chapterFor(Math.min(day, shifts.length - 1));
  const stars = save.history.filter(item => item.day < shifts.length).reduce((total, item) => total + item.stars, 0);
  return {day, chapter: chapter.index, shift: day + 1, stars, homes: save.adopted.length, playSeconds: save.playSeconds ?? 0,
    pace: difficulties[save.pace] ? save.pace : 'expert', name: save.name ?? '', done: day >= shifts.length || save.completed === true,
    renovations: renovationsAt(Math.min(day, shifts.length - 1)), upgrades: save.upgrades ?? []};
}
function refreshSlots() {
  slotSummaries = stores.map((store, slot) => {
    if (slot === activeSlot) return slotUsed ? summarize((campaign ?? cafe).state) : null;
    const found = store.peek();
    return found ? summarize(found.save) : null;
  });
}
function setTitleView(view) {
  titleView = view;
  if (view !== 'confirm') pendingDelete = null;
  refreshSlots();
  titleKey = undefined;
  render();
  // Keep focus on the menu for gamepads and keyboards.
  requestAnimationFrame(() => $('title-screen').querySelector(view === 'rename' ? '.title-rename-field'
    : '.title-option.primary:enabled, .title-option:enabled')?.focus({preventScroll: true}));
}
function switchSlot(slot) {
  if (slot === activeSlot) return;
  save();
  cafe = openSlot(slot);
  campaign = undefined;
  mode = null;
  floorView.clear();
}

function chooseMenu(id) {
  const {phase} = cafe.state;
  if (phase === 'results') {
    if (id === 'again') startParty(cafe.state.partyMenu);
    if (id === 'campaign') leaveParty();
    if (id === 'lobby') relay?.backToLobby?.();
    return;
  }
  if (phase === 'trained' && id === 'trained') return returnFromTraining();
  if (phase !== 'lobby' || cafe.state.training) return;
  const option = menuOptions().find(item => item.id === id) ?? menuOptions(true).find(item => item.id === id);
  if (id === 'back') return setTitleView(titleView === 'new' ? 'slots' : titleView === 'confirm' ? 'delete' : titleView === 'delete' ? 'slots' : 'main');
  if (id === 'slots') return setTitleView('slots');
  if (id === 'new') return setTitleView('new');
  if (id === 'difficulty') return setTitleView('difficulty');
  if (id === 'rename') {
    renameDraft = cafe.state.name ?? '';
    return setTitleView('rename');
  }
  if (id === 'jump') return setTitleView('jump');
  if (/^name-\d$/.test(id) && option) return renameSave(presetNames[Number(id.slice(5))]);
  if (id === 'name-clear') return renameSave('');
  if (id === 'rename-text') return renameSave(renameDraft);
  if (/^jump-\d+$/.test(id) && option && godMode()) {
    if (cafe.jump(Number(id.slice(5)) * 4)) {
      save();
      setText($('save-status'), cafe.state.note);
    }
    return setTitleView('main');
  }
  if (id === 'delete') return setTitleView('delete');
  if (id === 'map') {
    journalPage = 'journey';
    mapChapter = null;
    $('journal-open').click();
    return;
  }
  if (/^slot-\d$/.test(id) && option) {
    switchSlot(option.slot);
    return setTitleView(slotUsed ? 'main' : 'new');
  }
  if (/^diff-/.test(id) && option && !slotUsed) {
    cafe = createCafe({pace: option.difficulty});
    slotUsed = true;
    save();
    setText($('save-status'), 'Save ' + (activeSlot + 1) + ' started on ' + difficulties[option.difficulty].name + '.');
    return setTitleView('main');
  }
  if (/^set-/.test(id) && option && !godMode()) {
    cafe.state.pace = option.difficulty;
    save();
    setText($('save-status'), saveLabel(activeSlot, cafe.state.name) + ' now plays on ' + difficulties[option.difficulty].name + '.');
    return setTitleView('main');
  }
  if (/^del-\d$/.test(id) && option) {
    pendingDelete = option.slot;
    return setTitleView('confirm');
  }
  if (id === 'del-yes' && pendingDelete !== null) {
    const result = stores[pendingDelete].remove();
    if (result === 'unavailable') setText($('save-status'), 'This browser blocked the change. Nothing was deleted.');
    else {
      setText($('save-status'), 'Save ' + (pendingDelete + 1) + ' deleted.');
      if (pendingDelete === activeSlot) {
        cafe = createCafe({pace: 'standard'});
        campaign = undefined;
        slotUsed = false;
        floorView.clear();
      }
    }
    return setTitleView('slots');
  }
  if (!slotUsed && ['story', 'screen'].includes(id)) return setTitleView('new');
  if (id === 'story' && localMode() === 'phones') start('phones');
  if (id === 'screen') start('practice');
  if (id === 'party') startParty('rush');
  if (id === 'pastry-party') startParty('pastry');
  if (id === 'arcade-party') startParty('arcade');
  if (id === 'learn') start(localMode(), true);
  if (id === 'journal') $('journal-open').click();
}

function renameSave(text) {
  if (!slotUsed || cafe.state.phase !== 'lobby') return;
  cafe.state.name = cleanName(text);
  save();
  setText($('save-status'), 'Save ' + (activeSlot + 1) + ' is now called ' + saveLabel(activeSlot, cafe.state.name) + '.');
  setTitleView('main');
}

let titleKey;
function paintTitle() {
  const screen = $('title-screen');
  const {phase, training, day, resume, history} = cafe.state;
  screen.hidden = phase !== 'lobby' || training;
  shell.classList.toggle('title-up', !screen.hidden);
  if (screen.hidden) {
    titleKey = undefined;
    return;
  }
  const invite = relay?.invite?.() ?? null;
  const crew = seats.map((id, player) => id !== null && connected.has(id)
    ? {name: label(player), fur: colors[coat(player).choice || coat(player).automatic]?.[1], hat: hatFor(player)?.icon ?? ''} : null);
  const options = menuOptions();
  const key = JSON.stringify([day, resume?.phase, crew, options, invite?.code, history.length, gamepads.length, titleView, slotSummaries, slotUsed]);
  if (key === titleKey) return;
  const focused = screen.contains(document.activeElement) ? document.activeElement.dataset.menu : undefined;
  titleKey = key;
  const previewDay = day + Number(resume?.phase === 'shop');
  const chapter = chapterFor(previewDay);
  const [headline, , , , meta] = shiftFor(previewDay);

  const main = element('div', '', 'title-main');
  const logo = element('h2', 'Oscar’s ', 'title-logo');
  logo.id = 'title-logo';
  logo.append(element('em', 'Cat Cafe'));
  const menuList = element('div', '', 'title-menu' + (['slots', 'delete', 'new', 'difficulty', 'confirm', 'rename', 'jump'].includes(titleView) ? ' title-menu-' + titleView : ''));
  for (const option of options) {
    if (option.input) {
      // Typing a save name on the TV keyboard. Phones get their own text box.
      const form = element('form', '', 'title-rename');
      const field = element('input', '', 'title-rename-field');
      field.type = 'text';
      field.maxLength = 24;
      field.value = renameDraft;
      field.placeholder = 'Save ' + (activeSlot + 1);
      field.setAttribute('aria-label', 'Save name');
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.dataset.menu = option.id;
      field.oninput = () => {
        renameDraft = field.value;
      };
      const submit = element('button', 'Save name', 'title-option primary title-rename-save');
      submit.type = 'submit';
      form.append(field, submit);
      form.onsubmit = event => {
        event.preventDefault();
        audio.unlock();
        audio.play('tap');
        renameSave(field.value);
      };
      menuList.append(form);
      continue;
    }
    const button = element('button', '', 'title-option' + (option.primary ? ' primary' : '') +
      (option.slot !== undefined ? ' slot-option' : '') + (option.difficulty ? ' difficulty-option difficulty-' + option.difficulty : '') +
      (option.id === 'del-yes' ? ' danger' : ''));
    button.type = 'button';
    button.dataset.menu = option.id;
    button.disabled = Boolean(option.disabled);
    const summary = option.slot !== undefined && option.id.startsWith('slot-') ? slotSummaries[option.slot] : null;
    if (option.id.startsWith('slot-')) button.append(slotThumb(summary));
    if (option.difficulty) button.append(element('b', difficultyIcons[option.difficulty], 'difficulty-icon'));
    const words = element('span', '', 'title-option-words');
    words.append(element('strong', option.label), element('small', option.detail));
    if (summary) {
      const bar = element('span', '', 'slot-progress');
      bar.style.setProperty('--progress', String(summary.done ? 1 : summary.day / shifts.length));
      words.append(bar);
    }
    button.append(words);
    button.onclick = () => {
      audio.unlock();
      audio.play('tap');
      chooseMenu(option.id);
    };
    menuList.append(button);
  }
  const viewTitle = {slots: 'Save files', delete: 'Delete a save', confirm: 'Are you sure?',
    new: 'New campaign · Save ' + (activeSlot + 1), difficulty: 'Difficulty · ' + saveLabel(activeSlot, cafe.state.name),
    rename: 'Rename · Save ' + (activeSlot + 1), jump: 'God mode · pick a chapter'}[titleView];
  const viewTag = {slots: 'Three cafés, each with its own story, cats and stars. Pick one to play.',
    delete: 'Pick the save to delete. You’ll be asked again.', confirm: 'Deleting a save can’t be undone.',
    new: 'Choose how busy the café gets. It is saved with this save file and you can change it later. God mode is a sandbox and stays one.',
    difficulty: 'Each save keeps its own difficulty. A change applies from the next shift and your progress stays.',
    rename: 'Name this café. The name shows on the save files and in the journal.',
    jump: 'Your upgrades, cats and decor come along. Story stars are free in god mode.'}[titleView];
  main.append(element('p', 'Couch Party Games', 'title-kicker'), logo,
    element('p', viewTag ?? 'Run a cozy café with friends. Brew, bake and serve together, then find every foster cat a forever home.', 'title-tag'));
  if (viewTitle) main.append(element('h3', viewTitle, 'title-view'));
  main.append(menuList);
  main.classList.toggle('title-sub', !!viewTitle);
  if (relay) main.append(element('p', 'Phones can pick from this menu too.', 'title-hint'));
  else if (gamepads.length) main.append(element('p', gamepads.length + ' gamepad' + (gamepads.length === 1 ? '' : 's') + ' ready.', 'title-hint'));

  const side = element('aside', '', 'title-crew');
  side.append(element('h3', 'Your crew'));
  const seatList = element('ol', '', 'crew-seats');
  crew.forEach((member, player) => {
    const seat = element('li', '', 'crew-seat' + (member ? ' filled' : ''));
    const art = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    art.setAttribute('viewBox', '0 0 80 104');
    art.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', 'staff.svg#staff');
    art.append(use);
    if (member?.fur) seat.style.setProperty('--cat-fur', member.fur);
    seat.append(art);
    if (member?.hat) seat.append(element('span', member.hat, 'seat-hat'));
    seat.append(element('strong', member ? member.name : relay ? 'Open seat' : 'Player ' + (player + 1)),
      element('small', member ? 'Ready' : player < 2 ? 'Story and party' : 'Party shifts'));
    seatList.append(seat);
  });
  side.append(seatList);
  if (invite && crew.some(member => !member)) {
    const join = element('div', '', 'title-join');
    if (invite.qrImage) {
      const qr = document.createElement('img');
      qr.src = invite.qrImage;
      qr.alt = 'QR code to join with a phone';
      join.append(qr);
    }
    const text = element('div');
    text.append(element('small', 'Join on your phone'), element('strong', invite.code ?? ''));
    if (invite.inviteUrl) text.append(element('span', invite.inviteUrl.replace(/^https?:\/\//, '').replace(/\?.*$/, '')));
    join.append(text);
    side.append(join);
  } else if (!relay) {
    side.append(element('p', 'Pair phones from the game menu, or plug in gamepads and play on this screen.', 'title-hint'));
  }

  const next = element('section', '', 'title-next');
  const stamps = element('div', '', 'title-stamps');
  if (previewDay < shifts.length) {
    for (let index = chapter.start; index < chapter.end; index++) {
      const stars = history.find(item => item.day === index)?.stars;
      const stamp = element('span', stars === undefined ? String(index + 1) : '★'.repeat(stars) + '☆'.repeat(3 - stars),
        index === previewDay ? 'current' : stars === undefined ? '' : 'done');
      stamp.title = shiftFor(index)[0];
      stamps.append(stamp);
    }
  }
  const goals = element('ul', '', 'title-goals');
  const emptyStats = {earned: 0, served: 0, adoptions: 0, flawless: 0, specials: 0, handoffs: 0, cleaned: 0, duets: 0};
  for (const item of medals(previewDay, emptyStats, cafe.state.pace)) goals.append(element('li', '☆ ' + item.label));
  const special = menu[meta.featured];
  const head = element('div', '', 'title-next-head');
  head.append(element('small', previewDay >= shifts.length ? 'After Hours' : 'Chapter ' + (chapter.index + 1) + ' · ' + chapter.name), stamps);
  next.append(head, element('h3', headline), element('p', meta.theme + ' · ' + (meta.briefing || chapter.tagline)), goals);
  if (special) {
    const featured = element('span', 'Featured · ' + special.name, 'title-special');
    featured.prepend(recipeArt(special.icon));
    next.append(featured);
  }
  const scene = storyChapters[chapter.index];
  const story = scene && previewDay === chapter.start && !resume
    ? storyCard(scene, 'opening', chapter.name + ' · Before opening') : null;
  const column = element('div', '', 'title-side');
  if (!slotUsed) {
    const intro = element('section', '', 'title-next title-new');
    const minutes = Math.round((baseCampaignSeconds + shifts.length * 75) / 60);
    intro.append(element('small', 'Save ' + (activeSlot + 1) + ' · A new café'), element('h3', 'Oscar’s spare room'),
      element('p', shifts.length + ' story shifts in ' + (chapters.length - 1) + ' chapters, about ' + Math.round(minutes / 60) +
        ' hours from the first espresso to the floating finale. The café grows as you go: a kitchen, a bakery case, a wall of photos, festival lights and more.'));
    column.append(side, intro, ...(story ? [story] : []));
  } else column.append(side, next, ...(story ? [story] : []));
  screen.replaceChildren(main, column);
  if (focused) screen.querySelector(`[data-menu="${focused}"]:enabled`)?.focus({preventScroll: true});
}

function returnFromTraining() {
  cafe = campaign ?? createCafe({pace: 'cozy'});
  campaign = undefined;
  mode = null;
  waiting = manualPause = false;
  render();
}

function storyCard(scene, beat, caption) {
  const card = element('article', '', 'story-card');
  const portrait = document.createElement('img');
  portrait.src = catArt(scene.portrait);
  portrait.alt = '';
  portrait.width = 76;
  portrait.height = 68;
  const content = element('div', '', 'story-content');
  content.append(element('p', caption, 'story-kicker'), element('h4', scene.title));
  const quote = document.createElement('blockquote');
  quote.append(...scene[beat].map(line => element('p', line)));
  content.append(quote, element('p', '— ' + scene.speaker, 'story-signature'));
  card.append(portrait, content);
  return card;
}

function paintChapterScene(day, phase, training) {
  const section = $('chapter-scene');
  const chapter = chapterFor(day);
  const scene = storyChapters[chapter.index];
  section.hidden = !scene || training || phase !== 'lobby' || !!cafe.state.resume;
  if (section.hidden || section.dataset.chapter === String(chapter.index)) return;
  section.dataset.chapter = String(chapter.index);
  section.replaceChildren(storyCard(scene, 'opening', chapter.name + ' · Before opening'));
}

function paintStory(state, page) {
  const {day, history, completed, phase} = state;
  const lastChapter = Math.min(storyChapters.length - 1, chapterFor(day).index);
  const seen = new Set(history.map(entry => entry.day));
  const finale = day >= shifts.length || completed || phase === 'final' || seen.has(shifts.length - 1);
  const archive = element('div', '', 'story-archive');
  page.append(archive);
  for (const [index, scene] of storyChapters.entries()) {
    const chapter = chapterFor(shifts.findIndex(shift => shift[4].chapter === index));
    if (index > lastChapter) {
      archive.append(element('p', 'Next chapter · ' + chapter.name + ' · Shift ' + (chapter.start + 1), 'story-locked'));
      break;
    }
    const end = chapter.end - 1;
    const details = document.createElement('details');
    details.open = index === lastChapter;
    details.append(element('summary', chapter.name + ' · ' + scene.title), storyCard(scene, 'opening', 'Before opening'));
    if (day > end || seen.has(end) || (finale && end === shifts.length - 1)) {
      details.append(storyCard(scene, 'closing', 'After closing'));
    }
    archive.append(details);
  }
  if (finale) archive.append(storyCard(epilogue, 'closing', 'Epilogue'));
}

// Everything a chapter adds to the café, for the chapter map.
function chapterUnlocks(index) {
  const items = [];
  for (let day = index * 4; day < index * 4 + 4; day++) items.push(...unlocksAt(day));
  if (index === 0) {
    items.push({kind: 'recipe', name: 'Espresso', icon: '☕', detail: 'Your first drink'});
    upgrades.forEach(({name, tiers}) => tiers.forEach(([cost, detail, chapter], level) => {
      if (chapter === 0) items.push({kind: 'upgrade', name: name + ' · tier ' + (level + 1), icon: '🛠️', detail: detail + ' · $' + cost});
    }));
    for (const piece of decor) if (piece.chapter === 0) items.push({kind: 'decor', name: piece.name, icon: piece.icon, detail: 'Decor · $' + piece.cost});
  }
  return items;
}

// The chapter map: a winding route of the twelve chapters, then the details of one.
function routeMap(state, progress) {
  const wrap = element('div', '', 'route');
  const current = state.day >= shifts.length ? chapters.length - 1 : chapterFor(state.day).index;
  const shown = mapChapter ?? Math.min(current, chapters.length - 2);
  const road = element('ol', '', 'route-map');
  road.setAttribute('aria-label', 'Campaign chapters');
  for (let index = 0; index < chapters.length - 1; index++) {
    const [name] = chapters[index];
    const days = [0, 1, 2, 3].map(offset => index * 4 + offset);
    const stars = days.reduce((total, day) => total + (progress.get(day) ?? 0), 0);
    const status = index < current ? 'done' : index === current ? 'current' : 'locked';
    const stop = element('li', '', 'route-stop ' + status + (index === shown ? ' selected' : ''));
    // The route snakes: the second row runs back from right to left.
    stop.style.order = String(index < 6 ? index : 17 - index);
    const button = element('button', '', 'route-button');
    button.type = 'button';
    button.dataset.chapter = String(index);
    const icon = index ? globalThis.oscarCafe.renovations.find(item => Math.floor(item.day / 4) === index)?.icon : '☕';
    button.append(element('b', status === 'locked' ? '🔒' : icon ?? '☕', 'route-icon'), element('small', 'Chapter ' + (index + 1)),
      element('strong', name), element('span', status === 'locked' ? 'Ahead' : '★ ' + stars + ' / 12', 'route-stars'));
    button.setAttribute('aria-pressed', String(index === shown));
    button.onclick = () => {
      mapChapter = index;
      audio.play('tap', .6);
      paintJournal();
      $('journal-page').querySelector(`[data-chapter="${index}"]`)?.focus({preventScroll: true});
    };
    stop.append(button);
    road.append(stop);
  }
  const detail = element('section', '', 'route-detail');
  const [name, tagline] = chapters[shown];
  const scene = storyChapters[shown];
  detail.append(element('small', 'Chapter ' + (shown + 1) + (scene ? ' · ' + scene.title : ''), 'route-kicker'), element('h3', name), element('p', tagline));
  const list = element('ol', '', 'journal-days');
  for (let day = shown * 4; day < shown * 4 + 4; day++) {
    const stars = progress.get(day);
    const row = element('li', '', day === state.day ? 'current' : '');
    const [title, , , , meta] = shiftFor(day);
    row.append(element('span', (day + 1) + ' · ' + title + (meta.finale ? ' · Finale' : '')),
      element('small', stars === undefined ? day === state.day ? 'Next shift' : day < state.day ? '' : meta.theme : '★'.repeat(stars) + '☆'.repeat(3 - stars)));
    list.append(row);
  }
  detail.append(list);
  const opens = chapterUnlocks(shown);
  if (opens.length) {
    detail.append(element('h4', 'What this chapter adds'));
    const grid = element('ul', '', 'route-unlocks');
    for (const item of opens) {
      const entry = element('li', '', 'unlock-' + item.kind + (shown > current ? ' ahead' : ''));
      entry.append(element('b', item.icon), element('strong', item.name), element('small', item.detail));
      grid.append(entry);
    }
    detail.append(grid);
  }
  wrap.append(road, detail);
  return wrap;
}

function paintJournal() {
  const state = cafe.state.training && campaign ? campaign.state : cafe.state;
  const {day, history, adopted, upgrades: owned, endlessRecords} = state;
  const page = $('journal-page');
  const pages = {menu: 'Recipe book', cats: 'Forever homes', journey: 'Chapter map', story: 'Oscar’s story', awards: 'Achievements'};
  page.replaceChildren(element('h3', pages[journalPage]));
  for (const button of journal.querySelectorAll('button[data-page]')) {
    button.setAttribute('aria-pressed', String(button.dataset.page === journalPage));
  }
  if (journalPage === 'story') return paintStory(state, page);
  if (journalPage === 'awards') {
    const earned = new Set(state.achievements ?? []);
    page.append(element('p', earned.size + ' of ' + achievements.length + ' unlocked. Achievements unlock hats. Pick one on your phone before a shift.'));
    const grid = element('ul', '', 'award-grid');
    for (const item of achievements) {
      const got = earned.has(item.id);
      const card = element('li', '', 'award' + (got ? ' earned' : ''));
      card.append(element('b', got ? '🏆' : '🔒'), element('strong', item.name), element('small', item.blurb));
      grid.append(card);
    }
    const wardrobe = element('ul', '', 'hat-row');
    for (const hat of hats) {
      const got = hat.need <= earned.size;
      const item = element('li', hat.icon + ' ' + hat.name, got ? 'earned' : '');
      item.append(element('small', got ? 'Unlocked' : hat.need + ' achievements'));
      wardrobe.append(item);
    }
    page.append(grid, element('h3', 'Hat wardrobe'), wardrobe);
    return;
  }
  if (journalPage === 'journey') {
    const progress = new Map(history.map(shift => [shift.day, shift.stars]));
    const completed = history.filter(shift => shift.day < shifts.length);
    page.append(element('p', completed.length + ' of ' + shifts.length + ' shifts recorded · ' +
      completed.reduce((total, item) => total + item.stars, 0) + ' stars earned'));
    page.append(element('p', saveLabel(activeSlot, state.name) + ' · ' + difficulties[state.pace].name + ' · ' + playTime(state.playSeconds) + ' played · ' + state.adopted.length +
      ' forever homes. Pick a chapter to see its shifts and what it adds to the café.', 'route-lead'));
    page.append(routeMap(state, progress));
    const recent = history.filter(item => item.day >= shifts.length).slice(-6);
    if (recent.length) {
      const list = element('ol', '', 'journal-days');
      page.append(element('h3', 'Recent open café shifts'), list);
      for (const item of recent) {
        const row = element('li');
        row.append(element('span', (item.day + 1) + ' · ' + shiftFor(item.day)[0]),
          element('small', item.stars + ' of 3 stars'));
        list.append(row);
      }
    }
    const records = Object.entries(endlessRecords ?? {});
    if (records.length) {
      const list = element('ul', '', 'journal-days');
      page.append(element('h3', 'Open café records'), list);
      for (const [theme, record] of records) {
        const row = element('li');
        const name = theme;
        row.append(element('span', name), element('small', record.stars + ' stars · $' + record.earned));
        list.append(row);
      }
    }
    return;
  }
  const grid = element('div', '', 'journal-grid');
  if (journalPage === 'menu') {
    const active = new Set(recipeIds(day, owned));
    for (const [id, recipe] of menu.entries()) {
      const card = element('article', '', 'journal-entry recipe-entry' + (active.has(id) ? '' : ' locked'));
      const steps = recipe.stages?.map(stage => stage.label).join(' · ') ?? workFor({recipe: id}).label;
      const heading = element('strong', recipe.name, 'recipe-heading');
      heading.prepend(recipeArt(recipe.icon));
      const debut = expansionRecipe(id) ? shifts.findIndex(shift => shift[4].featured === id) : -1;
      const availability = id >= 19 ? 'Arcade party only' : active.has(id) ? 'On the menu' : debut >= 0
        ? chapterFor(debut).name + ' · Shift ' + (debut + 1) : 'Unlock in the campaign';
      card.append(heading, element('p', steps),
        element('p', availability + ' · $' + recipe.value, 'journal-stats'));
      grid.append(card);
    }
  } else {
    page.append(element('p', adopted.length ? adopted.length + ' cats matched with a home' : 'Adopted cats appear here after they find a home.'));
    for (const [index, name] of adopted.entries()) {
      const card = element('article', '', 'journal-entry journal-cat');
      const portrait = document.createElement('img');
      portrait.src = catArt(coatFor(name));
      portrait.alt = '';
      portrait.className = coatFor(name);
      const caption = element('div');
      caption.append(element('strong', name), element('p', 'Adoption ' + (index + 1), 'journal-stats'));
      card.append(portrait, caption);
      grid.append(card);
    }
  }
  page.append(grid);
}

let starredReport;
function starRow(stars) {
  const id = [cafe.state.phase, cafe.state.day, cafe.state.party].join('/');
  const row = element('div', '', 'star-row' + (starredReport === id ? ' settled' : ''));
  starredReport = id;
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', stars + ' of 3 stars');
  for (let i = 0; i < 3; i++) row.append(element('span', '★', 'big-star' + (i < stars ? ' earned' : '')));
  return row;
}

function paintPartyResults(report, stats) {
  const goals = partyGoals(cafe.state.crewSize, stats, cafe.state.partyMenu);
  const stars = goals.filter(item => item.done).length;
  const headline = ['Rough rush, cozy crew', 'Nice teamwork', 'Smooth service', 'Perfect party shift'][stars];
  const title = element('h2', headline);
  title.id = 'report-title';
  const body = element('div', '', 'report-body party-results');
  const summary = element('div', '', 'report-stats');
  for (const [value, caption] of [['★'.repeat(stars) + '☆'.repeat(3 - stars), 'Party stars'], ['$' + stats.earned, 'Earned'],
    [String(stats.served), 'Orders served'], [String(stats.adoptions), 'Cats adopted'], [String(stats.cleaned), 'Tables cleared'],
    [String(stats.handoffs), 'Handoffs']]) {
    const item = element('div');
    item.append(element('strong', value), element('small', caption));
    summary.append(item);
  }
  const objectives = element('ul', '', 'medal-list');
  for (const objective of goals) {
    const item = element('li', (objective.done ? '★ ' : '☆ ') + objective.label);
    item.classList.toggle('earned', objective.done);
    objectives.append(item);
  }
  const tally = stats.servedBy ?? [];
  const best = Math.max(0, ...tally);
  const crew = element('ul', '', 'party-crew');
  for (const [player] of activeSeats().entries()) {
    const served = tally[player] ?? 0;
    const row = element('li', label(player) + ' · ' + served + (served === 1 ? ' order' : ' orders'), best && served === best ? 'mvp' : '');
    if (best && served === best) row.prepend(element('b', '★ Top barista '));
    crew.append(row);
  }
  const actions = element('div', '', 'notice-actions');
  const again = actionButton('Play again', () => startParty(cafe.state.partyMenu), true);
  again.disabled = pairedPhones() < 2;
  actions.append(again, actionButton('Back to the campaign', leaveParty));
  if (relay?.backToLobby) actions.append(actionButton('Next game', () => relay.backToLobby()));
  body.append(starRow(stars), summary, objectives, crew, actions);
  report.replaceChildren(element('span', (partyName(cafe.state.partyMenu) ?? 'Party shift') + ' · ' + cafe.state.crewSize + ' baristas', 'report-label'), title, body);
  again.focus({preventScroll: true});
}

// The TV mirrors the phones' upgrade shop so the whole couch can plan purchases together.
let boardOwned = null;
function upgradeBoard(day, owned, cash) {
  const board = element('section', '', 'upgrade-board');
  board.setAttribute('aria-label', 'Café upgrades');
  const head = element('header');
  const funds = element('strong', '$' + cash, 'board-funds');
  head.append(element('h3', 'Café upgrades'), funds);
  const fresh = boardOwned?.day === day && owned.length > boardOwned.count ? owned.at(-1) : null;
  boardOwned = {day, count: owned.length};
  const grid = element('div', '', 'board-grid');
  const items = shopItems(day, owned, godMode());
  // Show what can be bought now plus a peek at the next chapter, so the board grows with the story.
  const visible = items.filter(item => item.level || !item.locked || item.opensAt <= (chapterFor(day + 1).index + 1) * 4);
  for (const item of visible) {
    const maxed = item.level >= item.max;
    const state = maxed ? 'maxed' : item.locked ? 'locked' : cash >= item.cost ? 'affordable' : 'pricey';
    const card = element('article', '', 'board-card ' + state + (item.id === fresh ? ' bought' : '') + (item.fresh ? ' new-tier' : ''));
    const pips = element('span', '', 'board-pips');
    pips.setAttribute('aria-label', 'Tier ' + item.level + ' of ' + item.max);
    for (let i = 0; i < item.max; i++) pips.append(element('i', '', i < item.level ? 'on' : ''));
    const top = element('div', '', 'board-top');
    top.append(element('b', item.name), pips);
    const price = maxed ? 'Maxed' : item.locked ? item.requirement.replace(/\.$/, '') : '$' + item.cost;
    card.append(element('small', item.fresh ? 'New · ' + item.category : item.category, 'board-category'), top,
      element('p', maxed ? item.installed : item.description), element('span', price, 'board-price'));
    grid.append(card);
  }
  board.append(head, grid);
  const room = element('div', '', 'board-decor');
  const row = element('div', '', 'decor-row');
  for (const piece of decor) {
    const owned = cafe.state.decor.includes(piece.id);
    const locked = !decorOpen(piece, day, godMode());
    if (locked && piece.chapter > chapterFor(day + 1).index + 1) continue;
    const chip = element('span', piece.name + (owned ? ' ✓' : locked ? ' · chapter ' + (piece.chapter + 1) : ' · $' + piece.cost),
      'decor-chip' + (owned ? ' owned' : locked ? ' locked' : cash >= piece.cost ? ' affordable' : ''));
    chip.prepend(element('b', piece.icon));
    row.append(chip);
  }
  room.append(element('h4', 'Café decor · +1s guest patience each'), row);
  board.append(room);
  if (fresh !== null) funds.classList.add('spent');
  return board;
}

// What opens for the next shift: renovations, recipes, upgrade tiers and decor.
function unlockPanel(items, heading) {
  const panel = element('section', '', 'unlock-panel');
  panel.append(element('h3', heading));
  const list = element('ul');
  for (const item of items) {
    const row = element('li', '', 'unlock-' + item.kind);
    row.append(element('b', item.icon), element('strong', item.name), element('small', item.detail));
    list.append(row);
  }
  panel.append(list);
  return panel;
}

function nextShiftCard(next) {
  const card = element('section', '', 'next-shift');
  card.append(element('small', next.endless ? 'Open café · Shift ' + next.number : next.chapter + ' · Shift ' + next.number, 'board-category'),
    element('h3', next.headline));
  if (next.brief) card.append(element('p', next.brief));
  const chips = element('div', '', 'menu-chips');
  for (const item of next.nextMenu) {
    const chip = element('span', item.name, 'menu-chip');
    chip.prepend(recipeArt(item.icon));
    chips.append(chip);
  }
  card.append(chips);
  return card;
}

let reportKey;
function paintReport() {
  const {phase, day, stats, adopted, served, history, cash, training, upgrades: owned} = cafe.state;
  const report = $('report');
  // Between shifts the report stays up while a phone rejoins; the hint below says who is missing.
  report.hidden = !['shop', 'final', 'trained', 'results'].includes(phase);
  if (report.hidden) return;
  const phonesReady = mode === 'practice' && localMode() === 'phones';
  const key = JSON.stringify([phase, day, cash, training, stats, adopted, history, owned, cafe.state.decor, phonesReady, pairedPhones(), waiting]);
  if (key === reportKey) return;
  reportKey = key;
  // Repaints of the same screen (a purchase, a phone joining) must not replay the entrance animations.
  report.classList.toggle('settled', starredReport === [phase, day, cafe.state.party].join('/'));
  if (phase === 'results') {
    paintPartyResults(report, stats);
    return;
  }
  const title = element('h2', phase === 'trained' ? 'You’re ready to open!' : phase === 'shop'
    ? day < shifts.length && shiftFor(day)[4].finale ? 'Chapter ' + (chapterFor(day).index + 1) + ' complete' : 'Shift complete'
    : adopted.length >= goal ? 'The neighborhood’s favorite café' : 'Campaign complete');
  title.id = 'report-title';
  const body = element('div', '', 'report-body');
  const banner = element('span', phase === 'shop' ? shiftFor(day)[0] : 'Oscar’s Cat Cafe', 'report-label');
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
    if (stats.specials) summary.append(tile(String(stats.specials), 'Specials served'));
    if (stats.handoffs) summary.append(tile(String(stats.handoffs), 'Team handoffs'));
    if (stats.duets) summary.append(tile(String(stats.duets), 'Team tasks'));
    const objectives = element('ul', '', 'medal-list');
    for (const objective of medals(day, stats, cafe.state.pace)) {
      const item = element('li', (objective.done ? '★ ' : '☆ ') + objective.label);
      item.classList.toggle('earned', objective.done);
      objectives.append(item);
    }
    const chapter = chapterFor(day);
    const scene = storyChapters[chapter.index];
    const nextChapter = chapterFor(day + 1);
    const next = shiftPreview(day + 1, owned);
    if (nextChapter.index !== chapter.index && scene) {
      body.append(storyCard(scene, 'closing', chapter.name + ' · After closing'));
      const nextScene = storyChapters[nextChapter.index];
      if (nextScene) {
        const preview = document.createElement('details');
        preview.className = 'story-preview';
        preview.append(element('summary', 'Read the opening of ' + nextChapter.name),
          storyCard(nextScene, 'opening', 'Before the next shift'));
        body.append(preview);
      }
    }
    const beat = nextChapter.index === chapter.index ? beatFor(day, adopted) : null;
    if (beat) body.append(storyCard({...beat, closing: beat.lines}, 'closing', 'Between shifts'));
    const earnedStars = medals(day, stats, cafe.state.pace).filter(item => item.done).length;
    const recap = element('div', '', 'report-recap');
    recap.append(starRow(earnedStars), summary, objectives);
    if (stats.bonus) recap.append(element('p', '$' + stats.bonus + ' shift bonus for a great shift.', 'report-bonus'));
    const moments = [stats.honor ? '★ ' + honorGuests[chapter.index] + ' left glowing.' : '',
      stats.visits ? '♥ ' + stats.visits + (stats.visits === 1 ? ' family' : ' families') + ' of cats you homed stopped by.' : ''].filter(Boolean);
    if (moments.length) recap.append(element('p', moments.join(' '), 'report-moments'));
    recap.append(...body.childNodes);
    const fresh = unlocksAt(day + 1);
    if (fresh.length) recap.append(unlockPanel(fresh, nextChapter.index !== chapter.index ? 'New in ' + nextChapter.name : 'New for shift ' + (day + 2)));
    recap.append(nextShiftCard(next));
    const side = element('div', '', 'report-side');
    side.append(upgradeBoard(day, owned, cash));
    const hint = element('p', waiting ? 'Waiting for a phone to rejoin with the same code. Your progress is saved.'
      : mode === 'phones' || localMode() === 'phones'
      ? 'Buy upgrades on any phone, then tap Open next shift.' : 'Buy upgrades and open the next shift from either controller.', 'report-hint');
    side.append(hint);
    if (phonesReady) side.append(actionButton('Use phone controllers', () => {
      mode = 'phones';
      render();
    }, true));
    body.classList.add('report-split');
    body.replaceChildren(recap, side);
  } else {
    const stars = history.filter(item => item.day < shifts.length).reduce((total, item) => total + item.stars, 0);
    summary.append(tile(String(served), 'Orders served'), tile(adopted.length + ' / ' + goal, 'Forever homes'),
      tile('$' + cash, 'Café funds'));
    if (history.length) summary.append(tile(stars + ' / ' + shifts.length * 3, 'Campaign stars'));
    body.append(storyCard(storyChapters.at(-1), 'closing', chapterFor(day).name + ' · After closing'),
      storyCard(epilogue, 'closing', 'Epilogue'), summary);
    if (adopted.length) {
      const book = element('section', '', 'home-book');
      book.append(element('h3', 'The Home Book · ' + adopted.length + (adopted.length === 1 ? ' cat' : ' cats') + ' went home'));
      const names = element('p', '', 'home-book-names');
      names.textContent = adopted.join(' · ');
      book.append(names, element('p', 'Played on ' + difficulties[cafe.state.pace].name + ' in ' + playTime(cafe.state.playSeconds) + '.', 'home-book-meta'));
      body.append(book);
    }
    body.append(element('p', 'Keep the café open for rotating shifts. Your upgrades and adopted cats carry over.'));
    const actions = element('div', '', 'notice-actions');
    actions.append(actionButton('Keep the café open', () => openEndless(), true));
    actions.append(actionButton('Café journal', () => $('journal-open').click()));
    body.append(actions);
  }
}

const stationIcons = {tickets: '🧾', espresso: '☕', kitchen: '🥐', service: '🍽', fosters: '♥', dining: '🍽'};
const floorStations = Object.entries(stations).map(([id, station]) => {
  const marker = element('span', station.name, 'floor-station');
  marker.dataset.station = id;
  marker.prepend(recipeArt(stationIcons[id]));
  marker.style.left = station.x + '%';
  marker.style.top = (id === 'fosters' ? 63 : id === 'dining' ? 79 : 23) + '%';
  $('floor-stations').append(marker);
  return [id, marker];
});
const markerTop = id => id === 'fosters' ? 63 : id === 'dining' ? 79 : 23;
const floorView = createFloor({
  floor, stations, markerTop, recipeArt, catArt,
  crewLayer: $('floor-crew'), guestLayer: $('floor-guests'), fosterLayer: $('floor-fosters'), guideLayer: $('floor-guides'),
  staffHref: 'staff.svg#staff', decor, cafeArt, cafeProps,
});

// Where a barista should head next. Drives the guide arrows on the floor and the glowing
// station button on the phone.
function nextStop(player) {
  const {phase, hands, crew, orders, cats, day, dishes, training} = cafe.state;
  if (phase !== 'active') return null;
  const held = hands[player];
  const teaching = training || day < 4;
  if (held) {
    if (held.status === 'ready') return {station: 'service', held: true};
    const work = workFor(held);
    return {station: work.station, held: true};
  }
  const assist = crew.map((_, owner) => owner !== player && teamRequest(owner)).find(request =>
    request && crew[request.order.player].station === request.work.station && !request.seconds);
  if (assist) return {station: assist.work.partner, team: true};
  if (!teaching) return null;
  const here = crew[player].station;
  const caring = cats.some(cat => cafe.canAdopt(cat) || cafe.canCare(cat, 'feed', cafe.state.time) || cafe.canCare(cat, 'play', cafe.state.time));
  if (here === 'fosters' && caring) return {station: 'fosters'};
  if (here === 'tickets' && orders.some(order => order.status === 'new')) return {station: 'tickets'};
  const ovenReady = orders.find(order => order.status === 'oven' && order.bakeAt <= cafe.state.time);
  if (ovenReady) return {station: 'kitchen'};
  const open = orders.filter(order => order.status === 'new').length;
  const busyHands = hands.filter(Boolean).length;
  const needy = cats.some(cat => cafe.canAdopt(cat) || cafe.canCare(cat, 'feed', cafe.state.time) || cafe.canCare(cat, 'play', cafe.state.time));
  const otherFree = crew.findIndex((_, index) => index !== player && !hands[index]);
  // With two free baristas, the second one looks after the fosters.
  if (open && !(needy && otherFree >= 0 && otherFree < player && open <= 1)) return {station: 'tickets'};
  if (dishes && day >= 2) return {station: 'dining'};
  if (needy) return {station: 'fosters'};
  return null;
}

// One short line per barista for the first shifts: what to do right now.
const coachKinds = {
  pour: 'Tap Start, then tap Stop when the needle is in the green.',
  fizz: 'Pop each bubble when the rings line up.', brew: 'Vent each pulse when the needle hits the green.',
  measure: 'Slide to the target amount, then add it.', whisk: 'Swipe around the bowl from the glowing mark.',
  recipe: 'Tap the ingredients in order.', memory: 'Peek at the toppings, then tap them from memory.',
  pack: 'Pack the box in the order shown.', decorate: 'Copy the stencil dots, then plate it.',
  bake: 'Load the oven. Anyone can collect it when it rings.',
  knead: 'Tap the dough as fast as you can before the timer runs out.', stack: 'Drop each layer when it slides over the plate.',
};
function coachFor(player) {
  const {phase, hands, crew, day, training, orders, stats} = cafe.state;
  if (phase !== 'active' || !(training || day < 2)) return null;
  const worker = crew[player];
  const held = hands[player];
  const where = id => stations[id].name;
  if (held) {
    if (held.status === 'ready') return worker.station === 'service' ? 'Tap Serve to hand it over!' : 'Carry it to the ' + where('service') + '.';
    const work = workFor(held);
    if (worker.station !== work.station) return 'Walk to the ' + where(work.station) + '.';
    return coachKinds[work.kind] ?? work.label + '.';
  }
  const stop = nextStop(player)?.station;
  if (worker.station === 'tickets' && orders.some(order => order.status === 'new')) return 'Tap a ticket to take the order.';
  if (worker.station === 'fosters') return 'Feed and play until a cat has 3 hearts, then Adopt.';
  if (stop === 'tickets') return 'A guest is waiting. Walk to Tickets.';
  if (stop === 'fosters') return 'The fosters need you. Walk to the Foster room.';
  if (stop === 'kitchen') return 'The oven rang. Collect it in the Kitchen.';
  if (stop === 'dining') return 'Clear a table in the Dining room.';
  return stats?.served ? 'Nice! Keep an eye out for new guests.' : null;
}

const fosterNeeds = cat => ({hungry: cat.food < 48, bored: cat.joy < 48});
function paintFloor(state) {
  for (const [id, marker] of floorStations) {
    marker.hidden = !stationOpen(id, state.day);
    marker.classList.toggle('crew-station', state.phase === 'active' && state.hands.some((_, player) => {
      const request = teamRequest(player);
      return request && request.work.partner === id && state.crew[player].station === request.work.station;
    }));
    marker.classList.toggle('occupied', state.crew.some(worker => worker.station === id) && state.phase === 'active');
  }
  const active = state.phase === 'active';
  const view = {
    active, paused: isPaused(),
    crew: state.crew.map((worker, player) => {
      const held = state.hands[player];
      const work = held && workFor(held);
      const selected = coat(player);
      const fur = colors[selected.choice || selected.automatic][1];
      const stop = nextStop(player);
      const working = held?.status === 'prep' && worker.station === work.station;
      return {
        label: label(player) + ' · ' + (worker.station ? stations[worker.station].name
          : worker.destination ? 'Walking to ' + stations[worker.destination].name : 'On the floor'),
        fur, moving: !!worker.moving, facing: worker.facing ?? 1, hat: hatFor(player)?.icon ?? '',
        carried: held ? (held.status === 'ready' ? menu[held.recipe].icon : '🧾') : '',
        ready: held?.status === 'ready',
        working, step: working ? held.step : 0, steps: working ? held.pattern?.length ?? 0 : 0,
        needsHelp: !!(teamRequest(player) && worker.station === work.station && !teamRequest(player).seconds),
        guide: stop && stop.station !== worker.station ? stop.station : null, guideTeam: !!stop?.team,
      };
    }),
    guests: state.orders.map(order => {
      const left = state.training ? 1 : Math.max(0, (order.expires - state.time) / order.patience);
      return {id: order.id, coat: order.visitor ? coatFor(order.visitor) : ['ginger', 'plum', 'cream'][order.id % 3], icon: menu[order.recipe].icon, vip: order.vip === true,
        honor: order.honor === true, visitor: !!order.visitor, tag: order.honor ? '★ Guest of honor' : order.visitor ? '♥ ' + order.visitor : '',
        patience: left, urgent: !state.training && order.expires - state.time <= 8, claimed: order.status !== 'new'};
    }),
    fosters: state.cats.map(cat => ({id: cat.id, name: cat.name, coat: cat.coat, trust: cat.trust,
      ready: cafe.canAdopt(cat), ...fosterNeeds(cat)})),
    decor: (cafe.state.party && campaign ? campaign.state : cafe.state).decor ?? [],
    stage: (home => ({renovations: renovationsAt(Math.min(home.day, shifts.length - 1)), upgrades: home.upgrades}))(
      cafe.state.party && campaign ? campaign.state : cafe.state),
  };
  floorView.sync(view);
}

let shiftBriefKey;
function paintShiftBrief(phase, chapter, meta, training) {
  const brief = $('shift-brief');
  brief.hidden = training || !['lobby', 'active'].includes(phase);
  if (brief.hidden) return;
  const key = JSON.stringify([chapter.name, meta.theme, meta.briefing, meta.featured]);
  if (key === shiftBriefKey) return;
  shiftBriefKey = key;
  brief.replaceChildren(element('strong', chapter.name), element('small', meta.briefing || chapter.tagline));
  const special = menu[meta.featured];
  if (special) {
    const highlight = element('span', special.name, 'brief-special recipe-heading');
    highlight.prepend(recipeArt(special.icon));
    brief.append(highlight);
  }
  if (storyChapters[chapter.index]) {
    const storyButton = actionButton('Read chapter', () => {
      journalPage = 'story';
      $('journal-open').click();
    });
    storyButton.classList.add('story-button');
    brief.append(storyButton);
  }
}

let boardsKey;
let goalsKey;
let playersKey;
function startCountdown() {
  stopCountdown();
  const {day, party, crewSize, time} = cafe.state;
  const [title, , , , meta] = shiftFor(day);
  countdownEnd = performance.now() + 3000;
  const resumed = time > 0;
  stopCountdown = countdown(shell.querySelector('.arena'), {
    kicker: party ? (partyName(cafe.state.partyMenu) ?? 'Party shift') + ' · ' + crewSize + ' baristas' : resumed ? 'Back on shift'
      : day >= shifts.length ? 'Open café' : meta.finale ? 'Chapter finale · ' + chapterFor(day).name : 'Shift ' + (day + 1) + ' · ' + chapterFor(day).name,
    title: party ? 'Three-minute rush' : title,
    detail: party ? 'Serve, clear tables, and keep the crowd happy.' : meta.finale && !resumed
      ? 'Guest of honor today: ' + honorGuests[chapterFor(day).index] + '. Critics are about, too.' : meta.briefing,
  }, beat => {
    if (beat) {
      audio.play('count');
      buzzAll(12);
    } else {
      audio.play('open');
      audio.play('bell', .6, .15);
      buzzAll([40, 60, 40]);
      lastTime = performance.now();
    }
    render();
  });
}

// Turns changes in the simulation into sounds, haptics and floor effects.
let watched;
function watchEvents() {
  const {phase, stats, orders, day, training, party, crewSize, time, history} = cafe.state;
  const goalsDone = !stats || training ? 0 : (party ? partyGoals(crewSize, stats, cafe.state.partyMenu) : medals(day, stats, cafe.state.pace)).filter(item => item.done).length;
  const remaining = shiftFor(day)[1] - time;
  const now = {phase, day, served: stats?.served ?? 0, missed: stats?.missed ?? 0, earned: stats?.earned ?? 0,
    adoptions: stats?.adoptions ?? 0, cleaned: stats?.cleaned ?? 0, ids: orders.map(order => order.id), goalsDone, remaining};
  const was = watched;
  watched = now;
  if (!was || was.day !== day || training) return;
  if (phase === 'active' && was.phase === 'active') {
    if (now.earned > was.earned) {
      const gained = now.earned - was.earned;
      if (now.served > was.served) {
        audio.play('coins', .9);
        floatText(floor, '+$' + gained, stations.service.x, 30, 'cash');
        burst(floor, stations.service.x, 30, '✦', 5);
      } else if (now.adoptions > was.adoptions) {
        floatText(floor, '♥ +$' + gained, stations.fosters.x, 62, 'love');
      }
    }
    if (now.missed > was.missed) {
      audio.play('leave');
      floatText(floor, 'A guest left', 72, 52, 'miss');
    }
    if (now.cleaned > was.cleaned) floatText(floor, '✓ Table clear', stations.dining.x, 74, 'clean');
    if (now.ids.some(id => !was.ids.includes(id))) audio.play('door');
    if (now.goalsDone > was.goalsDone) {
      audio.play('star', 1, .1);
      buzzAll([20, 30, 20]);
      banner(floor, '★ Goal reached!', 'goal');
    }
    if (was.remaining > 15 && now.remaining <= 15) {
      audio.play('bell', .8);
      banner(floor, 'Last call!', 'last-call');
      buzzAll([80, 60, 80]);
    }
  }
  if (was.phase === 'active' && ['shop', 'final', 'results'].includes(phase)) {
    const stars = party ? stats?.stars ?? goalsDone : history.find(item => item.day === day)?.stars ?? goalsDone;
    celebrate(stars);
    // Celebrate what the next shift brings, after the stars have landed.
    const fresh = party || phase !== 'shop' ? [] : unlocksAt(day + 1);
    const lead = fresh.find(item => item.kind === 'renovation') ?? fresh.find(item => item.kind === 'recipe') ?? fresh[0];
    if (lead) setTimeout(() => {
      toastQueue.push({icon: lead.icon, kicker: lead.kind === 'renovation' ? 'The café is changing' : 'Unlocked',
        name: lead.name + (fresh.length > 1 ? ' and ' + (fresh.length - 1) + ' more' : '')});
      celebrateAchievements();
    }, 2600);
  }
}

function celebrate(stars) {
  for (let i = 0; i < stars; i++) audio.play('star', .9, .55 + i * .45);
  audio.play(['win1', 'win1', 'win2', 'win3'][stars] ?? 'win1', 1, .75 + stars * .45);
  buzzAll(stars >= 3 ? [40, 50, 40, 50, 160] : [40, 60, 90]);
}

// Achievement toasts on the shared screen, one at a time.
const toastQueue = [];
let toastBusy = false;
function celebrateAchievements() {
  const fresh = cafe.state.fresh;
  while (fresh?.length) {
    const id = fresh.shift();
    const item = achievements.find(entry => entry.id === id);
    if (item) {
      const hat = hats.find(entry => entry.need === (cafe.state.achievements?.indexOf(item.id) ?? -2) + 1);
      toastQueue.push({icon: '🏆', kicker: 'Achievement unlocked', name: item.name + (hat ? ' · New hat: ' + hat.icon : '')});
    }
  }
  if (toastBusy || !toastQueue.length) return;
  toastBusy = true;
  const item = toastQueue.shift();
  const toast = element('div', '', 'achievement-toast');
  toast.setAttribute('role', 'status');
  toast.append(element('b', item.icon), element('small', item.kicker), element('strong', item.name));
  document.body.append(toast);
  audio.play('star', .8);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => toast.classList.remove('show'), 3600);
  setTimeout(() => {
    toast.remove();
    toastBusy = false;
    celebrateAchievements();
  }, 4200);
}

function render() {
  celebrateAchievements();
  const {phase, day, time, cash, adopted, orders, cats, stats, dishes, history, training} = cafe.state;
  const [name, duration, , target, shiftMeta] = shiftFor(day);
  const chapter = chapterFor(day);
  paintShiftBrief(phase, chapter, shiftMeta, training);
  const enteredShift = phase === 'active' && shell.dataset.phase !== phase;
  shell.dataset.chapter = String(chapter.index);
  shell.dataset.event = shiftMeta.style;
  shell.dataset.phase = phase;
  shell.classList.toggle('training', training);
  shell.classList.toggle('paused', isPaused());
  if (enteredShift) {
    window.scrollTo(0, 0);
    shell.scrollTop = 0;
    if (!training) startCountdown();
  }
  const remaining = phase === 'shop' || phase === 'final' ? 0 : Math.max(0, Math.ceil(duration - time));
  setText($('shift'), cafe.state.party ? 'Party · ' + cafe.state.crewSize + ' baristas'
    : day >= shifts.length ? 'Open café ' + (day - shifts.length + 1) : (day + 1) + ' / ' + shifts.length);
  $('clock').textContent = training ? 'Untimed' : Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
  $('clock').closest('div').classList.toggle('urgent', phase === 'active' && !training && remaining <= 15);
  setText($('floor-dishes'), dishes ? '🍽 ' + dishes : '');
  $('pause').hidden = phase !== 'active';
  $('saves-open').hidden = phase !== 'lobby' || training;
  $('pause').textContent = manualPause ? 'Resume' : 'Pause';
  const stampsKey = JSON.stringify([day, phase, history]);
  if ($('stamps').dataset.key !== stampsKey) {
    $('stamps').dataset.key = stampsKey;
    $('stamps').replaceChildren(...shifts.flatMap(([title], index) => {
      if (chapterFor(index).index !== chapter.index || day >= shifts.length) return [];
      const stars = history.find(item => item.day === index)?.stars;
      const tag = element('span', stars === undefined ? index + 1 : '★'.repeat(stars) + '☆'.repeat(3 - stars),
        index === day ? 'current' : '');
      tag.title = title + (stars === undefined ? '' : ' · ' + stars + ' of 3 stars');
      tag.setAttribute('aria-label', tag.title);
      return tag;
    }));
  }
  setText($('clock-label'), training ? 'Training' : phase === 'shop' || phase === 'final' ? 'Closed' : partyName(cafe.state.partyMenu) ?? name);
  $('cash').textContent = '$' + cash;
  $('homes').textContent = adopted.length + ' / ' + goal;
  const earningsGoal = (cafe.state.party ? partyGoals(cafe.state.crewSize, stats ?? {earned: 0, served: 0, cleaned: 0}, cafe.state.partyMenu)
    : medals(day, stats ?? {earned: 0, served: 0}, cafe.state.pace))[0].label.replace('Earn ', '');
  setText($('sales'), training ? 'Training orders' : 'Earnings · $' + (stats?.earned ?? 0) + ' / ' + earningsGoal);
  const emptyGoals = {earned: 0, served: 0, adoptions: 0, flawless: 0, specials: 0, handoffs: 0, cleaned: 0};
  const goals = !training && ['lobby', 'active'].includes(phase)
    ? cafe.state.party ? partyGoals(cafe.state.crewSize, stats ?? emptyGoals, cafe.state.partyMenu) : medals(day, stats ?? emptyGoals, cafe.state.pace) : [];
  const nextGoals = JSON.stringify(goals);
  if (goalsKey !== nextGoals) {
    goalsKey = nextGoals;
    $('shift-goals').hidden = !goals.length;
    const title = element('strong', 'Shift goals');
    $('shift-goals').replaceChildren(title, ...goals.map(item => element(
      'span', (item.done ? '★ ' : '☆ ') + item.label, item.done ? 'earned' : '')));
  }
  paintNotice();
  paintPause();
  paintTitle();
  paintChapterScene(day, phase, training);
  paintReport();
  paintFloor(cafe.state);

  const nextBoard = JSON.stringify([
    orders.map(order => [order.id, order.status, order.stage, order.step, order.player, Math.ceil(order.expires - time),
      order.bakeAt && Math.ceil(order.bakeAt - time), label(order.player)]),
    cats.map(cat => [cat.id, Math.floor(cat.food), Math.floor(cat.joy), cat.trust, cafe.canAdopt(cat)]),
  ]);
  if (boardsKey !== nextBoard) paintBoards(orders, cats, training, time);
  boardsKey = nextBoard;
  paintDispatch();
  const statuses = (mode === 'practice' ? seats.slice(0, 2) : activeSeats()).map((id, player) => label(player) + ' · ' +
    (mode === 'practice' ? localPads[player] !== null ? 'Stick to move · A to act · bumpers to select' : 'Shared screen' : connected.has(id) ? 'Connected' : 'Waiting for phone'));
  if (playersKey !== statuses.join('|')) {
    playersKey = statuses.join('|');
    $('players').replaceChildren(...statuses.map(status => element('span', status)));
  }
  $('practice').hidden = mode !== 'practice' || !['active', 'shop'].includes(phase);
  stage.classList.toggle('with-practice', !$('practice').hidden);
  if (!$('practice').hidden) {
    const items = describe(['practice-0', 'practice-1']);
    practice.forEach((panel, player) => panel.update({
      ...items['practice-' + player], name: label(player), gamepad: localPads[player] !== null,
    }));
  }
}

function paintBoards(orders, cats, training, time) {
  const tickets = orders.map(order => {
    const recipe = menu[order.recipe];
    const row = element('article', '', 'ticket' + (order.vip ? ' vip' : ''));
    const body = element('div');
    const meter = document.createElement('meter');
    meter.max = training ? 1 : order.patience;
    meter.value = training ? 1 : Math.max(0, Math.ceil(order.expires - time));
    meter.classList.toggle('urgent', !training && order.expires - time <= 8);
    meter.setAttribute('aria-label', recipe.name + ' patience');
    const name = element('strong', recipe.name);
    if (order.honor) name.prepend(element('span', '★ ' + honorGuests[chapterFor(cafe.state.day).index] + ' · ', 'vip-tag'));
    else if (order.vip) name.prepend(element('span', '★ VIP ', 'vip-tag'));
    else if (order.visitor) name.prepend(element('span', '♥ ' + order.visitor + ' · ', 'visit-tag'));
    body.append(name, meter);
    const ovenSeconds = Math.ceil(order.bakeAt - time);
    const step = order.status === 'oven' ? ovenSeconds > 0 ? 'Oven · ' + ovenSeconds + 's' : 'Oven · Collect'
      : order.status === 'new' ? 'Unclaimed' : order.status === 'ready' ? label(order.player) + ' · Serve'
        : label(order.player) + ' · ' + workFor(order).label;
    body.append(element('small', step, 'ticket-detail'));
    row.append(recipeArt(recipe.icon), body,
      element('small', training ? 'Practice' : godMode() ? 'No rush' : Math.max(0, Math.ceil(order.expires - time)) + 's'));
    return row;
  });
  $('orders').replaceChildren(...(tickets.length ? tickets : [element('p', 'No orders waiting.')]));

  const fosters = cats.map(cat => {
    const row = element('article', '', 'cat ' + cat.coat);
    const art = document.createElement('img');
    art.src = catArt(cat.coat);
    art.alt = '';
    const body = element('div');
    const title = element('strong', cat.name + ' ');
    const trait = fosterTrait(cat.id);
    title.append(element('small', trait.icon + ' ' + trait.name, 'trait'));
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
  $('cats').replaceChildren(...(fosters.length ? fosters : [element('p', cafe.state.day === shifts.length - 1 ? 'Every foster this shift has found a home.' : 'New fosters arrive next shift.')]));

}

let dispatchKey;
function paintDispatch() {
  const {phase, crew, hands, orders, day, dishes, upgrades: owned} = cafe.state;
  const dispatch = $('dispatch');
  dispatch.hidden = phase !== 'active';
  if (dispatch.hidden) return;
  const oven = orders.find(order => order.status === 'oven');
  const adoptionFee = adoptionReward(day, owned);
  const readyCats = cafe.state.cats.filter(cafe.canAdopt).length;
  const rows = crew.map((worker, player) => {
    const held = hands[player];
    const work = held && workFor(held);
    const job = held ? held.status === 'ready' ? 'Serve ' + menu[held.recipe].name
      : (menu[held.recipe].stages ? 'Step ' + ((held.stage ?? 0) + 1) + '/' + menu[held.recipe].stages.length + ' · ' : '') + work.label
      : 'Free to grab a ticket or help';
    const location = stations[worker.station]?.name ?? (worker.destination
      ? 'Walking to ' + stations[worker.destination].name : 'On the floor');
    const reference = mode === 'phones' && !isPaused() && held?.status === 'prep' &&
      worker.station === work.station && sharedReferences.has(work.kind)
      ? {kind: work.kind, pattern: held.pattern, step: held.step, ingredients: work.ingredients} : null;
    return [label(player), location, coachFor(player) ?? job, reference];
  });
  const ovenTime = oven ? Math.ceil(oven.bakeAt - cafe.state.time) : null;
  const urgent = orders.filter(order => order.expires - cafe.state.time <= 8).length;
  const team = crew.flatMap((_, player) => {
    const request = teamRequest(player);
    return request && crew[player].station === request.work.station
      ? [(crew.length === 2 ? label(1 - player) : 'A teammate') + ' · ' + (request.seconds ? 'Signal live for ' + request.seconds + 's'
        : 'Needed at ' + stations[request.work.partner].name) + ' · ' + menu[request.order.recipe].name]
      : [];
  });
  const key = JSON.stringify([rows, team, ovenTime, urgent, dishes, day, tableLimit(day, owned), orders.length, readyCats, adoptionFee]);
  if (key === dispatchKey) return;
  dispatchKey = key;
  const strip = rows.map(([name, location, job, reference], i) => {
    const card = element('article', '', 'dispatch-player');
    const fur = colors[coat(i).choice || coat(i).automatic]?.[1];
    if (fur) card.style.setProperty('border-inline-start', '6px solid ' + fur, 'important');
    card.append(element('strong', (i + 1) + ' · ' + name), element('span', location), element('small', job));
    if (reference?.kind === 'recipe') {
      const sequence = element('ol', '', 'shared-recipe');
      sequence.setAttribute('aria-label', 'Recipe ingredients in order');
      for (const [index, choice] of reference.pattern.entries()) {
        const item = element('li', (index + 1) + ' · ' + reference.ingredients[choice],
          index === reference.step ? 'next' : index < reference.step ? 'done' : '');
        if (index === reference.step) item.setAttribute('aria-current', 'step');
        sequence.append(item);
      }
      card.append(sequence);
    } else if (reference?.kind === 'decorate') {
      const stencil = element('div', '', 'shared-stencil');
      const positions = ['top left', 'top middle', 'top right', 'middle left', 'center', 'middle right',
        'bottom left', 'bottom middle', 'bottom right'];
      stencil.setAttribute('role', 'img');
      stencil.setAttribute('aria-label', 'Stencil dots at ' + reference.pattern.map(index => positions[index]).join(', '));
      for (let i = 0; i < 9; i++) stencil.append(element('span', reference.pattern.includes(i) ? '●' : ''));
      card.append(stencil);
    }
    return card;
  });
  if (oven || day >= 2 || urgent || readyCats || team.length) {

    const card = element('article', '', 'dispatch-alerts');
    for (const task of team) card.append(element('strong', task, 'dispatch-crew'));
    if (urgent) card.append(element('strong', urgent + (urgent === 1 ? ' guest is' : ' guests are') + ' about to leave'));
    if (oven) card.append(element('span', ovenTime > 0 ? '🥐 Oven · ' + ovenTime + 's' : ovenTime < -8
      ? '🥐 Overdone · Collect to retry' : '🥐 Ready · Either player can collect'));
    if (day >= 2) {
      const free = Math.max(0, tableLimit(day, owned) - orders.length - dishes);
      card.append(element('small', dishes + ' to clear · ' + free + ' open ' + (free === 1 ? 'table' : 'tables')));
    }
    if (readyCats) card.append(element('span', '♥ ' + (readyCats === 1 ? '1 foster ready' : readyCats + ' fosters ready') +
      (adoptionFee ? ' · $' + adoptionFee + ' each' : '')));
    strip.push(card);
  }
  dispatch.replaceChildren(...strip);
}

function sampleGamepads() {
  try {
    return Array.from(navigator.getGamepads?.() ?? []).filter(pad => pad?.connected && pad.mapping === 'standard');
  } catch {
    return [];
  }
}

function assignGamepads() {
  for (let player = 0; player < 2; player++) {
    if (!gamepads.some(pad => pad.index === localPads[player])) localPads[player] = null;
  }
  for (const pad of gamepads) {
    if (localPads.includes(pad.index)) continue;
    const open = localPads.indexOf(null);
    if (open < 0) break;
    localPads[open] = pad.index;
  }
  return localPads.map(index => gamepads.find(pad => pad.index === index));
}

function readGamepad(pad, player) {
  const buttons = [0, 4, 5].map(button => !!pad?.buttons[button]?.pressed);
  const previous = lastButtons[player];
  lastButtons[player] = buttons;
  if (!pad || isPaused()) return [0, 0];
  if (buttons[1] && !previous[1]) practice[player].gamepad('previous');
  if (buttons[2] && !previous[2]) practice[player].gamepad('next');
  if (buttons[0] && !previous[0]) practice[player].gamepad('activate');
  const dpadX = Number(!!pad.buttons[15]?.pressed) - Number(!!pad.buttons[14]?.pressed);
  const dpadY = Number(!!pad.buttons[13]?.pressed) - Number(!!pad.buttons[12]?.pressed);
  return [dpadX || pad.axes[0], dpadY || pad.axes[1]];
}

// The simulation advances in fixed steps; the floor is drawn every animation frame and
// interpolates between the last two steps, so walking stays smooth at any refresh rate.
const simStep = 1 / 30;
let accumulator = 0;
let lastRender = 0;
let lastFrameAt = 0;
let axes = [];

function sampleInput() {
  // The relay still publishes the spectator state while both controls share the screen.
  const pads = relay?.sample() ?? [];
  connected = new Set(pads.map(pad => pad.index));
  for (const id of connected) {
    if (seats.includes(id)) continue;
    const vacant = seats.findIndex(seat => seat === null || !connected.has(seat));
    if (vacant >= 0) seats[vacant] = id;
  }
  waiting = mode === 'phones' && ['active', 'shop'].includes(cafe.state.phase) &&
    activeSeats().some(id => !connected.has(id));
  gamepads = sampleGamepads();
  axes = mode === 'practice' ? assignGamepads().map(readGamepad)
    : activeSeats().map(id => pads.find(pad => pad.index === id)?.axes);
  navigateMenus();
}

// Gamepads (and the keyboard) can drive every menu on the shared screen: the title,
// pause, results and dialogs. Up/down moves, A picks, B closes a dialog.
const menuPads = new Map();
function menuSurface() {
  const dialog = shell.querySelector('dialog[open]');
  if (dialog) return dialog;
  const panelsLive = mode === 'practice' && ['active', 'shop'].includes(cafe.state.phase) && !manualPause;
  if (panelsLive) return null;
  for (const id of ['pause-screen', 'title-screen', 'report']) {
    const el = $(id);
    if (el && !el.hidden) return el;
  }
  return null;
}
function moveFocus(surface, direction) {
  const items = [...surface.querySelectorAll('button:enabled, a[href], summary')].filter(el => el.offsetParent !== null);
  if (!items.length) return;
  const index = items.indexOf(document.activeElement);
  const next = index < 0 ? items.find(el => el.classList.contains('primary')) ?? items[0]
    : items[(index + direction + items.length) % items.length];
  next.focus({preventScroll: false});
  next.scrollIntoView?.({block: 'nearest', behavior: 'smooth'});
  audio.play('tap', .5);
}
function navigateMenus() {
  const surface = menuSurface();
  for (const pad of gamepads) {
    const was = menuPads.get(pad.index) ?? {buttons: [], dir: 0, repeatAt: 0};
    const pressed = [0, 1, 9].map(button => !!pad.buttons[button]?.pressed);
    const vertical = Number(!!pad.buttons[13]?.pressed) - Number(!!pad.buttons[12]?.pressed) ||
      (Math.abs(pad.axes[1] ?? 0) > .6 ? Math.sign(pad.axes[1]) : 0);
    const horizontal = Number(!!pad.buttons[15]?.pressed) - Number(!!pad.buttons[14]?.pressed) ||
      (Math.abs(pad.axes[0] ?? 0) > .6 ? Math.sign(pad.axes[0]) : 0);
    const dir = vertical || horizontal;
    const now = performance.now();
    if (surface) {
      if (dir && (dir !== was.dir || now >= was.repeatAt)) {
        moveFocus(surface, dir);
        was.repeatAt = now + (dir === was.dir ? 140 : 380);
      }
      if (pressed[0] && !was.buttons[0]) {
        if (!surface.contains(document.activeElement)) moveFocus(surface, 0);
        else document.activeElement.click();
      }
      if (pressed[1] && !was.buttons[1] && surface.tagName === 'DIALOG') surface.close();
    }
    if (pressed[2] && !was.buttons[2] && cafe.state.phase === 'active' && !waiting && !countingDown()) setPause(!manualPause);
    was.dir = dir;
    was.buttons = pressed;
    menuPads.set(pad.index, was);
  }
}
document.addEventListener('keydown', event => {
  if (!['ArrowUp', 'ArrowDown'].includes(event.key) || event.target.matches?.('input, textarea, select')) return;
  const surface = menuSurface();
  if (!surface) return;
  event.preventDefault();
  moveFocus(surface, event.key === 'ArrowDown' ? 1 : -1);
});

function step(now = performance.now()) {
  lastFrameAt = now;
  const elapsed = Math.min(.25, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  // Play time for the save slot: shifts, menus between shifts and the story, not the title screen or party shifts.
  if (mode && slotUsed && !cafe.state.training && !cafe.state.party && !manualPause && !waiting) {
    cafe.state.playSeconds = (cafe.state.playSeconds ?? 0) + elapsed;
  }
  sampleInput();
  const before = cafe.state.phase;
  let ticked = false;
  if (!isPaused() && cafe.state.phase === 'active') {
    accumulator += elapsed;
    while (accumulator >= simStep && cafe.state.phase === 'active') {
      floorView.capture(cafe.state.crew);
      cafe.tick(simStep, axes);
      accumulator -= simStep;
      ticked = true;
    }
  } else {
    accumulator = 0;
    floorView.capture(cafe.state.crew);
  }
  if (ticked || now - lastRender > 100) {
    watchEvents();
    const {phase, orders, time} = cafe.state;
    const oven = phase === 'active' && orders.find(order => order.status === 'oven' && order.bakeAt <= time);
    if (oven && oven !== readyOven && !isPaused()) audio.play('oven');
    readyOven = oven;
    audio.setQuiet(phase !== 'active' || isPaused() || journal.open || instructions.open);
    if (before !== cafe.state.phase || (cafe.state.phase === 'active' && now - lastSave >= 5000)) save();
    if (now - lastRender > 45 || before !== cafe.state.phase) {
      lastRender = now;
      render();
    }
  }
  floorView.frame(cafe.state.crew, cafe.state.phase === 'active' && !isPaused() ? accumulator / simStep : 1);
}

function loop(now) {
  step(now);
  requestAnimationFrame(loop);
}

render();
requestAnimationFrame(loop);
// Animation frames stop in a background tab; keep the café ticking slowly so phones stay in sync.
setInterval(() => {
  if (performance.now() - lastFrameAt > 400) step(performance.now());
}, 250);

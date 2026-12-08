import {createCafeController, recipeArt} from './controller.js';
import {createCheckpointStore} from './checkpoint.js';
import {storyChapters, epilogue} from './story.js';
import {createCafeAudio} from './audio.js';

const {createCafe, readCheckpoint, menu, shifts, shiftFor, chapterFor, shopItems, recipeIds, goal, stations, workFor, medals, partyGoals, tableLimit, adoptionReward, coatFor, baseCampaignSeconds, orbitPeriod, balanceWeights, signalNames, trailMaps} = globalThis.oscarCafe;
const $ = id => document.getElementById(id);
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};
const relay = window.couchJoinstick;
const colors = window.couchProfiles.colors;
const sharedCoats = [null, null];
const fallbackCoats = ['pink', 'orange', 'teal', 'violet'];
const phoneCoats = new Map();
function coat(player) {
  const shared = mode === 'practice' || !relay;
  const profile = shared ? null : relay.profile(seats[player]);
  return {choice: (shared ? sharedCoats[player] : phoneCoats.get(seats[player])) ?? '',
    automatic: profile?.color ?? fallbackCoats[player] ?? 'pink'};
}
const checkpoints = createCheckpointStore({
  normalize: readCheckpoint, document, location, getStorage: () => window.localStorage,
});
const {save: saved, limited: recoveredFromCookie} = checkpoints.load();
if (recoveredFromCookie) setText($('save-status'), 'Recovered a compact cookie backup. Some in-shift details may restart.');
let cafe = createCafe(saved);
if (saved?.completed) cafe.state.phase = 'final';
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
const isPaused = () => waiting || manualPause || resetDialog.open;
const shell = document.querySelector('.cafe');
const stage = shell.querySelector('.stage');
const screenButton = $('fullscreen');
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
const resetDialog = $('reset-dialog');
let journalPage = 'journey';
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
  if (cafe.state.training || cafe.state.party) return;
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
  if (isPaused() || !command || !cafe.task(player, command)) return;
  if (['buy', 'next', 'adopt', 'serve', 'endless', 'sync', 'signal'].includes(command.action)) save();
  if (command.action === 'serve') audio.play('cup');
  if (command.action === 'clear') audio.play('cup', .65);
  if (command.action === 'play') audio.play('purr');
  if (['pour', 'measure', 'brew'].includes(command.action) && !cafe.state.hands[player]?.lastMiss) audio.play('pour');
  if (command.action === 'adopt') audio.play('home');
  if (command.action === 'adopt' || command.action === 'serve') {
    const flash = $('floor-flash');
    flash.textContent = command.action === 'adopt' ? '♥  Forever home!' : '✓  Order served';
    flash.classList.add('show');
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => flash.classList.remove('show'), 1800);
  }
  render();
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
function openResetDialog() {
  $('reset-error').hidden = true;
  resetDialog.showModal();
}

$('reset-open').onclick = openResetDialog;
$('reset-confirm').onclick = () => {
  const fresh = createCafe();
  // Write a newer checkpoint so another open tab cannot restore the old campaign.
  const result = checkpoints.save(fresh.snapshot());
  if (result === 'conflict' || result === 'unavailable') {
    const error = $('reset-error');
    error.textContent = result === 'conflict'
      ? 'Another tab updated this save. Close that tab and reload before resetting.'
      : 'This browser blocked the save change. Your campaign is still open.';
    error.hidden = false;
    return;
  }
  cafe = fresh;
  campaign = undefined;
  mode = null;
  waiting = manualPause = false;
  journalPage = 'journey';
  readyOven = undefined;
  lastSave = lastTime = performance.now();
  clearTimeout(receiptTimer);
  $('floor-flash').classList.remove('show');
  setText($('save-status'), 'Campaign reset. Shift 1 is ready.');
  resetDialog.close();
  render();
  $('reset-open').focus({preventScroll:true});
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

function describe(ids = activeSeats()) {
  const {phase, hands, orders, cats, crew, day, upgrades: owned, cash, training, dishes} = cafe.state;
  const oven = orders.find(order => order.status === 'oven');
  const requests = crew.map((_, player) => teamRequest(player));
  const previewDay = day + Number(phase === 'shop' || (phase === 'lobby' && cafe.state.resume?.phase === 'shop'));
  const intro = ['lobby', 'shop'].includes(phase)
    ? shiftPreview(previewDay, owned, previewDay === chapterFor(previewDay).start) : undefined;
  const currentChapter = chapterFor(day);
  const closingStory = phase === 'shop' && day === currentChapter.end - 1 ? storyChapters[currentChapter.index]
    : phase === 'final' ? epilogue : undefined;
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
    return [[id, {
      phase: isPaused() ? 'paused' : phase === 'results' ? 'trained' : phase,
      name: label(player),
      color: coat(player),
      note: waiting ? 'Waiting for the other controller. Your shift is paused.'
        : manualPause ? 'The shared screen paused the shift.' : phase === 'final' || phase === 'trained' || phase === 'results'
          ? 'See the shared screen for your results.' : 'Wait for the host to open the café.',
      station: crew[player].station,
      destination: crew[player].destination,
      stationNames: day >= 2 ? stationNames : Object.fromEntries(Object.entries(stationNames).filter(([id]) => id !== 'dining')),
      handoff: !!(hands[player] &&
        (hands[player].status === 'ready' || workFor(hands[player]).station !== crew[player].station) &&
        crew[player].station && crew.some((other, index) => index !== player && other.station === crew[player].station && !hands[index])),
      dishes: crew[player].station === 'dining' ? dishes : undefined,
      training, shift: intro ?? (phase === 'active' && day >= 5 ? {rule: shiftFor(day)[4].briefing} : undefined),
      day, cash: phase === 'shop' ? cash : undefined,
      closingStory: closingStory && {title: closingStory.title, speaker: closingStory.speaker, lines: closingStory.closing},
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
        partner: work.partner, seconds: request?.seconds,
        signals: work.kind === 'signal' ? signalNames : undefined,
        orbitPeriod: work.kind === 'orbit' ? orbitPeriod : undefined,
        weights: work.kind === 'balance' ? balanceWeights : undefined,
        trail: trail ? {start: trail.path[0], end: trail.path.at(-1), walls: trail.walls} : undefined,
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
      })),
      noFostersNote: day >= shifts.length ? 'Check back next shift for more fosters.' : undefined,
      cats: hands[player] || crew[player].station !== 'fosters' ? [] : cats.map(cat => ({
        id: cat.id, name: cat.name, coat: cat.coat, trust: cat.trust, adopt: cafe.canAdopt(cat),
        adoptionFee: adoptionReward(day, owned),
        hungry: cat.food < 48, bored: cat.joy < 48,
        feed: cafe.canCare(cat, 'feed', cafe.state.time), play: cafe.canCare(cat, 'play', cafe.state.time),
      })),
      oven: crew[player].station === 'kitchen' && oven && (!hands[player] || workFor(hands[player]).kind === 'bake') ? {
        id: oven.id, name: menu[oven.recipe].name, seconds: Math.max(0, Math.ceil(oven.bakeAt - cafe.state.time)),
        overdone: cafe.state.time > oven.bakeAt + 8,
      } : undefined,
      shop: phase === 'shop' ? shopItems(day, owned) : undefined,
    }]];
  })]);
}

relay?.describe(() => mode === 'practice'
  ? {_default: {phase: 'spectator', note: 'This shift uses the shared-screen controls.'}} : describe());
relay?.onCafeMessage?.((id, command) => {
  const player = seats.indexOf(id);
  if (player < 0 || !connected.has(id)) return;
  if (!mode && command?.action === 'endless' && cafe.state.phase === 'final' && localMode() === 'phones') {
    openEndless('phones');
  } else if (mode === 'phones' || (!mode && command?.action === 'coat')) handle(player, command);
});

function actionButton(title, fn, primary = false) {
  const node = element('button', title, 'cafe-button' + (primary ? ' primary' : ''));
  node.type = 'button';
  node.onclick = fn;
  return node;
}

const localMode = () => relay && seats.slice(0, 2).every(id => connected.has(id)) ? 'phones' : 'practice';

function startParty() {
  const size = Math.min(4, pairedPhones());
  if (size < 2) return;
  audio.unlock();
  if (!cafe.state.party) campaign = cafe;
  // Seat the connected phones first so a party of three never waits on an empty seat.
  const phones = seats.filter(id => id !== null && connected.has(id));
  seats.splice(0, seats.length, ...phones, ...Array(4 - phones.length).fill(null));
  cafe = createCafe({}, Math.random, false, {crewSize: size, party: true});
  mode = 'phones';
  waiting = manualPause = false;
  cafe.start();
  lastTime = performance.now();
  render();
}

function leaveParty() {
  cafe = campaign ?? createCafe();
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
  const key = JSON.stringify([phase, day, note, paired, phones, waiting, manualPause, training, gamepads.length]);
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
    const party = actionButton(phones >= 2 ? 'Party shift · ' + Math.min(4, phones) + ' players' : 'Party shift · needs 2–4 phones', startParty, !ready && phones >= 2);
    party.disabled = phones < 2;
    party.title = 'One 3-minute rush for 2 to 4 phones. It does not touch your campaign save.';
    row.append(party, actionButton(relay && !ready ? 'Learn on this screen' : 'Learn the café', () => start(localMode(), true)));
  } else if (isPaused()) {
    text.append(element('strong', waiting ? 'Waiting for a player' : 'Shift paused'),
      element('p', waiting ? 'Reconnect a phone to continue, or switch both controls to this screen.'
        : 'The clock and orders are on hold.'));
    if (waiting && cafe.state.party) row.append(actionButton('End party shift', leaveParty));
    else if (waiting) row.append(actionButton('Use shared-screen controls', () => {
      mode = 'practice';
      waiting = false;
      setPause(false);
    }));
    else {
      row.append(actionButton('Resume shift', () => setPause(false), true));
      if (mode === 'practice' && paired === 2) row.append(actionButton('Use phone controllers', () => {
        mode = 'phones';
        setPause(false);
      }));
    }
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

function paintJournal() {
  const state = cafe.state.training && campaign ? campaign.state : cafe.state;
  const {day, history, adopted, upgrades: owned, endlessRecords} = state;
  const page = $('journal-page');
  const pages = {menu: 'Recipe book', cats: 'Forever homes', journey: 'Campaign route', story: 'Oscar’s story'};
  page.replaceChildren(element('h3', pages[journalPage]));
  for (const button of journal.querySelectorAll('button[data-page]')) {
    button.setAttribute('aria-pressed', String(button.dataset.page === journalPage));
  }
  if (journalPage === 'story') return paintStory(state, page);
  if (journalPage === 'journey') {
    const progress = new Map(history.map(shift => [shift.day, shift.stars]));
    const completed = history.filter(shift => shift.day < shifts.length);
    page.append(element('p', completed.length + ' of ' + shifts.length + ' shifts recorded · ' +
      completed.reduce((total, item) => total + item.stars, 0) + ' stars earned'));
    const minutes = Math.round(baseCampaignSeconds / 60);
    page.append(element('p', Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm of timed service across ' +
      (chapterFor(shifts.length).index) + ' chapters. Open café shifts follow the finale.'));
    let chapter;
    let list;
    for (const [index, shift] of shifts.entries()) {
      const next = chapterFor(index);
      if (chapter !== next.index) {
        chapter = next.index;
        const group = element('section', '', 'journal-chapter');
        group.append(element('h3', next.name), element('p', next.tagline));
        list = element('ol', '', 'journal-days');
        group.append(list);
        page.append(group);
      }
      const row = element('li', '', index === day ? 'current' : '');
      const stars = progress.get(index);
      row.append(element('span', (index + 1) + ' · ' + shift[0]),
        element('small', stars === undefined ? (index === day ? 'Current shift' : '') : '★'.repeat(stars) + '☆'.repeat(3 - stars)));
      list.append(row);
    }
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
      const debut = id >= 10 ? shifts.findIndex(shift => shift[4].featured === id) : -1;
      const availability = active.has(id) ? 'On the menu' : debut >= 0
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

function paintPartyResults(report, stats) {
  const goals = partyGoals(cafe.state.crewSize, stats);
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
  const crew = element('p', 'Crew · ' + activeSeats().map((_, player) => label(player)).join(' · '));
  const actions = element('div', '', 'notice-actions');
  const again = actionButton('Play again', startParty, true);
  again.disabled = pairedPhones() < 2;
  actions.append(again, actionButton('Back to the campaign', leaveParty));
  if (relay?.backToLobby) actions.append(actionButton('Next game', () => relay.backToLobby()));
  body.append(summary, objectives, crew, actions);
  report.replaceChildren(element('span', 'Party shift · ' + cafe.state.crewSize + ' baristas', 'report-label'), title, body);
  again.focus({preventScroll: true});
}

let reportKey;
function paintReport() {
  const {phase, day, stats, adopted, served, history, cash, training, upgrades: owned} = cafe.state;
  const report = $('report');
  report.hidden = !['shop', 'final', 'trained', 'results'].includes(phase) || isPaused();
  if (report.hidden) return;
  const phonesReady = mode === 'practice' && localMode() === 'phones';
  const key = JSON.stringify([phase, day, cash, training, stats, adopted, history, owned, phonesReady, pairedPhones()]);
  if (key === reportKey) return;
  reportKey = key;
  if (phase === 'results') {
    paintPartyResults(report, stats);
    return;
  }
  const title = element('h2', phase === 'trained' ? 'You’re ready to open!' : phase === 'shop' ? 'Shift complete'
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
    for (const objective of medals(day, stats)) {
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
    const installed = shopItems(day, owned).filter(item => item.level)
      .map(item => item.name + ' ' + item.level + '/' + item.max).join(' · ');
    body.append(summary, objectives,
      element('p', 'Next shift · ' + next.headline + (next.brief ? ' · ' + next.brief : '')),
      element('p', 'Menu · ' + next.nextMenu.map(item => item.icon + ' ' + item.name).join(' · '), 'report-menu'));
    if (installed) body.append(element('p', 'Installed · ' + installed, 'report-menu'));
    body.append(element('p', (stats.bonus ? '$' + stats.bonus + ' shift bonus. ' : '') +
      'Buy upgrades or open the next shift from either controller.'));
    if (phonesReady) body.append(actionButton('Use phone controllers', () => {
      mode = 'phones';
      render();
    }, true));
  } else {
    const stars = history.filter(item => item.day < shifts.length).reduce((total, item) => total + item.stars, 0);
    summary.append(tile(String(served), 'Orders served'), tile(adopted.length + ' / ' + goal, 'Forever homes'),
      tile('$' + cash, 'Café funds'));
    if (history.length) summary.append(tile(stars + ' / ' + shifts.length * 3, 'Campaign stars'));
    body.append(storyCard(storyChapters.at(-1), 'closing', chapterFor(day).name + ' · After closing'),
      storyCard(epilogue, 'closing', 'Epilogue'), summary);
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
const actors = [0, 1, 2, 3].map(player => {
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
function paintFloor(state) {
  for (const [id, marker] of floorStations) {
    marker.hidden = id === 'dining' && state.day < 2;
    marker.classList.toggle('crew-station', state.phase === 'active' && state.hands.some((_, player) => {
      const request = teamRequest(player);
      return request && request.work.partner === id && state.crew[player].station === request.work.station;
    }));
    marker.classList.toggle('occupied', state.crew.some(worker => worker.station === id) && state.phase === 'active');
  }
  actors.forEach(({pawn}, player) => { pawn.hidden = player >= state.crew.length; });
  state.crew.forEach((worker, player) => {
    const {pawn, carried} = actors[player];
    pawn.style.left = (worker.x + [-2.5, 2.5, -5, 5][player]) + '%';
    pawn.style.top = worker.y + [0, 4, 6, -2][player] + '%';
    pawn.style.setProperty('--face', worker.facing ?? 1);
    pawn.classList.toggle('walking', state.phase === 'active' && !isPaused() && !!worker.moving);
    const selected = coat(player);
    pawn.style.setProperty('--cat-fur', colors[selected.choice || selected.automatic][1]);
    pawn.setAttribute('aria-label', label(player) + ' · ' + (worker.station ? stations[worker.station].name
      : worker.destination ? 'Walking to ' + stations[worker.destination].name : 'On the floor'));
    const held = state.hands[player];
    const carriedIcon = held ? (held.status === 'ready' ? menu[held.recipe].icon : '🧾') : '';
    if (carried.dataset.icon !== carriedIcon) {
      carried.dataset.icon = carriedIcon;
      carried.replaceChildren(...(carriedIcon ? [recipeArt(carriedIcon)] : []));
    }
  });
  const key = JSON.stringify([state.orders.map(order => [order.id, order.recipe]), state.cats.map(cat => [cat.id, cafe.canAdopt(cat)])]);
  if (key === floorRoster) return;
  floorRoster = key;
  const animal = (className, coat, caption, icon) => {
    const token = element('div', '', className + ' ' + coat);
    const sprite = document.createElement('img');
    sprite.src = catArt(coat);
    sprite.alt = '';
    const label = element('span', caption);
    if (icon) label.append(recipeArt(icon));
    token.append(sprite, label);
    return token;
  };
  $('floor-guests').replaceChildren(...state.orders.map(order => animal('floor-guest', ['ginger','plum','cream'][order.id % 3],
    '', menu[order.recipe].icon)));
  $('floor-fosters').replaceChildren(...state.cats.map(cat => animal('floor-foster', cat.coat,
    cat.name + (cafe.canAdopt(cat) ? ' ♥' : ''))));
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
function render() {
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
  }
  const remaining = phase === 'shop' || phase === 'final' ? 0 : Math.max(0, Math.ceil(duration - time));
  setText($('shift'), cafe.state.party ? 'Party · ' + cafe.state.crewSize + ' baristas'
    : day >= shifts.length ? 'Open café ' + (day - shifts.length + 1) : (day + 1) + ' / ' + shifts.length);
  $('clock').textContent = training ? 'Untimed' : Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
  $('clock').closest('div').classList.toggle('urgent', phase === 'active' && !training && remaining <= 15);
  setText($('floor-dishes'), dishes ? '🍽 ' + dishes : '');
  $('pause').hidden = phase !== 'active';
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
  setText($('clock-label'), training ? 'Training' : phase === 'shop' || phase === 'final' ? 'Closed' : name);
  $('cash').textContent = '$' + cash;
  $('homes').textContent = adopted.length + ' / ' + goal;
  const earningsGoal = cafe.state.party ? partyGoals(cafe.state.crewSize, stats ?? {earned: 0, served: 0, cleaned: 0})[0].label.replace('Earn ', '') : '$' + target;
  setText($('sales'), training ? 'Training orders' : 'Earnings · $' + (stats?.earned ?? 0) + ' / ' + earningsGoal);
  const emptyGoals = {earned: 0, served: 0, adoptions: 0, flawless: 0, specials: 0, handoffs: 0, cleaned: 0};
  const goals = !training && ['lobby', 'active'].includes(phase)
    ? cafe.state.party ? partyGoals(cafe.state.crewSize, stats ?? emptyGoals) : medals(day, stats ?? emptyGoals) : [];
  const nextGoals = JSON.stringify(goals);
  if (goalsKey !== nextGoals) {
    goalsKey = nextGoals;
    $('shift-goals').hidden = !goals.length;
    const title = element('strong', 'Shift goals');
    $('shift-goals').replaceChildren(title, ...goals.map(item => element(
      'span', (item.done ? '★ ' : '☆ ') + item.label, item.done ? 'earned' : '')));
  }
  paintNotice();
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
    const row = element('article', '', 'ticket');
    const body = element('div');
    const meter = document.createElement('meter');
    meter.max = training ? 1 : order.patience;
    meter.value = training ? 1 : Math.max(0, Math.ceil(order.expires - time));
    meter.classList.toggle('urgent', !training && order.expires - time <= 8);
    meter.setAttribute('aria-label', recipe.name + ' patience');
    body.append(element('strong', recipe.name), meter);
    const ovenSeconds = Math.ceil(order.bakeAt - time);
    const step = order.status === 'oven' ? ovenSeconds > 0 ? 'Oven · ' + ovenSeconds + 's' : 'Oven · Collect'
      : order.status === 'new' ? 'Unclaimed' : order.status === 'ready' ? label(order.player) + ' · Serve'
        : label(order.player) + ' · ' + workFor(order).label;
    body.append(element('small', step, 'ticket-detail'));
    row.append(recipeArt(recipe.icon), body,
      element('small', training ? 'Practice' : Math.max(0, Math.ceil(order.expires - time)) + 's'));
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
    return [label(player), location, job, reference];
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

function step() {
  const now = performance.now();
  const elapsed = Math.min(.25, (now - lastTime) / 1000);
  lastTime = now;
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
  const before = cafe.state.phase;
  const axes = mode === 'practice' ? assignGamepads().map(readGamepad)
    : activeSeats().map(id => pads.find(pad => pad.index === id)?.axes);
  if (!isPaused()) cafe.tick(elapsed, axes);
  const {phase, orders, time} = cafe.state;
  const oven = phase === 'active' && orders.find(order => order.status === 'oven' && order.bakeAt <= time);
  if (oven && oven !== readyOven && !isPaused()) audio.play('oven');
  readyOven = oven;
  audio.setQuiet(phase !== 'active' || isPaused() || journal.open || instructions.open);
  if (before !== cafe.state.phase || (cafe.state.phase === 'active' && now - lastSave >= 5000)) save();
  render();
}

render();
setInterval(step, 50);

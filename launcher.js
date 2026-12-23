'use strict';

// Builds the game cards from the registry (games.js) and lets phones or gamepads
// move through them. The lobby plaza (lobby-world.js) and the phone room
// (joinstick-host.js) read the cards this script renders.
(() => {
  const launcher = document.querySelector('main');
  const nav = document.querySelector('#game-list');
  const version = window.couchGamesVersion;
  const withVersion = path => version ? `${path}?v=${version}` : path;
  const pathOf = file => './' + file.split('/').map(encodeURIComponent).join('/');

  // Room type: 'party' (the plaza, regular games) or 'big' (Big Room lobby, games flagged "big").
  // ?room= deep-links past the chooser; the choice lasts for this tab's session.
  const params = new URLSearchParams(location.search);
  const store = {
    get: () => { try { return sessionStorage.getItem('couchRoomType'); } catch { return null; } },
    set: value => { try { value ? sessionStorage.setItem('couchRoomType', value) : sessionStorage.removeItem('couchRoomType'); } catch {} },
  };
  if (['party', 'big'].includes(params.get('room'))) {
    store.set(params.get('room'));
    params.delete('room');
    history.replaceState(history.state, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
  }
  // Hidden games have no card or pad. They open only from their own link: ?play=<key> starts a party room
  // with just that game and launches it as soon as the phone room is up.
  const privateGame = (window.couchGames ?? []).find(entry => entry.hidden && entry.key === params.get('play'))?.key;
  const mode = privateGame ? 'party' : ['party', 'big'].includes(store.get()) ? store.get() : null;
  window.couchMode = mode;
  window.couchSwitchRoomType = () => { store.set(null); location.assign(location.pathname); };
  const chooser = document.querySelector('#mode-chooser');
  const switcher = document.querySelector('#switch-room');
  document.body.classList.add(mode ? 'room-' + mode : 'choosing-room');
  chooser.hidden = Boolean(mode);
  launcher.hidden = !mode;
  if (switcher) {
    switcher.hidden = !mode;
    switcher.addEventListener('click', window.couchSwitchRoomType);
  }

  const registry = window.couchGames ?? [];
  for (const game of mode ? registry.filter(entry => privateGame ? entry.key === privateGame : !entry.hidden && Boolean(entry.big) === (mode === 'big')) : []) {
    const card = document.createElement('a');
    card.className = 'game';
    card.dataset.game = game.key;
    card.href = withVersion(pathOf(game.folder) + '/');
    card.style.setProperty('--accent', game.accent);
    card.setAttribute('aria-labelledby', game.key + '-title');
    card.setAttribute('aria-describedby', game.key + '-genre');

    const art = document.createElement('img');
    art.className = 'art';
    art.src = withVersion(pathOf(game.cover));
    art.alt = game.coverAlt ?? '';
    [art.width, art.height] = game.coverSize ?? [960, 450];
    art.decoding = 'async';
    if (nav.children.length >= 4) art.loading = 'lazy';

    const details = document.createElement('div');
    details.className = 'details';
    const text = document.createElement('div');
    const title = document.createElement('span');
    title.className = 'title';
    title.id = game.key + '-title';
    title.textContent = game.title;
    const genre = document.createElement('span');
    genre.className = 'genre';
    genre.id = game.key + '-genre';
    genre.textContent = game.genre;
    const meta = document.createElement('span');
    meta.className = 'meta';
    const players = document.createElement('b');
    players.textContent = game.players;
    meta.append(players, game.details ? ' · ' + game.details : '');
    text.append(title, genre, meta);
    const play = document.createElement('span');
    play.className = 'play';
    play.setAttribute('aria-hidden', 'true');
    play.textContent = 'Play →';
    details.append(text, play);
    card.append(art, details);
    nav.append(card);
  }

  if (mode) {
    const other = document.createElement('a');
    other.className = 'mode-card';
    other.href = './';
    other.innerHTML = '<span class="title">Switch room type</span><span class="genre"></span>';
    other.lastChild.textContent = mode === 'big' ? 'Back to Party Games or Big Room' : 'Try the Big Room for 16–64 phones';
    other.addEventListener('click', event => { event.preventDefault(); window.couchSwitchRoomType(); });
    nav.append(other);
  }

  // Counts for the chooser cards.
  for (const type of ['party', 'big']) {
    const count = registry.filter(entry => !entry.hidden && Boolean(entry.big) === (type === 'big')).length;
    const target = chooser.querySelector(`[data-count="${type}"]`);
    if (target) target.textContent = `${count} ${count === 1 ? 'game' : 'games'}`;
  }

  // The joinstick host reads the cards above, so it loads only once a room type is chosen.
  if (mode) addEventListener('DOMContentLoaded', () => {
    const script = document.createElement('script');
    script.src = './joinstick-host.js' + (version ? `?v=${version}` : '');
    document.body.append(script);
  });

  if (privateGame) {
    const timer = setInterval(() => { if (window.couchPartyLauncher?.lobbyLaunch?.(privateGame)) clearInterval(timer); }, 500);
    setTimeout(() => clearInterval(timer), 90000);
  }

  const games = Array.from(nav.querySelectorAll('.game, .mode-card'));
  const choices = Array.from(chooser.querySelectorAll('.mode-choice'));
  let selected = 0;
  let previousInputs = new Map();
  let frame;
  let restoring = false;

  function select(index) {
    selected = index;
    games[selected].focus();
    if (games[selected].dataset.game) window.couchPartyLauncher?.selectMenu(games[selected].dataset.game);
  }

  games.forEach((game, index) => {
    game.addEventListener('focus', () => {
      selected = index;
      if (game.dataset.game) window.couchPartyLauncher?.selectMenu(game.dataset.game);
    });
  });

  const directions = {ArrowLeft: 'left', ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down'};
  document.addEventListener('keydown', (event) => {
    if (!mode) return chooserKey(event);
    if (!event.target.closest?.('nav')) return;
    if (!Object.hasOwn(directions, event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
    const next = couchGrid.next(games, selected, directions[event.key]);
    if (next === selected) return;
    event.preventDefault();
    select(next);
  });

  // Chooser: arrows and Enter, plus a physical gamepad (d-pad or stick, A to pick).
  let picked = 0;
  function pickChoice(index) { picked = index; choices[index].focus(); }
  function chooserKey(event) {
    if (!Object.hasOwn(directions, event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const at = choices.indexOf(document.activeElement);
    pickChoice(couchGrid.next(choices, at < 0 ? picked : at, directions[event.key]));
  }
  let padHeld = {};
  function pollChooser() {
    for (const pad of navigator.getGamepads?.() ?? []) {
      if (!pad) continue;
      const dpad = Number(pad.buttons[15]?.pressed) - Number(pad.buttons[14]?.pressed);
      const down = Number(pad.buttons[13]?.pressed) - Number(pad.buttons[12]?.pressed);
      const choice = couchGrid.direction(dpad || pad.axes[0] || 0, down || pad.axes[1] || 0);
      const confirm = Boolean(pad.buttons[0]?.pressed);
      const before = padHeld[pad.index] ?? {};
      padHeld[pad.index] = {choice, confirm};
      if (choice && choice !== before.choice) pickChoice(couchGrid.next(choices, picked, choice));
      if (confirm && !before.confirm && before.confirm !== undefined) choices[picked].click();
    }
    frame = requestAnimationFrame(pollChooser);
  }

  function pollControllers() {
    // While the lobby plaza is up, phones steer runners there instead of this menu.
    const pads = window.couchLobbyWorld?.active ? [] : window.couchPartyLauncher?.menuPads() ?? [];

    const currentInputs = new Map();
    for (const pad of pads) {
      const {index, x, y, confirm} = pad;
      const choice = couchGrid.direction(x, y);
      const previous = previousInputs.get(index);
      currentInputs.set(index, {choice, confirm});

      if (launcher.hidden) continue;
      if (choice && choice !== previous?.choice) {
        const next = couchGrid.next(games, selected, choice);
        if (next !== selected) select(next);
      }
      if (confirm && (previous ? !previous.confirm : !restoring)) {
        games[selected].click();
        break;
      }
    }

    previousInputs = currentInputs;
    frame = requestAnimationFrame(pollControllers);
  }

  window.addEventListener('pageshow', (event) => {
    if (!mode) {
      pickChoice(picked);
      padHeld = {};
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(pollChooser);
      return;
    }
    if (document.activeElement === document.body && games.length) {
      // The plaza is the main menu: start there, not scrolled down to the card list.
      if (window.couchLobbyWorld?.active) window.couchLobbyWorld.focus();
      else select(selected);
    }
    previousInputs.clear();
    restoring = event.persisted || performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
    frame = requestAnimationFrame(pollControllers);
  });
  window.addEventListener('pagehide', () => cancelAnimationFrame(frame));
})();

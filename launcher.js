'use strict';

// Builds the game cards from the registry (games.js) and lets phones or gamepads
// move through them. The lobby shelf (lobby.js) and the phone room
// (joinstick-host.js) read the cards this script renders.
(() => {
  const launcher = document.querySelector('main');
  const nav = document.querySelector('#game-list');
  const version = window.couchGamesVersion;
  const withVersion = path => version ? `${path}?v=${version}` : path;
  // Browsers keep this page for 30 days. If a newer build is live, fetch it and start again, once, and
  // only straight after opening, so nobody is thrown out of a room.
  if (version) (async () => {
    const opened = Date.now();
    try {
      const {revision} = await (await fetch('./version.json?t=' + opened, {cache: 'no-store'})).json();
      if (!revision || revision === version || Date.now() - opened > 5000 || sessionStorage.getItem('couch-refreshed') === revision) return;
      sessionStorage.setItem('couch-refreshed', revision);
      await fetch(location.href, {cache: 'reload'});
      location.reload();
    } catch {}
  })();
  const pathOf = file => './' + file.split('/').map(encodeURIComponent).join('/');

  const params = new URLSearchParams(location.search);
  // Hidden games have no card or tile. They open only from their own link: ?play=<key> starts a room
  // with just that game and launches it as soon as the phone room is up.
  const privateGame = (window.couchGames ?? []).find(entry => entry.hidden && entry.key === params.get('play'))?.key;

  const registry = window.couchGames ?? [];
  for (const game of registry.filter(entry => privateGame ? entry.key === privateGame : !entry.hidden)) {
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

  // The joinstick host reads the cards above, so it loads after them.
  addEventListener('DOMContentLoaded', () => {
    const script = document.createElement('script');
    script.src = './joinstick-host.js' + (version ? `?v=${version}` : '');
    document.body.append(script);
  });

  if (privateGame) {
    const timer = setInterval(() => { if (window.couchPartyLauncher?.lobbyLaunch?.(privateGame)) clearInterval(timer); }, 500);
    setTimeout(() => clearInterval(timer), 90000);
  }

  const games = Array.from(nav.querySelectorAll('.game'));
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
    if (!event.target.closest?.('nav')) return;
    if (!Object.hasOwn(directions, event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
    const next = couchGrid.next(games, selected, directions[event.key]);
    if (next === selected) return;
    event.preventDefault();
    select(next);
  });

  function pollControllers() {
    // While the lobby shelf is up, it reads the controllers instead of this list.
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
    if (document.activeElement === document.body && games.length) {
      // The shelf is the main menu: start there.
      if (window.couchLobbyWorld?.active) window.couchLobbyWorld.focus();
      else select(selected);
    }
    previousInputs.clear();
    restoring = event.persisted || performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
    frame = requestAnimationFrame(pollControllers);
  });
  window.addEventListener('pagehide', () => cancelAnimationFrame(frame));
})();

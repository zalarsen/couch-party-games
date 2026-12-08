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

  for (const game of window.couchGames ?? []) {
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

  const games = Array.from(nav.querySelectorAll('.game'));
  let selected = 0;
  let previousInputs = new Map();
  let frame;
  let restoring = false;

  function select(index) {
    selected = index;
    games[selected].focus();
    window.couchPartyLauncher?.selectMenu(games[selected].dataset.game);
  }

  games.forEach((game, index) => {
    game.addEventListener('focus', () => {
      selected = index;
      window.couchPartyLauncher?.selectMenu(game.dataset.game);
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

/* Upright phone lobby screen for the Big Room: identity strip, tap-to-vote game cards,
   countdown, and a host-locked "Tonight" banner with a big READY button.
   Host -> phone: {couchLobby: {games?, votes, mine, count, countdown, leader, locked, ready, readyCount, readyTotal}}.
   Phone -> host: {couchLobbyVote: key} (same key again clears it) and {couchLobbyReady: bool}. */
export function installLobbyPhone({send, buzz, getProfile, getSlot, leave, customize}) {
  const box = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const color = value => (typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : '#ffd166');
  const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
  const root = box('section', 'lobby-ui');
  root.id = 'lobby-ui';
  root.setAttribute('aria-label', 'Game lobby');

  const me = box('button', 'lu-me');
  me.type = 'button';
  me.setAttribute('aria-label', 'Change your name, color and badge');
  me.addEventListener('click', () => customize());
  const avatar = box('span', 'lu-av');
  const name = box('b', 'lu-name');
  me.append(avatar, name);
  const dot = box('i', 'lu-dot');
  const conn = box('span', 'lu-conn');
  conn.setAttribute('role', 'status');
  const connText = box('span', '', 'Connecting');
  conn.append(dot, connText);
  const countNode = box('b', '', '0');
  const count = box('span', 'lu-count');
  count.append(countNode, box('span', '', ' here'));
  const strip = box('div', 'lu-strip');
  strip.append(me, conn, count);

  const banner = box('div', 'lu-banner');
  const bannerKicker = box('small', '', 'Tonight');
  const bannerTitle = box('b');
  banner.append(bannerKicker, bannerTitle);
  const clock = box('div', 'lu-clock');
  clock.setAttribute('aria-hidden', 'true');
  const clockNum = box('b');
  const clockGame = box('span');
  clock.append(clockNum, clockGame);
  const announce = box('p', 'sr-only');
  announce.setAttribute('role', 'status');
  const cards = box('div', 'lu-cards');
  cards.setAttribute('role', 'group');
  cards.setAttribute('aria-label', 'Tap a game to vote for it');
  const cta = box('p', 'lu-cta');
  const wait = box('p', 'lu-wait');
  wait.append(box('i'), box('i'), box('i'));
  wait.append(box('span', '', 'Waiting for the host'));
  const ready = box('button', 'lu-ready');
  ready.type = 'button';
  const exit = box('button', 'lu-leave', 'Leave');
  exit.type = 'button';
  exit.addEventListener('click', () => leave());
  root.append(strip, banner, clock, announce, wait, cta, cards, ready, exit);
  document.querySelector('main').append(root);

  let games = [], state = null, connected = false, pending = null, lastAnnounce = '';
  const cardNodes = new Map();

  function buildCards() {
    cards.replaceChildren();
    cardNodes.clear();
    for (const game of games) {
      const card = box('button', 'lu-card');
      card.type = 'button';
      card.style.setProperty('--accent', game.accent);
      const icon = box('span', 'lu-ico', game.icon);
      icon.setAttribute('aria-hidden', 'true');
      const body = box('span', 'lu-txt');
      body.append(box('b', '', game.title), box('span', 'lu-pitch', game.pitch), box('em', '', game.players));
      const votes = box('span', 'lu-votes');
      votes.setAttribute('aria-hidden', 'true');
      const mark = box('span', 'lu-check', '✓');
      mark.setAttribute('aria-hidden', 'true');
      const bar = box('span', 'lu-bar');
      bar.setAttribute('aria-hidden', 'true');
      bar.append(box('i'));
      card.append(icon, body, votes, mark, bar);
      card.addEventListener('click', () => vote(game.key));
      cards.append(card);
      cardNodes.set(game.key, {card, votes, fill: bar.firstChild, game});
    }
  }

  function vote(key) {
    if (!connected || !state || state.locked) return;
    const mine = state.mine === key ? null : key;
    buzz(mine ? [18] : [8]);
    pending = performance.now();
    state = {...state, mine};
    send({couchLobbyVote: key});
    render();
  }

  ready.addEventListener('click', () => {
    if (!connected || !state?.locked) return;
    const next = !state.ready;
    buzz(next ? [20, 40, 20] : [8]);
    state = {...state, ready: next};
    send({couchLobbyReady: next});
    render();
  });

  function renderMe() {
    const profile = getProfile();
    const palette = window.couchProfiles?.colors?.[profile?.color] ?? window.couchProfiles?.colors?.[window.couchProfiles.defaults.color];
    name.textContent = profile?.name || 'Phone ' + (getSlot() ?? '');
    me.style.setProperty('--me', palette[1]);
    avatar.replaceChildren(window.couchProfiles.avatar(profile?.avatar ?? window.couchProfiles.defaults.avatar, profile?.color ?? window.couchProfiles.defaults.color));
  }

  function render() {
    renderMe();
    const live = connected && state;
    root.classList.toggle('lu-off', !connected);
    root.dataset.state = !connected ? 'off' : !state || !games.length ? 'wait' : state.locked ? 'locked' : 'vote';
    connText.textContent = connected ? 'Connected' : conn.dataset.s === 'closed' ? 'Disconnected' : 'Reconnecting';
    countNode.textContent = state ? state.count : 0;
    if (!live || !games.length) { clock.hidden = banner.hidden = ready.hidden = true; return; }
    const lockedGame = state.locked ? cardNodes.get(state.locked)?.game : null;
    banner.hidden = !lockedGame;
    ready.hidden = !lockedGame;
    if (lockedGame) {
      banner.style.setProperty('--accent', lockedGame.accent);
      bannerTitle.textContent = lockedGame.title;
      ready.style.setProperty('--accent', lockedGame.accent);
      ready.textContent = state.ready ? 'READY ✓' : 'READY?';
      ready.setAttribute('aria-pressed', String(Boolean(state.ready)));
      ready.dataset.on = state.ready ? '1' : '';
      ready.append(box('small', '', `${state.readyCount ?? 0} of ${state.readyTotal ?? 0} ready`));
    }
    const leader = state.countdown != null ? cardNodes.get(state.leader)?.game : null;
    clock.hidden = !leader;
    if (leader) {
      clock.style.setProperty('--accent', leader.accent);
      clockNum.textContent = state.countdown;
      clockGame.textContent = leader.title;
    }
    const say = leader ? `${leader.title} starts soon` : '';
    if (say !== lastAnnounce) { lastAnnounce = say; announce.textContent = say; }
    cta.textContent = state.mine ? 'Voted! Tap another game to change' : 'Tap a game to vote';
    const total = Math.max(1, state.count || 0);
    for (const [key, node] of cardNodes) {
      const mine = state.mine === key, n = state.votes?.[games.indexOf(node.game)] ?? 0;
      node.card.hidden = Boolean(lockedGame);
      node.card.setAttribute('aria-pressed', String(mine));
      node.card.setAttribute('aria-label', `${node.game.title}. ${n} votes.${mine ? ' Your vote.' : ''}`);
      node.card.classList.toggle('mine', mine);
      node.card.classList.toggle('lead', leader?.key === key);
      node.votes.textContent = n || '';
      node.fill.style.width = Math.min(100, Math.round(n / total * 100)) + '%';
    }
  }

  document.getElementById('profile-dialog')?.addEventListener('close', () => setTimeout(renderMe, 0));

  return {
    status(value) {
      connected = value === 'connected';
      conn.dataset.s = value;
      dot.dataset.s = connected ? 'ok' : value === 'closed' ? 'bad' : 'wait';
      if (state) render(); else renderMe();
    },
    update(payload) {
      if (!payload || typeof payload !== 'object') return;
      document.body.dataset.lobbyUi = '1';
      if (Array.isArray(payload.games)) {
        games = payload.games.slice(0, 8).map(entry => ({key: text(entry?.key, 24), title: text(entry?.title, 40), accent: color(entry?.accent),
          pitch: text(entry?.pitch, 60), players: text(entry?.players, 30), icon: text(entry?.icon, 8) || '\u{1F3AE}'})).filter(game => game.key);
        buildCards();
      }
      const keep = state?.mine;
      // A tap is applied here at once; ignore a host update that was already in flight for 600 ms.
      const mine = pending && performance.now() - pending < 600 ? keep : (typeof payload.mine === 'string' ? payload.mine : null);
      state = {votes: Array.isArray(payload.votes) ? payload.votes.map(Number) : [], mine, count: Number(payload.count) || 0,
        countdown: Number.isFinite(payload.countdown) ? payload.countdown : null, leader: text(payload.leader, 24),
        locked: text(payload.locked, 24), ready: payload.ready === true, readyCount: Number(payload.readyCount) || 0, readyTotal: Number(payload.readyTotal) || 0};
      render();
    },
  };
}

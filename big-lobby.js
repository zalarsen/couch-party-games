'use strict';

// The Big Room lobby (room type "big"): replaces the plaza for 16-64 phones. Every joined phone
// drops into a crowd as a blob; sticks pick a game (left/right), button 0 votes, and the game
// starts when more than half of the room voted for it. ?bots=N fakes N players for testing.
(() => {
  if (window.couchMode !== 'big') return;
  const section = document.querySelector('#big-lobby');
  if (!section) return;
  const canvas = section.querySelector('#bl-crowd');
  const ctx = canvas.getContext('2d');
  const $ = id => section.querySelector('#' + id);
  const stage = canvas.parentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const params = new URLSearchParams(location.search);
  const botCount = Math.min(64, Math.max(0, parseInt(params.get('bots'), 10) || 0));
  const COLORS = ['#ff5d73', '#ffd166', '#3ddc97', '#7abaff', '#be99ff', '#ff9f43', '#65e7cb', '#ff90bd'];
  const NAMES = ['Ava', 'Milo', 'Zed', 'Luna', 'Kit', 'Otis', 'Pip', 'Nova', 'Jax', 'Remy', 'Skye', 'Bo', 'Ivy', 'Finn', 'Dot', 'Max',
    'Wren', 'Gus', 'Cleo', 'Rex', 'Juno', 'Ozzy', 'Mabel', 'Tux', 'Hana', 'Leo', 'Sage', 'Rudy', 'Faye', 'Moe', 'Tess', 'Kai'];
  const ALL_IN = 3, MAJORITY = 10, MAX_CPU = 16;
  const launcher = () => window.couchPartyLauncher;
  const ICONS = {shove: '\u{1F4A5}', turf: '\u{1F3A8}', chain: '\u26D3\uFE0F'};
  const LOCK_KEY = 'couchBigLock';

  // Options: the big games (cards already filtered by launcher.js), then "Back to room type".
  const options = [...document.querySelectorAll('nav .game')].map(link => {
    const game = (window.couchGames ?? []).find(entry => entry.key === link.dataset.game) ?? {};
    return {key: link.dataset.game, link, title: game.title ?? link.dataset.game, pitch: game.genre ?? '',
      range: game.players ?? '', color: game.accent ?? '#fff', cover: link.querySelector('img')?.currentSrc || link.querySelector('img')?.src};
  });
  options.push({key: 'back', back: true, title: 'Back to room type', pitch: 'Party Games or Big Room', range: '', color: '#c2c4d3'});
  const cardsBox = $('bl-cards');
  cardsBox.style.setProperty('--games', options.length - 1);
  for (const [index, option] of options.entries()) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'bl-card' + (option.back ? ' back' : '');
    card.style.setProperty('--accent', option.color);
    if (option.cover) card.style.setProperty('--cover', `url("${option.cover}")`);
    card.innerHTML = '<span class="bl-lock" aria-hidden="true">\u{1F512}</span><span class="bl-title"></span><span class="bl-pitch"></span><span class="bl-range"></span>' +
      '<span class="bl-votes" aria-hidden="true"></span><span class="bl-clock" aria-hidden="true"></span><span class="bl-bar"><i></i></span>';
    card.querySelector('.bl-title').textContent = option.title;
    card.querySelector('.bl-pitch').textContent = option.pitch;
    card.querySelector('.bl-range').textContent = option.range;
    card.addEventListener('click', event => {
      if (lock >= 0 && !option.back) {
        // Host picks: a card selects the game; only Start (or Enter on the locked card) launches it.
        if (index !== lock) setLock(index);
        else if (event.detail === 0) go(option);
        return;
      }
      go(option);
    });
    card.addEventListener('focus', () => { hostSel = index; });
    cardsBox.append(card);
    Object.assign(option, {card, votes: card.querySelector('.bl-votes'), clock: card.querySelector('.bl-clock'),
      fill: card.querySelector('.bl-bar i'), shown: {}});
  }

  const crowd = new Map(), confetti = [];
  let W = 1, H = 1, ratio = 1, R = 30, active = false, raf = 0, last = 0, clock = 0, cpu = 0;
  let hostSel = 0, hostMoved = false, countdown = null, launched = false, audio, lastTone = 0, columns = [];
  let counts = options.map(() => 0), total = 0;
  // Host-picked game: index into options, or -1 while players vote. ?game=key (lock=0 to only preselect).
  let lock = -1, autoStart = true, readyN = 0, phoneN = 0;
  const gamesMeta = options.filter(o => !o.back).map(o => ({key: o.key, title: o.title, accent: o.color, pitch: o.pitch,
    players: o.range, icon: ICONS[o.key] ?? '\u{1F3AE}'}));
  function setLock(index) {
    lock = index;
    for (const b of crowd.values()) { b.vote = null; b.ready = false; }
    try { sessionStorage.setItem(LOCK_KEY, index >= 0 ? options[index].key : ''); } catch {}
    if (index >= 0) hostSel = index;
  }

  function colorFor(slot, profile) {
    const palette = window.couchProfiles?.colors?.[profile?.color];
    return palette ? palette[1] : COLORS[(Number(String(slot).replace(/\D/g, '')) || 0) % COLORS.length];
  }

  function tone(freq, duration = .1, type = 'triangle', volume = .04, end = freq) {
    const now = performance.now();
    if (now - lastTone < 60) return;
    lastTone = now;
    try {
      if (!audio) return;
      if (audio.state !== 'running') audio.resume();
      if (audio.state !== 'running') return;
      const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (end !== freq) osc.frequency.exponentialRampToValueAtTime(end, t + duration);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(.001, t + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + duration + .02);
    } catch {}
  }

  // Browsers only allow sound after a click or key press on the host screen.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { audio ??= new AudioContext(); }, {once: true, capture: true});

  function burst(x, y, color, count = 10) {
    if (reduced.matches) return;
    for (let i = 0; i < count && confetti.length < 260; i++) {
      const a = Math.random() * Math.PI * 2, s = 120 + Math.random() * 260;
      confetti.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 160, t: .8 + Math.random() * .6,
        color: Math.random() < .5 ? color : COLORS[(Math.random() * COLORS.length) | 0], spin: Math.random() * 6});
    }
  }

  function addBlob(id, name, color, extra = {}) {
    const blob = {id, name, color, x: R + Math.random() * Math.max(1, W - 2 * R), y: H * (.3 + Math.random() * .6),
      z: reduced.matches ? 0 : H * 1.1 + 80 + Math.random() * 120, vz: 0, vx: 0, vy: 0, tx: 0, ty: 0, wait: 0,
      sel: null, vote: null, dir: null, dash: false, hint: '', phase: Math.random() * 6, squash: 0, age: 0, look: 1, ...extra};
    crowd.set(id, blob);
    return blob;
  }

  function layout() {
    const box = stage.getBoundingClientRect();
    columns = options.map(option => {
      const rect = option.card.getBoundingClientRect();
      return {x: rect.left + rect.width / 2 - box.left, w: rect.width};
    });
  }

  function resize() {
    const box = stage.getBoundingClientRect();
    const nextW = Math.max(1, box.width), nextH = Math.max(1, box.height);
    for (const blob of crowd.values()) { blob.x *= nextW / W; blob.y *= nextH / H; }
    W = nextW; H = nextH;
    ratio = Math.min(1.5, devicePixelRatio || 1);
    canvas.width = Math.round(W * ratio);
    canvas.height = Math.round(H * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    layout();
  }

  function move(blob, delta) {
    const count = options.length;
    blob.sel = blob.sel === null ? (delta > 0 ? 0 : count - 1) : Math.max(0, Math.min(count - 1, blob.sel + delta));
  }

  function castVote(blob) {
    if (lock >= 0) { blob.ready = !blob.ready; tone(blob.ready ? 700 : 400, .1, 'triangle', .04); return; }
    if (blob.sel === null && blob.vote === null) blob.sel = Math.max(0, counts.indexOf(Math.max(...counts)));
    if (blob.sel === null) return;
    blob.vote = blob.vote === blob.sel ? null : blob.sel;
    tone(blob.vote === null ? 330 : 520 + blob.sel * 120, .1, 'triangle', .04, blob.vote === null ? 260 : 900);
  }

  // Phones in the room right now, plus fake players for ?bots=N and visual CPU players.
  function syncPlayers(dt) {
    const seen = new Set();
    for (const pad of launcher()?.lobbyPads?.() ?? []) {
      seen.add(pad.slot);
      let blob = crowd.get(pad.slot);
      if (!blob) {
        blob = addBlob(pad.slot, '', '', {phone: true});
        tone(500, .12, 'triangle', .05, 900);
        burst(blob.x, Math.min(H * .8, blob.y), '#fff', 10);
      }
      blob.ui = Boolean(pad.ui);
      blob.name = pad.profile?.name || 'P' + pad.slot;
      blob.color = colorFor(pad.slot, pad.profile);
      const dir = couchGrid.direction(pad.x, pad.y);
      if ((dir === 'left' || dir === 'right') && dir !== blob.dir) move(blob, dir === 'left' ? -1 : 1);
      blob.dir = dir;
      if (pad.dash && !blob.dash) castVote(blob);
      blob.dash = Boolean(pad.dash);
    }
    for (let i = 0; i < botCount; i++) {
      const id = 'bot' + i;
      if (clock < i * .09 + .3) continue;
      seen.add(id);
      if (!crowd.has(id)) {
        const blob = addBlob(id, NAMES[i % NAMES.length] + (i >= NAMES.length ? ' ' + (1 + (i / NAMES.length | 0)) : ''), COLORS[(i * 5) % COLORS.length], {bot: true, voteAt: clock + 3 + Math.random() * 9});
        burst(blob.x, Math.min(H * .8, blob.y), blob.color, 4);
        if (i < 6) tone(480 + i * 40, .1, 'triangle', .03, 800);
      }
    }
    for (let i = 0; i < cpu; i++) {
      const id = 'cpu' + i;
      seen.add(id);
      if (!crowd.has(id)) addBlob(id, 'CPU ' + (i + 1), '#9aa3b8', {cpu: true});
    }
    for (const [id, blob] of crowd) {
      if (seen.has(id)) continue;
      burst(blob.x, blob.y - blob.z, blob.color, 10);
      crowd.delete(id);
    }
    for (const blob of crowd.values()) {
      if (!blob.bot || clock < blob.voteAt || lock >= 0) continue;
      // Fake players spread their votes so a test room does not launch by accident.
      const open = options.map((_, i) => i).filter(i => !options[i].back && counts[i] < Math.max(1, total * .4));
      blob.vote = open.length ? open[(Math.random() * open.length) | 0] : null;
      blob.sel = blob.vote;
      blob.voteAt = clock + 8 + Math.random() * 14;
    }
  }

  function step(dt) {
    syncPlayers(dt);
    const n = crowd.size;
    const goal = Math.max(12, Math.min(46, Math.sqrt(W * H * .26 / (Math.max(n, 8) * Math.PI))));
    R += (goal - R) * Math.min(1, dt * 4);
    const speed = (reduced.matches ? 28 : 70) * (R / 30);
    const list = [...crowd.values()];
    for (const b of list) {
      b.age += dt;
      b.wait -= dt;
      if (b.wait <= 0) {
        b.wait = 1.5 + Math.random() * 3.5;
        const column = b.vote !== null ? columns[b.vote] : null;
        b.tx = column ? Math.max(R, Math.min(W - R, column.x + (Math.random() - .5) * column.w * .8)) : R + Math.random() * (W - 2 * R);
        b.ty = H * .22 + Math.random() * (H * .74 - R);
      }
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
      const want = d > 6 ? Math.min(speed, d * 1.5) : 0;
      const k = 1 - Math.exp(-3 * dt);
      b.vx += ((d ? dx / d : 0) * want - b.vx) * k;
      b.vy += ((d ? dy / d : 0) * want - b.vy) * k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (Math.abs(b.vx) > 4) b.look = Math.sign(b.vx);
      b.phase += Math.hypot(b.vx, b.vy) * dt * .06 / (R / 30);
      b.squash = Math.max(0, b.squash - dt * 4);
      if (b.z > 0 || b.vz) {
        b.vz -= 2600 * dt;
        b.z += b.vz * dt;
        if (b.z <= 0) {
          b.z = 0;
          if (b.vz < -260) { b.vz *= -.4; b.squash = 1; if (b.age < 3) burst(b.x, b.y, b.color, 3); } else b.vz = 0;
        }
      }
    }
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], min = R * 1.5;
        const dx = b.x - a.x, dy = (b.y - a.y) * 1.6;
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const d = Math.hypot(dx, dy) || 1;
        if (d >= min) continue;
        const push = (min - d) / 2 * Math.min(1, dt * 12), nx = dx / d, ny = dy / d / 1.6;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      }
      const a = list[i];
      a.x = Math.max(R, Math.min(W - R, a.x));
      a.y = Math.max(R * 1.6, Math.min(H - R * .6, a.y));
    }
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.t -= dt;
      c.vy += 700 * dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= .985;
      if (c.t <= 0) confetti.splice(i, 1);
    }
    vote(dt);
  }

  function vote(dt) {
    counts.fill(0);
    total = 0;
    for (const b of crowd.values()) {
      if (b.cpu) continue;
      total++;
      if (b.vote !== null && options[b.vote]) counts[b.vote]++;
    }
    let leader = -1, wanted;
    phoneN = readyN = 0;
    for (const b of crowd.values()) if (b.phone) { phoneN++; if (b.ready) readyN++; }
    if (lock >= 0) {
      // Auto start once every phone is ready (needs 2+ phones); the Start button is always there.
      leader = lock;
      wanted = autoStart && phoneN >= 2 && readyN === phoneN ? ALL_IN : 0;
    } else {
      for (let i = 0; i < counts.length; i++) if (counts[i] && (leader < 0 || counts[i] > counts[leader])) leader = i;
      if (leader >= 0 && countdown && counts[countdown.index] === counts[leader]) leader = countdown.index;
      wanted = leader >= 0 && counts[leader] * 2 > total ? (counts[leader] === total ? ALL_IN : MAJORITY) : 0;
    }
    if (!wanted) countdown = null;
    else if (countdown?.index !== leader) countdown = {index: leader, left: wanted, total: wanted, tick: Math.ceil(wanted)};
    else if (countdown.total !== wanted) { countdown.left = Math.min(countdown.left, wanted); countdown.total = wanted; }
    if (!countdown) return;
    countdown.left -= dt;
    const tick = Math.ceil(countdown.left);
    if (tick !== countdown.tick && tick > 0) { countdown.tick = tick; tone(660, .08, 'square', .03); }
    if (countdown.left <= 0) {
      const option = options[countdown.index];
      countdown = null;
      tone(880, .35, 'triangle', .06, 1320);
      go(option);
    }
  }

  function go(option) {
    if (launched || !active) return;
    launched = true;
    if (option.back) return window.couchSwitchRoomType();
    if (!launcher()?.lobbyLaunch?.(option.key)) option.link.click();
  }

  // The cards, count and prompt only touch the DOM when a value changed.
  function setText(node, key, value, store = node) {
    if (store.shown[key] === value) return;
    store.shown[key] = value;
    node.textContent = value;
  }
  const ui = {shown: {}};
  function updateUi() {
    const cpuNote = cpu ? ` + ${cpu} CPU` : '';
    const countBox = $('bl-count');
    if (ui.shown.n !== total) {
      ui.shown.n = total;
      countBox.firstChild.textContent = total;
      if (!reduced.matches) { countBox.parentElement.classList.remove('pop'); void countBox.offsetWidth; countBox.parentElement.classList.add('pop'); }
    }
    setText($('bl-count-label'), 'label', (total === 1 ? 'player' : 'players') + cpuNote, ui);
    const leader = countdown ? options[countdown.index] : null;
    let prompt;
    if (leader) prompt = `${leader.title} starts in ${Math.ceil(countdown.left)}`;
    else if (!crowd.size) prompt = launcher()?.roomOpen ? 'Scan the code to join' : 'Start a room to let phones in';
    else if (lock >= 0) prompt = 'Tonight: ' + options[lock].title;
    else prompt = 'Left and right to pick, A to vote';
    const sub = lock >= 0 ? (phoneN ? `${readyN}/${phoneN} ready. Start whenever you like.` : 'Press Start whenever you like.')
      : leader ? 'Not this one? Vote for another game.' : 'More than half the room starts a 10 second countdown';
    if (ui.shown.prompt !== prompt + sub) {
      ui.shown.prompt = prompt + sub;
      const box = $('bl-prompt');
      box.textContent = prompt;
      const small = document.createElement('small');
      small.textContent = sub;
      box.append(small);
    }
    const empty = $('bl-empty');
    const showEmpty = !crowd.size;
    if (empty.hidden === showEmpty) empty.hidden = !showEmpty;
    $('bl-cpu').classList.toggle('nudge', total < 8);
    setText($('bl-cpu-count'), 'cpu', String(cpu), ui);
    const top = counts.indexOf(Math.max(...counts));
    options.forEach((option, i) => {
      const shown = option.shown;
      const votes = option.back ? '' : counts[i] ? String(counts[i]) : '';
      const ratioNow = total ? Math.round(counts[i] / total * 100) : 0;
      if (shown.votes !== votes) { shown.votes = votes; option.votes.textContent = votes; }
      if (shown.fill !== ratioNow) { shown.fill = ratioNow; option.fill.style.width = ratioNow + '%'; }
      const clockText = countdown?.index === i ? String(Math.ceil(countdown.left)) : '';
      if (shown.clock !== clockText) { shown.clock = clockText; option.clock.textContent = clockText; }
      const hot = (hostMoved && hostSel === i) || (counts[top] > 0 && top === i) || countdown?.index === i;
      if (shown.hot !== hot) { shown.hot = hot; option.card.classList.toggle('hot', hot); }
      const locked = lock === i;
      if (shown.locked !== locked) { shown.locked = locked; option.card.classList.toggle('locked', locked); }
      const dim = lock >= 0 && !locked && !option.back;
      if (shown.dim !== dim) { shown.dim = dim; option.card.classList.toggle('dim', dim); }
      const label = lock >= 0 && !option.back ? `${option.title}${locked ? ', picked by the host' : ', tap to pick'}.` : `${option.title}. ${counts[i]} of ${total} votes.`;
      if (shown.label !== label) { shown.label = label; option.card.setAttribute('aria-label', label); }
    });
    updateHostUi();
    // Phones with the new lobby screen get a small state object (the game list only once); older
    // phones get one short line. Each phone is throttled to 4 updates a second and only when changed.
    const now = performance.now();
    const shared = [counts.join(), countdown ? countdown.index + ':' + Math.ceil(countdown.left) : '', total, lock, readyN, phoneN].join('|');
    for (const b of crowd.values()) {
      if (!b.phone) continue;
      const mine = b.vote !== null ? options[b.vote] : null;
      if (b.ui) {
        const sig = shared + '|' + (mine?.key ?? '') + (b.ready ? 'R' : '');
        if (sig === b.sig || now < (b.nextSend ?? 0)) continue;
        b.sig = sig;
        b.nextSend = now + 250;
        const state = {votes: gamesMeta.map(g => counts[options.findIndex(o => o.key === g.key)]), mine: mine?.key ?? null,
          count: total, countdown: countdown ? Math.ceil(countdown.left) : null, leader: countdown ? options[countdown.index].key : null,
          locked: lock >= 0 ? options[lock].key : null, ready: b.ready === true, readyCount: readyN, readyTotal: phoneN};
        if (!b.gamesSent || b.gamesSentLock !== lock) { state.games = gamesMeta; b.gamesSent = true; b.gamesSentLock = lock; }
        launcher()?.lobbySend?.(b.id, {couchLobby: state});
        continue;
      }
      let hint;
      if (lock >= 0) hint = `Tonight: ${options[lock].title}.` + (countdown ? ` Starting in ${Math.ceil(countdown.left)}.` : b.ready ? ' You are ready.' : ' Press A when ready.');
      else if (countdown) hint = `${options[countdown.index].title} starts in ${Math.ceil(countdown.left)}.` + (mine ? '' : ' Press A to vote.');
      else if (mine) hint = `Voted ${mine.title}. Left or right to change.`;
      else if (b.sel !== null) hint = `${options[b.sel].title}: press A to vote.`;
      else hint = 'Left or right to pick a game, A to vote.';
      if (hint !== b.hint) { b.hint = hint; launcher()?.lobbySend?.(b.id, {couchLobby: hint}); }
    }
  }

  // Host controls: the mode toggle, Start, ready count and auto start.
  function updateHostUi() {
    const host = lock >= 0;
    const key = host + ':' + lock + ':' + readyN + ':' + phoneN;
    if (ui.shown.host === key) return;
    ui.shown.host = key;
    $('bl-mode-vote').setAttribute('aria-pressed', String(!host));
    $('bl-mode-host').setAttribute('aria-pressed', String(host));
    $('bl-host').hidden = !host;
    if (host) {
      $('bl-start').textContent = 'Start ' + options[lock].title;
      $('bl-ready').textContent = phoneN ? `${readyN}/${phoneN} ready` : 'No phones yet';
    }
  }

  // Drawing ------------------------------------------------------------------
  function drawBackground(t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2a1b52');
    g.addColorStop(.55, '#231646');
    g.addColorStop(1, '#3a1f5e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const wobble = reduced.matches ? 0 : t;
    ctx.globalCompositeOperation = 'lighter';
    [['#ff5d73', .0], ['#3ddc97', 2.1], ['#7abaff', 4.2]].forEach(([color, offset], i) => {
      const x = W * (.2 + i * .3) + Math.sin(wobble * .5 + offset) * W * .08;
      const spot = ctx.createRadialGradient(x, H * .1, 0, x, H * .6, H * .9);
      spot.addColorStop(0, color + '55');
      spot.addColorStop(1, color + '00');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, W, H);
    });
    ctx.globalCompositeOperation = 'source-over';
    // Floor dots give the crowd something to walk on.
    ctx.fillStyle = '#ffffff10';
    const gap = Math.max(36, R * 1.7);
    for (let y = H * .24; y < H; y += gap) for (let x = gap / 2; x < W; x += gap) ctx.fillRect(x, y, 3, 3);
    // Bunting.
    const flags = Math.max(8, Math.round(W / 70));
    for (let i = 0; i < flags; i++) {
      const x = (i + .5) * W / flags, sag = Math.sin(i / flags * Math.PI) * 14 + Math.sin(wobble * 2 + i) * 1.5;
      ctx.fillStyle = COLORS[i % COLORS.length];
      ctx.beginPath(); ctx.moveTo(x - 14, sag); ctx.lineTo(x + 14, sag); ctx.lineTo(x, sag + 26); ctx.fill();
    }
    ctx.fillStyle = '#ffffff40';
    ctx.fillRect(0, 0, W, 3);
  }

  function drawBlob(b, t) {
    const walking = Math.hypot(b.vx, b.vy) > 8 && !reduced.matches;
    const hop = walking ? Math.abs(Math.sin(b.phase)) * R * .22 : 0;
    const lift = b.z + hop;
    const appear = reduced.matches ? Math.min(1, b.age * 3) : 1;
    const sq = b.squash * .28;
    const accent = b.vote !== null ? options[b.vote].color : b.sel !== null ? options[b.sel].color : null;
    ctx.save();
    ctx.globalAlpha = appear;
    ctx.translate(b.x, b.y);
    ctx.fillStyle = '#0005';
    ctx.beginPath(); ctx.ellipse(0, R * .78, R * .85 * (1 - Math.min(.4, lift / (H * 1.2))), R * .26, 0, 0, Math.PI * 2); ctx.fill();
    if (accent) {
      ctx.strokeStyle = accent;
      ctx.lineWidth = b.vote !== null ? 4 : 2;
      ctx.setLineDash(b.vote !== null ? [] : [6, 5]);
      ctx.beginPath(); ctx.ellipse(0, R * .78, R * 1.05, R * .36, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.translate(0, -lift);
    ctx.scale(1 + sq, 1 - sq);
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.ellipse(0, 0, R, R * 1.05, 0, 0, Math.PI * 2); ctx.fill();
    if (b.vote !== null) { ctx.strokeStyle = accent; ctx.lineWidth = Math.max(3, R * .12); ctx.stroke(); }
    ctx.fillStyle = '#ffffff45';
    ctx.beginPath(); ctx.ellipse(-R * .3, -R * .38, R * .3, R * .2, -.5, 0, Math.PI * 2); ctx.fill();
    const ex = R * .34, ey = -R * .12, er = R * .24;
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(side * ex, ey, er, er * 1.15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1b1e2a';
      ctx.beginPath(); ctx.arc(side * ex + b.look * er * .35, ey + er * .1, er * .5, 0, Math.PI * 2); ctx.fill();
    }
    if (b.vote !== null && !reduced.matches) {
      ctx.fillStyle = '#1b1e2a';
      ctx.beginPath(); ctx.arc(0, R * .38, R * .22, 0, Math.PI); ctx.fill();
    }
    ctx.restore();
    b.lift = lift;
  }

  // Names go on top of the whole crowd so nobody hides a label.
  function drawName(b) {
    const appear = reduced.matches ? Math.min(1, b.age * 3) : 1, lift = b.lift ?? 0;
    const size = Math.max(11, Math.min(20, R * .55));
    ctx.globalAlpha = appear;
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#120c24';
    const label = b.name.length > 12 ? b.name.slice(0, 11) + '…' : b.name;
    const y = Math.max(size, b.y - lift - R * 1.18);
    ctx.strokeText(label, b.x, y);
    ctx.fillStyle = b.cpu ? '#c2c4d3' : '#fff';
    ctx.fillText(label, b.x, y);
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    const t = now / 1000;
    drawBackground(t);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const list = [...crowd.values()].sort((a, b) => a.y - b.y);
    for (const blob of list) drawBlob(blob, t);
    for (const blob of list) drawName(blob);
    for (const c of confetti) {
      ctx.globalAlpha = Math.min(1, c.t * 2);
      ctx.fillStyle = c.color;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.spin + c.t * 8);
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    clock += dt;
    step(dt);
    updateUi();
    try { draw(now); } catch (error) { console.warn('Big lobby draw failed:', error); }
  }

  // Keyboard: arrows pick, Enter starts the picked game right away (a focused button handles its own Enter).
  addEventListener('keydown', event => {
    if (!active || event.altKey || event.metaKey || event.ctrlKey || event.target.closest?.('input, textarea')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      hostMoved = true;
      hostSel = Math.max(0, Math.min(options.length - 1, hostSel + (event.key === 'ArrowLeft' ? -1 : 1)));
      options[hostSel].card.focus();
    } else if (event.key === 'Enter' && !event.target.closest?.('button, a')) {
      event.preventDefault();
      go(options[lock >= 0 ? lock : hostSel]);
    }
  });

  function setCpu(value) {
    cpu = Math.max(0, Math.min(MAX_CPU, value));
    // Games read ?demo=N for CPU players, so the cards carry it.
    for (const option of options) {
      if (!option.link) continue;
      const url = new URL(option.link.href);
      if (cpu) url.searchParams.set('demo', cpu); else url.searchParams.delete('demo');
      option.link.href = url.href;
    }
  }
  $('bl-mode-vote').addEventListener('click', () => setLock(-1));
  $('bl-mode-host').addEventListener('click', () => { if (lock < 0) setLock(Math.max(0, Math.min(options.length - 2, hostSel))); });
  $('bl-start').addEventListener('click', () => { if (lock >= 0) go(options[lock]); });
  $('bl-auto').addEventListener('change', event => { autoStart = event.target.checked; });
  // Deep link: ?game=turf locks it (add &lock=0 to only highlight it). Otherwise the tab remembers the last pick.
  {
    let key = params.get('game'), want = key && params.get('lock') !== '0';
    if (!key) try { key = sessionStorage.getItem(LOCK_KEY); want = Boolean(key); } catch {}
    const index = options.findIndex(o => o.key === key && !o.back);
    if (index >= 0) { hostSel = index; if (want) setLock(index); }
  }
  $('bl-cpu-less').addEventListener('click', () => setCpu(cpu - 1));
  $('bl-cpu-more').addEventListener('click', () => setCpu(cpu + 1));

  new ResizeObserver(() => { if (active) resize(); }).observe(stage);
  addEventListener('pageshow', event => { if (event.persisted) { launched = false; countdown = null; } });

  const api = window.couchLobbyWorld = window.couchBigLobby = {
    get active() { return active; },
    show(on) {
      if (on === active) return;
      active = on;
      document.body.classList.toggle('big-live', on);
      section.hidden = !on;
      cancelAnimationFrame(raf);
      if (!on) return;
      crowd.clear();
      confetti.length = 0;
      countdown = null;
      launched = false;
      clock = 0;
      hostMoved = false;
      resize();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    // Messages from phones with the new lobby screen: a vote for a game key, or ready for the locked game.
    phone(slot, data) {
      const blob = crowd.get(slot);
      if (!blob || !active) return;
      if (typeof data.couchLobbyReady === 'boolean' && lock >= 0) blob.ready = data.couchLobbyReady;
      if (lock < 0 && Object.hasOwn(data, 'couchLobbyVote')) {
        const index = options.findIndex(o => o.key === data.couchLobbyVote && !o.back);
        blob.vote = index < 0 || blob.vote === index ? null : index;
        if (index >= 0) blob.sel = index;
        tone(blob.vote === null ? 330 : 520 + index * 120, .1, 'triangle', .04, blob.vote === null ? 260 : 900);
      }
    },
    focus() {}, // arrows and Enter are handled page-wide, so nothing needs focus
    // Test hooks.
    vote(id, index) { const blob = crowd.get(id); if (blob) { blob.sel = blob.vote = index; blob.voteAt = Infinity; } },
    debug: () => ({players: total, lock, ready: readyN, cpu, counts: [...counts], radius: R, countdown: countdown && {index: countdown.index, left: countdown.left},
      blobs: [...crowd.values()].map(({id, name, x, y, z, vote: v}) => ({id, name, x, y, z, vote: v}))}),
  };

  // Like the plaza, open straight in on a TV or computer; a phone shows it once it hosts a room.
  if (botCount || !matchMedia('(pointer: coarse) and (max-width: 56rem)').matches) api.show(true);
})();

'use strict';

// The flow of a match: lobby, intro, three rounds with a leaderboard between them, champion. Rules and physics live in sim.js, drawing in art.js, sound in audio.js.
(() => {
  const sim = window.shove;
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const demo = params.has('demo') ? Math.max(2, Math.min(64, Number(params.get('demo')) || 16)) : 0;
  const lobbyN = Math.min(64, Number(params.get('lobby')) || 0);
  const fast = Math.max(1, Math.min(8, Number(params.get('fast')) || 1));
  const seed = Number(params.get('seed')) || 0;
  const AFK = 15;
  const palette = ['#ff6b81', '#65e7cb', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#ff90e0', '#7df0ff', '#f5f0e3'];
  const cpuNames = 'ZED BOB MAX LUNA PIP ROOK SABLE MOTH ACE BEA CAL DEX EVA FLO GUS HAL IVY JAX KAI LEO MIA NED OLA PAX QUIN RAY SKY TED UMA VIC WES XIA YUKI ZOE ABE BRO CID DOT ELI FAY GIL HUG ION JET KIT LOU MEG NAT OZZ RIO SAM TAZ URI VEE WYN YAM ZIP ANT BUD COG DAN EMU FIG'.split(' ');
  const sounds = window.shoveAudio();
  const art = window.shoveArt($('#stage'), sim);

  let mode = 'menu', paused = false, st = null, cast = [], introLeft = 0, againAt = 0, last = performance.now(), slow = 0, bigUntil = 0, leadUntil = 0, lastCount = 0, podium = [];
  let feed = [];
  const keys = new Set(), held = new Map(), seats = new Map(), padMap = new Map(), kb = {kb1: false, kb2: false}, seatById = new Map();

  // ---------- input ----------
  addEventListener('keydown', event => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code) && !event.target.closest?.('button, summary')) event.preventDefault();
    keys.add(event.code);
    sounds.resume();
    if (event.repeat) return;
    if (mode === 'menu') {
      if (['Space', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(event.code)) kb.kb1 = true;
      if (['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF'].includes(event.code)) kb.kb2 = true;
    }
    if (event.code === 'Enter' && !event.target.closest?.('button, summary')) { if (mode === 'menu') start(); else if (mode === 'intro') beginRound(); else if (mode === 'over') again(); else if (st?.phase === 'results') sim.skip(st); }
    if (event.code === 'Escape' || event.code === 'KeyP') pause();
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', () => sounds.resume());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  function controllers() {
    const pads = gameControllerInputs();
    const has = code => Number(keys.has(code)), key = code => ({pressed: keys.has(code)});
    if (kb.kb1) pads.push({index: 'kb1', axes: [has('ArrowRight') - has('ArrowLeft'), has('ArrowDown') - has('ArrowUp')], buttons: {0: key('Space'), 2: {pressed: keys.has('ShiftRight') || keys.has('Period') || keys.has('ShiftLeft')}}});
    if (kb.kb2) pads.push({index: 'kb2', axes: [has('KeyD') - has('KeyA'), has('KeyS') - has('KeyW')], buttons: {0: key('KeyF'), 2: key('KeyG')}});
    return pads;
  }
  const phoneLabel = index => typeof index === 'number' ? window.couchJoinstick?.label(index) : undefined;
  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) { seat = {id: 'p' + seats.size, index: pad.index, order: seats.size, away: false, lastAct: performance.now(), auto: false}; seats.set(pad.index, seat); }
    const name = phoneLabel(pad.index) ?? (pad.index === 'kb1' ? 'KEYS' : pad.index === 'kb2' ? 'KEYS 2' : 'PAD ' + (Number(pad.index) + 1));
    seat.name = String(name).toUpperCase().slice(0, 10);
    seat.color = (typeof pad.index === 'number' && window.couchJoinstick?.profile(pad.index)?.accent) || palette[seat.order % palette.length];
    return seat;
  }
  const buzz = (seat, pattern) => { if (typeof seat?.index === 'number') window.couchJoinstick?.haptic(seat.index, pattern); };

  // ---------- lobby ----------
  const demoSeats = demo || lobbyN ? Array.from({length: demo || lobbyN}, (_, i) => ({id: 'd' + i, name: cpuNames[i % cpuNames.length] + (i >= cpuNames.length ? i : ''), color: `hsl(${Math.round(i * 137.5) % 360} ${i % 2 ? 85 : 72}% ${i % 3 ? 62 : 70}%)`, cpu: true, order: i})) : [];
  const lobbyList = pads => demo || lobbyN ? demoSeats : pads.map(seatFor).sort((a, b) => a.order - b.order).slice(0, 64);
  function lobbyRoster(pads) {
    const list = lobbyList(pads), signature = list.map(s => s.name + s.color).join('|');
    if ($('#roster').dataset.signature !== signature) {
      $('#roster').dataset.signature = signature;
      $('#roster').replaceChildren(...list.map(seat => {
        const li = gameElement('li'); li.style.setProperty('--c', seat.color);
        li.append(gameElement('i'), gameElement('span', {text: seat.name}));
        return li;
      }));
      updateGameText($('#count-n'), list.length);
      const bots = Math.max(0, 8 - list.length);
      $('#cpu-n').textContent = bots ? `+ 🤖 ${bots}` : '';
      $('#hint').textContent = !list.length ? '📱 Scan to join · or press Space (arrows) / F (WASD) on the keyboard' : list.length < 8 ? `🤖 CPU blobs fill up to 8` : '';
    }
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
  }

  function toMenu() {
    mode = 'menu'; paused = false; st = null;
    for (const id of ['#hud', '#paused', '#recap', '#champ', '#rules']) $(id).hidden = true;
    $('#menu').hidden = false; $('#big').textContent = $('#lead').textContent = '';
    document.body.classList.remove('racing');
    delete $('#roster').dataset.signature;
  }

  // ---------- starting a match ----------
  function start() {
    if (mode !== 'menu' && mode !== 'over') return;
    sounds.resume();
    let list = lobbyList(controllers());
    if (!list.length) { kb.kb1 = true; list = lobbyList(controllers()); }
    cast = list; seatById.clear(); feed = [];
    const now = performance.now();
    for (const s of cast) { s.away = false; s.lastAct = now; s.auto = false; seatById.set(s.id, s); }
    st = sim.create(cast.map(s => ({id: s.id, name: s.name, color: s.color, cpu: Boolean(s.cpu)})), seed ? {seed} : {});
    art.reset(st);
    for (const id of ['#menu', '#recap', '#champ', '#paused']) $(id).hidden = true;
    document.body.classList.add('racing');
    lastCount = 0; slow = 0;
    if (demo && !params.has('intro')) beginRound();
    else { mode = 'intro'; introLeft = 6; $('#rules').hidden = false; $('#hud').hidden = true; }
  }
  function beginRound() {
    mode = 'play'; $('#rules').hidden = true; $('#hud').hidden = false; hudSlow();
  }
  function again() { if (performance.now() > againAt) start(); }
  function leaveToLobby() { if (window.couchJoinstick) window.couchJoinstick.backToLobby(); else toMenu(); }

  const clicked = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); action(); });
  clicked('#start', start);
  clicked('#rules-go', beginRound);
  clicked('#again', again);
  clicked('#lobby', leaveToLobby);
  clicked('#resume', () => pause(false));
  clicked('#quit', toMenu);
  $('#sound').addEventListener('click', event => {
    const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', on);
    event.currentTarget.textContent = on ? '🔊' : '🔇';
    sounds.mute(!on);
  });
  function pause(value = !paused) {
    if (mode !== 'play') return;
    paused = value; $('#paused').hidden = !paused;
  }

  // ---------- text ----------
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function big(text, seconds, go) {
    const node = $('#big');
    node.textContent = text; node.classList.toggle('go', Boolean(go)); node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop');
    bigUntil = performance.now() + seconds * 1000;
  }
  function lead(text, seconds, cls = '') { const n = $('#lead'); n.textContent = text; n.className = cls; leadUntil = performance.now() + seconds * 1000; }
  function say(line, icon) { feed.push({text: icon + ' ' + line, until: performance.now() + 7000}); if (feed.length > 6) feed.shift(); }
  const playerOf = id => st.byId.get(id);

  // ---------- events ----------
  function handle(events) {
    for (const e of events) {
      art.event(e);
      switch (e.t) {
        case 'go': big('SHOVE!', .9, true); sounds.play('go'); $('#lead').textContent = ''; break;
        case 'round': $('#recap').hidden = true; $('#champ').hidden = true; lastCount = 0; art.rank(); $('#lead').textContent = ''; sounds.play('round'); break;
        case 'shove': sounds.play('shove'); break;
        case 'dash': sounds.play('dash'); break;
        case 'hit': sounds.play('hit'); buzz(seatById.get(e.id), 35); break;
        case 'bump': sounds.play('bump'); break;
        case 'warn': sounds.play('warn'); lead(e.stage >= st.K ? '⚠️ LAST RING FALLING!' : '⚠️ EDGE FALLING!', 2.6, 'warn'); break;
        case 'drop': sounds.play('drop'); break;
        case 'sd': sounds.play('sd'); lead('💀 SUDDEN DEATH', 3, 'sd'); break;
        case 'fall': {
          sounds.play('fall'); say(e.line, e.meteor ? '☄️' : e.by ? '💥' : '🕳️');
          buzz(seatById.get(e.id), [120, 50, 120]);
          const g = $('#ghosts'); g.classList.remove('flash'); void g.offsetWidth; g.classList.add('flash');
          break;
        }
        case 'meteorWarn': sounds.play('meteorWarn'); say(`${playerOf(e.by).name} calls a meteor on ${playerOf(e.target).name}`, '👻'); break;
        case 'meteor': sounds.play('meteor'); break;
        case 'roundEnd': {
          const w = playerOf(e.winner); sounds.play('win');
          lead(`👑 ${w.name} wins round ${e.round}!`, 3.4); buzz(seatById.get(w.id), [80, 40, 80, 40, 200]);
          break;
        }
        case 'results': showResults(); break;
        case 'over': showChampion(); break;
      }
    }
  }

  function showResults() {
    const v = sim.view(st), shown = v.results.slice(0, 16), cols = shown.length > 8 ? 2 : 1, w = playerOf(v.winner);
    $('#results-title').textContent = `ROUND ${v.round} OF ${v.rounds}`;
    $('#results-win').textContent = `👑 ${w.name}`;
    $('#results-win').style.color = w.color;
    const list = $('#result-list');
    list.style.setProperty('--rows', Math.ceil(shown.length / cols)); list.style.setProperty('--cols', cols);
    $('#recap').style.width = cols === 2 ? 'min(86rem, 97vw)' : 'min(46rem, 97vw)';
    // rows show round points and the running total; the board is the standings, not just this round
    const stand = v.standings.slice(0, 16);
    list.replaceChildren(...stand.map((s, i) => {
      const li = gameElement('li'); li.style.setProperty('--c', s.color); li.style.setProperty('--n', i);
      li.append(gameElement('b', {text: i + 1}), gameElement('i'), gameElement('span', {text: s.name}), gameElement('em', {text: s.roundPts ? '+' + s.roundPts : ''}), gameElement('strong', {text: s.points}));
      return li;
    }));
    $('#recap').hidden = false;
    $('#lead').textContent = '';
  }
  function showChampion() {
    mode = 'over'; againAt = performance.now() + 1500;
    const v = sim.view(st), c = v.standings[0];
    podium = v.standings.slice(0, 3);
    for (const id of ['#hud', '#recap', '#paused']) $(id).hidden = true;
    $('#lead').textContent = $('#big').textContent = '';
    $('#champ-name').textContent = c.name; $('#champ-name').style.color = c.color;
    $('#champ-sub').textContent = `⭐ ${c.points}  ·  👑 ${c.wins}  ·  💥 ${c.killsTotal}`;
    $('#r2').textContent = podium[1] ? `🥈 ${podium[1].name} ⭐${podium[1].points}` : '';
    $('#r3').textContent = podium[2] ? `🥉 ${podium[2].name} ⭐${podium[2].points}` : '';
    $('#champ').hidden = false; $('#lobby').hidden = false;
    art.burst(); sounds.play('win'); buzz(seatById.get(c.id), [100, 50, 100, 50, 300]);
  }

  // ---------- HUD ----------
  const board = Array.from({length: 5}, () => { const li = gameElement('li'); li.append(gameElement('b'), gameElement('span'), gameElement('b')); $('#board').append(li); return li; });
  const logRows = Array.from({length: 3}, () => { const li = gameElement('li'); $('#log').append(li); return li; });
  function hudSlow() {
    if (!st) return;
    art.rank();
    const v = sim.view(st);
    board.forEach((li, i) => {
      const s = v.standings[i]; li.hidden = !s; if (!s) return;
      li.style.setProperty('--c', s.color); li.classList.toggle('out', !s.alive);
      updateGameText(li.children[0], i + 1); updateGameText(li.children[1], s.name); updateGameText(li.children[2], s.points);
    });
    const now = performance.now();
    feed = feed.filter(f => f.until > now);
    const shown = feed.slice(-3);
    logRows.forEach((li, i) => { const f = shown[shown.length - 3 + i]; li.hidden = !f; if (f) updateGameText(li, f.text); });
  }
  function hud() {
    const v = sim.view(st);
    updateGameText($('#alive-n'), v.alive);
    updateGameText($('#round-n'), `ROUND ${v.round}/${v.rounds}`);
    const ns = v.nextShrink, clock = $('#clock');
    clock.classList.toggle('sd', v.sd); clock.classList.toggle('warn', !v.sd && v.warning);
    clock.firstChild.textContent = v.sd ? '💀' : v.warning ? '⚠️' : '🕳️';
    updateGameText($('#clock-n'), v.sd ? 'NOW' : Number.isFinite(ns) ? fmt(Math.ceil(ns)) : '--');
    $('#ghosts').hidden = !v.ghosts || st.phase !== 'play';
    updateGameText($('#ghost-n'), v.ghosts);
    const res = $('#recap');
    if (!res.hidden) updateGameText($('#next-n'), Math.max(0, Math.ceil(v.timer)));
  }

  // ---------- the loop ----------
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const t = now / 1000, pads = controllers();
    let shoveEdge = false, dashEdge = false, pausePress = false;
    padMap.clear();
    for (const pad of pads) {
      padMap.set(pad.index, pad);
      const is = held.get(pad.index) ?? {shove: true, dash: true, pause: true}; // a first reading counts as already held
      const a = Boolean(pad.buttons[0]?.pressed), x = Boolean(pad.buttons[2]?.pressed), p = Boolean(pad.buttons[9]?.pressed);
      if (a && !is.shove) shoveEdge = true;
      if (x && !is.dash) dashEdge = true;
      if (p && !is.pause) pausePress = true;
      is.shove = a; is.dash = x; is.pause = p; held.set(pad.index, is);
    }
    if (pausePress) pause();
    if (mode === 'menu') {
      lobbyRoster(pads);
      if (shoveEdge && pads.length) start();
    } else if (mode === 'intro') {
      introLeft -= dt; updateGameText($('#rules-n'), Math.max(0, Math.ceil(introLeft)));
      if (shoveEdge || introLeft <= 0) beginRound();
    } else if (mode === 'play') {
      if (paused) { if (shoveEdge) pause(false); }
      else {
        for (const s of cast) {
          if (s.cpu) continue;
          const pad = padMap.get(s.index);
          if (pad) {
            const x = pad.axes[0] || 0, y = pad.axes[1] || 0, a = Boolean(pad.buttons[0]?.pressed), b = Boolean(pad.buttons[2]?.pressed);
            if (Math.abs(x) > .2 || Math.abs(y) > .2 || a || b) { s.lastAct = now; if (s.auto) { s.auto = false; sim.setAuto(st, s.id, false); } }
            if (!s.auto) sim.setInput(st, s.id, {x, y, shove: a, dash: b});
            s.away = false;
            if (!s.auto && now - s.lastAct > AFK * 1000) { s.auto = true; sim.setAuto(st, s.id, true); }
          } else if (!s.away) { sim.setAuto(st, s.id, true); s.auto = true; s.away = true; } // phone dropped: a CPU takes the blob
        }
        if (st.phase !== 'over') for (let i = 0; i < fast; i++) handle(sim.step(st, dt));
        slow -= dt;
        if (slow <= 0) { slow = .25; hudSlow(); }
        if (mode === 'play') hud();
        if (st.phase === 'countdown') {
          const n = Math.ceil(st.timer - .2);
          if (n !== lastCount && n <= 3 && n >= 1) { lastCount = n; big(String(n), .9); sounds.play('tick'); }
          if (lastCount === 0 || n > 3) $('#lead').textContent = st.round > 1 || n > 3 ? `ROUND ${st.round}` : '';
        }
        if (bigUntil && performance.now() > bigUntil) { $('#big').textContent = ''; bigUntil = 0; }
        if (leadUntil && performance.now() > leadUntil && st.phase !== 'countdown') { $('#lead').textContent = ''; $('#lead').className = ''; leadUntil = 0; }
      }
    } else if (mode === 'over') {
      if (shoveEdge && now > againAt) again();
      else if (dashEdge && now > againAt) leaveToLobby();
    }
    if (st) {
      if (mode === 'over') art.podium(podium, t, dt);
      else art.draw(st, paused || mode === 'intro' ? 0 : dt * fast, t);
    } else { const c = $('#stage').getContext('2d'); c.fillStyle = '#0c0830'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); }
    requestAnimationFrame(frame);
  }

  window.__shove = {get state() { return st; }, get mode() { return mode; }, art, seats, sim, handle};
  $('#lobby').hidden = false;
  if (demo) { $('#menu').hidden = true; start(); } else toMenu();
  requestAnimationFrame(frame);
})();

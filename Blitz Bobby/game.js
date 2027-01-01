'use strict';

// The flow of a match: lobby, intro, rounds with standings between them, champion. Rules and physics live in sim.js, drawing in art.js, sound in audio.js.
(() => {
  const sim = window.bobby;
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const demo = params.has('demo') ? Math.max(2, Math.min(32, Number(params.get('demo')) || 8)) : 0;
  const fast = Math.max(1, Math.min(8, Number(params.get('fast')) || 1));
  const seed = Number(params.get('seed')) || 0;
  const AFK = 20;
  const palette = ['#ff5d73', '#3fd0c9', '#ffd93d', '#5aa9ff', '#8ee05a', '#ff9f43', '#b98bff', '#ff85d0', '#7df0ff', '#f5f0e3'];
  const HEATS = ['chill', 'hot', 'inferno'], ROUNDS = [1, 3, 5];
  const top = sim.CFG.tiers * sim.CFG.rise;
  const sounds = window.bobbyAudio();
  const art = window.bobbyArt($('#stage'), $('#tags'), sim);

  let mode = 'menu', paused = false, st = null, cast = [], introLeft = 0, againAt = 0, last = performance.now(), slow = 0, bigUntil = 0, leadUntil = 0, lastCount = 0;
  let heat = HEATS.includes(localStorage.getItem('bobby-heat')) ? localStorage.getItem('bobby-heat') : 'hot';
  let rounds = ROUNDS.includes(Number(localStorage.getItem('bobby-rounds'))) ? Number(localStorage.getItem('bobby-rounds')) : 3;
  let feed = [], dots = [];
  const keys = new Set(), held = new Map(), seats = new Map(), seatById = new Map(), kb = {kb1: false, kb2: false};

  // ---------- input ----------
  const KEYS = {kb1: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Period', 'Slash'], kb2: ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyH']};
  addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const control = event.target.closest?.('button, summary, a');
    if (!control && (KEYS.kb1.includes(event.code) || event.code === 'Enter')) event.preventDefault();
    if (control && (event.code === 'Space' || event.code === 'Enter')) return;
    keys.add(event.code);
    sounds.resume();
    if (event.repeat) return;
    for (const id of ['kb1', 'kb2']) if (mode === 'menu' && KEYS[id].includes(event.code)) kb[id] = true;
    if (event.code === 'Enter') { if (mode === 'menu') start(); else if (mode === 'intro') beginRound(); else if (mode === 'over') again(); }
    if (event.code === 'Escape' || event.code === 'KeyP') pause();
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', () => sounds.resume());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  function controllers() {
    const pads = gameControllerInputs();
    for (const id of ['kb1', 'kb2']) {
      if (!kb[id]) continue;
      const [l, r, u, d, jump, shove, dash] = KEYS[id];
      pads.push({index: id, axes: [keys.has(r) - keys.has(l), keys.has(d) - keys.has(u)], buttons: {0: {pressed: keys.has(jump)}, 2: {pressed: keys.has(shove)}, 1: {pressed: keys.has(dash)}}});
    }
    return pads;
  }
  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) { seat = {id: 'p' + seats.size, index: pad.index, order: seats.size, away: false, auto: false, lastAct: 0}; seats.set(pad.index, seat); }
    const phone = typeof pad.index === 'number';
    const name = (phone && window.couchJoinstick?.label(pad.index)) || (pad.index === 'kb1' ? 'KEYS' : pad.index === 'kb2' ? 'WASD' : 'PAD ' + (Number(pad.index) + 1));
    seat.name = String(name).toUpperCase().slice(0, 10);
    seat.color = (phone && window.couchJoinstick?.profile(pad.index)?.accent) || palette[seat.order % palette.length];
    return seat;
  }
  const buzz = (id, pattern) => { const seat = seatById.get(id); if (typeof seat?.index === 'number') window.couchJoinstick?.haptic(seat.index, pattern); };

  // ---------- lobby ----------
  const demoSeats = Array.from({length: demo}, (_, i) => ({id: 'd' + i, name: 'BOBBY ' + (i + 1), color: palette[i % palette.length], cpu: true, order: i}));
  const lobbyList = pads => demo ? demoSeats : pads.map(seatFor).sort((a, b) => a.order - b.order).slice(0, sim.CFG.maxPlayers);
  function lobbyRoster(pads) {
    const list = lobbyList(pads), signature = list.map(s => s.name + s.color).join('|');
    if ($('#roster').dataset.signature !== signature) {
      $('#roster').dataset.signature = signature;
      $('#roster').replaceChildren(...list.map(seat => {
        const li = gameElement('li', {text: seat.name});
        li.style.setProperty('--c', seat.color);
        return li;
      }));
      updateGameText($('#count-n'), list.length);
      updateGameText($('#count-word'), list.length === 1 ? 'player' : 'players');
      const bots = Math.max(0, sim.CFG.minBobbies - list.length);
      $('#cpu-n').textContent = bots ? `+ ${bots} CPU Bobbies` : '';
      $('#hint').textContent = list.length ? 'Press Jump or Start when everyone is in' : '📱 Scan to join, or press Space / F on the keyboard';
    }
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
  }
  function toMenu() {
    mode = 'menu'; paused = false; st = null; cast = [];
    for (const id of ['#hud', '#paused', '#recap', '#champ', '#rules']) $(id).hidden = true;
    $('#menu').hidden = false; $('#big').textContent = $('#lead').textContent = '';
    art.clear();
    delete $('#roster').dataset.signature;
    // A quiet slope of CPU Bobbies plays behind the lobby.
    st = sim.create([], {seed: seed || Date.now() % 1e9});
  }
  function options() {
    updateGameText($('#rounds'), `Rounds: ${rounds}`);
    updateGameText($('#heat'), `Lava: ${heat[0].toUpperCase() + heat.slice(1)}`);
    // Lets player 1's phone list every choice.
    for (const [selector, list, now] of [['#rounds', ROUNDS, rounds], ['#heat', HEATS, heat]])
      Object.assign($(selector).dataset, {options: JSON.stringify(list.map(x => String(x)[0].toUpperCase() + String(x).slice(1))), at: list.indexOf(now)});
  }

  // ---------- starting a match ----------
  function start() {
    if (mode !== 'menu' && mode !== 'over') return;
    sounds.resume();
    let list = lobbyList(controllers());
    if (!list.length) { kb.kb1 = true; list = lobbyList(controllers()); }
    cast = list; seatById.clear(); feed = [];
    const now = performance.now();
    for (const s of cast) { s.away = false; s.auto = false; s.lastAct = now; seatById.set(s.id, s); }
    art.clear();
    st = sim.create(cast.map(s => ({id: s.id, name: s.name, color: s.color, cpu: Boolean(s.cpu)})), {seed: seed || (now * 997) % 1e9 | 0, rounds, heat});
    meterDots();
    for (const id of ['#menu', '#recap', '#champ', '#paused']) $(id).hidden = true;
    document.activeElement?.blur();
    lastCount = 0;
    if (demo) beginRound();
    else { mode = 'intro'; introLeft = 6; $('#rules').hidden = false; $('#hud').hidden = true; }
  }
  function beginRound() {
    mode = 'play'; $('#rules').hidden = true; $('#hud').hidden = false; hudSlow();
  }
  function again() { if (performance.now() > againAt) start(); }
  function leaveToLobby() { if (window.couchJoinstick) window.couchJoinstick.backToLobby(); else toMenu(); }
  function pause(value = !paused) {
    if (mode !== 'play' || st.phase === 'over') return;
    paused = value; $('#paused').hidden = !paused;
  }

  const clicked = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); action(); });
  clicked('#start', start);
  clicked('#rules-go', beginRound);
  clicked('#again', again);
  clicked('#lobby', leaveToLobby);
  clicked('#resume', () => pause(false));
  clicked('#quit', toMenu);
  clicked('#rounds', () => { rounds = ROUNDS[(ROUNDS.indexOf(rounds) + 1) % ROUNDS.length]; localStorage.setItem('bobby-rounds', rounds); options(); });
  clicked('#heat', () => { heat = HEATS[(HEATS.indexOf(heat) + 1) % HEATS.length]; localStorage.setItem('bobby-heat', heat); options(); });
  $('#sound').addEventListener('click', event => {
    const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', on);
    event.currentTarget.textContent = on ? '🔊' : '🔇';
    sounds.mute(!on);
    event.currentTarget.blur();
  });

  // ---------- text ----------
  function big(text, seconds, go) {
    const node = $('#big');
    node.textContent = text; node.classList.toggle('go', Boolean(go)); node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop');
    bigUntil = performance.now() + seconds * 1000;
  }
  function lead(text, seconds) { $('#lead').textContent = text; leadUntil = performance.now() + seconds * 1000; }
  function say(text) { feed.push({text, until: performance.now() + 6000}); if (feed.length > 4) feed.shift(); }
  const playerOf = id => st.byId.get(id);

  // ---------- events ----------
  function handle(events) {
    for (const e of events) {
      art.event(e, st);
      if (mode !== 'play') continue; // the lobby backdrop is silent
      if (e.t === 'jump') { sounds.play(e.air ? 'air' : 'jump'); continue; }
      sounds.play(e.t);
      switch (e.t) {
        case 'go': big('CLIMB!', .9, true); $('#lead').textContent = ''; break;
        case 'round': $('#recap').hidden = true; lastCount = 0; meterDots(); $('#lead').textContent = ''; break;
        case 'hit': buzz(e.id, 40); if (e.by) buzz(e.by, 15); break;
        case 'stomp': buzz(e.id, 120); say(`🦶 ${playerOf(e.by).name} squashed ${playerOf(e.id).name}`); break;
        case 'burn': buzz(e.id, [60, 40, 60]); break;
        case 'die': buzz(e.id, [150, 60, 150]); say(e.by ? `🌋 ${playerOf(e.by).name} fed ${playerOf(e.id).name} to the lava` : `🌋 ${playerOf(e.id).name} melted`); if (e.by) buzz(e.by, [40, 40, 40]); break;
        case 'bombWarn': say(`👻 ${playerOf(e.by).name} bombs ${playerOf(e.target).name}`); buzz(e.target, 80); break;
        case 'roundEnd': {
          const w = playerOf(e.winner);
          sounds.play('win');
          lead(e.summit ? `👑 ${w.name} takes the crown!` : `👑 ${w.name} is the last one dry!`, 3.6);
          buzz(w.id, [80, 40, 80, 40, 200]);
          break;
        }
        case 'results': showResults(); break;
        case 'over': showChampion(); break;
      }
    }
  }

  function showResults() {
    const list = sim.standings(st).slice(0, 16), cols = list.length > 8 ? 2 : 1, w = playerOf(st.winner);
    $('#results-title').textContent = `ROUND ${st.round} OF ${st.rounds}`;
    $('#results-win').textContent = `👑 ${w.name}`;
    $('#results-win').style.color = w.color;
    const node = $('#result-list');
    node.style.setProperty('--rows', Math.ceil(list.length / cols));
    node.replaceChildren(...list.map((p, i) => {
      const li = gameElement('li'); li.style.setProperty('--c', p.color); li.style.setProperty('--n', i);
      li.append(gameElement('b', {text: i + 1}), gameElement('span', {text: p.name}), gameElement('em', {text: p.roundPts ? '+' + p.roundPts : ''}), gameElement('strong', {text: p.points}));
      return li;
    }));
    $('#recap').hidden = false;
    $('#lead').textContent = '';
  }
  function showChampion() {
    mode = 'over'; againAt = performance.now() + 1500;
    const [c, second, third] = sim.standings(st);
    for (const id of ['#hud', '#recap', '#paused']) $(id).hidden = true;
    $('#lead').textContent = $('#big').textContent = '';
    $('#champ-name').textContent = c.name; $('#champ-name').style.color = c.color;
    $('#champ-sub').textContent = `⭐ ${c.points}  ·  👑 ${c.wins}  ·  🌋 ${c.kosTotal} fed to the lava`;
    $('#r2').textContent = second ? `🥈 ${second.name} ⭐${second.points}` : '';
    $('#r3').textContent = third ? `🥉 ${third.name} ⭐${third.points}` : '';
    $('#champ').hidden = false;
    buzz(c.id, [100, 50, 100, 50, 200]);
  }

  // ---------- HUD ----------
  const board = Array.from({length: 4}, () => { const li = gameElement('li'); li.append(gameElement('b'), gameElement('span'), gameElement('b')); $('#board').append(li); return li; });
  const logRows = Array.from({length: 3}, () => { const li = gameElement('li'); $('#log').append(li); return li; });
  function meterDots() {
    for (const dot of dots) dot.remove();
    dots = st.players.map(p => { const dot = gameElement('b', {className: p.cpu ? 'cpu' : ''}); dot.style.setProperty('--c', p.color); $('#meter').append(dot); return dot; });
  }
  function hudSlow() {
    sim.standings(st).slice(0, 4).forEach((p, i) => {
      const li = board[i];
      li.style.setProperty('--c', p.color); li.classList.toggle('out', !p.alive);
      updateGameText(li.children[0], i + 1); updateGameText(li.children[1], p.name); updateGameText(li.children[2], p.points);
    });
    feed = feed.filter(f => f.until > performance.now());
    logRows.forEach((li, i) => { const f = feed.slice(-3)[i]; li.hidden = !f; if (f) updateGameText(li, f.text); });
  }
  // How close the lava is to the lowest Bobby still up.
  const danger = () => {
    let low = 1e9;
    for (const p of st.players) if (p.alive) low = Math.min(low, p.y);
    return low - st.lava;
  };
  function hud() {
    const alive = st.players.filter(p => p.alive).length, gap = danger();
    updateGameText($('#alive-n'), alive);
    updateGameText($('#round-n'), `ROUND ${st.round}/${st.rounds}`);
    const node = $('#gap');
    const rising = st.t > sim.CFG.lavaDelay && alive;
    updateGameText(node, rising ? `🌋 LAVA ${Math.max(0, Math.round(gap))}m BELOW` : '🌋 LAVA WAKING');
    node.classList.toggle('close', Boolean(rising) && gap < 5);
    $('#tide').style.height = Math.max(0, Math.min(100, st.lava / top * 100)) + '%';
    st.players.forEach((p, i) => { dots[i].hidden = !p.alive; dots[i].style.bottom = Math.min(100, p.y / top * 100) + '%'; });
    $('#ghosts').hidden = alive === st.players.length || st.phase !== 'play';
    if (!$('#recap').hidden) updateGameText($('#next-n'), Math.max(0, Math.ceil(st.timer)));
  }

  // ---------- the loop ----------
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const pads = controllers(), padMap = new Map();
    let jumpEdge = false, shoveEdge = false, pausePress = false;
    for (const pad of pads) {
      padMap.set(pad.index, pad);
      const is = held.get(pad.index) ?? {jump: true, shove: true, pause: true}; // a first reading counts as already held
      const a = Boolean(pad.buttons[0]?.pressed), x = Boolean(pad.buttons[2]?.pressed), p = Boolean(pad.buttons[9]?.pressed);
      if (a && !is.jump) jumpEdge = true;
      if (x && !is.shove) shoveEdge = true;
      if (p && !is.pause) pausePress = true;
      held.set(pad.index, {jump: a, shove: x, pause: p});
    }
    if (pausePress) pause();
    let step = dt;
    if (mode === 'menu') {
      lobbyRoster(pads);
      if (jumpEdge) start();
      else if (st.phase !== 'play' && st.phase !== 'countdown') st = sim.create([], {seed: Date.now() % 1e9});
      if (mode === 'menu') handle(sim.step(st, dt));
    } else if (mode === 'intro') {
      introLeft -= dt; updateGameText($('#rules-n'), Math.max(0, Math.ceil(introLeft)));
      if (jumpEdge || introLeft <= 0) beginRound();
      step = 0;
    } else if (mode === 'play') {
      if (paused) { step = 0; if (jumpEdge) pause(false); }
      else {
        for (const s of cast) {
          if (s.cpu) continue;
          const pad = padMap.get(s.index);
          if (!pad) { // phone dropped: a CPU takes the Bobby
            if (!s.away) { sim.setAuto(st, s.id, true); s.auto = s.away = true; }
            continue;
          }
          const x = pad.axes[0] || 0, y = pad.axes[1] || 0, jump = Boolean(pad.buttons[0]?.pressed), shove = Boolean(pad.buttons[2]?.pressed), dash = Boolean(pad.buttons[1]?.pressed);
          if (Math.abs(x) > .2 || Math.abs(y) > .2 || jump || shove || dash) { s.lastAct = now; if (s.auto) { s.auto = false; sim.setAuto(st, s.id, false); } }
          else if (!s.auto && now - s.lastAct > AFK * 1000) { s.auto = true; sim.setAuto(st, s.id, true); }
          s.away = false;
          if (!s.auto) sim.setInput(st, s.id, {x, y, jump, shove, dash});
        }
        for (let i = 0; i < fast && mode === 'play'; i++) handle(sim.step(st, dt));
      }
      if (mode === 'play' && !paused) {
        slow -= dt;
        if (slow <= 0) { slow = .25; hudSlow(); }
        hud();
        if (st.phase === 'countdown') {
          const n = Math.ceil(st.timer - .2);
          if (n !== lastCount && n <= 3 && n >= 1) { lastCount = n; big(String(n), .9); sounds.play('tick'); }
          $('#lead').textContent = `ROUND ${st.round}`;
        } else if (st.phase === 'play') sounds.music(Math.max(0, Math.min(1, 1 - danger() / 18)));
        if (bigUntil && now > bigUntil) { $('#big').textContent = ''; bigUntil = 0; }
        if (leadUntil && now > leadUntil && st.phase !== 'countdown') { $('#lead').textContent = ''; leadUntil = 0; }
      }
    } else if (mode === 'over') {
      step = 0;
      if (jumpEdge && now > againAt) again();
      else if (shoveEdge && now > againAt) leaveToLobby();
    }
    art.draw(st, step, now / 1000);
    requestAnimationFrame(frame);
  }

  window.__bobby = {get state() { return st; }, get mode() { return mode; }};
  options();
  toMenu();
  if (demo) start();
  requestAnimationFrame(frame);
})();

'use strict';

// The flow of a match: lobby, intro, rounds, results, champions. Rules live in sim.js, drawing in art.js, sound in audio.js.
(() => {
  const sim = window.turf;
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const lobbyN = Math.min(64, Number(params.get('lobby')) || 0);
  const demo = params.has('demo') ? Math.max(2, Math.min(64, Number(params.get('demo')) || 24)) : 0;
  const fast = Math.max(1, Math.min(8, Number(params.get('fast')) || 1));
  const roundSecs = Number(params.get('secs')) || 0;
  const palette = ['#65e7cb', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3', '#ff90bd'];
  const cpuNames = 'ZED BOB MAX LUNA PIP ROOK SABLE MOTH ACE BEA CAL DEX EVA FLO GUS HAL IVY JAX KAI LEO MIA NED OLA PAX QUIN RAY SKY TED UMA VIC WES XIA YUKI ZOE ABE BRO CID DOT ELI FAY GIL HUG ION JET KIT LOU MEG NAT OZZ RIO SAM TAZ VEE WYN ZIP JOY KAZ'.split(' ');
  const LAYOUT_ICON = {open: '⬜', pillars: '🏛', rivers: '🌊'};
  const sounds = window.turfAudio();
  const art = window.turfArt($('#stage'), sim);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let mode = 'menu', paused = false, st = null, cast = [], introLeft = 0, againAt = 0, last = performance.now(), names = null;
  let lastCount = 0, bigUntil = 0, leadUntil = 0, lenses = {}, lensAt = 0, hudAt = 0, bars = [];
  const keys = new Set(), tapped = new Set(), held = new Map(), seats = new Map(), padMap = new Map(), kb = {kb1: false, kb2: false}, seatById = new Map();

  // ---------- input ----------
  addEventListener('keydown', event => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code) && !event.target.closest?.('button, summary')) event.preventDefault();
    keys.add(event.code); tapped.add(event.code); // a tap shorter than a frame still counts
    sounds.resume();
    if (event.repeat) return;
    if (mode === 'menu') {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) kb.kb1 = true;
      if (['KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(event.code)) kb.kb2 = true;
    }
    if (event.code === 'Enter' && !event.target.closest?.('button, summary')) { if (mode === 'menu') start(); else if (mode === 'intro') beginPlay(); else if (mode === 'win') again(); }
    if (event.code === 'Escape' || event.code === 'KeyP') pause();
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', () => sounds.resume());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  function controllers() {
    const pads = gameControllerInputs();
    const has = code => Number(keys.has(code)), key = code => ({pressed: keys.has(code) || tapped.has(code)});
    if (kb.kb1) pads.push({index: 'kb1', axes: [has('ArrowRight') - has('ArrowLeft'), has('ArrowDown') - has('ArrowUp')], buttons: {0: key('Space'), 2: key('KeyQ')}});
    if (kb.kb2) pads.push({index: 'kb2', axes: [has('KeyD') - has('KeyA'), has('KeyS') - has('KeyW')], buttons: {0: key('KeyF'), 2: key('KeyE')}});
    return pads;
  }
  const phoneLabel = index => typeof index === 'number' ? window.couchJoinstick?.label(index) : undefined;
  function seatFor(pad) {
    let seat = seats.get(pad.index);
    if (!seat) { seat = {id: 'p' + seats.size, index: pad.index, order: seats.size, away: false}; seats.set(pad.index, seat); }
    const name = phoneLabel(pad.index) ?? (pad.index === 'kb1' ? 'KEYS' : pad.index === 'kb2' ? 'KEYS 2' : 'PAD ' + (Number(pad.index) + 1));
    seat.name = String(name).toUpperCase().slice(0, 10);
    seat.color = (typeof pad.index === 'number' && window.couchJoinstick?.profile(pad.index)?.accent) || palette[seat.order % 8];
    return seat;
  }
  const buzz = (seat, pattern) => { if (typeof seat?.index === 'number') window.couchJoinstick?.haptic(seat.index, pattern); };

  // ---------- lobby: teams as columns, so everyone sees their team before the start ----------
  const demoSeats = demo || lobbyN ? Array.from({length: demo || lobbyN}, (_, i) => ({id: 'd' + i, name: cpuNames[i % cpuNames.length], color: palette[i % 8], cpu: true, order: i})) : [];
  const lobbyList = pads => demo || lobbyN ? demoSeats : pads.map(seatFor).sort((a, b) => a.order - b.order);
  function pickNames() { names = sim.TEAMS.map(t => t.names[Math.floor(Math.random() * t.names.length)]); }
  function chip(seat, team) {
    const li = gameElement('li', {className: seat ? '' : 'cpu'});
    li.style.setProperty('--c', team.color); li.style.setProperty('--d', seat ? seat.color : '#fff');
    li.append(gameElement('span', {text: seat ? seat.name : '🤖 CPU'}));
    return li;
  }
  function lobbyRoster(pads) {
    const list = lobbyList(pads), signature = list.map(s => s.name + s.color).join('|');
    if ($('#teams').dataset.signature !== signature) {
      $('#teams').dataset.signature = signature;
      const pl = sim.plan(list.length), members = Array.from({length: pl.teams}, () => []);
      list.forEach((seat, i) => members[i % pl.teams].push(seat));
      $('#teams').style.setProperty('--n', pl.teams);
      $('#teams').replaceChildren(...members.map((m, k) => {
        const t = sim.TEAMS[k], li = gameElement('li'), ul = gameElement('ul'), rows = list.length ? pl.size : 0;
        li.style.setProperty('--c', t.color);
        const h = gameElement('h3', {className: 'p-' + t.pattern});
        h.append(gameElement('b', {text: names[k][1]}), gameElement('span', {text: names[k][0]}), gameElement('small', {text: m.length || ''}));
        ul.className = rows > 7 ? 'tight' : ''; if (rows > 12) ul.classList.add('two');
        for (let j = 0; j < rows; j++) ul.append(chip(m[j], t));
        li.append(h, ul);
        return li;
      }));
      updateGameText($('#count-n'), list.length);
      $('#hint').textContent = !list.length ? '📱 Scan to join · or press Space (arrows) / WASD on the keyboard' : pl.cpus ? '🤖 CPU buddies even out the teams' : '';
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
    for (const id of ['#hud', '#paused', '#round', '#champ', '#rules']) $(id).hidden = true;
    $('#menu').hidden = false; $('#big').textContent = $('#lead').textContent = '';
    document.body.classList.remove('racing', 'frenzy');
    delete $('#teams').dataset.signature;
    pickNames();
  }

  // ---------- starting a match ----------
  function start() {
    if (mode !== 'menu' && mode !== 'win') return;
    sounds.resume();
    let list = lobbyList(controllers());
    if (!list.length) { kb.kb1 = true; list = lobbyList(controllers()); }
    cast = list; seatById.clear();
    for (const s of cast) { s.away = false; seatById.set(s.id, s); }
    if (mode === 'win') pickNames();
    st = sim.create(cast.map(s => ({id: s.id, name: s.name, color: s.color, cpu: Boolean(s.cpu)})), {names, cfg: roundSecs ? {roundTime: roundSecs} : undefined});
    art.reset(st);
    buildBars();
    for (const id of ['#menu', '#round', '#champ', '#paused']) $(id).hidden = true;
    document.body.classList.add('racing'); document.body.classList.remove('frenzy');
    lastCount = 0;
    if (demo && !params.has('intro')) beginPlay();
    else { mode = 'intro'; introLeft = 6; $('#rules').hidden = false; $('#hud').hidden = true; }
  }
  function beginPlay() { mode = 'play'; $('#rules').hidden = true; $('#hud').hidden = false; roundBanner(); }
  function again() { if (performance.now() > againAt) start(); }
  function leaveToLobby() { if (window.couchJoinstick) window.couchJoinstick.backToLobby(); else toMenu(); }

  const clicked = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); action(); });
  clicked('#start', start);
  clicked('#rules-go', beginPlay);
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
  const pctText = v => Math.round(v * 100) + '%';
  function big(text, seconds, cls = '') {
    const node = $('#big');
    node.textContent = text; node.className = cls; void node.offsetWidth; node.classList.add('pop');
    bigUntil = performance.now() + seconds * 1000;
  }
  function lead(text, color, seconds = 2.6) {
    const node = $('#lead');
    node.replaceChildren(gameElement('b', {text}));
    if (color) node.firstChild.style.setProperty('--c', color);
    leadUntil = seconds ? performance.now() + seconds * 1000 : Infinity;
  }
  const roundBanner = () => lead(`ROUND ${st.round} · ${LAYOUT_ICON[st.layout]} ${st.layout.toUpperCase()}`, '#3ddc97', 0);

  // ---------- the top bar chart ----------
  function buildBars() {
    $('#bars').style.setProperty('--n', st.T);
    bars = st.teams.map(t => {
      const li = gameElement('li', {className: 'p-' + t.pattern});
      li.style.setProperty('--c', t.color);
      const small = gameElement('span', {className: 'nm'});
      li.title = t.name;
      const bar = gameElement('div', {className: 'bar'}), fill = gameElement('u');
      bar.append(fill);
      const pc = gameElement('b', {className: 'pc', text: '0%'});
      li.append(gameElement('span', {className: 'ic', text: t.icon}), small, pc, bar);
      return {li, small, fill, pc};
    });
    $('#bars').replaceChildren(...bars.map(b => b.li));
    $('#pips').replaceChildren(...Array.from({length: st.cfg.rounds}, () => gameElement('i')));
  }
  function hud() {
    const v = sim.view(st), domain = Math.min(1, 1.6 / v.teams.length);
    v.teams.forEach((t, k) => {
      const b = bars[k];
      updateGameText(b.pc, pctText(t.pct));
      b.fill.style.width = Math.min(100, t.pct / domain * 100) + '%';
      b.li.classList.toggle('lead', t.id === v.leader && v.phase === 'play');
      updateGameText(b.small, '★'.repeat(t.wins) + (t.buff > 0 ? '⚡' : ''));
    });
    [...$('#pips').children].forEach((pip, i) => {
      const r = v.results[i];
      pip.textContent = r ? v.teams[r.winner].icon : '';
      pip.classList.toggle('now', i === v.round - 1 && !r);
    });
    updateGameText($('#rnd-n'), `ROUND ${v.round}`);
    const left = v.phase === 'countdown' ? st.cfg.roundTime : Math.ceil(v.timeLeft);
    updateGameText($('#clock'), fmt(left));
    updateGameText($('#clock-sub'), v.frenzy && v.phase === 'play' ? '🔥 FRENZY' : '');
    document.body.classList.toggle('frenzy', v.frenzy && v.phase === 'play');
  }
  window.couchJoinstick?.describe(() => lenses);

  // ---------- events ----------
  const team = e => st.teams[e.team];
  function handle(events) {
    for (const e of events) {
      art.event(e);
      switch (e.t) {
        case 'round': $('#round').hidden = true; lastCount = 0; roundBanner(); document.body.classList.remove('frenzy'); break;
        case 'go': big('GO!', .8, 'go'); sounds.play('go'); lead(`ROUND ${st.round} · ${LAYOUT_ICON[st.layout]} ${st.layout.toUpperCase()}`, '#3ddc97', 2); break;
        case 'boost': sounds.play('boost'); break;
        case 'bombWarn': sounds.play('warn'); buzz(seatById.get(e.id), 30); break;
        case 'bomb': sounds.play('bomb'); buzz(seatById.get(e.id), [60, 40, 60]); break;
        case 'bump': sounds.play('bump'); buzz(seatById.get(e.a), 40); buzz(seatById.get(e.b), 40); break;
        case 'powerSpawn': sounds.play('spawn'); lead('⚡ POWER TILE!', '#ffd21f', 2.6); break;
        case 'power': {
          sounds.play('power');
          lead(`${team(e).icon} ${team(e).name} · ⚡ SPEED`, team(e).color, 2.6);
          for (const s of cast) { const p = st.players.find(x => x.id === s.id); if (p?.team === e.team) buzz(s, 80); }
          break;
        }
        case 'frenzy': sounds.play('frenzy'); big('FRENZY!', 1.4, 'word'); lead('🔥 BOMBS RECHARGE 2×', '#ff5a4a', 4); break;
        case 'roundEnd': roundEnd(e); break;
        case 'over': showChamp(); break;
      }
    }
  }

  function barRow(t, pct, win, domain) {
    const li = gameElement('li', {className: win ? 'win p-' + t.pattern : 'p-' + t.pattern});
    li.style.setProperty('--c', t.color);
    const bar = gameElement('div', {className: 'bar'}), u = gameElement('u');
    u.style.width = Math.min(100, pct / domain * 100) + '%'; bar.append(u);
    li.append(gameElement('span', {className: 'ic', text: t.icon}), bar, gameElement('em', {text: pctText(pct)}));
    return li;
  }
  function roundEnd(e) {
    sounds.play('round');
    document.body.classList.remove('frenzy');
    const v = sim.view(st), w = st.teams[e.winner], domain = Math.min(1, Math.max(...e.pct) * 1.15);
    $('#round-title').textContent = `ROUND ${e.round} · ${LAYOUT_ICON[v.results[e.round - 1].layout]}`;
    $('#round-win').textContent = `${w.icon} ${w.name.toUpperCase()}!`;
    $('#round-win').style.color = w.color;
    $('#round-rows').replaceChildren(...st.teams.map(t => [t, e.pct[t.id]]).sort((a, b) => b[1] - a[1]).map(([t, p]) => barRow(t, p, t.id === e.winner, domain)));
    $('#round-hist').replaceChildren(...Array.from({length: st.cfg.rounds}, (_, i) => {
      const r = v.results[i], li = gameElement('li', {className: r ? '' : 'next', text: r ? `${LAYOUT_ICON[r.layout]} ${st.teams[r.winner].icon}` : `R${i + 1}`});
      if (r) li.style.borderColor = st.teams[r.winner].color;
      return li;
    }));
    $('#round').hidden = false;
    $('#lead').textContent = '';
    hud();
  }

  function showChamp() {
    mode = 'win'; againAt = performance.now() + 1500;
    sounds.play('win');
    const v = sim.view(st), c = v.teams[v.champion];
    $('#round').hidden = true; $('#hud').hidden = true; $('#lead').textContent = $('#big').textContent = '';
    $('#champ-team').replaceChildren(`${c.icon} ${c.name.toUpperCase()}`, gameElement('span', {text: `${c.wins} round${c.wins === 1 ? '' : 's'} won`}));
    $('#champ-team').style.color = c.color;
    const cards = [];
    const card = (icon, who, what, color) => { const li = gameElement('li'); li.style.setProperty('--c', color); li.append(gameElement('span', {className: 'ic', text: icon}), gameElement('span', {className: 'who', text: who}), gameElement('span', {className: 'what', text: what})); cards.push(li); };
    const a = v.awards;
    if (a?.mvp) card('🎨', a.mvp.name, `MVP painter · ${a.mvp.painted} tiles`, c.color);
    if (a?.chaotic) card('🤪', a.chaotic.name, `Most chaotic · ${a.chaotic.bombs} bombs`, v.teams[a.chaotic.team].color);
    $('#awards').replaceChildren(...cards);
    $('#champ').hidden = false;
    art.burst();
  }

  // ---------- the loop ----------
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const t = now / 1000, pads = controllers();
    let boost = false, bomb = false, pausePress = false;
    padMap.clear();
    for (const pad of pads) {
      padMap.set(pad.index, pad);
      const is = held.get(pad.index) ?? {boost: true, bomb: true, pause: true}; // a first reading counts as already held
      const b = Boolean(pad.buttons[0]?.pressed), x = Boolean(pad.buttons[2]?.pressed), p = Boolean(pad.buttons[9]?.pressed);
      if (b && !is.boost) boost = true;
      if (x && !is.bomb) bomb = true;
      if (p && !is.pause) pausePress = true;
      is.boost = b; is.bomb = x; is.pause = p; held.set(pad.index, is);
    }
    if (pausePress) pause();
    if (mode === 'menu') {
      lobbyRoster(pads);
      if (boost && pads.length) start();
    } else if (mode === 'intro') {
      introLeft -= dt; updateGameText($('#rules-n'), Math.max(0, Math.ceil(introLeft)));
      if (boost || introLeft <= 0) beginPlay();
    } else if (mode === 'play' || mode === 'win') {
      if (paused) { if (boost) pause(false); }
      else {
        for (const s of cast) {
          if (s.cpu) continue;
          const pad = padMap.get(s.index);
          if (pad) { sim.setInput(st, s.id, {x: pad.axes[0] || 0, y: pad.axes[1] || 0, boost: Boolean(pad.buttons[0]?.pressed), bomb: Boolean(pad.buttons[2]?.pressed)}); s.away = false; }
          else if (!s.away) { sim.setAuto(st, s.id, true); s.away = true; }
        }
        if (mode === 'play') for (let i = 0; i < fast; i++) handle(sim.step(st, dt));
        if (st.phase === 'countdown') {
          const n = Math.ceil(st.cd);
          if (n !== lastCount && n <= 3 && n >= 1) { lastCount = n; big(String(n), .9); sounds.play('tick'); }
        }
        if (now > hudAt) { hudAt = now + 100; hud(); }
        if (st.phase === 'play' && st.timeLeft < 3.05 && st.timeLeft > 0 && Math.ceil(st.timeLeft) !== lastCount) { lastCount = Math.ceil(st.timeLeft); sounds.play('low'); }
        if (leadUntil && leadUntil !== Infinity && performance.now() > leadUntil) { $('#lead').textContent = ''; leadUntil = 0; }
        if (bigUntil && performance.now() > bigUntil) { $('#big').textContent = ''; bigUntil = 0; }
        if (now > lensAt) {
          lensAt = now + 250; lenses = {};
          for (const s of cast) if (typeof s.index === 'number') lenses[s.index] = sim.lens(st, s.id);
        }
      }
      if (mode === 'win') { if (boost && now > againAt) again(); else if (bomb && now > againAt) leaveToLobby(); }
    }
    if (st) art.draw(st, paused || mode === 'intro' ? 0 : dt, t);
    else { const c = $('#stage').getContext('2d'); c.fillStyle = '#0a0c24'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); }
    tapped.clear();
    requestAnimationFrame(frame);
  }

  window.__turf = {get state() { return st; }, get mode() { return mode; }, art, seats, sim};
  pickNames();
  if (demo) { $('#menu').hidden = true; start(); } else toMenu();
  requestAnimationFrame(frame);
})();

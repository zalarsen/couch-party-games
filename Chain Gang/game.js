'use strict';

// The flow of a match: lobby, intro, stages, results, winner. Rules and physics live in sim.js, drawing in art.js, sound in audio.js.
(() => {
  const sim = window.chaingang;
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const lobbyN = Math.min(60, Number(params.get('lobby')) || 0);
  const demo = params.has('demo') ? Math.max(2, Math.min(60, Number(params.get('demo')) || 12)) : 0;
  const fast = Math.max(1, Math.min(8, Number(params.get('fast')) || 1));
  const startStage = Math.max(1, Number(params.get('stage')) || 1);
  const palette = ['#65e7cb', '#ff90bd', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3'];
  const cpuNames = 'ZED BOB MAX LUNA PIP ROOK SABLE MOTH ACE BEA CAL DEX EVA FLO GUS HAL IVY JAX KAI LEO MIA NED OLA PAX QUIN RAY SKY TED UMA VIC WES XIA YUKI ZOE ABE BRO CID DOT ELI FAY GIL HUG ION JET KIT LOU MEG NAT OZZ'.split(' ');
  const sounds = window.chainAudio();
  const art = window.chainArt($('#stage'), sim);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let mode = 'menu', paused = false, st = null, cast = [], introLeft = 0, winAt = 0, againAt = 0, podium = [], last = performance.now();
  let slow = 0, lastCount = 0, bigUntil = 0, leadUntil = 0, feed = [], lenses = {}, lensAt = 0, nActive = 0;
  const keys = new Set(), held = new Map(), seats = new Map(), padMap = new Map(), kb = {kb1: false, kb2: false};
  const seatById = new Map();

  // ---------- input ----------
  addEventListener('keydown', event => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code) && !event.target.closest?.('button, summary')) event.preventDefault();
    keys.add(event.code);
    sounds.resume();
    if (event.repeat) return;
    if (mode === 'menu') {
      if (['Space', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.code)) kb.kb1 = true;
      if (['KeyA', 'KeyD', 'KeyW'].includes(event.code)) kb.kb2 = true;
    }
    if (event.code === 'Enter' && !event.target.closest?.('button, summary')) { if (mode === 'menu') start(); else if (mode === 'intro') beginRace(); else if (mode === 'win') again(); }
    if (event.code === 'Escape' || event.code === 'KeyP') pause();
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', () => sounds.resume());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  function controllers() {
    const pads = gameControllerInputs();
    const has = code => Number(keys.has(code)), key = code => ({pressed: keys.has(code)});
    if (kb.kb1) pads.push({index: 'kb1', axes: [has('ArrowRight') - has('ArrowLeft')], buttons: {0: {pressed: keys.has('Space') || keys.has('ArrowUp')}, 2: key('KeyQ')}});
    if (kb.kb2) pads.push({index: 'kb2', axes: [has('KeyD') - has('KeyA')], buttons: {0: key('KeyW'), 2: key('KeyQ')}});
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

  // ---------- lobby ----------
  const demoSeats = demo || lobbyN ? Array.from({length: demo || lobbyN}, (_, i) => ({id: 'd' + i, name: cpuNames[i % cpuNames.length] + (i >= cpuNames.length ? 2 : ''), color: palette[i % 8], cpu: true, order: i})) : [];
  const lobbyList = pads => demo || lobbyN ? demoSeats : pads.map(seatFor).sort((a, b) => a.order - b.order);
  // The same pairing the sim does: join order, an odd one out gets a CPU buddy, and there are always two pairs.
  function pairUp(list) {
    const all = list.slice();
    if (all.length % 2) all.push(null);
    while (all.length < 4) all.push(null);
    const out = [];
    for (let i = 0; i < all.length; i += 2) out.push([all[i], all[i + 1]]);
    return out;
  }
  function chip(seat) {
    if (!seat) return [gameElement('span', {text: '🤖 CPU'})];
    const dot = gameElement('i'); dot.style.setProperty('--d', seat.color);
    return [dot, gameElement('span', {text: seat.name})];
  }
  function lobbyRoster(pads) {
    const list = lobbyList(pads), signature = list.map(s => s.name + s.color).join('|');
    if ($('#roster').dataset.signature !== signature) {
      $('#roster').dataset.signature = signature;
      const pairs = pairUp(list);
      $('#roster').classList.toggle('dense', pairs.length > 8);
      $('#roster').replaceChildren(...pairs.map(([a, b], n) => {
        const li = gameElement('li', {className: !a || !b ? 'cpu' : ''});
        li.style.setProperty('--c', art.pairColor(n));
        li.append(...chip(a), gameElement('b', {text: '⛓'}), ...chip(b));
        return li;
      }));
      updateGameText($('#count-n'), list.length);
      $('#hint').textContent = !list.length ? '📱 Scan to join · or press Space (arrows) / A D W on the keyboard' : list.length % 2 ? '🤖 The odd one out gets a CPU buddy' : '';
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
    for (const id of ['#hud', '#paused', '#cuts', '#champ', '#rules']) $(id).hidden = true;
    $('#menu').hidden = false; $('#big').textContent = $('#lead').textContent = '';
    document.body.classList.remove('racing');
    delete $('#roster').dataset.signature;
  }

  // ---------- starting a match ----------
  function start() {
    if (mode !== 'menu' && mode !== 'win') return;
    sounds.resume();
    let list = lobbyList(controllers());
    if (!list.length) { kb.kb1 = true; list = lobbyList(controllers()); }
    cast = list; seatById.clear(); feed = [];
    for (const s of cast) { s.away = false; seatById.set(s.id, s); }
    st = sim.create(cast.map(s => ({id: s.id, name: s.name, color: s.color, cpu: Boolean(s.cpu)})), {});
    if (startStage > 1) for (let i = 0; i < 90000 && st.stage < startStage && !st.over; i++) sim.step(st, .05);
    art.reset(st, true);
    for (const s of cast) s.p = st.players.find(p => p.id === s.id);
    for (const id of ['#menu', '#cuts', '#champ', '#paused']) $(id).hidden = true;
    document.body.classList.add('racing');
    lastCount = 0; slow = 0; $('#clock').classList.remove('late');
    if (demo && !params.has('intro')) beginRace();
    else { mode = 'intro'; introLeft = 6; $('#rules').hidden = false; $('#hud').hidden = true; }
  }
  function beginRace() {
    mode = 'play'; $('#rules').hidden = true; $('#hud').hidden = false;
    stageBanner();
  }
  function again() { if (performance.now() > againAt) start(); }
  function leaveToLobby() { if (window.couchJoinstick) window.couchJoinstick.backToLobby(); else toMenu(); }

  const clicked = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); action(); });
  clicked('#start', start);
  clicked('#rules-go', beginRace);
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
  const fmtT = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
  const nameOf = pc => `${pc.players[0].name} & ${pc.players[1].name}`;
  function activeCount() { let n = 0; for (const pc of st.pairs) if (!pc.out) n++; return n; }
  function stageText() {
    const n = activeCount();
    if (st.final) return `🏆 FINAL · ${n} pairs`;
    if (st.pairs.length <= 4) return `STAGE ${st.stage} of 3 · ${n} pairs · points count`;
    return `STAGE ${st.stage} · ${n} pairs · ${st.keep} advance`;
  }
  function stageBanner() { $('#lead').textContent = stageText(); leadUntil = Infinity; }
  function big(text, seconds, go) {
    const node = $('#big');
    node.textContent = text; node.classList.toggle('go', Boolean(go)); node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop');
    bigUntil = performance.now() + seconds * 1000;
  }
  function say(line, icon) { feed.push({text: icon + ' ' + line, until: performance.now() + 7000}); if (feed.length > 6) feed.shift(); }

  // ---------- events ----------
  const pairOf = id => st.players.find(p => p.id === id).pair;
  const isTop = pair => art.rankOf[pair] <= 3 || pair === art.focus;
  function handle(events) {
    for (const e of events) {
      art.event(e);
      switch (e.t) {
        case 'stage': $('#cuts').hidden = true; stageBanner(); lastCount = 0; $('#clock').classList.remove('late'); break;
        case 'go': big('GO!', .8, true); sounds.play('go'); leadUntil = performance.now() + 900; break;
        case 'jump': if (isTop(pairOf(e.id))) sounds.play('jump'); break;
        case 'pad': if (isTop(pairOf(e.id))) sounds.play('boing'); break;
        case 'kill': if (isTop(e.pair)) sounds.play('kill'); if (art.rankOf[e.pair] <= 5) say(e.line, '💀'); buzz(seatById.get(e.id), [60, 40, 60]); break;
        case 'crumble': if (e.pair === art.focus) sounds.play('crumble'); break;
        case 'gate': if (e.pair === art.focus) sounds.play('gate'); if (art.rankOf[e.pair] <= 5) say(e.line, '🤝'); break;
        case 'checkpoint': if (e.pair === art.focus) sounds.play('checkpoint'); break;
        case 'finish': sounds.play('finish'); say(e.line, '🏁'); break;
        case 'bonk': {
          say(e.line, '⚓');
          const spec = $('#spec'); spec.classList.remove('flash'); void spec.offsetWidth; spec.classList.add('flash');
          break;
        }
        case 'stageEnd': stageEnd(e); break;
        case 'over': say(e.line, '🏆'); break;
      }
    }
  }
  art.onLand = (i, strength, rank) => { if (rank <= 3 && strength > .15) sounds.play('land'); };
  art.onAnvil = i => { sounds.play('anvil'); buzz(seatById.get(st.players[i].id), [120, 60, 120]); };

  function stageEnd(e) {
    $('#big').textContent = '';
    if (e.over) { winAt = performance.now() + 2600; $('#lead').textContent = `🏆 ${nameOf(st.pairs[st.winnerPair])} win!`; leadUntil = Infinity; sounds.play('win'); return; }
    if (e.cut.length) { sounds.play('cut'); say(`${e.cut.length} pairs are cut!`, '✂'); }
    const view = sim.view(st), n = view.standings.length, small = st.pairs.length <= 4, cols = n > 24 ? 3 : n > 10 ? 2 : 1;
    $('#cuts-title').textContent = `STAGE ${st.stage} RESULTS`;
    $('#cuts-sub').textContent = small ? '⭐ Points so far' : `✓ ${n - e.cut.length} advance · ✂ ${e.cut.length} cut`;
    const list = $('#cut-list');
    list.style.setProperty('--cols', cols); list.style.setProperty('--rows', Math.ceil(n / cols));
    $('#cuts').style.setProperty('--w', ['34rem', '64rem', '92rem'][cols - 1]);
    const stamps = ['CUT!', 'SNIPPED', 'BYE!', 'OOF', 'SO LONG', 'NEXT!'];
    let cutN = 0;
    list.replaceChildren(...view.standings.map((s, i) => {
      const pc = st.pairs[s.pair], out = e.cut.includes(s.pair);
      const li = gameElement('li', {className: out ? 'out' : ''});
      li.style.setProperty('--c', art.pairColor(pc.id)); li.style.setProperty('--n', out ? cutN++ : 0);
      const time = s.finished ? fmtT(s.time) : Math.round(Math.min(1, s.progress / st.course.finishX) * 100) + '%';
      li.append(gameElement('b', {text: i + 1}), gameElement('i', {text: small ? '⭐' : out ? '✗' : '✓'}), gameElement('span', {text: nameOf(pc)}), gameElement('em', {text: small ? `${time} · ${s.points}★` : time}));
      if (out) li.append(gameElement('u', {text: stamps[(pc.id * 5 + 1) % stamps.length]}));
      return li;
    }));
    $('#cuts').hidden = false;
    $('#lead').textContent = ''; leadUntil = 0;
  }

  function showWinner() {
    mode = 'win'; againAt = performance.now() + 1500;
    const view = sim.view(st), w = st.winnerPair, small = st.pairs.length <= 4;
    const rest = view.standings.filter(s => s.pair !== w).sort((a, b) => small ? b.points - a.points || a.rank - b.rank : a.rank - b.rank).slice(0, 2);
    podium = [{pair: w}, ...rest.map(s => ({pair: s.pair}))];
    for (const id of ['#hud', '#cuts', '#paused']) $(id).hidden = true;
    $('#lead').textContent = $('#big').textContent = '';
    $('#champ-names').textContent = nameOf(st.pairs[w]);
    $('#champ-names').style.textShadow = `0 0 .35em ${art.pairColor(w)}, 0 .06em 0 #000`;
    $('#champ').hidden = false;
    $('#lobby').hidden = false;
    art.burst();
  }

  // ---------- the HUD ----------
  const ladder = Array.from({length: 5}, () => { const li = gameElement('li'); li.append(gameElement('b', {text: ''}), gameElement('b'), gameElement('em')); $('#ladder').append(li); return li; });
  const logRows = Array.from({length: 3}, () => { const li = gameElement('li'); $('#log').append(li); return li; });
  function hudSlow() {
    art.rank();
    const leader = st.pairs[art.order[0]];
    ladder.forEach((li, i) => {
      const pc = i < art.orderN ? st.pairs[art.order[i]] : null;
      li.hidden = !pc;
      if (!pc) return;
      li.style.setProperty('--c', art.pairColor(pc.id));
      li.classList.toggle('done', pc.finished);
      const gap = Math.max(0, Math.round((leader.finished ? st.course.finishX : leader.progress) - pc.progress));
      updateGameText(li.children[0], i + 1);
      updateGameText(li.children[1], nameOf(pc));
      updateGameText(li.children[2], pc.finished ? '✓ ' + fmtT(pc.finishT) : i === 0 ? '▶ LEAD' : `▲ ${gap}m`);
    });
    const now = performance.now();
    feed = feed.filter(f => f.until > now);
    const shown = feed.slice(-3);
    logRows.forEach((li, i) => { const f = shown[shown.length - 3 + i]; li.hidden = !f; if (f) updateGameText(li, f.text); });
    // humans hear about a stretched rope in their hand
    for (const s of cast) if (typeof s.index === 'number' && s.p.tension > .7 && now > (s.hapAt ?? 0)) { buzz(s, 25); s.hapAt = now + 700; }
    if (now > lensAt) {
      lensAt = now + 250; lenses = {};
      for (const s of cast) if (typeof s.index === 'number') lenses[s.index] = sim.lens(st, s.id);
    }
    if (st.phase !== 'results') nActive = activeCount();
    const racing = st.phase === 'race';
    $('#spec').hidden = !(racing && (st.finishCount > 0 || nActive < st.pairs.length));
  }
  window.couchJoinstick?.describe(() => lenses);

  function hud() {
    updateGameText($('#stg-n'), st.final ? 'FINAL' : `STAGE ${st.stage}`);
    const left = st.phase === 'race' ? Math.max(0, Math.ceil(st.stageTimeLeft)) : Math.ceil(st.stageTimeLeft);
    updateGameText($('#clock'), fmt(left));
    $('#clock').classList.toggle('late', st.phase === 'race' && left <= 15);
    updateGameText($('#fin-n'), `${st.finishCount} / ${nActive}`);
    updateGameText($('#fin-cut'), st.final ? '🏆 first home wins' : st.pairs.length <= 4 ? '⭐ most points wins' : `✂ top ${st.keep} advance`);
    const grace = st.graceLeft !== null && st.phase === 'race' && st.graceLeft > 0;
    $('#grace').hidden = !grace;
    if (grace) updateGameText($('#grace-n'), Math.ceil(st.graceLeft));
  }

  // ---------- the loop ----------
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    const t = now / 1000, pads = controllers();
    let jump = false, bonk = false, pausePress = false;
    padMap.clear();
    for (const pad of pads) {
      padMap.set(pad.index, pad);
      const is = held.get(pad.index) ?? {jump: true, bonk: true, pause: true, x: false, y: false}; // a first reading counts as already held
      const j = Boolean(pad.buttons[0]?.pressed), b = Boolean(pad.buttons[2]?.pressed), p = Boolean(pad.buttons[9]?.pressed);
      if (j && !is.jump) jump = true;
      if (b && !is.bonk) bonk = true;
      if (p && !is.pause) pausePress = true;
      is.jump = j; is.bonk = b; is.pause = p; held.set(pad.index, is);
    }
    if (pausePress) pause();
    if (mode === 'menu') {
      lobbyRoster(pads);
      if (jump && pads.length) start();
    } else if (mode === 'intro') {
      introLeft -= dt; updateGameText($('#rules-n'), Math.max(0, Math.ceil(introLeft)));
      if (jump || introLeft <= 0) beginRace();
    } else if (mode === 'play') {
      if (paused) { if (jump) pause(false); }
      else {
        for (const s of cast) {
          if (s.cpu) continue;
          const pad = padMap.get(s.index);
          if (pad) { sim.setInput(st, s.id, {x: pad.axes[0] || 0, jump: Boolean(pad.buttons[0]?.pressed), bonk: Boolean(pad.buttons[2]?.pressed)}); s.away = false; }
          else if (!s.away) { sim.setAuto(st, s.id, true); s.away = true; }
        }
        if (!st.over || st.phase !== 'over') for (let i = 0; i < fast; i++) handle(sim.step(st, dt));
        slow -= dt;
        if (slow <= 0) { slow = .2; hudSlow(); }
        hud();
        if (st.phase === 'countdown') {
          const n = Math.ceil(-st.t);
          if (n !== lastCount && n <= 3 && n >= 1) { lastCount = n; big(String(n), .9); sounds.play('tick'); }
        }
        if (st.phase === 'race' && st.t > 1.2 && leadUntil !== Infinity && now > leadUntil) $('#lead').textContent = '';
        if (st.phase === 'race' && leadUntil === Infinity && st.t > 1.5) { $('#lead').textContent = ''; leadUntil = 0; }
        if (bigUntil && performance.now() > bigUntil) { $('#big').textContent = ''; bigUntil = 0; }
        if (st.over && winAt && performance.now() > winAt) { winAt = 0; showWinner(); }
      }
    } else if (mode === 'win') {
      if (jump && now > againAt) again();
      else if (bonk && now > againAt) leaveToLobby();
    }
    if (st) {
      if (mode === 'win') art.winner(podium, t, dt);
      else art.draw(st, paused || mode === 'intro' ? 0 : dt, t);
    }
    else { const c = $('#stage').getContext('2d'); c.fillStyle = '#14123a'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); }
    requestAnimationFrame(frame);
  }

  window.__chain = {get state() { return st; }, get mode() { return mode; }, art, seats};
  $('#lobby').hidden = false;
  if (demo) { $('#menu').hidden = true; start(); } else toMenu();
  requestAnimationFrame(frame);
})();

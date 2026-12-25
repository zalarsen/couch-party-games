'use strict';

// The flow of a match on the TV: lobby, rounds, reveal, scores, champion. Rules live in sim.js, backdrop in art.js, sound in audio.js.
(() => {
  const sim = window.krillion;
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const num = (key, fallback, lo, hi) => Math.max(lo, Math.min(hi, Number(params.get(key)) || fallback));
  const demo = params.has('demo') ? num('demo', 4, 2, 8) : 0;
  const keysN = params.has('keys') ? (Number(params.get('keys')) > 1 ? num('keys', 3, 2, 8) : 3) : 0;
  const fast = params.has('fast') ? num('fast', 4, 1, 12) : 1;
  const palette = ['#65e7cb', '#ff90bd', '#ffda74', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3'];
  const SAME = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const botYes = params.get('votes') === 'no' ? 0 : .8;   // ?votes=no makes bots ban every lone answer (debug)
  const botNames = ['LUNA', 'ZED', 'PIP', 'MOTH', 'ROOK', 'SABLE', 'BEA', 'CAL'];
  const sounds = window.krillionAudio();
  const art = window.krillionArt($('#sky'));
  const LABELS = {normal: ['COMMON', 'RARE', 'UNIQUE', 'KRILLION'], double: ['COMMON', 'RARE', 'UNIQUE', 'KRILLION'], speed: ['COMMON', 'RARE', 'UNIQUE', 'KRILLION'], crowd: ['LONER', 'SMALL', 'CROWD', 'MEGA CROWD']};
  const KIND_TEXT = {normal: '', double: '✌️ DOUBLE WEIRD · 2× POINTS', crowd: '👯 CROWD PLEASER · MATCH THE CROWD', speed: '⚡ SPEED ROUND · 10 SECONDS'};
  const SUB = {normal: 'Be one in a krillion', double: 'Double points for the weirdest!', crowd: 'Give the answer most people will!', speed: 'Quick, quick, quick!'};
  const BANNER = {normal: 'Rarest answer wins', double: 'DOUBLE WEIRD · 2× points', crowd: 'CROWD PLEASER · match the crowd', speed: 'SPEED ROUND · 10 seconds'};
  const TIER = {common: 0, rare: 1, unique: 2, krillion: 3, banned: 0};
  $('#logo-krill').innerHTML = window.krillionArt.krill('#ff5fa2');

  let mode = 'lobby', paused = false, st = null, cast = [], rounds = 8, last = performance.now(), focusId = null, autoAt = 0, seed = 0, brand = Math.random;
  let holdAuto = false, emptyAt = 0, lenses = {}, scoreAnim = null, hintNote = '', hintUntil = 0, prevPhase = '', prevSub = '';
  const seats = new Map(), byIndex = new Map(), held = new Set();
  const cardEls = new Map(), tokenEls = new Map();

  // ---------- seats ----------
  const phoneName = index => [...String(window.couchJoinstick?.label(index) ?? '').replace(/[\p{Cf}\p{Cc}]/gu, '').trim().toUpperCase()].slice(0, 12).join('') || 'PLAYER';
  function addSeat(key, kind, index, name) {
    if (seats.size >= 8 || seats.has(key)) return seats.get(key);
    const seat = {key, kind, index, id: 's' + seats.size, order: seats.size, name, ready: false, away: false, accent: null, color: palette[seats.size % 8]};
    seats.set(key, seat);
    if (typeof index === 'number') byIndex.set(index, seat);
    return seat;
  }
  const reorder = () => [...seats.values()].forEach((s, i) => { s.order = i; s.id = 's' + i; });
  if (demo) for (let i = 0; i < demo; i++) addSeat('bot' + i, 'bot', 'bot' + i, botNames[i]);
  if (keysN) for (let i = 0; i < keysN; i++) addSeat('kb' + i, 'kb', 'kb' + i, 'KEYS ' + (i + 1));

  // Every player gets a distinct colour: a profile accent is kept unless an earlier seat already has it (phones that kept the default look alike), then the palette by seat order.
  function uniqueColors() {
    const used = [];
    for (const seat of [...seats.values()].sort((a, b) => a.order - b.order)) {
      let c = seat.accent && !used.some(u => SAME(u, seat.accent)) ? seat.accent : palette[seat.order % 8];
      if (used.some(u => SAME(u, c))) c = palette.find(p => !used.some(u => SAME(u, p))) || c;
      seat.color = c; used.push(c);
    }
  }
  function syncPhones() {
    const present = new Set();
    // join order = relay seat number (pad indexes follow the order phones reconnected when the game loaded)
    const slotOf = pad => window.couchJoinstick?.slot?.(pad.index) ?? pad.index;
    for (const pad of gameControllerInputs().slice().sort((a, b) => slotOf(a) - slotOf(b))) if (typeof pad.index === 'number' && window.couchJoinstick?.reserved(pad.index)) present.add(pad.index);
    for (const index of present) {
      let seat = byIndex.get(index);
      if (!seat && mode === 'lobby') { seat = addSeat('ph' + index, 'phone', index, phoneName(index)); if (seat) sounds.play('join'); }
      if (seat) {
        seat.name = phoneName(index);
        const accent = window.couchJoinstick?.profile(index)?.accent;
        if (accent) seat.accent = accent;
      }
    }
    if (mode === 'lobby') uniqueColors();
    for (const seat of [...seats.values()]) {
      if (seat.kind !== 'phone') continue;
      seat.away = !present.has(seat.index);
      if (seat.away && mode === 'lobby') { seats.delete(seat.key); byIndex.delete(seat.index); reorder(); }
    }
  }
  const seatById = id => cast.find(s => s.id === id);

  // ---------- phone messages and descriptions ----------
  window.couchJoinstick?.onStudioMessage((index, msg) => {
    const seat = byIndex.get(index);
    if (!seat || !msg) return;
    if (msg.type === 'ready' && mode === 'lobby') { seat.ready = true; sounds.play('lock'); return; }
    if (mode !== 'play' || !st || !cast.includes(seat)) return;
    if (msg.type === 'submit') submit(seat, msg.text);
    // a vote must name the group it judges: a late tap for the previous group must not count for this one
    else if (msg.type === 'vote' && !paused && st.phase === 'vote' && msg.id === 'v' + st.queue[st.cur]?.id) sim.command(st, {type: 'vote', id: seat.id, ok: msg.ok === true});
  });
  function submit(seat, text) {
    if (paused) return {ok: false, hint: 'Paused'};
    const result = sim.command(st, {type: 'submit', id: seat.id, text});
    if (result.ok) { delete st.hints?.[seat.id]; sounds.play('lock'); } else sim.setHint(st, seat.id, result.hint || 'Try again', text);
    return result;
  }
  function describe() {
    const out = {_default: {answer: {mode: 'wait', emoji: '📺', text: mode === 'lobby' ? 'Watch the TV' : 'Game in progress', sub: mode === 'lobby' ? 'The game is full' : "Krillion is being played. You'll be in the next game"}}};
    for (const seat of seats.values()) {
      if (seat.kind !== 'phone') continue;
      const team = {name: seat.name, color: seat.color};
      if (mode === 'lobby') out[seat.index] = {answer: {mode: 'ready', id: 'lobby', team, prompt: 'Tap when you are ready', ready: seat.ready}};
      else if (mode === 'play' && st && cast.includes(seat)) {
        const lens = sim.lens(st, seat.id);
        if (paused) { Object.assign(lens.answer, {locked: true, hint: 'Paused'}); delete lens.answer.hintFor; }
        out[seat.index] = lens;
      } else if (mode === 'final') out[seat.index] = {answer: {mode: 'wait', emoji: '🏆', text: 'Thanks for playing!', sub: 'Look at the TV', team}};
      else out[seat.index] = {answer: {mode: 'wait', emoji: '📺', text: 'Game in progress', sub: "You'll be in the next game", team}};
    }
    return out;
  }
  window.couchJoinstick?.describe(() => lenses);
  const buzz = (seat, pattern) => { if (typeof seat?.index === 'number') window.couchJoinstick?.haptic(seat.index, pattern); };

  // ---------- keyboard players ----------
  const dock = $('#dock');
  if (keysN) {
    dock.hidden = false;
    for (const seat of seats.values()) if (seat.kind === 'kb') {
      const row = gameElement('label'), input = gameElement('input'), name = gameElement('b', {text: seat.name});
      row.style.setProperty('--d', seat.color); input.placeholder = 'answer, then Enter'; input.maxLength = 40; input.dataset.id = seat.key; input.autocomplete = 'off';
      const yes = gameElement('button', {text: '👍'}), no = gameElement('button', {text: '👎'});
      for (const [button, ok] of [[yes, true], [no, false]]) button.addEventListener('click', () => { if (st && st.phase === 'vote') sim.command(st, {type: 'vote', id: seat.id, ok}); });
      row.append(name, input, yes, no); dock.append(row);
    }
    dock.addEventListener('keydown', event => {
      const input = event.target;
      if (event.key !== 'Enter' || input.tagName !== 'INPUT' || !st || mode !== 'play') return;
      event.preventDefault();
      const result = submit(seats.get(input.dataset.id), input.value);
      input.placeholder = result.ok ? '✓ ' + result.text : result.hint; if (result.ok) input.value = '';
    });
  }

  // ---------- input ----------
  const typing = event => event.target.closest?.('input, textarea');
  addEventListener('keydown', event => {
    sounds.resume();
    if (typing(event) && event.code !== 'Escape') return;
    if (event.repeat) return;
    if (event.code === 'Enter' && !event.target.closest?.('button, a')) { if (mode === 'lobby') start(); else if (mode === 'final') again(); else if (mode === 'play') skip(); }
    if (event.code === 'Space' && mode === 'play' && !event.target.closest?.('button, a')) { event.preventDefault(); skip(); }
    if (event.code === 'Escape' || event.code === 'KeyP') pause();
    if (event.code === 'KeyJ' && mode === 'play' && st && !paused) sim.command(st, {type: 'host', op: st.queue[st.cur]?.ids.length > 1 && !sim.mergeHint(st) ? 'split' : 'merge'});
  });
  addEventListener('pointerdown', () => sounds.resume());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  function skip() { if (st && !paused && st.phase !== 'answer' && st.phase !== 'vote') sim.command(st, {type: 'skip'}); }
  const clicked = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); sounds.resume(); action(); });
  clicked('#start', start);
  clicked('#again', again);
  clicked('#lobby-btn', () => window.couchJoinstick ? window.couchJoinstick.backToLobby() : toLobby());
  clicked('#resume', () => pause(false));
  clicked('#quit', toLobby);
  clicked('#len8', () => setRounds(8));
  clicked('#len5', () => setRounds(5));
  function setRounds(n) { rounds = n; $('#len8').setAttribute('aria-pressed', n === 8); $('#len5').setAttribute('aria-pressed', n === 5); sounds.play('click'); }
  $('#sound').addEventListener('click', event => {
    const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', on);
    event.currentTarget.textContent = on ? '🔊' : '🔇';
    sounds.mute(!on);
  });
  function pause(value = !paused) {
    if (mode !== 'play') return;
    paused = value; $('#paused').hidden = !paused;
    if (st) st.hints = {};   // a bounce hint never survives a pause
    if (!paused) { holdAuto = false; $('#paused-title').textContent = 'Paused'; }
  }
  // One player left (everyone else dropped) cannot judge or be matched: the game waits for a phone to come back, then gives up and returns to the lobby.
  function watchPlayers(now) {
    const live = cast.filter(s => !s.away).length;
    if (live >= 2) { if (holdAuto) pause(false); emptyAt = 0; return; }
    if (!paused) { pause(true); holdAuto = true; $('#paused-title').textContent = 'Waiting for players…'; }
    if (holdAuto) { emptyAt ||= now; if (now - emptyAt > 60000) { emptyAt = 0; toLobby(); } }
  }

  // ---------- screens ----------
  const screens = ['#lobby', '#game', '#scores', '#final'];
  const show = id => { for (const s of screens) $(s).hidden = s !== id; };
  function toLobby() {
    mode = 'lobby'; paused = false; holdAuto = false; emptyAt = 0; $('#paused-title').textContent = 'Paused'; st = null; cast = []; $('#paused').hidden = true; show('#lobby');
    for (const seat of seats.values()) seat.ready = false;
    if (demo || keysN) for (const seat of seats.values()) seat.away = false;
    document.body.dataset.kind = 'normal'; art.speed = 1;
  }
  function start() {
    sounds.resume();
    syncPhones();
    const list = [...seats.values()].sort((a, b) => a.order - b.order);
    if (list.length < 2) { note('Need at least 2 players'); sounds.play('bounce'); return; }
    if (mode !== 'lobby' && mode !== 'final') return;
    let seen = [];
    try { seen = JSON.parse(localStorage.getItem('krillion-seen') || '[]'); } catch { /* private mode */ }
    if (!Array.isArray(seen)) seen = [];
    seed = Number(params.get('seed')) || (Math.random() * 1e9 | 0);
    brand = sim.rng(seed + 99);
    cast = list; for (const s of cast) { s.ready = false; s.due = 0; }
    const kinds = params.get('kinds')?.split(',').filter(k => sim.KINDS[k]);
    st = sim.create(cast.map(s => ({id: s.id, name: s.name, color: s.color, cpu: s.kind === 'bot'})), {rounds, seed, exclude: seen, kinds: kinds?.length ? Array.from({length: rounds}, (_, i) => kinds[i] || 'normal') : undefined});
    st.hints = {};
    try { localStorage.setItem('krillion-seen', JSON.stringify(seen.concat(st.prompts.map(p => p.id)).slice(-Math.max(0, sim.cards.PROMPTS.length - 60)))); } catch { /* private mode */ }
    mode = 'play'; paused = false; holdAuto = false; emptyAt = 0; scoreAnim = null; focusId = null;
    onRound(); prevPhase = st.phase; onPhase();
  }
  function again() { if (mode === 'final') { toLobby(); start(); } }   // via the lobby, so a failed start (a phone left) still shows the lobby
  function note(text) { hintNote = text; hintUntil = performance.now() + 2500; }

  // Root cause of "BANNED at the start of the next round": #stamp keeps its .show.banned class after its animation ends, and display:none on #game (the scores screen)
  // cancels the animation, so it replays from the top when #game comes back. The vote box and tallies were also only refreshed in phases that skip the intro. Blank it all.
  function clearRoundView() {
    $('#stamp').className = ''; $('#stamp-t').textContent = ''; $('#stamp-s').textContent = '';
    $('#empty').hidden = true; $('#votebox').hidden = true; $('#vote-fill').style.width = '0%'; $('#vote-yes b').textContent = $('#vote-no b').textContent = '0';
    $('#meter').classList.remove('banned', 'pending'); $('#clock').classList.remove('late'); $('#snoozed').textContent = ''; $('#jhint').hidden = true;
  }
  function onRound() {
    clearRoundView();
    const r = st.round;
    document.body.dataset.kind = r.kind;
    art.speed = r.kind === 'speed' ? 3 : 1;
    $('#rnd').textContent = `ROUND ${r.n} / ${st.total}`;
    $('#kind').textContent = KIND_TEXT[r.kind];
    $('#banner-n').textContent = `ROUND ${r.n}`; $('#banner-k').textContent = BANNER[r.kind];
    $('#prompt').textContent = r.prompt.text; $('#prompt-sub').textContent = SUB[r.kind];
    $('#rungs').replaceChildren(...LABELS[r.kind].map((label, i) => { const li = gameElement('li', {text: label}); li.dataset.r = i; return li; }));
    $('#cards').replaceChildren(); cardEls.clear(); focusId = null;
    st.hints = {};
    tokenEls.clear();
    $('#tokens').replaceChildren(...cast.map(seat => {
      const li = gameElement('li'); li.style.setProperty('--d', seat.color);
      li.append(gameElement('i'), gameElement('span', {text: seat.name}), gameElement('em'));
      tokenEls.set(seat.id, li); return li;
    }));
    for (const seat of cast) seat.due = 0;
  }
  function onPhase() {
    const phase = st.phase;
    $('#game').dataset.phase = phase;
    if (phase === 'scores' || phase === 'over') clearRoundView();
    if (phase === 'scores') { buildScores(); show('#scores'); }
    else if (phase === 'over') { buildFinal(); show('#final'); mode = 'final'; }
    else show('#game');
    switch (phase) {
      case 'intro': sounds.play(st.round.kind === 'normal' ? 'round' : 'special'); break;
      case 'answer': sounds.play('bounce'); for (const s of cast) if (s.kind === 'bot') s.due = sim.botDelay(brand, st.round.timer); break;
      case 'lock': sounds.play('timeup'); break;
      case 'vote': sounds.play('vote'); for (const s of cast) s.voteAt = 1 + brand() * 4; break;
      case 'scores': sounds.play('score'); break;
    }
  }

  // ---------- events ----------
  function handle(events) {
    for (const e of events) {
      switch (e.t) {
        case 'round': onRound(); break;
        case 'reveal': focusId = e.cluster; sounds.play('whoosh'); setMeter(null, true); break;
        case 'vote': setMeter(3, false, true); break;
        case 'verdict': verdict(e); break;
        case 'merge': case 'split': $('#stamp').className = ''; rebuildCards(); sounds.play('swap'); if (e.t === 'merge') focusId = e.cluster; { const c = st.queue[st.cur]; setMeter(c ? TIER[c.tier] : null); } break;
        case 'empty': sounds.play('bounce'); break;
        case 'over': sounds.play('win'); break;
      }
    }
  }
  function setMeter(level, reset, pending) {
    const items = [...$('#rungs').children];
    items.forEach((li, i) => { li.classList.toggle('lit', level !== null && !reset && i <= level); li.classList.toggle('on', level !== null && !reset && i === level); });
    $('#meter').classList.remove('banned'); $('#meter').classList.toggle('pending', Boolean(pending));
  }
  function verdict(e) {
    const c = st.queue.find(x => x.id === e.cluster);
    if (!c) return;
    setMeter(TIER[c.tier] ?? 0);
    $('#meter').classList.toggle('banned', c.verdict === 'banned');
    const el = cardEls.get(c.id);
    const members = c.ids.map(seatById);
    if (c.verdict === 'krillion') {
      stamp('krillion', 'KRILLION!', `+${c.pts}`); sounds.play('stamp'); sounds.play('krillion');
      art.confetti(.5, .5, 140); art.flash('#ffd166'); for (const m of members) buzz(m, [40, 40, 40, 40, 140]);
    } else if (c.verdict === 'banned') {
      stamp('banned', 'BANNED', 'the judges said nope'); sounds.play('stamp'); sounds.play('banned');
      el?.classList.add('shake'); for (const m of members) buzz(m, [200]);
    } else if (c.verdict === 'basic') sounds.play('basic');
    else sounds.play(c.tier === 'common' ? 'shared' : 'rare');
  }
  function stamp(kind, text, sub) {
    const node = $('#stamp');
    node.className = ''; void node.offsetWidth; node.classList.add('show', kind);
    const live = cardEls.get(st?.queue[st.cur]?.id);
    if (live && $('#cards').children.length > 6) {   // 7 or 8 cards: stamp the card itself, small, so it cannot hide another player's answer
      const g = $('#game').getBoundingClientRect(), r = live.getBoundingClientRect();
      node.style.setProperty('--sx', r.left + r.width / 2 - g.left + 'px'); node.style.setProperty('--sy', r.bottom - g.top + 'px'); node.dataset.dense = '';
    } else delete node.dataset.dense;
    $('#stamp-t').textContent = text; $('#stamp-s').textContent = sub;
  }

  // ---------- reveal cards ----------
  const TAGS = {basic: 'BASIC', shared: 'MATCH', krillion: 'KRILLION', banned: 'BANNED', crowd: 'CROWD', solo: 'SOLO'};
  // In Crowd Pleaser a list match is a MATCH with the crowd's favourites, never "BASIC"
  const tagFor = c => st.round.kind === 'crowd' && c.verdict === 'basic' ? 'MATCH' : TAGS[c.verdict] || '';
  function makeCard(c, fresh) {
    const el = gameElement('div', {className: 'card' + (fresh ? ' new' : '')});
    el.append(gameElement('div', {className: 'txt'}), gameElement('div', {className: 'chips'}), gameElement('div', {className: 'pts'}), gameElement('span', {className: 'count'}), gameElement('span', {className: 'tag'}));
    el.dataset.vis = 0;
    $('#cards').append(el); cardEls.set(c.id, el);
    return el;
  }
  function rebuildCards() {
    $('#cards').replaceChildren(); cardEls.clear();
    for (const c of st.queue.slice(0, st.cur + 1)) { const el = makeCard(c, false); el.dataset.vis = -1; }
  }
  function syncCards() {
    const shown = st.queue.slice(0, st.cur + 1);
    for (const id of [...cardEls.keys()]) if (!shown.some(c => c.id === id)) { cardEls.get(id).remove(); cardEls.delete(id); }
    const stacking = st.phase === 'reveal' && st.sub === 'stack';
    shown.forEach((c, i) => {
      const live = i === st.cur;
      const el = cardEls.get(c.id) || makeCard(c, true);
      const vis = live && stacking ? Math.min(c.ids.length, 1 + Math.floor(Math.max(0, st.t - .45) / sim.T.perChip)) : c.ids.length;
      const old = Number(el.dataset.vis);
      if (vis !== old) {
        if (old >= 0 && live) sounds.play('stack', vis - 1);
        const chips = el.children[1];
        if (old < 0 || vis < old) chips.replaceChildren();
        for (let k = chips.children.length; k < vis; k++) {
          const seat = seatById(c.ids[k]), chip = gameElement('span', {className: 'chip', text: seat?.name ?? '?'});
          chip.style.setProperty('--d', seat?.color ?? '#fff'); if (old < 0) chip.style.animation = 'none';
          chips.append(chip);
        }
        const count = el.children[3];
        count.classList.toggle('show', vis > 1); updateGameText(count, '×' + vis);
        if (live && vis > 1 && old >= 0) { count.classList.remove('bump'); void count.offsetWidth; count.classList.add('bump'); }
        el.dataset.vis = vis;
      }
      updateGameText(el.children[0], c.text);
      const done = c.status === 'done';
      const pts = done ? (c.pts ? '+' + c.pts : '0') : '';
      if (el.children[2].textContent !== pts) { el.children[2].textContent = pts; el.children[2].classList.remove('pop'); void el.children[2].offsetWidth; el.children[2].classList.add('pop'); }
      el.classList.toggle('focus', live);
      el.classList.toggle('pending', live && st.phase === 'vote');
      el.dataset.tier = done ? c.tier : '';
      if (done) { el.dataset.verdict = c.verdict; updateGameText(el.children[4], tagFor(c)); } else delete el.dataset.verdict;
    });
  }

  // ---------- per-frame display ----------
  function renderRound() {
    const phase = st.phase;
    $('#snoozed').textContent = (phase === 'reveal' || phase === 'vote') && st.snoozed.length ? '😴 ' + st.snoozed.map(id => seatById(id).name).join(', ') + ' snoozed' : '';
    {
      const jh = $('#jhint'), hint = sim.mergeHint(st), label = hint ? 'merge with "' + hint.text + '"?' : 'split or merge this group';
      jh.hidden = !(phase === 'reveal' && st.sub === 'hold');
      if (jh.dataset.label !== label) {
        jh.dataset.label = label; jh.classList.toggle('maybe', Boolean(hint));
        const key = text => Object.assign(document.createElement('kbd'), {textContent: text});
        jh.replaceChildren(key('J'), ' ' + label + ' ', key('Space'), ' skip');
      }
    }
    if (phase === 'answer' || phase === 'lock') {
      const left = st.left, total = st.timerTotal;
      $('#ring').style.strokeDashoffset = 100 * (1 - left / total);
      const sec = Math.ceil(left);
      if (String(sec) !== $('#clock-n').textContent) { if (phase === 'answer' && sec <= 5 && sec > 0) sounds.play('hurry'); else if (phase === 'answer' && sec > 0 && sec < total) sounds.play('tick'); }
      updateGameText($('#clock-n'), sec);
      $('#clock').classList.toggle('late', left <= 5);
    }
    if (phase === 'reveal' || phase === 'vote') syncCards();
    {   // nobody answered: a beat with a funny line instead of a silent jump to the scores
      const empty = phase === 'reveal' && st.sub === 'empty', box = $('#empty');
      box.hidden = !empty; $('#board').hidden = empty;   // the empty beat has the stage to itself
      if (empty && box.dataset.line !== st.emptyLine) { box.dataset.line = st.emptyLine; $('#empty-line').textContent = st.emptyLine; }
    }
    // votebox
    const c = st.queue[st.cur], voting = phase === 'vote', judged = phase === 'reveal' && st.sub === 'hold' && c && (c.verdict === 'krillion' || c.verdict === 'banned') && c.yes + c.no > 0;
    $('#votebox').hidden = !(voting || judged);
    if (voting) {
      $('#vote-q').textContent = 'Does it count? 👍 / 👎 on your phone';
      $('#vote-fill').style.width = (st.voteLeft / sim.T.vote * 100) + '%';
      $('#vote-yes b').textContent = $('#vote-no b').textContent = '?';
    } else if (judged) {
      $('#vote-q').textContent = c.verdict === 'krillion' ? 'Legit!' : 'Nope!';
      $('#vote-fill').style.width = (c.yes / (c.yes + c.no) * 100) + '%';
      $('#vote-yes b').textContent = c.yes; $('#vote-no b').textContent = c.no;
    }
    // player tokens
    for (const seat of cast) {
      const li = tokenEls.get(seat.id), a = st.answers[seat.id], em = li.children[2];
      let text = '', cls = '';
      const mine = c && c.ids.includes(seat.id);
      if (phase === 'answer') { text = a ? '✓' : '✍'; cls = a ? 'done' : ''; }
      else if (phase === 'lock') { text = a ? '✓' : '😴'; cls = a ? 'done' : ''; }
      else if (phase === 'vote') { text = mine ? '⚖️' : st.eligible.includes(seat.id) ? (seat.id in st.votes ? '✓' : '…') : ''; cls = seat.id in st.votes ? 'voted' : ''; }
      else if (phase === 'reveal') { const own = a && a.pts; text = a && a.verdict ? '+' + a.pts : ''; cls = text ? 'gain' : ''; }
      if (seat.away) text = '💤';
      updateGameText(em, text);
      li.classList.toggle('done', cls === 'done'); li.classList.toggle('voted', cls === 'voted'); li.classList.toggle('gain', cls === 'gain');
      li.classList.toggle('away', Boolean(seat.away)); li.classList.toggle('judged', Boolean(mine) && (phase === 'reveal' || phase === 'vote') && st.sub !== 'hold' || phase === 'vote' && Boolean(mine));
    }
  }

  // ---------- scores ----------
  let ROW = 3.9;
  function buildScores() {
    const rows = sim.standings(st), top = Math.max(100, ...rows.map(r => r.score));
    ROW = rows.length > 6 ? 3.05 : 3.9;   // eight rows must fit the panel (the 8th used to hang off the bottom)
    const list = $('#score-list');
    list.style.minHeight = `${rows.length * ROW}rem`; list.style.setProperty('--rh', `${ROW - .2}rem`);
    $('#scores-title').textContent = st.round.n >= st.total ? 'Final round scores' : `After round ${st.round.n}`;
    $('#scores-next').textContent = st.round.n >= st.total ? 'And the winner is…' : `Next: ${KIND_TEXT[st.kinds[st.round.n]] || 'Round ' + (st.round.n + 1)} · press Space to skip`;
    scoreAnim = {t0: performance.now() + 900, rows: []};
    list.replaceChildren(...rows.map(r => {
      const li = gameElement('li', {className: 'srow'}); li.style.setProperty('--d', r.color);
      li.style.transform = `translateY(${r.prevPos * ROW}rem)`;   // slots, not ranks: tied players get their own row
      const nm = gameElement('span', {className: 'nm'}); nm.append(gameElement('i'), r.name);
      const bar = gameElement('div', {className: 'bar'}), fill = gameElement('u'); bar.append(fill);
      const sc = gameElement('b', {className: 'sc', text: String(r.score - r.gain)}), gn = gameElement('span', {className: 'gn', text: r.gain ? '+' + r.gain : ''});
      const mv = gameElement('span', {className: 'mv', text: ''});
      li.append(gameElement('span', {className: 'rk', text: r.prevLabel}), nm, bar, sc, gn, mv);
      fill.style.width = ((r.score - r.gain) / top * 100) + '%';
      scoreAnim.rows.push({li, fill, sc, gn, mv, r, top, done: false});
      return li;
    }));
  }
  function animateScores(now) {
    if (!scoreAnim || now < scoreAnim.t0) return;
    const k = Math.min(1, (now - scoreAnim.t0) / 1400), e = 1 - Math.pow(1 - k, 3);
    for (const row of scoreAnim.rows) {
      const {r} = row;
      if (!row.moved) {
        row.moved = true; row.li.style.transform = `translateY(${r.pos * ROW}rem)`; row.fill.style.width = (r.score / row.top * 100) + '%';
        row.li.classList.toggle('up', r.rank < r.prevRank); row.li.classList.toggle('down', r.rank > r.prevRank); row.li.classList.toggle('lead', r.rank === 1 && r.score > 0);
        row.mv.textContent = r.rank < r.prevRank ? '▲' + (r.prevRank - r.rank) : r.rank > r.prevRank ? '▼' + (r.rank - r.prevRank) : '';
        row.li.children[0].textContent = r.label;
        if (r.rank !== r.prevRank) sounds.play('swap');
      }
      updateGameText(row.sc, Math.round(r.score - r.gain + r.gain * e));
    }
    if (k < 1 && Math.random() < .6) sounds.play('score');
  }

  // ---------- final ----------
  function buildFinal() {
    const rows = sim.standings(st), champs = rows.filter(r => st.champions.includes(r.id));
    $('#champ-title').textContent = champs.length > 1 ? '🏆 IT IS A TIE' : '🏆 WINNER';
    $('#champ-names').textContent = champs.map(r => r.name).join(' & ');
    $('#final').style.setProperty('--glow', champs[0]?.color);
    $('#final-list').replaceChildren(...rows.map(r => {
      const li = gameElement('li', {className: st.champions.includes(r.id) ? 'win' : ''}); li.style.setProperty('--d', r.color);
      li.append(gameElement('b', {text: r.label}), gameElement('span', {text: r.name}), gameElement('em', {text: r.score}));
      return li;
    }));
    const nameOf = id => st.players.find(p => p.id === id).name;
    $('#awards').replaceChildren(...(st.awards || []).map(a => {
      const li = gameElement('li');
      const names = a.ids.length > 2 ? `${nameOf(a.ids[0])} & ${a.ids.length - 1} more` : a.ids.map(nameOf).join(' & ');
      li.append(gameElement('b', {text: `${a.icon} ${a.title}`}), gameElement('span', {text: names + (a.key === 'judge' ? '' : ` · ${a.value}`)}));
      if (a.text) li.append(gameElement('q', {text: a.text}));
      return li;
    }));
    $('#bests').replaceChildren(...st.players.filter(p => p.best).map(p => {
      const li = gameElement('li'); li.style.setProperty('--d', p.color);
      li.append(gameElement('i'), gameElement('b', {text: p.name}), gameElement('span', {text: `“${p.best.text}”`}), gameElement('em', {text: (p.best.verdict === 'krillion' ? '✨ ' : '') + '+' + p.best.pts}));
      return li;
    }));
    art.confetti(.3, .3, 120); art.confetti(.7, .3, 120); setTimeout(() => art.confetti(.5, .2, 160), 500);
  }

  // ---------- bots, lobby and the loop ----------
  function botsAct() {
    for (const seat of cast) {
      if (seat.kind !== 'bot' || seat.away) continue;
      if (st.phase === 'answer' && st.t >= seat.due && !st.answers[seat.id] && st.left > 0.3) {
        const result = submit(seat, sim.botAnswer(st.round.prompt, brand));
        if (!result.ok) seat.due = st.t + 1.5;
      } else if (st.phase === 'vote' && st.t >= seat.voteAt && !(seat.id in st.votes)) sim.command(st, {type: 'vote', id: seat.id, ok: brand() < botYes});
    }
  }
  function lobbyRender() {
    const list = [...seats.values()].sort((a, b) => a.order - b.order);
    const sig = list.map(s => s.name + s.color + s.ready).join('|');
    if ($('#roster').dataset.sig !== sig) {
      $('#roster').dataset.sig = sig;
      $('#roster').replaceChildren(...list.map(s => {
        const li = gameElement('li'); const dot = gameElement('i'); dot.style.setProperty('--d', s.color);
        li.append(dot, gameElement('span', {text: s.name}));
        if (s.ready) li.append(gameElement('em', {text: '✓ ready'}));
        else if (s.kind === 'bot') li.append(gameElement('em', {text: '🤖'}));
        return li;
      }));
      updateGameText($('#count-n'), list.length);
    }
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
    const phones = list.filter(s => s.kind === 'phone');
    let text = list.length < 2 ? (window.couchJoinstick ? '📱 Scan to join · 2 to 8 players' : 'Open with ?demo=4 to try it with bots') : list.length < 3 ? 'Two can play, but it is better with more' : '';
    if (phones.length && phones.every(s => s.ready) && list.length >= 2) {
      text = 'Everyone is ready!';
      if (!autoAt) autoAt = performance.now() + 2200;
    } else autoAt = 0;
    if (performance.now() < hintUntil) text = hintNote;
    updateGameText($('#hint'), text);
    $('#start').disabled = list.length < 2;
    if (autoAt && performance.now() > autoAt) { autoAt = 0; start(); }
  }

  function frame(now) {
    const real = Math.min(.1, (now - last) / 1000);
    last = now;
    syncPhones();
    if (mode === 'play') watchPlayers(now);
    if (mode === 'lobby') lobbyRender();
    else if (mode === 'play' || mode === 'final') {
      if (mode === 'play') {
        for (const seat of cast) if (seat.kind === 'phone') sim.command(st, {type: 'away', id: seat.id, away: seat.away});
      }
      if (mode === 'play' && !paused) {
        botsAct();
        let remain = real * fast;
        while (remain > 1e-6 && !st.over) {
          const d = Math.min(.1, remain);
          handle(sim.step(st, d)); remain -= d;
          if (st.phase !== prevPhase) { prevPhase = st.phase; onPhase(); if (st.phase === 'over') break; }
        }
      }
      if (st.phase === 'reveal' || st.phase === 'vote' || st.phase === 'answer' || st.phase === 'lock') { if (mode === 'play') renderRound(); }
      if (st.phase === 'scores') animateScores(now);
    }
    lenses = describe();
    art.draw(now / 1000, paused ? 0 : real);
    requestAnimationFrame(frame);
  }

  window.__krillion = {get state() { return st; }, get mode() { return mode; }, seats, art, start, sim};
  toLobby();
  if (demo && !params.has('lobby')) start();
  requestAnimationFrame(frame);
})();

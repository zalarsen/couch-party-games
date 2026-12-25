'use strict';

// The TV side of Feud Night: lobby, game-show board, animations driven by sim events, and what each phone is told.
// Rules live in sim.js, data in cards.js, drawing helpers in art.js and sound in audio.js. This page is the only authority.
(() => {
  const sim = window.feud, art = window.feudArt, sounds = window.feudAudio();
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast') ? Math.max(1, Math.min(12, Number(params.get('fast')) || 4)) : 1;
  const DEMO = Math.max(0, Math.min(8, Number(params.get('demo')) || 0));
  const KEYS = params.get('keys') === '1';
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PALETTE = ['#ffd166', '#65e7cb', '#ff90bd', '#7abaff', '#b4ee78', '#ffab73', '#be99ff', '#f5f0e3'];
  const CPU_NAMES = ['PIP', 'ROOK', 'SABLE', 'MOTH', 'NOVA', 'BISCUIT', 'WAFFLE', 'TOAST'];
  const TEAM_COLORS = ['#ff5a76', '#34c8ff'];
  const MAX_PLAYERS = 8;

  let mode = 'lobby', state = null, paused = false, last = performance.now(), quick = params.get('quick') === '1';
  let cursor = 0, cpuCount = DEMO, keysSeat = KEYS, autoStartAt = 0, overAt = 0, lastView = null, lenses = {};
  let hideUntil = {}, firstFlip = true, prevPhase = '', prevStrikes = 0, prevTeamScores = [0, 0], shownScores = [0, 0], tickAt = -1;
  const seats = [];                 // lobby order: {key, index|null, cpu, name, color, team, teamSet}
  const byPid = new Map();          // sim player id -> seat
  const bySeatIndex = new Map();    // phone index -> sim player id
  const chips = new Map(), teamEls = [];
  let fmBuilt = null, resultsShown = false;
  let setClock, confetti;
  const timers = new Set();         // every setTimeout the page starts, so a new game or a quit never leaves one behind
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); try { fn(); } catch (e) { fail(e); } }, ms); timers.add(id); return id; };
  const clearTimers = () => { for (const id of timers) clearTimeout(id); timers.clear(); };
  const seqSeen = new Map(), burst = new Map();   // phone index -> last seq / recent message times
  let errorTimes = [], faults = 0, stepFails = 0;

  // ---------- seats ----------
  const phoneLabel = index => typeof index === 'number' ? window.couchJoinstick?.label(index) : undefined;
  const phoneColor = index => { const p = window.couchJoinstick?.profile?.(index); return p?.accent || p?.color || null; };
  function syncSeats() {
    const present = new Set();
    const slotOf = pad => window.couchJoinstick?.slot?.(pad.index) ?? pad.index;   // join order, not the order phones reconnected
    for (const pad of gameControllerInputs().slice().sort((a, b) => slotOf(a) - slotOf(b))) if (phoneLabel(pad.index) !== undefined) present.add(pad.index);
    if (mode === 'lobby') {
      for (let i = seats.length - 1; i >= 0; i--) if (seats[i].index != null && !present.has(seats[i].index)) seats.splice(i, 1);
      if (keysSeat && !seats.find(s => s.key === 'keys')) seats.unshift(seat({key: 'keys', index: null, cpu: false, name: 'YOU'}));
      for (const index of present) if (!seats.find(s => s.index === index)) seats.push(seat({key: 'p' + index, index, cpu: false, name: 'PLAYER'}));
      const cpus = seats.filter(s => s.cpu);
      while (cpus.length > cpuCount || seats.length > MAX_PLAYERS && cpus.length) seats.splice(seats.indexOf(cpus.pop()), 1);
      while (seats.length < MAX_PLAYERS && seats.filter(s => s.cpu).length < cpuCount) seats.push(seat({key: 'c' + seats.length + Math.random(), index: null, cpu: true, name: CPU_NAMES[seats.filter(s => s.cpu).length % 8]}));
    }
    for (const s of seats) if (s.index != null) { const n = phoneLabel(s.index); if (n) s.name = sim.cleanText(n.toUpperCase(), 12) || s.name; s.own = phoneColor(s.index) || null; }
    // every player gets their own colour: the phone's profile colour, or the next free palette colour when two seats would share one (CPUs always take a free one)
    const taken = new Set();
    for (const s of seats) { const c = s.own?.toLowerCase(); if (c && !taken.has(c)) { s.color = s.own; taken.add(c); } else s.color = null; }
    for (const s of seats) if (!s.color) { s.color = PALETTE.find(c => !taken.has(c)) || PALETTE[seats.indexOf(s) % 8]; taken.add(s.color.toLowerCase()); }
    // two seats with the same name read as one player: number them
    const names = new Map();
    for (const s of seats) { const n = names.get(s.base ?? s.name) ?? 0; names.set(s.base ?? s.name, n + 1); }
    const seen = new Map();
    for (const s of seats) { s.base ??= s.name; if (s.name !== s.base && !s.name.startsWith(s.base)) s.base = s.name; const k = s.base; const c = (seen.get(k) ?? 0) + 1; seen.set(k, c); s.shown = names.get(k) > 1 ? `${k} ${c}` : k; }
  }
  function seat(base) {
    const count = [0, 1].map(t => seats.filter(s => s.team === t).length);
    return {...base, team: count[0] <= count[1] ? 0 : 1, teamSet: false, color: null};
  }
  const pidOf = s => s.index != null ? 'p' + s.index : s.key === 'keys' ? 'k0' : 'c' + seats.filter(x => x.cpu).indexOf(s);

  // ---------- lobby ----------
  function renderLobby() {
    for (const t of [0, 1]) {
      const root = $('#lt' + t);
      root.style.setProperty('--c', TEAM_COLORS[t]);
      const list = seats.filter(s => s.team === t);
      const sig = JSON.stringify([t, list.map(s => [s.shown, s.cpu, s.color, seats.indexOf(s) === cursor])]);
      if (root.dataset.sig === sig) continue;
      root.dataset.sig = sig;
      const head = gameElement('h3', {text: t ? 'TEAM TWO' : 'TEAM ONE'}), ul = gameElement('ul');
      for (const s of list) {
        const li = gameElement('li', {text: `${s.cpu ? '🤖 ' : s.index == null ? '⌨️ ' : '📱 '}${s.shown}`});
        li.style.setProperty('--pc', s.color);
        if (seats.indexOf(s) === cursor) li.classList.add('sel');
        ul.append(li);
      }
      if (!list.length) ul.append(Object.assign(gameElement('li', {text: 'Waiting...'}), {className: 'empty'}));
      root.replaceChildren(head, ul);
    }
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
    const n = seats.length;
    const hint = n < 2 ? (invite ? '📱 Scan to join · or press C to add a CPU' : 'Press C to add CPU players') : `${n} players · ←→ moves a player to the other team`;
    updateGameText($('#hint'), hint);
    $('#start').disabled = n < 2;
    $('#start').style.opacity = n < 2 ? .5 : 1;
    $('#quick').setAttribute('aria-pressed', String(quick));
    $('#quick').firstChild.textContent = quick ? 'Quick game ✓ ' : 'Quick game ';
    $('#cpu').disabled = seats.length >= MAX_PLAYERS;
    if (DEMO && seats.length >= 2 && !autoStartAt) autoStartAt = performance.now() + 1500;
    if (autoStartAt && performance.now() > autoStartAt) { autoStartAt = 0; start(); }
  }
  function swapTeam(delta) {
    const s = seats[cursor]; if (!s) return;
    const to = delta === 0 ? 1 - s.team : delta < 0 ? 0 : 1;
    if (to === s.team) return;
    s.team = to; s.teamSet = true; sounds.play('click');
  }
  function moveCursor(d) { if (seats.length) cursor = (cursor + d + seats.length) % seats.length; }

  // ---------- starting ----------
  function start() {
    if (mode !== 'lobby' || seats.length < 2) return;
    // keep both teams populated
    if (!seats.some(s => s.team === 0)) seats[0].team = 0;
    if (!seats.some(s => s.team === 1)) seats[seats.length - 1].team = 1;
    clearTimers(); seqSeen.clear(); burst.clear(); stepFails = 0; gone.clear();
    byPid.clear(); bySeatIndex.clear();
    const roster = seats.map(s => { const id = pidOf(s); byPid.set(id, s); if (s.index != null) bySeatIndex.set(s.index, id); return {id, name: s.shown, cpu: s.cpu, team: s.team}; });
    state = sim.create(roster, {quick, seed: Math.floor(Math.random() * 1e9)});
    mode = 'play'; overAt = 0; resultsShown = false; hideUntil = {}; firstFlip = true; prevPhase = ''; prevStrikes = 0; shownScores = [0, 0]; prevTeamScores = [0, 0];
    $('#menu').hidden = true; $('#results').hidden = true; $('#game').hidden = false;
    buildTeams(); buildBoard(state.q);
    lastView = null; lenses = {};
    confetti.clear();
    sounds.play('round');
  }
  function toLobby() {
    clearTimers(); seqSeen.clear(); burst.clear();
    mode = 'lobby'; state = null; paused = false; autoStartAt = 0;
    $('#game').hidden = true; $('#results').hidden = true; $('#paused').hidden = true; $('#menu').hidden = false;
    for (const el of ['#survey', '#bigx', '#announce']) $(el).classList.remove('on');
    $('#fm').hidden = true; $('#board').hidden = false; $('#kbd').hidden = true;
    for (const t of [0, 1]) $('#lt' + t).dataset.sig = '';
    document.body.classList.remove('fast');
    lenses = {};
  }
  function playAgain() { if (mode === 'play' && state?.phase === 'over') { toLobby(); syncSeats(); start(); } }   // syncSeats drops phones that left during the game

  // ---------- board ----------
  function buildTeams() {
    chips.clear(); fmBuilt = null;
    state.teams.forEach((t, i) => {
      const root = $('#team' + i);
      root.style.setProperty('--c', t.color);
      const list = gameElement('ul');
      for (const id of t.members) {
        const s = byPid.get(id);
        const li = gameElement('li', {className: 'chip'}), name = gameElement('span', {text: s.shown}), badge = gameElement('em');
        li.style.setProperty('--pc', s.color); li.dataset.pid = id;
        li.append(name, badge); list.append(li);
        chips.set(id, {li, badge});
      }
      root.replaceChildren(gameElement('div', {className: 'ticon', text: t.icon}), gameElement('h2', {text: t.name}), gameElement('div', {className: 'score', text: '0'}), gameElement('div', {className: 'gain'}), list);
      teamEls[i] = {root, score: root.querySelector('.score'), gain: root.querySelector('.gain')};
    });
  }
  function buildBoard(q) {
    const board = $('#board'); board.replaceChildren();
    board.style.setProperty('--rows', Math.ceil(q.answers.length / 2));
    q.answers.forEach((a, i) => board.append(art.tile(i + 1)));
  }
  const tiles = () => [...$('#board').children];

  // ---------- phone messages ----------
  // Everything a phone sends is untrusted: wrong types, floods, replays and out-of-order seq are dropped before the engine sees them.
  window.couchJoinstick?.onStudioMessage((index, msg) => {
    if (mode !== 'play' || !state || paused || !msg || typeof msg !== 'object') return;
    const pid = bySeatIndex.get(index);
    if (!pid) return;
    const now = performance.now(), recent = (burst.get(index) || []).filter(t => now - t < 1000);
    if (recent.length >= 12) return;
    burst.set(index, [...recent, now]);
    const prev = seqSeen.get(index);
    if (typeof msg.seq === 'number') {
      // a rejoined phone restarts its counter, so an old seq only counts as stale when it arrives right behind a newer one
      if (prev && msg.seq <= prev.seq && now - prev.at < 5000) return;
      seqSeen.set(index, {seq: msg.seq, at: now});
    }
    if (msg.type === 'ready' || msg.type === 'resume') command({type: 'resume', pid});   // "A CPU is playing for you: tap to take over"
    else if (msg.type === 'submit' && typeof msg.text === 'string') command({type: 'answer', pid, text: msg.text.slice(0, 200)});
    else if (msg.type === 'buzz') command({type: 'buzz', pid});
    else if (msg.type === 'pick' && (typeof msg.id === 'string' || typeof msg.id === 'number')) command({type: 'vote', pid, id: msg.id});
  });
  function command(c) { if (!state) return false; sounds.resume(); try { return sim.command(state, c); } catch (e) { fail(e); return false; } }

  // ---------- presentation ----------
  function announce(html, color, seconds = 2) {
    const node = $('#announce');
    node.replaceChildren(...[].concat(html).map(h => typeof h === 'string' ? document.createTextNode(h) : h));
    node.style.setProperty('--c', color || '#ffd166'); node.style.setProperty('--dur', seconds + 's');
    node.classList.remove('on'); void node.offsetWidth; node.classList.add('on');
  }
  const small = text => gameElement('small', {text});
  const teamName = i => state.teams[i].name;
  const who = pid => byPid.get(pid)?.shown ?? '';
  function onEvent(e, v) {
    switch (e.type) {
      case 'round': {
        const kicker = e.mult > 1 ? (e.mult === 2 ? 'DOUBLE POINTS' : 'TRIPLE POINTS') : '';
        announce([`ROUND ${e.n}`, small(kicker || 'Name the most popular answer')], '#ffd166', 2.6);
        sounds.play('round'); firstFlip = true; hideUntil = {};
        break;
      }
      case 'sudden': announce(['SUDDEN DEATH', small('One face-off decides it')], '#ff5a76', 2.8); sounds.play('buzzer'); firstFlip = true; hideUntil = {}; break;
      case 'buzz': announce([`${who(e.pid)} BUZZES!`, small(e.auto ? 'Nobody buzzed: coin flip' : teamName(e.team))], TEAM_COLORS[e.team], 1.4); sounds.play('buzz'); haptic(e.pid, 60); break;
      case 'flip': {
        const delay = firstFlip && !REDUCED ? 1.05 : 0;
        if (delay) { $('#survey').classList.remove('on'); void $('#survey').offsetWidth; $('#survey').classList.add('on'); }
        firstFlip = false;
        hideUntil[e.id] = performance.now() + delay * 1000;
        later(() => { sounds.play(e.rank === 1 ? 'dingbig' : 'ding'); sounds.play('flip'); const t = tiles()[e.rank - 1]; if (t) { t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); } if (e.rank === 1) confetti.burst(40, innerWidth / 2, innerHeight * .4, .6); }, delay * 1000);
        break;
      }
      case 'restflip': sounds.play('flip'); break;
      case 'reject': haptic(e.pid, [30, 40, 30]); break;
      case 'dup': haptic(e.pid, [20, 30]); sounds.play('click'); break;
      case 'strike': {
        const bx = $('#bigx'), n = e.steal ? 1 : e.n;
        bx.replaceChildren(...Array.from({length: n}, () => art.icon('x')));
        bx.classList.remove('on'); void bx.offsetWidth; bx.classList.add('on');
        sounds.play('buzzer'); break;
      }
      case 'miss': sounds.play('fmzero'); break;
      case 'control': announce([`${teamName(e.team)}`, small('take control')], TEAM_COLORS[e.team], 1.6); sounds.play('bank'); break;
      case 'pass': announce(['PASSED!', small(`${teamName(1 - e.team)} play`)], '#ffd166', 1.4); break;
      case 'rebuzz': announce(['NOBODY GOT IT', small('Buzz again')], '#ffd166', 1.4); break;
      case 'bank': {
        sounds.play('bank'); confetti.burst(50, innerWidth * (e.team ? .8 : .2), innerHeight * .3, .7);
        const g = teamEls[e.team].gain; g.textContent = `+${e.gain}`; later(() => { g.textContent = ''; }, 3500);
        announce([`+${e.gain}`, small(`${teamName(e.team)} bank the points`)], TEAM_COLORS[e.team], 2.2);
        break;
      }
      case 'fm': announce(['FAST MONEY', small('Get to 200 points')], '#ffd166', 3); sounds.play('round'); break;
      case 'fmflip': sounds.play(e.points >= 30 ? 'fmbig' : e.points ? 'fmflip' : 'fmzero'); if (e.points >= 30) confetti.burst(30, innerWidth / 2, innerHeight * .5, .5); break;
      case 'fmdone': later(() => { sounds.play(e.won ? 'win' : 'sad'); if (e.won) { confetti.burst(220); announce(['200 POINTS!', small('Fast Money jackpot')], '#ffd166', 3); } else announce([`${e.total}`, small('So close. Not 200')], '#ff90bd', 2.6); }, 300); break;
      case 'over': overAt = performance.now() + 2200; break;
    }
  }
  function haptic(pid, pattern) { const s = byPid.get(pid); if (s?.index != null) window.couchJoinstick?.haptic(s.index, pattern); }

  function say(v) {
    const frag = [];
    const name = (pid) => { const s = byPid.get(pid), b = gameElement('b', {text: s?.shown ?? ''}); return b; };
    const line = (...parts) => frag.push(...parts);
    const team = i => { const b = gameElement('b', {text: teamName(i)}); b.style.color = TEAM_COLORS[i]; return b; };
    switch (v.phase) {
      case 'intro': line(v.sudden ? 'Sudden death: one question decides it' : 'Survey question coming up'); break;
      case 'buzz': line(name(v.buzzers[0]), ' vs ', name(v.buzzers[1]), small('Captains: BUZZ on your phone!')); break;
      case 'face': line(name(v.actor), v.pending ? '' : small(v.face?.step ? 'Beat that answer' : 'Type your answer')); break;
      case 'choice': line(team(v.choice.team), ' win the face-off', small(`${who(v.choice.voter)} picks Play or Pass`)); break;
      case 'play': line(name(v.actor), ' is up', small(`${teamName(v.control)} · ${v.strikes >= 3 ? 'Strike three!' : `${3 - v.strikes} strike${3 - v.strikes === 1 ? '' : 's'} left`}`)); break;
      case 'stealpick': line(team(v.steal.team), ' can steal!', small(`${who(v.steal.voter)} chooses who answers`)); break;
      case 'steal': line(name(v.actor), ' steals', small('ONE answer for the whole pot')); break;
      case 'rest': case 'bank': line(team(v.bank.team), ` bank ${v.bank.gain}`, v.mult > 1 ? small(`Pot ${v.bank.pot} x ${v.bank.mult}`) : ''); break;
      case 'fmintro': line(team(v.fm.team), ' play Fast Money', small(`${who(v.fm.who[0])} then ${who(v.fm.who[1])} · need ${v.fm.goal}`)); break;
      case 'fma': case 'fmb': line(name(v.actor), ' is answering', small(`${who(v.fm.who[v.phase === 'fma' ? 1 : 0])}: cover your ears`)); break;
      case 'fmswap': line('Switch!', small(`${who(v.fm.who[1])} is up. ${who(v.fm.who[0])}: cover your ears`)); break;
      case 'fmreveal': line(v.fm.done ? (v.fm.won ? 'JACKPOT!' : 'Not quite') : 'Survey says...'); break;
      default: line('');
    }
    if (v.pending && v.pending.text) line(small(v.pending.retry ? `"${v.pending.text}" is already up there. No strike: try another!` : v.pending.already ? `"${v.pending.text}" is already up there` : `"${v.pending.text}"`));
    else if (v.pending?.afk) line(small('Out of time'));
    return frag;
  }

  function render(v, dt, now) {
    const q = state.q;
    if (lastView?.round !== v.round || lastView?.question !== v.question) { buildBoard(q); }
    document.body.classList.toggle('fast', FAST > 1);
    // header
    updateGameText($('#round'), v.phase.startsWith('fm') || (v.phase === 'over' && v.fm) ? 'Fast Money' : v.sudden ? 'Sudden death' : `Round ${Math.min(v.round, v.rounds)} of ${v.rounds}`);
    $('#mult').hidden = v.mult < 2 || v.phase.startsWith('fm') || v.phase === 'over'; updateGameText($('#mult'), `x${v.mult}`);
    const isFm = v.phase.startsWith('fm') || (v.phase === 'over' && v.fm);
    $('#board').hidden = isFm; $('#fm').hidden = !isFm;
    $('#top').hidden = false;
    const waiting = gameControllerInputs().filter(p => phoneLabel(p.index) !== undefined && !bySeatIndex.has(p.index)).length;   // phones that joined after the start
    $('#queue').hidden = !waiting; updateGameText($('#queue'), `${waiting} in next game`);
    $('#pot').hidden = isFm || v.phase === 'intro' || v.phase === 'buzz' || !v.pot; updateGameText($('#pot'), `Pot ${v.pot}${v.mult > 1 ? ` x${v.mult}` : ''}`);
    renderDuel(v);
    updateGameText($('#question'), isFm ? (v.fm && v.phase === 'fmreveal' ? 'FAST MONEY' : v.phase === 'fma' || v.phase === 'fmb' ? v.fm.qs[Math.min(v.fm.qi, 4)] : 'FAST MONEY') : v.question);
    // tiles
    if (!isFm) tiles().forEach((node, i) => {
      const a = v.answers[i]; if (!a) return;
      const hidden = hideUntil[a.id] && now < hideUntil[a.id];
      const key = hidden ? 'h' : `${a.revealed}${a.rest}${a.text}${a.pid}`;
      if (node.dataset.key !== key) { node.dataset.key = key; art.setTile(node, hidden ? {text: null} : a.revealed || a.rest ? a : {text: null}, a.pid && byPid.get(a.pid)?.color); }
    });
    // strikes
    const strikeShown = ['play', 'stealpick', 'steal', 'rest', 'bank'].includes(v.phase) ? v.strikes : 0;   // Fast Money and the results never show the last round's strikes
    [...$('#strikes').children].forEach((el, i) => { el.classList.toggle('on', i < strikeShown); if (!el.firstChild) el.append(art.icon('x')); });
    $('#strikes').style.visibility = ['play', 'stealpick', 'steal'].includes(v.phase) || strikeShown ? 'visible' : 'hidden';
    // status line
    const sayKey = JSON.stringify([v.phase, v.actor, v.pending?.text, v.pending?.already, v.pending?.retry, v.strikes, v.face?.step, v.choice?.team, v.bank?.gain, v.fm?.done, v.fm?.won, v.control, state.clock > 0 && v.phase === 'intro' ? 0 : 1]);
    if ($('#say').dataset.key !== sayKey) { $('#say').dataset.key = sayKey; $('#say').replaceChildren(...say(v).map(x => typeof x === 'string' ? document.createTextNode(x) : x)); }
    // clock
    const total = v.total || 1, show = v.t > 0 && ['buzz', 'face', 'choice', 'play', 'stealpick', 'steal', 'fma', 'fmb'].includes(v.phase) && !v.hold;
    setClock(show ? v.t : 0, total, v.t < 6);
    $('#clock').style.visibility = show ? 'visible' : 'hidden';
    if (show && Math.ceil(v.t) !== tickAt) { tickAt = Math.ceil(v.t); if (v.t < 6 && v.t > 0) sounds.play('tock'); }
    // teams
    v.teams.forEach((t, i) => {
      const el = teamEls[i]; if (!el) return;
      const diff = t.score - shownScores[i];
      shownScores[i] = Math.abs(diff) < 1 ? t.score : shownScores[i] + diff * Math.min(1, dt * (REDUCED ? 30 : 4));
      const text = String(Math.round(shownScores[i]));
      if (el.score.textContent !== text) { el.score.textContent = text; }
      if (t.score !== prevTeamScores[i]) { el.score.classList.remove('bump'); void el.score.offsetWidth; el.score.classList.add('bump'); prevTeamScores[i] = t.score; }
      const up = (v.control === i && v.phase === 'play') || (v.phase === 'steal' && v.steal.team === i) || (v.phase === 'face' && v.players.find(p => p.id === v.actor)?.team === i) || (v.fm && v.phase.startsWith('fm') && v.fm.team === i);
      el.root.classList.toggle('up', Boolean(up));
    });
    for (const p of v.players) {
      const c = chips.get(p.id); if (!c) continue;
      c.li.classList.toggle('on', p.id === v.actor && !['bank', 'rest'].includes(v.phase));
      c.li.classList.toggle('away', p.cpu && !byPid.get(p.id)?.cpu);
      const text = p.cpu ? '🤖' : '';
      if (c.badge.textContent !== text) c.badge.textContent = text;
    }
    if (isFm) renderFm(v, now);
    if (v.phase !== prevPhase) onPhase(v, prevPhase);
    prevPhase = v.phase;
    // keyboard-typing helper
    const typer = KEYS && ['face', 'play', 'steal', 'fma', 'fmb', 'buzz', 'choice', 'stealpick'].includes(v.phase);
    $('#kbd').hidden = !typer;
    if (typer) {
      const target = kbdTarget(v), who_ = target ? who(target) : '(captains)';
      updateGameText($('#kbd-who'), v.phase === 'buzz' ? 'a buzz (Enter = team 1, Shift+Enter = team 2)' : who_);
    }
  }
  let duelKey = '';
  function renderDuel(v) {
    const on = v.phase === 'buzz';
    $('#duel').hidden = !on;
    if (!on) { duelKey = ''; return; }
    const key = v.buzzers.join();
    if (key === duelKey) return;
    duelKey = key;
    const parts = v.buzzers.map((pid, i) => {
      const c = gameElement('div', {className: 'cap'}), b = art.icon('bell'); b.classList.add('bellbox');
      c.style.setProperty('--c', TEAM_COLORS[i]);
      c.append(b, gameElement('b', {text: who(pid)}), gameElement('span', {text: teamName(i)}));
      return c;
    });
    $('#duel').replaceChildren(parts[0], gameElement('div', {className: 'vs', text: 'VS'}), parts[1]);
  }
  function onPhase(v, from) {
    if (v.phase === 'stealpick' || (v.phase === 'steal' && from !== 'stealpick')) { announce(['STEAL!', small(teamName(v.steal.team))], TEAM_COLORS[v.steal.team], 1.8); sounds.play('steal'); }
    if (v.phase === 'fmswap') sounds.play('bell');
    if (v.phase === 'fma') { /* new question list */ sounds.play('bell'); }
    if (v.phase === 'buzz') sounds.play('bell');
  }

  // ---------- fast money board ----------
  function buildFm(v) {
    const root = $('#fm'); root.replaceChildren();
    const head = gameElement('div', {className: 'fmhead'});
    head.append(gameElement('span', {text: `Goal: ${v.fm.goal}`}), gameElement('span', {text: who(v.fm.who[0])}), gameElement('span', {text: who(v.fm.who[1])}));
    root.append(head);
    v.fm.qs.forEach((text, i) => {
      const row = gameElement('div', {className: 'fmrow'});
      const q = gameElement('div', {className: 'fmq', text: `${i + 1}. ${text}`});
      row.append(q);
      for (let k = 0; k < 2; k++) {
        const cell = gameElement('div', {className: 'cell'});
        cell.append(gameElement('span', {className: 't'}), gameElement('span', {className: 'p'}));
        row.append(cell);
      }
      root.append(row);
    });
    const total = gameElement('div', {className: 'fmtotal'});
    total.append(gameElement('span', {text: 'TOTAL'}));
    const bar = gameElement('div', {className: 'bar'}); bar.append(gameElement('i'), gameElement('u'));
    total.append(bar, gameElement('b', {text: '0'}));
    root.append(total);
    fmBuilt = v.fm.qs.join('|');
  }
  function renderFm(v, now) {
    if (fmBuilt !== v.fm.qs.join('|')) buildFm(v);
    const root = $('#fm'), rows = [...root.querySelectorAll('.fmrow')];
    const input = v.phase === 'fma' || v.phase === 'fmb' || v.phase === 'fmswap';
    rows.forEach((row, i) => {
      [...row.querySelectorAll('.cell')].forEach((cell, k) => {
        const a = v.fm.answers[k][i];
        const key = a ? `${a.text}|${a.points}` : input ? (k === v.fm.pass && i < v.fm.qi ? 'done' : k === v.fm.pass && i === v.fm.qi && v.phase !== 'fmswap' ? 'cur' : 'lock') : 'lock';
        if (cell.dataset.key !== key) {
          cell.dataset.key = key;
          cell.className = 'cell' + (a ? ` show${a.points ? '' : ' zero'}` : ` ${key === 'done' ? 'done' : key === 'cur' ? 'cur lock' : 'lock'}`);
          cell.querySelector('.t').textContent = a ? (a.text || '(no answer)') : '';
          cell.querySelector('.p').textContent = a ? a.points : '';
        }
      });
    });
    const total = root.querySelector('.fmtotal b');
    updateGameText(total, v.fm.total);
    root.querySelector('.bar i').style.width = Math.min(100, v.fm.total / v.fm.goal * 100) + '%';
    void now;
  }

  // ---------- champion ----------
  function showResults(v) {
    mode = 'play'; $('#results').hidden = false;
    const t = v.teams[v.winner], color = TEAM_COLORS[v.winner];
    $('#results').style.setProperty('--c', color);
    $('#winner').replaceChildren(`${t.icon} ${t.name}`, small(v.fm?.won ? 'CHAMPIONS + FAST MONEY JACKPOT' : 'ARE THE CHAMPIONS'));
    $('#winner small')?.setAttribute('style', 'display:block;font-size:.4em;color:#fff');
    $('#fmline').textContent = v.quick ? `${v.teams[0].score} to ${v.teams[1].score}` : `${v.teams[0].score} to ${v.teams[1].score} · Fast Money ${v.fm ? v.fm.total : 0} of ${v.fm?.goal ?? 200}`;
    const list = $('#awards'); list.replaceChildren();
    v.players.forEach((p, i) => {
      const a = v.awards[p.id], li = gameElement('li');
      li.style.setProperty('--c', TEAM_COLORS[p.team]); li.style.animationDelay = i * .12 + 's';
      li.append(gameElement('i', {text: a.icon}), gameElement('b', {text: a.name}), gameElement('em', {text: byPid.get(p.id)?.shown ?? p.name}), gameElement('small', {text: a.note}));
      list.append(li);
    });
    confetti.burst(260); confetti.rain(160);
    sounds.play(v.winner >= 0 ? 'win' : 'sad');
    $('#again').focus({preventScroll: true});
  }

  // ---------- keyboard ----------
  const kbdTarget = v => v.phase === 'choice' ? v.choice.voter : v.phase === 'stealpick' ? v.steal.voter : v.actor;
  function kbdSend(text, shift) {
    if (!state) return;
    const v = sim.view(state), t = text.trim();
    if (v.phase === 'buzz') return void command({type: 'buzz', pid: v.buzzers[shift ? 1 : 0]});
    const pid = kbdTarget(v);
    if (!pid) return;
    if (v.phase === 'choice') return void command({type: 'vote', pid, id: /pass/i.test(t) ? 'pass' : 'play'});
    if (v.phase === 'stealpick') { const list = state.teams[v.steal.team].members; return void command({type: 'vote', pid, id: list[(Number(t) || 1) - 1] || list[0]}); }
    if (t) command({type: 'answer', pid, text: t});
  }
  addEventListener('keydown', event => {
    sounds.resume();
    if (event.target.id === 'kbd-in') {
      if (event.key === 'Enter') { kbdSend(event.target.value, event.shiftKey); event.target.value = ''; event.preventDefault(); }
      if (event.key !== 'Escape') return;
    }
    if (event.target.closest?.('button, summary') && ['Space', 'Enter'].includes(event.code)) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (event.code === 'Escape') { if (mode === 'play') pause(); return; }
    if (event.code === 'KeyM') { toggleSound(); return; }
    if (mode === 'lobby') {
      if (event.code === 'ArrowUp') moveCursor(-1);
      else if (event.code === 'ArrowDown') moveCursor(1);
      else if (event.code === 'ArrowLeft') swapTeam(-1);
      else if (event.code === 'ArrowRight') swapTeam(1);
      else if (event.code === 'Space') swapTeam(0);
      else if (event.code === 'KeyQ') quick = !quick;
      else if (event.code === 'KeyC') cpuCount = Math.min(MAX_PLAYERS, Math.max(cpuCount, seats.filter(s => s.cpu).length) + 1);
      else if (event.code === 'KeyX') cpuCount = Math.max(0, seats.filter(s => s.cpu).length - 1);
      else if (event.code === 'Enter' && !event.target.closest?.('button')) start();
      return;
    }
    if (!state) return;
    if (paused) return;
    if (state.phase === 'over' && event.code === 'Enter' && !event.target.closest?.('button')) { playAgain(); return; }
    if ((event.code === 'Enter' || event.code === 'Space') && !KEYS) command({type: 'skip'});
  });
  addEventListener('pointerdown', () => sounds.resume());
  addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play' && state?.phase !== 'over') pause(true); });
  function pause(value = !paused) {
    if (!state || state.phase === 'over') return;
    paused = value; $('#paused').hidden = !paused;
    if (paused) $('#resume').focus({preventScroll: true});
  }
  function toggleSound() {
    const next = !sounds.muted; sounds.mute(next);
    const b = $('#sound'); b.setAttribute('aria-pressed', String(!next)); b.replaceChildren(art.icon(next ? 'mute' : 'volume'));
  }
  const clicked = (sel, fn) => $(sel).addEventListener('click', () => { sounds.resume(); fn(); });
  clicked('#start', start); clicked('#again', playAgain); clicked('#lobby', toLobby); clicked('#resume', () => pause(false)); clicked('#quit', toLobby); clicked('#sound', toggleSound);
  clicked('#quick', () => { quick = !quick; }); clicked('#cpu', () => { cpuCount = Math.min(MAX_PLAYERS, Math.max(cpuCount, seats.filter(s => s.cpu).length) + 1); });

  // ---------- phones ----------
  window.couchJoinstick?.describe(() => lenses);
  function describeLobby() {
    const out = {};
    for (const s of seats) if (s.index != null) out[s.index] = {answer: {mode: 'wait', emoji: '🛋️', text: 'Waiting for the host', sub: `You are on ${s.team ? 'Team Two' : 'Team One'}`, team: {name: s.team ? 'TEAM TWO' : 'TEAM ONE', color: TEAM_COLORS[s.team], icon: s.team ? '🔵' : '🔴'}}};
    out._default = {answer: {mode: 'wait', emoji: '📺', text: 'Waiting for the host'}};
    return out;
  }
  function buildLenses() {
    if (mode === 'lobby') return describeLobby();
    if (paused) {   // phones stop counting and typing while the TV is paused
      // every phone gets the big pause card; `keep` tells the phone to hold on to a half-typed answer underneath it
      const card = {answer: {mode: 'wait', emoji: '⏸️', text: 'Paused', sub: 'Waiting for the host', keep: true}};
      const out = {_default: card};
      for (const s of byPid.values()) if (s.index != null) out[s.index] = card;
      return out;
    }
    const byId = sim.lens(state), out = {};
    for (const [pid, s] of byPid) if (s.index != null) out[s.index] = byId[pid];
    out._default = byId._default;
    return out;
  }

  // ---------- away players ----------
  function coverAway() {
    const present = new Set(gameControllerInputs().filter(p => phoneLabel(p.index) !== undefined).map(p => p.index));
    for (const [pid, s] of byPid) {
      if (s.index == null) continue;
      const here = present.has(s.index);
      sim.setAuto(state, pid, !here);
      // a phone that reopens its page takes its seat back right away: the CPU stops, and the next describe (sent on every rejoin) carries its screen
      if (here && gone.has(pid)) command({type: 'resume', pid});
      if (here) gone.delete(pid); else gone.add(pid);
    }
  }
  const gone = new Set();

  // ---------- loop ----------
  function tick(now, dt) {
    syncSeats();
    if (mode === 'lobby') { renderLobby(); lenses = buildLenses(); return; }
    if (!state) return;
    if (!paused) {
      coverAway();
      try { sim.step(state, dt * FAST); stepFails = 0; }
      catch (e) {
        fail(e);
        // a throw inside the engine must not freeze the show: drop the half-finished wait and try the next frame; give up after 30
        state.then = null; state.pending = null;
        if (++stepFails > 30) { toLobby(); return; }
      }
    }
    const v = sim.view(state);
    for (const e of sim.drain(state)) onEvent(e, v);
    if (faults > 0) { faults--; throw new Error('injected render fault'); }
    render(v, dt, now);
    lastView = v;
    lenses = buildLenses();
    if (v.phase === 'over' && !overAt && !resultsShown) overAt = now + 2200;
    if (overAt && now > overAt) { overAt = 0; resultsShown = true; showResults(v); }
  }
  function frame(now) {
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
    try { tick(now, dt); }
    catch (e) { fail(e); recover(); }
    requestAnimationFrame(frame);
  }
  // Error boundary: log, tell the room, rebuild the board from the engine state and keep going. Too many in a row sends everyone back to the lobby.
  function fail(e) {
    console.error('[feud]', e);
    const now = performance.now();
    errorTimes = [...errorTimes.filter(t => now - t < 5000), now];
    const oops = $('#oops'); if (oops) { oops.hidden = false; oops.textContent = 'Hiccup! Recovering...'; clearTimeout(oops._t); oops._t = setTimeout(() => { oops.hidden = true; }, 2500); }
  }
  function recover() {
    try {
      if (errorTimes.length > 20) { errorTimes = []; toLobby(); return; }
      if (mode === 'play' && state) { buildTeams(); buildBoard(state.q); fmBuilt = null; lastView = null; duelKey = ''; for (const el of ['#survey', '#bigx', '#announce']) $(el).classList.remove('on'); }
    } catch (e) { console.error('[feud] recover failed', e); try { toLobby(); } catch { /* nothing left to do */ } }
  }
  addEventListener('error', event => fail(event.error || event.message));
  addEventListener('unhandledrejection', event => fail(event.reason));

  function init() {
    art.marquee($('#bulbs'));
    setClock = art.ring($('#clock'));
    confetti = art.confetti($('#fx'));
    $('#sound').replaceChildren(art.icon('volume'));
    requestAnimationFrame(frame);
  }
  init();
  window.feudDebug = {get state() { return state; }, start, seats, fault(n = 1) { faults = n; }, get timers() { return timers.size; }, errors: () => errorTimes.length, command: c => command(c), get paused() { return paused; }};
})();

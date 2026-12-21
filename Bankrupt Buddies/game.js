'use strict';

// The TV side of Bankrupt Buddies: lobby, rules card, the board, animations driven by sim events, and what each phone is told.
// Rules live in sim.js, card faces in art.js and sound in audio.js. Phones are private hands; this page is the only authority.
(() => {
  const sim = window.bankrupt, art = window.bankruptArt, sounds = window.bankruptAudio();
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const FAST = Math.max(1, Math.min(8, Number(params.get('fast')) || 1));
  const DEMO = params.get('demo') === '1', DEMO_SEATS = Math.max(2, Math.min(4, Number(params.get('seats')) || 4));
  const demoSeats = () => [0, 1, 2, 3].map(i => i < DEMO_SEATS);
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PALETTE = ['#ffd166', '#4de8ff', '#ff7eb6', '#9bf06a'];
  const CPU_NAMES = ['PENNY', 'NICKEL', 'DIMES', 'QUARTER'];
  const RULES_SECONDS = 8;
  // Keep Out hands phones the description directly; the host wraps it as {[game]: description}.
  const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

  let mode = 'lobby', state = null, paused = false, last = performance.now(), rulesLeft = 0, lineup = [];
  let cpuOn = null;                 // null = automatic (fill to three seats); else four booleans toggled with 1-4
  let readyAt = 0, overAt = 0, demoAt = 0, lensAt = 0, lenses = {}, head = '', lastWindow = null, shownOver = false;
  const seats = new Map();          // phone index -> {pid, name, color, ready, away}
  const panels = new Map();         // player id -> panel refs
  const queue = [], stats = new Map(), chin = new Set();
  let wait = 0, particles = [], lastSecs = -1;

  // ---------- seats ----------
  const phoneLabel = index => typeof index === 'number' ? window.couchJoinstick?.label(index) : undefined;
  const phones = pads => pads.filter(p => phoneLabel(p.index) !== undefined);
  function syncSeats(pads) {
    const here = phones(pads), present = new Set(here.map(p => p.index));
    if (mode === 'lobby') for (const index of [...seats.keys()]) if (!present.has(index)) seats.delete(index);
    for (const pad of here) {
      let seat = seats.get(pad.index);
      if (!seat) {
        if (mode !== 'lobby') continue;   // latecomers wait for the next lobby
        seat = {ready: false, away: false};
        seats.set(pad.index, seat);
      }
      seat.name = (phoneLabel(pad.index) || 'PLAYER').toUpperCase().slice(0, 12);
    }
    let n = 0;
    for (const seat of seats.values()) seat.color = PALETTE[n++ % 4];
    // A phone that drops mid-game is covered by a CPU until it comes back.
    if (state && mode !== 'lobby') {
      for (const [index, seat] of seats) {
        if (!seat.pid) continue;
        const gone = !present.has(index);
        if (gone && !seat.away) { seat.away = true; sim.setAuto(state, seat.pid, true); }
        else if (!gone && seat.away) { seat.away = false; sim.setAuto(state, seat.pid, false); }
      }
    }
  }
  function cpuCount(humans) {
    const room = 4 - humans;
    let n = cpuOn ? cpuOn.filter(Boolean).length : Math.max(0, 3 - humans);
    n = Math.min(n, room);
    return Math.max(n, 2 - humans, 0);
  }
  function makeLineup() {
    const humans = [...seats.values()].slice(0, 4);
    const list = humans.map((s, i) => ({id: 'h' + i, name: s.name, color: PALETTE[i], cpu: false, seat: s}));
    for (let i = 0, n = cpuCount(list.length); i < n; i++) list.push({id: 'c' + i, name: CPU_NAMES[i], color: PALETTE[list.length], cpu: true});
    return list;
  }
  const indexOfPid = pid => [...seats].find(([, s]) => s.pid === pid)?.[0];
  const buzz = (pid, pattern) => { const i = indexOfPid(pid); if (i !== undefined) window.couchJoinstick?.haptic(i, pattern); };

  // ---------- lobby ----------
  function lobbyRoster() {
    const list = makeLineup(), humans = list.filter(s => !s.cpu);
    const signature = JSON.stringify(list.map(s => [s.name, s.cpu, s.seat?.ready]));
    if ($('#roster').dataset.signature !== signature) {
      $('#roster').dataset.signature = signature;
      $('#roster').replaceChildren(...list.map(s => {
        const li = gameElement('li', {text: s.cpu ? `🤖 ${s.name} (CPU)` : `📱 ${s.name} ${s.seat.ready ? '✓ READY' : '… not ready'}`});
        li.style.setProperty('--c', s.color);
        return li;
      }));
    }
    const ready = humans.filter(s => s.seat.ready).length;
    updateGameText($('#hint'), humans.length
      ? `${ready} of ${humans.length} ready. Press Ready on your phone, or Start now. Keys 1-4 toggle CPU seats.`
      : `No phones yet. Press Enter to watch ${list.length} CPUs, or keys 1-4 to change CPU seats.`);
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
    if (humans.length && ready === humans.length) { if (!readyAt) readyAt = performance.now() + 900; else if (performance.now() > readyAt) start(); }
    else readyAt = 0;
  }
  function toLobby() {
    mode = 'lobby'; state = null; paused = false; shownOver = false; readyAt = 0; queue.length = 0; chin.clear();
    for (const seat of seats.values()) { seat.ready = false; seat.away = false; seat.pid = null; }
    $('#game').hidden = true;
    for (const id of ['#rules', '#results', '#paused', '#bust']) $(id).hidden = true;
    $('#bust').replaceChildren(); $('#bust').classList.remove('on');
    $('#menu').hidden = false;
    $('#roster').dataset.signature = '';
    lensAt = 0;
  }

  // ---------- starting ----------
  function start() {
    if (mode !== 'lobby') return;
    lineup = makeLineup();
    state = sim.create(lineup.map(s => ({id: s.id, name: s.name, color: s.color, cpu: s.cpu})));
    for (const s of lineup) if (s.seat) s.seat.pid = s.id;
    stats.clear();
    for (const s of lineup) stats.set(s.id, {hits: 0, biggest: 0});
    queue.length = 0; chin.clear(); head = ''; lastWindow = null; shownOver = false; wait = 0;
    buildBoard();
    $('#menu').hidden = true;
    $('#rules').hidden = false;
    mode = 'rules'; rulesLeft = RULES_SECONDS;
    if (DEMO) rulesLeft = 1.2;
    lensAt = 0;
  }
  function beginPlay() {
    mode = 'play';
    $('#rules').hidden = true;
    $('#game').hidden = false;
    layoutStage();
    sounds.play('deal');
    lensAt = 0;
  }

  // ---------- board ----------
  function buildBoard() {
    const board = $('#board');
    board.replaceChildren();
    board.dataset.n = lineup.length;
    $('#game').dataset.n = lineup.length;
    panels.clear();
    lineup.forEach((s, i) => {
      const root = gameElement('article', {className: 'pn'});
      root.style.setProperty('--c', s.color);
      root.style.setProperty('--slot', i);
      root.setAttribute('aria-label', s.name);
      const head_ = gameElement('header'), nameEl = gameElement('h2', {text: s.name}), tag = gameElement('em', {className: 'tag'});
      head_.append(nameEl, tag);
      const cash = gameElement('div', {className: 'cash'}), inc = gameElement('p', {className: 'inc'});
      const assets = gameElement('div', {className: 'assets'}), debts = gameElement('div', {className: 'debts'});
      const hand = gameElement('div', {className: 'hand'}), pips = gameElement('p', {className: 'pips'});
      const stampEl = gameElement('div', {className: 'bk', text: 'BANKRUPT'});
      for (let k = 0; k < 3; k++) assets.append(gameElement('span', {className: 'as'}));
      root.append(head_, cash, inc, assets, debts, hand, pips, stampEl);
      board.append(root);
      panels.set(s.id, {root, cash, tag, inc, assets, debts, hand, pips, shown: state.players[i].cash, last: {}});
    });
  }
  const set = (key, ref, node, value) => { if (ref.last[key] !== value) { ref.last[key] = value; node(value); } };
  function renderBoard(v, dt) {
    v.players.forEach(p => {
      const ref = panels.get(p.id), root = ref.root, cur = v.current === p.id && !v.over;
      const diff = p.cash - ref.shown;
      ref.shown = Math.abs(diff) < 1 ? p.cash : ref.shown + diff * Math.min(1, dt * (REDUCED ? 30 : 7));
      updateGameText(ref.cash, money(ref.shown));
      root.classList.toggle('turn', cur);
      root.classList.toggle('out', p.out);
      const seat = [...seats.values()].find(s => s.pid === p.id);
      const covering = (seat?.away) || (!p.cpu && p.auto);
      const tagText = p.cpu ? '🤖 CPU' : seat?.away ? '🤖 CPU covering' : p.auto ? '🤖 AUTO' : '📱';
      set('tag', ref, x => { ref.tag.textContent = x; ref.tag.classList.toggle('cover', covering); }, tagText);
      set('inc', ref, x => { ref.inc.textContent = x; }, `+${money(p.income)} / payday${p.frozen ? ' · ❄️ FROZEN' : ''}`);
      set('assets', ref, () => [...ref.assets.children].forEach((slot, k) => {
        const a = p.assets[k];
        slot.textContent = a ? `${a.icon} +${a.income}` : '—';
        slot.title = a ? `${a.name}${a.perk ? ' (' + a.perk + ')' : ''}` : 'Empty asset slot';
        slot.classList.toggle('full', Boolean(a));
      }), JSON.stringify(p.assets.map(a => a.uid)));
      set('debts', ref, () => ref.debts.replaceChildren(...p.debts.map(d => gameElement('span', {className: 'chip', text: `📉 -${money(d.n)} x${d.left}`}))), JSON.stringify(p.debts));
      set('hand', ref, () => {
        ref.hand.replaceChildren(...Array.from({length: Math.min(p.hand, 7)}, () => gameElement('i')), gameElement('b', {text: `${p.hand} card${p.hand === 1 ? '' : 's'}`}));
      }, p.hand);
      const mine = cur && v.phase === 'main';
      set('pips', ref, () => {
        ref.pips.textContent = cur ? `PLAYS ${'●'.repeat(p.playsLeft)}${'○'.repeat(Math.max(0, 2 - p.playsLeft))}${mine ? ` · ${v.secs}s` : ''}` : '';
      }, `${cur}${p.playsLeft}${mine ? v.secs : ''}`);
      const targeted = v.window?.targets.find(t => t.id === p.id);
      root.classList.toggle('target', Boolean(targeted && !targeted.done));
    });
  }

  // ---------- stage ----------
  function layoutStage() { document.documentElement.style.setProperty('--cs', Math.max(12, Math.min(innerWidth * .0128, innerHeight * .024)).toFixed(1) + 'px'); }
  addEventListener('resize', layoutStage);
  const cardView = id => {
    const d = sim.DEFS.get(id);
    return d && {name: d.name, type: d.type, rarity: d.rarity, cost: d.cost, icon: d.icon, flavor: d.flavor, text: sim.rulesText(d)};
  };
  function slot(which, id) {
    const node = $(which === 'a' ? '#slot-a' : '#slot-d');
    node.replaceChildren();
    if (!id) return;
    const c = cardView(id);
    if (!c) return;
    const face = art.card(c, {size: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cs')) || 20});
    face.classList.add(which === 'a' ? 'slam-a' : 'slam-d');
    node.append(face);
  }
  function stamp(text, cls = '') {
    const node = $('#stamp');
    node.className = cls;
    node.textContent = text;
    void node.offsetWidth;
    node.classList.add('on');
  }
  const nameOf = id => state.players.find(p => p.id === id)?.name ?? '?';
  const colorOf = id => state.players.find(p => p.id === id)?.color ?? '#fff';

  // ---------- effects ----------
  const canvas = $('#fx'), ctx = canvas.getContext('2d');
  function resizeCanvas() { canvas.width = innerWidth; canvas.height = innerHeight; }
  addEventListener('resize', resizeCanvas); resizeCanvas();
  const center = el => { const r = el.getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2}; };
  const where = id => { const ref = panels.get(id); return ref ? center(ref.cash) : {x: innerWidth / 2, y: innerHeight / 2}; };
  function burst(x, y, count, kind, spread = 1) {
    if (REDUCED) count = Math.min(count, 4);
    for (let i = 0; i < count && particles.length < 500; i++) {
      const a = Math.random() * Math.PI * 2, sp = (150 + Math.random() * 500) * spread;
      particles.push({x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (kind === 'coin' ? 300 : 0), life: 0, max: .7 + Math.random() * .7, kind,
        size: 8 + Math.random() * 12, color: kind === 'spark' ? ['#ff5a5a', '#ffb347', '#fff'][i % 3] : ['#ffd166', '#4de8ff', '#ff7eb6', '#9bf06a', '#fff'][i % 5], spin: Math.random() * 6});
    }
  }
  function drawParticles(dt) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = particles.filter(p => (p.life += dt) < p.max);
    for (const p of particles) {
      p.vy += (p.kind === 'confetti' ? 300 : 900) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.max);
      if (p.kind === 'coin') { ctx.font = `${p.size * 2}px serif`; ctx.fillText('🪙', p.x, p.y); }
      else { ctx.fillStyle = p.color; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.spin + p.life * 6); ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
  }
  function shake(amount) {
    if (REDUCED) return;
    const g = $('#game'), a = Math.min(26, amount);
    g.animate([{transform: 'translate(0,0)'}, {transform: `translate(${a}px,${-a / 2}px)`}, {transform: `translate(${-a}px,${a / 2}px)`}, {transform: `translate(${a / 2}px,${a / 3}px)`}, {transform: 'translate(0,0)'}], {duration: 380, easing: 'ease-out'});
  }
  // A number that rises from a panel (or flies from one panel to another).
  function floater(text, from, to, cls, scale = 1) {
    const node = gameElement('span', {text, className: 'fl ' + cls});
    node.style.fontSize = `${scale * 2}rem`;
    node.style.left = from.x + 'px'; node.style.top = from.y + 'px';
    $('#floaters').append(node);
    const end = to ? {x: to.x - from.x, y: to.y - from.y} : {x: 0, y: -110};
    const frames = REDUCED ? [{opacity: 1}, {opacity: 0}] : [{transform: 'translate(-50%,-50%) scale(.4)', opacity: 0}, {transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: .15},
      {transform: `translate(calc(-50% + ${end.x}px), calc(-50% + ${end.y}px)) scale(1)`, opacity: 1, offset: .8}, {transform: `translate(calc(-50% + ${end.x}px), calc(-50% + ${end.y}px)) scale(.9)`, opacity: 0}];
    node.animate(frames, {duration: to ? 1100 : 1400, easing: 'ease-out'}).onfinish = () => node.remove();
  }
  const pulse = (id, cls) => { const r = panels.get(id)?.root; if (!r) return; r.classList.remove(cls); void r.offsetWidth; r.classList.add(cls); };

  function bankruptMoment(id) {
    const node = $('#bust');
    node.hidden = false;
    node.replaceChildren(gameElement('div', {className: 'bust-name', text: nameOf(id)}), gameElement('div', {className: 'bust-stamp', text: 'BANKRUPT'}));
    node.style.setProperty('--c', colorOf(id));
    node.classList.remove('on'); void node.offsetWidth; node.classList.add('on');
    setTimeout(() => { node.classList.remove('on'); node.hidden = true; }, 2800);
  }

  // ---------- events -> animation beats ----------
  const attackKinds = e => e.from && e.from !== e.id && !e.recoil && !e.backfire && !e.thorns && !e.debt && !e.audit && !e.event;
  function pushLog(line) {
    if (!line) return;
    const ol = $('#log');
    for (const li of ol.children) li.classList.remove('new');
    ol.append(gameElement('li', {text: line, className: 'new'}));
    while (ol.children.length > 6) ol.firstChild.remove();
    $('#live').textContent = line;
  }
  // Returns how long to hold before the next beat (seconds).
  function run(e) {
    pushLog(e.line);
    const at = e.id ? where(e.id) : {x: innerWidth / 2, y: innerHeight / 3};
    switch (e.t) {
      case 'round': head = `Round ${e.n}`; return 0;
      case 'turn': {
        slot('a'); slot('d'); chin.clear(); head = `${nameOf(e.id)}'s turn`; stamp('');
        sounds.play('turn'); buzz(e.id, [70]); pulse(e.id, 'ping');
        return .15;
      }
      case 'payday': floater(`+${money(e.n)}`, at, null, 'gain'); burst(at.x, at.y, 8 + e.n / 30, 'coin', .6); sounds.play('coin'); return .2;
      case 'draw': sounds.play('deal'); return 0;
      case 'play': {
        slot('a', e.card); slot('d'); stamp(''); chin.clear();
        const d = sim.DEFS.get(e.card);
        head = `${nameOf(e.id)} plays ${d.name}${d.type === 'attack' ? ` on ${e.targets.length > 1 ? 'EVERYBODY' : nameOf(e.targets[0])}` : ''}`;
        sounds.play('whoosh');
        if (e.cost) floater(`-${money(e.cost)}`, at, null, 'fee', .7);
        return d.type === 'attack' ? .5 : .7;
      }
      case 'defend': {
        slot('d', e.card); head = `${nameOf(e.id)} defends with ${sim.DEFS.get(e.card).name}`;
        if (e.cost) floater(`-${money(e.cost)}`, at, null, 'fee', .7);
        sounds.play('whoosh'); chin.add(e.id); return .8;
      }
      case 'block': {
        const words = {block: '🛡️ BLOCKED', dodge: '💨 DODGED', counter: '⚔️ COUNTERED!', reduce: `🛡️ -${e.pct}% DAMAGE`};
        stamp(words[e.kind] || '🛡️ BLOCKED', 'good'); sounds.play('block'); pulse(e.id, 'shield'); return .8;
      }
      case 'reflect': stamp('↩️ REFLECTED!', 'good'); sounds.play('reflect'); pulse(e.id, 'shield'); return .8;
      case 'redirect': stamp(`↪️ PASSED TO ${nameOf(e.to)}`, 'good'); sounds.play('reflect'); return .8;
      case 'hit': {
        if (attackKinds(e) && e.n && !chin.has(e.id) && sim.DEFS.get(e.card)?.type === 'attack') { chin.add(e.id); stamp('😵 TOOK IT ON THE CHIN', 'bad'); }
        if (!e.n) return 0;
        if (e.from && attackKinds(e)) { const st = stats.get(e.from); if (st) { st.hits++; st.biggest = Math.max(st.biggest, e.n); } }
        const big = e.n >= 300;
        floater(`-${money(e.n)}`, at, null, 'dmg', Math.min(1.8, 1 + e.n / 400));
        burst(at.x, at.y, 6 + e.n / 12, 'spark', Math.min(1.6, .6 + e.n / 500));
        shake(4 + e.n / 18); pulse(e.id, 'hit'); sounds.play(big ? 'bighit' : 'hit'); buzz(e.id, big ? [120] : [60]);
        return e.debt || e.audit || e.event ? .35 : .6;
      }
      case 'steal': {
        if (!e.n) return 0;
        const to = where(e.from);
        if (!e.gift && !e.event) { const st = stats.get(e.from); if (st && !e.counter) { st.hits++; st.biggest = Math.max(st.biggest, e.n); } }
        floater(`-${money(e.n)}`, at, null, 'dmg', Math.min(1.8, 1 + e.n / 400));
        setTimeout(() => { floater(`+${money(e.n)}`, at, to, 'gain', 1 + e.n / 400); burst(at.x, at.y, 10 + e.n / 20, 'coin', .7); }, 150);
        shake(3 + e.n / 30); pulse(e.id, 'hit'); sounds.play('steal'); buzz(e.id, [60]);
        return .85;
      }
      case 'gain': floater(`+${money(e.n)}`, at, null, 'gain'); burst(at.x, at.y, 6 + e.n / 25, 'coin', .5); sounds.play('coin'); return .25;
      case 'asset': { const d = sim.DEFS.get(e.card); stamp(`${d.icon} ${d.name.toUpperCase()}`, 'good'); sounds.play('coin'); return .6; }
      case 'wreck': stamp(e.seized ? '🦈 SEIZED!' : '💥 WRECKED!', 'bad'); shake(10); sounds.play('hit'); return .6;
      case 'status': {
        const words = {debt: '📉 DEBT', freeze: '❄️ FROZEN', discard: `🗑️ DISCARD ${e.n || ''}`, cleanse: '✨ CLEANSED', afk: '🤖 AUTOPILOT', dodgeFail: '🙃 TRIPPED', peek: '👀 PEEKED'};
        floater(words[e.kind] || e.kind, at, null, 'tag', .6); return .15;
      }
      case 'scraps': floater(`+${money(e.n)} scraps`, at, null, 'gain', .6); return 0;
      case 'event': {
        slot('a', e.card); slot('d'); head = 'MARKET NEWS'; stamp(''); sounds.play('siren'); return 1.1;
      }
      case 'inflation': head = `Inflation ${sim.inflation(state).toFixed(2)}x`; stamp(`📈 INFLATION ${e.value.toFixed(2)}x`, 'bad'); sounds.play('siren'); $('#t-infl').classList.add('flash'); setTimeout(() => $('#t-infl').classList.remove('flash'), 1500); return .9;
      case 'audit': stamp('🧾 THE GREAT AUDIT', 'bad'); sounds.play('audit'); shake(14); return 1.2;
      case 'bankrupt': {
        const p = where(e.id);
        bankruptMoment(e.id); sounds.play('bankrupt'); shake(24); burst(p.x, p.y, 40, 'spark', 1.4);
        buzz(e.id, [200, 80, 200]); pulse(e.id, 'hit'); return 2.4;
      }
      case 'over': {
        overAt = performance.now() + 1500; return 0;
      }
      default: return 0;   // quip, deal: the log line is the whole beat
    }
  }

  // ---------- phones ----------
  function lensFor(seat) {
    if (mode === 'lobby') {
      const list = makeLineup();
      return {screen: 'lobby', name: seat.name, color: seat.color, ready: seat.ready,
        seats: list.map(s => ({name: s.name, color: s.color, human: !s.cpu})), you: {name: seat.name, color: seat.color}};
    }
    if (mode === 'rules') return {screen: 'rules'};
    if (!seat.pid || !state) return {screen: 'wait'};
    const lens = sim.lens(state, seat.pid);
    return lens ? Object.assign({screen: state.over ? 'over' : 'play'}, lens) : {screen: 'wait'};
  }
  function publish(now) {
    if (now < lensAt) return;
    lensAt = now + 250;
    lenses = {_default: {screen: 'wait'}};
    for (const [index, seat] of seats) lenses[index] = lensFor(seat);
  }
  window.couchJoinstick?.describe(() => lenses);
  window.couchJoinstick?.onStudioMessage((index, msg) => {
    const seat = seats.get(index);
    if (!seat || !msg || typeof msg.t !== 'string') return;
    const text = v => (typeof v === 'string' && v.length <= 40 ? v : undefined);
    switch (msg.t) {
      case 'ready':
        if (mode === 'lobby') seat.ready = !seat.ready;
        else if (mode === 'rules') rulesLeft = 0;
        else if (mode === 'over') { toLobby(); const again = seats.get(index); if (again) again.ready = true; }
        lensAt = 0;
        break;
      case 'back': if (mode === 'over') toLobby(); break;
      case 'play': case 'respond': case 'end': {
        if (mode !== 'play' || paused || !seat.pid) return;
        const cmd = {t: msg.t};
        if (msg.t !== 'end') {
          if (msg.uid !== undefined && msg.uid !== null) { if (!Number.isFinite(msg.uid)) return; cmd.uid = msg.uid; }
          if (msg.target !== undefined && msg.target !== null) cmd.target = text(msg.target);
          if (msg.t === 'play' && cmd.uid === undefined) return;
        }
        seat.away = false;
        sim.command(state, seat.pid, cmd);
        lensAt = 0;
        break;
      }
    }
  });

  // ---------- results ----------
  function showResults() {
    shownOver = true; mode = 'over';
    const rows = state.players.map(p => ({p, win: state.winners.includes(p.id), st: stats.get(p.id) || {hits: 0, biggest: 0}}))
      .sort((a, b) => (b.win - a.win) || ((a.p.out - b.p.out)) || (b.p.cash - a.p.cash));
    const winners = rows.filter(r => r.win).map(r => r.p.name);
    $('#winner').textContent = winners.length > 1 ? `${winners.join(' and ')} share the win!` : `${winners[0] ?? 'Nobody'} wins!`;
    $('#winner').style.color = rows.find(r => r.win)?.p.color ?? '#fff';
    $('#ranking').replaceChildren(...rows.map((r, i) => {
      const li = gameElement('li');
      li.style.setProperty('--c', r.p.color);
      li.append(gameElement('b', {text: `${r.win ? '🏆' : '#' + (i + 1)} ${r.p.name}`}),
        gameElement('span', {text: `${r.st.hits} hits · biggest ${money(r.st.biggest)}`}),
        gameElement('b', {text: r.p.out ? 'BANKRUPT' : money(r.p.cash)}));
      return li;
    }));
    $('#results').hidden = false;
    sounds.play('win');
    for (let k = 0; k < 8; k++) setTimeout(() => burst(Math.random() * innerWidth, -10, 25, 'confetti', .4), k * 350);
    for (const p of state.players) if (state.winners.includes(p.id)) buzz(p.id, [100, 50, 100, 50, 200]);
    lensAt = 0; demoAt = performance.now() + 14000;
    $('#again').focus({preventScroll: true});
  }

  // ---------- pause / input ----------
  function pause(value = !paused) {
    if (mode !== 'play') return;
    paused = value;
    $('#paused').hidden = !paused;
    if (paused) $('#resume').focus({preventScroll: true});
  }
  const click = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); action(); });
  click('#start', start);
  click('#rules-go', () => { rulesLeft = 0; });
  click('#again', toLobby);
  click('#lobby', toLobby);
  click('#resume', () => pause(false));
  click('#quit', toLobby);
  $('#sound').addEventListener('click', event => {
    const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', on);
    event.currentTarget.textContent = on ? 'Sound on' : 'Sound off';
    sounds.mute(!on);
  });
  addEventListener('pointerdown', () => sounds.resume());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  addEventListener('keydown', event => {
    sounds.resume();
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape') { if (mode === 'play') pause(); return; }
    if (event.target.closest?.('button, summary, a')) return;   // let a focused control handle its own Enter/Space
    if (mode === 'lobby') {
      if (event.code === 'Enter' || event.code === 'NumpadEnter') start();
      else if (/^Digit[1-4]$/.test(event.code)) {
        if (!cpuOn) { const n = cpuCount(seats.size); cpuOn = [0, 1, 2, 3].map(i => i < n); }
        const i = Number(event.code.slice(5)) - 1;
        cpuOn[i] = !cpuOn[i];
        sounds.play('click'); $('#roster').dataset.signature = ''; lensAt = 0;
      }
    } else if (mode === 'rules' && ['Enter', 'Space', 'NumpadEnter'].includes(event.code)) rulesLeft = 0;
    else if (mode === 'over' && event.code === 'Enter') toLobby();
    else if (paused && event.code === 'Enter') pause(false);
  });

  // ---------- loop ----------
  function renderTop(v) {
    updateGameText($('#t-round'), `Round ${v.round}`);
    updateGameText($('#t-min'), `Minute ${v.era}`);
    updateGameText($('#t-infl'), `📈 Inflation ${v.inflation.toFixed(2)}x`);
    const audit = $('#t-audit'), soon = v.era >= sim.CONFIG.auditFrom - 2 && !v.audit;
    audit.hidden = !v.audit && !soon;
    audit.textContent = v.audit ? `⚠️ GREAT AUDIT: -${money(v.audit)} every payday` : `🧾 Great Audit at minute ${sim.CONFIG.auditFrom}`;
    audit.classList.toggle('alarm', Boolean(v.audit));
    $('#t-living').hidden = !v.living;
    updateGameText($('#t-living'), `🏠 Living costs -${money(v.living)}`);
    const ev = $('#t-event');
    ev.hidden = !v.event;
    if (v.event) { updateGameText(ev, `${v.event.icon} ${v.event.name}`); ev.title = v.event.text; }
    updateGameText($('#t-deck'), `🂠 Deck ${v.deck}`);
    updateGameText($('#stage-head'), head);
  }
  function renderWindow(v) {
    const w = v.window, ring = $('#ring');
    ring.hidden = !w;
    $('#ring-who').textContent = w ? '' : '';
    if (!w) { lastWindow = null; $('#ring-who').textContent = ''; return; }
    const key = w.attacker + w.card.name + state.clock.toFixed(0) + v.players.find(p => p.id === w.attacker)?.cash;
    const frac = Math.max(0, state.t) / sim.CONFIG.windowTime;
    $('#ring-fg').style.strokeDashoffset = String(276 * (1 - frac));
    const secs = Math.ceil(Math.max(0, state.t));
    updateGameText($('#ring-n'), secs);
    const waiting = w.targets.filter(t => !t.done).map(t => nameOf(t.id)), done = w.targets.filter(t => t.done).map(t => nameOf(t.id));
    $('#ring-who').textContent = (waiting.length ? `Answering: ${waiting.join(', ')}` : 'Everyone has answered') + (done.length ? ` · Done: ${done.join(', ')}` : '');
    if (!lastWindow) {
      lastWindow = key;
      for (const t of w.targets) if (!t.done) buzz(t.id, [90, 50, 90]);
    }
    if (secs !== lastSecs && secs <= 3 && secs > 0 && waiting.length) sounds.play('tick');
    lastSecs = secs;
  }

  function frame(now) {
    const real = Math.min(.1, (now - last) / 1000);
    last = now;
    const pads = gameControllerInputs();
    syncSeats(pads);
    if (mode === 'lobby') {
      lobbyRoster();
      if (DEMO && !state && !readyAt) { cpuOn = demoSeats(); seats.clear(); start(); }
    } else if (mode === 'rules') {
      rulesLeft -= real;
      updateGameText($('#rules-n'), Math.max(0, Math.ceil(rulesLeft)));
      if (rulesLeft <= 0) beginPlay();
    } else if (mode === 'play' || mode === 'over') {
      if (mode === 'play' && !paused) {
        let owed = real * FAST;
        while (owed > 1e-6 && !(state.over && state.phase === 'over')) {
          const h = Math.min(.1, owed);
          owed -= h;
          for (const e of sim.step(state, h)) queue.push(e);
        }
        wait -= real * FAST * (queue.length > 8 ? 3 : 1);
        while (wait <= 0 && queue.length) wait = run(queue.shift());
        if (state.over && state.phase === 'over' && !queue.length && !shownOver && now > overAt) showResults();
        if (lensAt - now > 200) lensAt = now;
      }
      const v = sim.view(state);
      renderTop(v); renderBoard(v, paused ? 0 : real); renderWindow(v);
      if (mode === 'over' && DEMO && now > demoAt) { toLobby(); cpuOn = demoSeats(); seats.clear(); state = null; start(); }
    }
    drawParticles(paused ? 0 : real);
    publish(now);
    requestAnimationFrame(frame);
  }
  // A demo run loops back through this guard: lobby with no state starts it.
  requestAnimationFrame(frame);
})();

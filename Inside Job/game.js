'use strict';

// The TV side of Inside Job: setup, tutorial, bidding clock, reveals, recaps, the finale and what each phone is told.
// Rules live in sim.js, the reveal show in stage.js. This page is the only authority; a phone only ever gets sim.lens() for its own crew.
(() => {
  const sim = window.insideJob, art = window.insideArt, sounds = window.insideAudio();
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const params = new URLSearchParams(location.search);
  const FAST = Math.max(1, Math.min(20, Number(params.get('fast')) || 1));
  const DEMO = params.get('demo') === '1';
  const CPU_NAMES = ['VINNY', 'MARGO', 'KNUCKS', 'SILK', 'DUTCH', 'PEARL'];
  const CHOICE_SECONDS = 30, AWAY_SECONDS = 25;
  // Reveal triggers for development only: ?dev=1 on a local address.
  document.head.append(Object.assign(document.createElement('style'), {textContent: `:root{${window.insideArt.TOKENS}}`}));
  const DEV = params.get('dev') === '1' && /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);

  // Settings the host can change; each is one button that cycles (Player 1 gets the whole list).
  const store = (() => { try { return JSON.parse(localStorage.getItem('inside-settings')) || {}; } catch { return {}; } })();
  const SETTINGS = {
    crews: {label: 'Crews', values: [3, 4, 5, 6], initial: 4},
    length: {label: 'Length', values: ['full', 'short'], names: ['Full · ~30 min', 'Short · ~20 min'], initial: 'full'},
    time: {label: 'Bid timer', values: [60, 90, 120, 180], names: ['60s', '90s', '120s', '180s'], initial: 90},
    music: {label: 'Music', values: [0, .3, .6, 1], names: ['Off', '30%', '60%', '100%'], initial: .6},
    sfx: {label: 'Sound', values: [0, .3, .6, 1], names: ['Off', '30%', '60%', '100%'], initial: 1},
    motion: {label: 'Motion', values: ['full', 'reduced'], names: ['Full', 'Reduced'], initial: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full'},
  };
  const set = Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.values.includes(store[k]) ? store[k] : s.initial]));
  const BUTTONS = {crews: ['#crew-count'], length: ['#length'], time: ['#bid-time'], music: ['.music'], sfx: ['.sfx'], motion: ['.motion']};
  function paintSettings() {
    for (const [key, s] of Object.entries(SETTINGS)) {
      const at = s.values.indexOf(set[key]), names = s.names ?? s.values.map(String);
      for (const node of BUTTONS[key].flatMap($$)) {
        node.textContent = `${s.label}: ${names[at]}`;
        node.dataset.options = JSON.stringify(names);
        node.dataset.at = at;
      }
    }
    sounds.volume('music', set.music);
    sounds.volume('sfx', set.sfx);
    document.documentElement.classList.toggle('calm', set.motion === 'reduced');
    try { localStorage.setItem('inside-settings', JSON.stringify(set)); } catch {}
  }
  const calm = () => set.motion === 'reduced';

  let mode = 'lobby', state = null, paused = false, last = performance.now();
  let clock = 0, beats = [], wait = 0, slide = 0, botAt = new Map(), lensAt = 0, lenses = {};
  let shown = null;          // what the table is allowed to show yet: the rules engine is already a step ahead
  let news = {}, onStage = null, before = null, tally = null;
  const seats = new Map();   // relay seat number -> {index, name, ready, away, pid}

  // ---------- seats ----------
  const label = index => typeof index === 'number' ? window.couchJoinstick?.label(index) : undefined;
  function syncSeats(pads, dt) {
    const present = new Set();
    for (const pad of pads) {
      if (label(pad.index) === undefined) continue;
      const slot = window.couchJoinstick.slot(pad.index);
      present.add(slot);
      let seat = seats.get(slot);
      if (!seat) {
        if (mode !== 'lobby' || seats.size >= 6) continue;   // latecomers wait for the next game
        seats.set(slot, seat = {ready: false, away: 0});
      }
      seat.index = pad.index;
      seat.name = (label(pad.index) || 'PLAYER').toUpperCase().slice(0, 10);
    }
    for (const [slot, seat] of seats) {
      if (present.has(slot)) { seat.away = 0; continue; }
      if (mode === 'lobby') seats.delete(slot);
      else if (!paused) seat.away += dt;
    }
  }
  const seatOf = pid => [...seats.values()].find(s => s.pid === pid);
  const buzz = (pid, pattern) => { const s = seatOf(pid); if (s) window.couchJoinstick?.haptic(s.index, pattern); };
  const pidNumber = pid => Number(pid.slice(1));
  const crewOf = pid => art.CREWS[pidNumber(pid)];
  const nameOf = pid => sim.player(state, pid).name;

  // ---------- lobby ----------
  function lineup() {
    const humans = [...seats.entries()].sort(([a], [b]) => a - b).map(([, seat]) => seat);
    const total = Math.max(set.crews, humans.length);
    return Array.from({length: total}, (_, i) => humans[i]
      ? {id: 'p' + i, name: humans[i].name, cpu: false, seat: humans[i], color: art.CREWS[i].color}
      : {id: 'p' + i, name: CPU_NAMES[i], cpu: true, color: art.CREWS[i].color});
  }
  let readyAt = 0;
  function lobby() {
    const list = lineup(), humans = list.filter(p => !p.cpu);
    const signature = JSON.stringify(list.map(p => [p.name, p.cpu, p.seat?.ready]));
    const roster = $('#roster');
    if (roster.dataset.signature !== signature) {
      roster.dataset.signature = signature;
      roster.replaceChildren(...list.map((p, i) => {
        const li = gameElement('li');
        li.style.setProperty('--c', p.color);
        li.innerHTML = art.avatar(art.CREWS[i]) + art.marker(art.CREWS[i]);
        li.append(gameElement('b', {text: p.name}), gameElement('small', {text: p.cpu ? '🤖 CPU' : p.seat.ready ? '✅ Ready' : '📱 Joined'}));
        return li;
      }));
    }
    const ready = humans.filter(p => p.seat.ready).length;
    updateGameText($('#hint'), humans.length ? `${ready} of ${humans.length} ready. CPU crews fill the other seats.` : 'Scan to join with your phone, or press Start to watch CPU crews.');
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite) {
      updateGameText($('#code'), invite.code);
      if (invite.qrImage && $('#qr').getAttribute('src') !== invite.qrImage) $('#qr').src = invite.qrImage;
    }
    if (humans.length && ready === humans.length) {
      if (!readyAt) readyAt = performance.now() + 1500;
      else if (performance.now() > readyAt) start();
    } else readyAt = 0;
  }

  function show(id, on) { $(id).hidden = !on; }
  function toLobby() {
    mode = 'lobby'; state = null; shown = null; tally = null; paused = false; readyAt = 0; beats = []; news = {};
    stage.clear(); stage.close(); sounds.hold(false); document.body.classList.remove('halt');
    for (const seat of seats.values()) { seat.ready = false; seat.pid = null; }
    for (const id of ['#table', '#tutorial', '#finale', '#paused', '#pause', '#skip', '#choosing', '#card']) show(id, false);
    show('#menu', true);
    $('#fx').replaceChildren();
    $('#roster').dataset.signature = '';
    lensAt = 0;
  }

  // ---------- tutorial ----------
  const chips = v => v.map((n, i) => n ? `<span class="chip">${art.icon(sim.RES[i])}<b>${n}</b></span>` : '').join('');
  function showSlide(i) {
    slide = i;
    const {title, text, art: picture} = art.slides[i];
    $('#tut-title').textContent = title;
    $('#tut-text').textContent = text;
    const node = $('#tut-art');
    node.innerHTML = picture();
    [...node.children].forEach((child, k) => child.style.setProperty('--i', k));
    $('#tut-dots').textContent = art.slides.map((_, k) => k === i ? '●' : '○').join(' ');
    $('#tut-next').textContent = i === art.slides.length - 1 ? 'Start the job' : 'Next';
    clock = 9;
    sounds.play('card');
    lensAt = 0;
  }
  const nextSlide = () => { if (mode !== 'tutorial') return; if (slide < art.slides.length - 1) showSlide(slide + 1); else beginTable(); };

  // ---------- the table ----------
  function start() {
    if (mode !== 'lobby') return;
    const list = lineup();
    state = sim.create(list, {length: set.length});
    for (const p of list) if (p.seat) p.seat.pid = p.id;
    show('#menu', false);
    mode = 'tutorial';
    show('#tutorial', true);
    show('#pause', true);
    sounds.resume();   // allowed if this screen has been clicked at all
    sounds.play('start');
    showSlide(0);
    $('#tut-next').focus({preventScroll: true});
  }

  function beginTable() {
    show('#tutorial', false);
    show('#table', true);
    $('#map').innerHTML = art.city(sim.DISTRICTS);
    $('#crews').replaceChildren(...state.players.map((p, i) => {
      const li = gameElement('li');
      li.id = 'crew-' + p.id;
      li.style.setProperty('--c', p.color);
      li.innerHTML = `${art.avatar(art.CREWS[i])}<div class="who">${art.marker(art.CREWS[i])}<b></b><span class="flag"></span></div><div class="res-row"></div><strong class="rep"></strong>`;
      return li;
    }));
    $('#fixers').replaceChildren(...sim.FIXERS.map((f, i) => {
      const li = gameElement('li');
      li.id = 'fx-' + f.id;
      li.innerHTML = `<i>${i + 1}</i>${art.fixer(f.id)}<b>${f.name}</b><div class="gain">${reward(f)}</div><div class="ban">${banned(f)}</div>`;
      return li;
    }));
    stage.setup();
    sync();
    beginRound();
  }
  const reward = f => [f.rep ? `<span class="chip rep">★<b>${f.rep}</b></span>` : '', chips(f.gain),
    f.district ? `<span class="where">${sim.DISTRICT[f.district].name}</span>` : '',
    f.special ? `<span class="where">${f.special === 'steal' ? 'Take a marker' : 'Swap markers'}</span>` : ''].join('');
  const banned = f => f.ban.some(Boolean) ? 'no ' + f.ban.map((b, i) => b ? `<span class="x">${art.icon(sim.RES[i])}</span>` : '').join('') : '';

  // The table shows `shown`; sync() catches it up with the rules engine.
  function sync() {
    shown = {board: Object.fromEntries(Object.entries(state.board).map(([k, v]) => [k, v.slice()])),
      crews: Object.fromEntries(state.players.map(p => [p.id, {res: p.res.slice(), rep: p.rep}]))};
    paint();
  }
  const boardView = board => Object.fromEntries(sim.DISTRICTS.map(d => [d.id, {owners: board[d.id], spaces: sim.spaces(state, d.id), bonus: sim.bonusOf(state, d.id)}]));
  function paint(fresh = []) {
    art.paintCity($('#map'), boardView(shown.board), crewOf, sim.leaders(shown.board), nameOf, fresh);
    for (const p of state.players) paintCrew(p.id);
    const left = sim.DISTRICTS.reduce((t, d) => t + sim.spaces(state, d.id) - shown.board[d.id].length, 0);
    updateGameText($('#t-left'), left ? `${left} spaces left` : 'City is full: last round!');
    updateGameText($('#t-round'), `Round ${state.round}`);
  }
  function paintCrew(pid, bump) {
    const li = $('#crew-' + pid), mine = shown.crews[pid];
    li.querySelector('.who b').textContent = nameOf(pid);
    const row = li.querySelector('.res-row');
    const html = chips(mine.res) || '<span class="none">all in</span>';
    if (row.dataset.html !== html) { row.dataset.html = html; row.innerHTML = html; }
    updateGameText(li.querySelector('.rep'), `★ ${tally ? tally[pid] : mine.rep}`);
    if (bump && !calm()) li.querySelector(bump).animate([{scale: 1}, {scale: 1.35}, {scale: 1}], {duration: 260});
  }

  // ---------- interludes: a card over the map between rounds ----------
  function card(kicker, title, body) {
    const node = $('#card');
    node.innerHTML = `<p class="kicker">${kicker}</p><h2>${title}</h2><div class="card-body">${body}</div>`;
    show('#card', true);
    node.classList.remove('pop-in'); void node.offsetWidth; node.classList.add('pop-in');
  }
  const introCard = () => {
    const lead = sim.leaders(state.board);
    card(state.round === 1 ? 'The job begins' : 'Next night', `Round ${state.round}`,
      `<ul class="leaders">${sim.DISTRICTS.map(d => `<li>${lead[d.id].id ? art.marker(crewOf(lead[d.id].id)) : '<i class="open"></i>'}<b>${d.name}</b><small>${state.board[d.id].length}/${sim.spaces(state, d.id)}</small></li>`).join('')}</ul>`);
    sounds.play('banner');
  };
  function swingCard(hit) {
    const who = nameOf(hit.id);
    card('Biggest swing', hit.type === 'lead' ? `${who} takes the ${sim.DISTRICT[hit.district].name}` : `${who} hauls in ★${hit.n}`,
      `${art.avatar(crewOf(hit.id), 'happy')}<p>${hit.type === 'lead' ? `${hit.from ? `Snatched from ${nameOf(hit.from)}. ` : ''}${hit.n} points on the line.` : 'The most Rep anyone made this round.'}</p>`);
    sounds.play('win');
  }
  function interlude(steps) {
    mode = 'interlude';
    beats = steps;
    wait = 0;
    stage.clear(); stage.close();
    show('#skip', true);
    lensAt = 0;
  }

  function beginRound() {
    // Last round's headline, then the new round's title card, then the clock.
    const hit = state.round > 1 && before && sim.swing(state, before);
    interlude([...(hit ? [[2.8, () => swingCard(hit)]] : []), [1.8, introCard], [0, beginBidding]]);
    news = {}; onStage = null;
    sync();
    $$('#fixers li').forEach(li => { li.className = ''; li.querySelector('svg.fixer').outerHTML = art.fixer(li.id.slice(3)); });
  }
  function beginBidding() {
    mode = 'bid';
    clock = set.time;
    before = sim.snapshot(state);
    // CPU crews take a few seconds, like anyone would.
    botAt = new Map(state.players.filter(p => p.cpu).map(p => [p.id, set.time - 3 - Math.random() * 12]));
    show('#card', false);
    sounds.play('card');
    announce(`Round ${state.round}. Place your bids.`);
    for (const p of state.players) buzz(p.id, [60, 60, 60]);
    lensAt = 0;
  }
  const announce = text => { $('#live').textContent = text; };

  function bidding(dt) {
    const before = Math.ceil(clock);
    clock -= dt;
    for (const p of state.players) {
      if (state.locked[p.id]) continue;
      const seat = seatOf(p.id);
      if (p.cpu ? clock <= botAt.get(p.id) : seat?.away > AWAY_SECONDS) {
        if (p.cpu) sim.botBid(state, p.id); else sim.fill(state, p.id);
        sounds.play('lock'); lensAt = 0;
      }
    }
    const secs = Math.max(0, Math.ceil(clock));
    if (secs !== before && secs <= 10 && secs > 0) sounds.play('tick');
    for (const p of state.players) {
      const li = $('#crew-' + p.id), seat = seatOf(p.id);
      li.classList.toggle('locked', !!state.locked[p.id]);
      updateGameText(li.querySelector('.flag'), state.locked[p.id] ? '✔ LOCKED IN' : seat?.away ? '💤 asleep' : 'thinking…');
    }
    if (sim.ready(state) || clock <= 0) startReveal();
  }

  function startReveal() {
    if (mode !== 'bid') return;
    sim.reveal(state);
    mode = 'reveal';
    beats = []; wait = .8;
    for (const p of state.players) { const li = $('#crew-' + p.id); li.classList.remove('locked'); li.querySelector('.flag').textContent = ''; }
    sync();
    announce('Bids are in. Revealing.');
    sounds.play('start');
    stage.open();
    stage.show(true);
    lensAt = 0;
  }

  // ---------- reveal ----------
  // An icon that arcs from one element to another and calls `done` when it lands.
  function fly(html, from, to, delay, done) {
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    if (calm() || !a.width) return done?.();
    const node = gameElement('span', {className: 'flyer'});
    node.innerHTML = html;
    const x = a.left + a.width / 2, y = a.top + a.height / 2, dx = b.left + b.width / 2 - x, dy = b.top + b.height / 2 - y;
    node.style.left = x + 'px';
    node.style.top = y + 'px';
    $('#fx').append(node);
    const lift = Math.min(innerHeight * .28, Math.abs(dx) * .35 + 60);
    const frames = Array.from({length: 11}, (_, i) => {
      const t = i / 10;
      return {transform: `translate(-50%,-50%) translate(${dx * t}px,${dy * t - 4 * lift * t * (1 - t)}px) scale(${1.5 - .6 * t})`, opacity: i ? 1 : 0};
    });
    node.animate(frames, {duration: 750 / FAST, delay: delay / FAST, easing: 'ease-in', fill: 'backwards'}).onfinish = () => { node.remove(); done?.(); };
  }

  // The winner's haul leaves the fixer and ticks their counters up as each piece lands.
  function pay(event, from) {
    const f = sim.FIXER[event.fixer], pid = event.winner, mine = shown.crews[pid], panel = $('#crew-' + pid);
    let n = 0;
    f.gain.forEach((count, i) => {
      for (let k = 0; k < count; k++) fly(art.token(sim.RES[i]), from, panel.querySelector('.res-row'), n++ * 110,
        () => { if (shown.crews[pid] !== mine) return; mine.res[i]++; paintCrew(pid, '.res-row'); sounds.play('click'); });
    });
    const stars = Math.min(f.rep, 8);
    for (let k = 0; k < stars; k++) fly('<span class="star">★</span>', from, panel.querySelector('.rep'), n++ * 80,
      () => { if (shown.crews[pid] !== mine) return; mine.rep++; paintCrew(pid, '.rep'); });
    if (n) sounds.play('coin');
  }

  function shake(amount) {
    if (calm()) return;
    const a = Math.min(22, amount) / 16;
    $('#table').animate([0, [a, -a / 2], [-a, a / 2], [a / 2, a / 3], 0].map(p => ({translate: p ? `${p[0]}rem ${p[1]}rem` : '0 0'})), {duration: 320 / FAST});
  }
  const stage = window.insideStage({art, sounds, sim, calm: () => calm(), crewOf: pid => crewOf(pid), nameOf: pid => nameOf(pid), chips, reward, banned, shake});

  // The moment a result is on the TV is the first moment any phone may hear of it.
  function tell(event, text) {
    news = {};
    for (const b of event.bids) {
      news[b.id] = {fixer: event.fixer, kind: b.id === event.winner ? 'won' : event.tie.includes(b.id) ? 'tied' : 'outbid'};
      buzz(b.id, news[b.id].kind === 'won' ? [80, 40, 120] : news[b.id].kind === 'tied' ? [200] : [40, 60, 40]);
    }
    $('#st-result').textContent = text;
    $('#st-result').className = event.tie.length ? 'tie' : event.winner ? 'win' : '';
    announce(text);
    const li = $('#fx-' + event.fixer), top = event.bids.at(-1)?.v;
    li.classList.add('done');
    if (top) li.querySelector('svg.fixer').outerHTML = art.fixer(event.fixer, event.tie.length ? 'tie' : top[0] ? 'threatened' : top[1] ? 'blackmailed' : 'bribed');
    lensAt = 0;
  }

  // Beats for one fixer, including its marker landing on the map.
  function show1(event) {
    const out = [[0, () => { news = {}; onStage = event.fixer; stage.show(true); $$('#fixers li').forEach(li => li.classList.toggle('now', li.id === 'fx-' + event.fixer)); lensAt = 0; }],
      ...stage.script(event, {result: text => tell(event, text), pay})];
    const district = sim.FIXER[event.fixer].district;
    if (event.marker === 'placed') out.push(
      [.45, () => { stage.show(false); sounds.play('whoosh'); }],
      [1, () => {
        shown.board[district].push(event.winner);
        paint([[district, shown.board[district].length - 1]]);
        sounds.play('slam'); shake(9);
      }]);
    return out;
  }

  const describeMarker = m => `${nameOf(m.owner)} in ${sim.DISTRICT[m.district].name}`;
  function startChoice() {
    mode = 'choose';
    const p = state.pending;
    clock = sim.player(state, p.id).cpu ? 2 : CHOICE_SECONDS;
    stage.show(false);   // the winner needs to see the map
    $('#choosing').textContent = `${nameOf(p.id)} is choosing ${p.type === 'steal' ? 'a piece to take' : 'two pieces to swap'}…`;
    show('#choosing', true);
    announce($('#choosing').textContent);
    sounds.play('sneak'); buzz(p.id, [100, 60, 100]);
    lensAt = 0;
  }
  function choose(pid, index) {
    const done = sim.choose(state, pid, index);
    if (!done) return;
    mode = 'reveal';
    show('#choosing', false);
    wait = 1.8;
    if (done.choice) {
      // The taken or swapped pieces drop back onto the map in their new colours.
      const was = shown.board;
      sync();
      const fresh = done.choice.map(m => [m.district, state.board[m.district].findIndex((o, i) => o !== was[m.district][i])]);
      $('#map').querySelectorAll('.pins').forEach(node => { node.dataset.html = ''; });
      paint(fresh);
      sounds.play('slam'); shake(12);
      announce(done.type === 'steal' ? `${nameOf(pid)} took a piece from ${describeMarker(done.choice[0])}.` : `${nameOf(pid)} swapped: ${done.choice.map(describeMarker).join(' and ')}.`);
      banner($('#live').textContent);
    } else banner(`${nameOf(pid)} passed.`);
    lensAt = 0;
  }
  function banner(text) {
    const node = gameElement('p', {className: 'banner', text});
    $('#fx').append(node);
    node.animate([{opacity: 0, scale: .8}, {opacity: 1, scale: 1, offset: .12}, {opacity: 1, offset: .85}, {opacity: 0}], {duration: 2600 / FAST}).onfinish = () => node.remove();
  }

  function revealing(dt) {
    wait -= dt;
    if (wait > 0) return;
    if (beats.length) { const [hold, action] = beats.shift(); action(); wait = hold; return; }
    if (state.pending) return startChoice();
    // Everything paid so far is now showing, whatever happened to the flights.
    const round = state.round;
    sync();
    const event = sim.next(state);
    if (event) { beats = show1(event); return; }
    onStage = null;
    sounds.duck(1);
    if (state.phase === 'over') beginScoring();
    else if (state.round !== round) beginRound();
  }

  // ---------- the finale, district by district ----------
  function beginScoring() {
    mode = 'scoring';
    news = {};
    tally = Object.fromEntries(state.players.map(p => [p.id, p.rep]));
    sync();
    stage.clear(); stage.close();
    show('#skip', true);
    $$('#fixers li').forEach(li => { li.className = ''; });
    const result = state.result;
    const steps = [[2, () => { card('The city is taken', 'Counting up', '<p>District by district.</p>'); sounds.play('fanfare'); }]];
    for (const d of result.districts) steps.push(
      [1.1, () => {
        const name = sim.DISTRICT[d.district].name;
        $$('#map .district').forEach(node => node.classList.toggle('now', node.dataset.id === d.district));
        card(`${name} · +${d.bonus}`, 'Who owns it?', `${art.landmark(d.district)}<ol class="columns">${state.players.filter(p => d.count[p.id]).map(p =>
          `<li style="--c:${p.color};--h:${d.count[p.id]}" data-pid="${p.id}"><span>${d.count[p.id]}</span><i></i>${art.marker(crewOf(p.id))}<small></small></li>`).join('')}</ol>`);
        $$('#card .columns li').forEach(li => { li.querySelector('small').textContent = nameOf(li.dataset.pid); });
        sounds.play('drumroll'); sounds.drumroll(1.1);
      }],
      [1.5, () => {
        const name = sim.DISTRICT[d.district].name;
        $('#card h2').textContent = d.winner ? `${nameOf(d.winner)} +${d.bonus}` : 'Tied: nobody';
        if (!d.winner) return void sounds.play('tie');
        const column = $(`#card li[data-pid="${d.winner}"]`);
        column.classList.add('won');
        sounds.play('crash'); buzz(d.winner, [80]);
        announce(`${name}: ${nameOf(d.winner)} wins ${d.bonus}`);
        for (let k = 0; k < 6; k++) fly('<span class="star">★</span>', column, $(`#crew-${d.winner} .rep`), k * 90,
          k === 5 ? () => { if (tally) { tally[d.winner] += d.bonus; paintCrew(d.winner, '.rep'); } } : undefined);
      }]);
    steps.push([2.6, () => {
      $$('#map .district').forEach(node => node.classList.remove('now'));
      card('Last of all', 'Leftovers', `<p class="leftovers">${chips([1, 0, 0])} 4 ${chips([0, 1, 0])} 2 ${chips([0, 0, 1])} 1</p>`);
      for (const r of result.rows) { tally[r.id] = r.total; paintCrew(r.id, '.rep'); }
      sounds.play('coin');
    }]);
    beats = steps;
    wait = 0;
    lensAt = 0;
  }
  function scoring(dt) {
    wait -= dt;
    if (wait > 0) return;
    if (beats.length) { const [hold, action] = beats.shift(); action(); wait = hold; } else showResults();
  }

  function showResults() {
    mode = 'over';
    show('#skip', false); show('#pause', false); show('#card', false);
    sounds.hush(); sounds.duck(1);
    const {rows, winners} = state.result;
    tally = Object.fromEntries(rows.map(r => [r.id, r.total]));
    $('#winner').textContent = winners.length > 1 ? `${winners.map(nameOf).join(' & ')} share the city!` : `${nameOf(winners[0])} runs this town!`;
    // Podium order: second, first, third. The rest stand in the wings.
    const place = r => 1 + rows.filter(o => o.total > r.total).length;
    const order = [rows[1], rows[0], rows[2], ...rows.slice(3)].filter(Boolean);
    $('#podium').replaceChildren(...order.map(r => {
      const li = gameElement('li', {className: 'p' + Math.min(4, place(r))});
      li.style.setProperty('--c', crewOf(r.id).color);
      li.innerHTML = `${art.avatar(crewOf(r.id), place(r) === 1 ? 'happy' : place(r) > 2 ? 'sad' : 'idle')}<p>${art.marker(crewOf(r.id))}<b></b></p>
<div class="block"><strong>${r.total}</strong><small>Rep ${r.rep} · Districts ${r.bonus} · Left ${r.leftover}</small><em>${place(r)}</em></div>`;
      li.querySelector('b').textContent = nameOf(r.id);
      return li;
    }));
    $('#awards').replaceChildren(...sim.awards(state).map((a, i) => {
      const li = gameElement('li');
      li.style.setProperty('--c', crewOf(a.id).color);
      li.style.setProperty('--i', i);
      li.innerHTML = `<strong>${a.title}</strong><span>${art.marker(crewOf(a.id))}<b></b></span><small>${a.detail}</small>`;
      li.querySelector('b').textContent = nameOf(a.id);
      return li;
    }));
    show('#finale', true);
    sounds.play('fanfare');
    if (!calm()) for (let i = 0; i < 70; i++) {
      const c = gameElement('i', {className: 'confetti'});
      c.style.cssText = `left:${Math.random() * 100}%;background:${art.CREWS[i % 6].color};animation-delay:${Math.random() * 2}s;animation-duration:${2.5 + Math.random() * 2}s`;
      $('#fx').append(c);
    }
    for (const id of winners) buzz(id, [100, 50, 100, 50, 200]);
    $('#again').focus({preventScroll: true});
    lensAt = 0;
  }

  // ---------- pause, skip, kick ----------
  function pause(value = !paused) {
    if (!['tutorial', 'interlude', 'bid', 'reveal', 'choose', 'scoring'].includes(mode)) return;
    paused = value;
    show('#paused', paused);
    document.body.classList.toggle('halt', paused);
    for (const a of document.getAnimations()) if (paused) a.pause(); else a.play();
    sounds.hold(paused);
    lensAt = 0;
    if (paused) {
      $('#kicks').replaceChildren(...state.players.filter(p => !p.cpu).map(p => {
        const b = gameElement('button', {text: `Remove ${p.name}`});
        b.addEventListener('click', () => kick(p.id));
        return b;
      }));
      $('#resume').focus({preventScroll: true});
    }
  }
  function kick(pid) {
    const p = sim.player(state, pid);
    const entry = [...seats].find(([, s]) => s.pid === pid);
    if (entry) { window.couchJoinstick?.kick(entry[1].index); seats.delete(entry[0]); }
    p.cpu = true;
    p.name += ' 🤖';
    if (mode === 'bid') botAt.set(pid, clock - 2);
    if (mode === 'choose' && state.pending.id === pid) clock = 1;
    if (mode !== 'tutorial') paint();
    pause(true);
    lensAt = 0;
  }
  // Skip the current wait: tutorial, title card, bid clock, one fixer's show, a choice or the count.
  function skip() {
    if (paused) pause(false);
    if (mode === 'tutorial') beginTable();
    else if (mode === 'interlude') { beats = []; beginBidding(); }
    else if (mode === 'bid') clock = 0;
    else if (mode === 'reveal') {
      const event = sim.FIXERS[state.step - 1];
      beats = []; wait = .25;
      stage.clear(); $('#fx').replaceChildren(); stage.show(true);
      sync();
      if (event) $('#st-result').textContent = 'Skipped.';
    } else if (mode === 'choose') choose(state.pending.id, sim.botChoice(state));
    else if (mode === 'scoring') { beats = []; wait = 0; $('#fx').replaceChildren(); showResults(); }
    else if (mode === 'dev') { beats = []; stage.clear(); stage.close(); }
  }

  // ---------- phones ----------
  function lensFor(seat) {
    const crew = seat.pid ? pidNumber(seat.pid) : [...seats.entries()].sort(([a], [b]) => a - b).findIndex(([, s]) => s === seat);
    if (mode === 'lobby') return {screen: 'lobby', crew, name: seat.name, ready: seat.ready};
    if (!state || !seat.pid) return {screen: 'wait'};
    if (mode === 'tutorial') return {screen: 'tutorial', crew, slide};
    if (mode === 'over') {
      const row = state.result.rows.find(r => r.id === seat.pid);
      return {screen: 'over', crew, name: nameOf(seat.pid), final: {rank: 1 + state.result.rows.filter(r => r.total > row.total).length,
        total: row.total, won: state.result.winners.includes(seat.pid), awards: sim.awards(state).filter(a => a.id === seat.pid).map(a => a.title)}};
    }
    const screen = mode === 'scoring' ? 'count' : mode === 'bid' ? 'bid' : mode === 'choose' && state.pending.id === seat.pid ? 'choose' : 'watch';
    const view = {screen, crew, ...sim.lens(state, seat.pid), paused};
    // The engine is ahead of the show: a phone only learns what the TV has already revealed.
    if (mode !== 'bid' && shown) {
      const held = id => ({res: shown.crews[id].res, rep: tally ? tally[id] : shown.crews[id].rep});
      view.me = held(seat.pid);
      view.players = view.players.map(p => ({...p, ...held(p.id)}));
      view.board = Object.fromEntries(Object.entries(view.board).map(([k, d]) => [k, {...d, owners: shown.board[k]}]));
    }
    delete view.phase;
    if (screen === 'watch') { view.stage = onStage; view.news = news[seat.pid] ?? null; view.bidOn = view.news ? view.news.fixer : null; }
    if (screen === 'bid' || screen === 'choose') view.secs = Math.max(0, Math.ceil(clock));
    // Every piece that can be picked, as [district, owner]; the phone pairs them up for a swap.
    if (screen === 'choose') view.markers = [...new Set(state.pending.options.flat().map(m => m.district + ' ' + m.owner))].map(k => k.split(' '));
    return view;
  }
  function publish(now) {
    if (now < lensAt) return;
    lensAt = now + 200;
    lenses = {_default: {screen: 'wait'}};
    for (const seat of seats.values()) lenses[seat.index] = lensFor(seat);
  }
  window.couchJoinstick?.describe(() => lenses);
  window.couchJoinstick?.onStudioMessage((index, msg) => {
    const seat = [...seats.values()].find(s => s.index === index);
    if (!seat || !msg || typeof msg.t !== 'string') return;
    lensAt = 0;
    if (msg.t === 'ready') {
      if (mode === 'lobby') { seat.ready = !seat.ready; sounds.play('click'); }
      return;
    }
    if (msg.t === 'back') { if (mode === 'over') toLobby(); return; }

    if (paused || !state || !seat.pid) return;
    if (msg.t === 'bid' && mode === 'bid') {
      const was = state.locked[seat.pid];
      if (sim.setBid(state, seat.pid, msg.bid, msg.lock === true) && msg.lock === true && !was) sounds.play('lock');
    } else if (msg.t === 'choose' && mode === 'choose') {
      const index = msg.pick === null ? -1 : sim.optionIndex(state, msg.pick);
      if (index !== null) choose(seat.pid, index);
    }
  });

  // ---------- dev: play any kind of reveal on demand. Nothing here touches the rules engine. ----------
  const DEMOS = {
    'No bids': [[], null], 'One bidder': [[[0, 0, 3]], 0], 'Two-way': [[[0, 0, 2], [0, 1, 0]], 1], 'Bidding war': [[[0, 0, 2], [0, 0, 4], [0, 2, 0], [1, 0, 1]], 3],
    Tie: [[[0, 1, 2], [0, 1, 2]], null], 'Big tie': [[[0, 0, 4], [0, 0, 5], [0, 0, 5]], null], Upset: [[[0, 0, 5], [1, 0, 0]], 1],
    Muscle: [[[1, 0, 0]], 0], Dirt: [[[0, 2, 0]], 0], Cash: [[[0, 0, 4]], 0],
  };
  function demo(name, fixerId) {
    if (mode === 'lobby') { start(); beginTable(); }
    const [bidList, win] = DEMOS[name], f = sim.FIXER[fixerId];
    const bids = bidList.map((v, i) => ({id: state.players[i % state.players.length].id, v}))
      .sort((a, b) => a.v[0] - b.v[0] || a.v[1] - b.v[1] || a.v[2] - b.v[2]);
    const winner = win === null ? null : bids.at(-1).id;
    const tie = !winner && bids.length ? bids.filter(b => String(b.v) === String(bids.at(-1).v)).map(b => b.id) : [];
    const event = {fixer: fixerId, bids, winner, tie, marker: winner && f.district ? 'placed' : null, drama: sim.drama(bids, !!tie.length)};
    mode = 'dev';
    show('#card', false); show('#skip', true);
    stage.clear(); sync(); stage.open();
    beats = show1(event); wait = 0;
  }
  function developing(dt) {
    wait -= dt;
    if (wait > 0 || !beats.length) return;
    const [hold, action] = beats.shift(); action(); wait = hold;
  }
  if (DEV) {
    const panel = gameElement('aside'), select = gameElement('select');
    panel.id = 'dev';
    select.setAttribute('aria-label', 'Fixer');
    select.append(...sim.FIXERS.map(f => new Option(f.name, f.id)));
    panel.append(select, ...Object.keys(DEMOS).map(name => {
      const b = gameElement('button', {text: name});
      b.addEventListener('click', () => { b.blur(); sounds.resume(); demo(name, select.value); });
      return b;
    }));
    document.body.append(panel);
    window.insideDev = {demo, names: Object.keys(DEMOS)};
  }

  // ---------- input ----------
  const click = (selector, action) => { for (const node of $$(selector)) node.addEventListener('click', () => { node.blur(); sounds.resume(); action(); }); };
  for (const [key, selectors] of Object.entries(BUTTONS)) for (const selector of selectors) click(selector, () => {
    const values = SETTINGS[key].values;
    set[key] = values[(values.indexOf(set[key]) + 1) % values.length];
    paintSettings();
    sounds.play('click');
    $('#roster').dataset.signature = '';
    lensAt = 0;
  });
  click('#start', start);
  click('#tut-next', nextSlide);
  click('#tut-skip', () => { if (mode === 'tutorial') beginTable(); });
  click('#pause', () => pause(true));
  click('#resume', () => pause(false));
  click('#skip', skip);
  click('#quit', toLobby);
  click('#again', toLobby);
  click('#lobby', () => { window.couchJoinstick?.backToLobby?.(); toLobby(); });
  addEventListener('pointerdown', () => sounds.resume());
  document.addEventListener('visibilitychange', () => { if (document.hidden && !DEMO) pause(true); });
  addEventListener('keydown', event => {
    sounds.resume();
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape') return pause();
    if (event.target.closest?.('button, summary, a')) return;
    if (event.code === 'Enter' && mode === 'lobby') start();
    else if (event.code === 'Space' && mode !== 'lobby') { event.preventDefault(); skip(); }
  });

  // ---------- loop ----------
  function frame(now) {
    const dt = Math.min(.1, (now - last) / 1000);
    last = now;
    syncSeats(gameControllerInputs(), dt);
    if (mode === 'lobby') {
      lobby();
      if (DEMO && !readyAt) start();
    } else if (!paused) {
      const t = dt * FAST;
      if (mode === 'tutorial') { clock -= t; if (clock <= 0) nextSlide(); }
      else if (mode === 'interlude') { wait -= t; if (wait <= 0 && beats.length) { const [hold, action] = beats.shift(); action(); wait = hold; } }
      else if (mode === 'dev') developing(t);
      else if (mode === 'bid') bidding(t);
      else if (mode === 'reveal') revealing(t);
      else if (mode === 'choose') { clock -= t; if (clock <= 0) choose(state.pending.id, sim.botChoice(state)); }
      else if (mode === 'scoring') scoring(t);
    }
    const timer = $('#t-timer');
    timer.hidden = !(mode === 'bid' || mode === 'choose');
    if (!timer.hidden) { updateGameText(timer, Math.max(0, Math.ceil(clock))); timer.classList.toggle('low', clock <= 10); }
    publish(now);
    requestAnimationFrame(frame);
  }
  paintSettings();
  $('#lineup').innerHTML = ['bouncer', 'cop', 'council', 'shark', 'burglar', 'reporter', 'driver'].map(id => art.fixer(id)).join('');
  requestAnimationFrame(frame);
})();

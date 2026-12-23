'use strict';

// Flow and input: lobby, seats, phones, keyboard test mode, pause. Rules live in sim.js, drawing in art.js, sound in audio.js.
(() => {
  const sim = window.synergize;
  const $ = selector => document.querySelector(selector);
  const params = new URLSearchParams(location.search);
  const sounds = window.synergizeAudio();
  const art = window.synergizeArt($('#stage'), sim);
  const SVG = 'http://www.w3.org/2000/svg';

  let s = sim.create(), roster = sim.roster(), mode = 'lobby', paused = false, last = performance.now(), t = 0;
  let kbMode = params.get('keys') === '1', sel = 0, desc = {}, qrFor = '';
  const names = new Map(), keys = new Set(), known = new Set(), buzzAt = [0, 0, 0, 0];
  let roles = sim.CHARS.map(() => ({state: 'empty', name: ''}));
  const cards = [];

  // ---------- cards (lobby) ----------
  for (const def of sim.CHARS) {
    const li = gameElement('li', {className: 'card empty'});
    li.style.setProperty('--c', def.color);
    const canvas = gameElement('canvas'); canvas.width = canvas.height = 240;
    const name = gameElement('b');
    const small = gameElement('small');
    const svg = document.createElementNS(SVG, 'svg'); svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS(SVG, 'path'); path.setAttribute('d', art.ICONS[def.icon]); svg.append(path);
    small.append(svg, gameElement('span', {text: def.name}));
    const state = gameElement('span', {className: 'state'});
    li.append(canvas, name, small, state);
    $('#cards').append(li);
    cards.push({li, canvas, name, state, key: ''});
  }
  const chips = sim.CHARS.map(def => {
    const li = gameElement('li'); li.style.setProperty('--c', def.color);
    li.append(gameElement('i'), gameElement('span')); $('#chips').append(li); return li;
  });

  // ---------- input ----------
  // N is reserved for "skip section" in a later step.
  const GAME_KEYS = /^(Digit[1-4]|Arrow(Left|Right|Up|Down)|Key[ADWE]|Space|Shift(Left|Right))$/;
  addEventListener('keydown', event => {
    sounds.resume();
    if (!GAME_KEYS.test(event.code) && event.code !== 'Escape') return;
    if (event.code === 'Escape') { if (!event.repeat) pause(); return; }
    if (event.target.closest?.('button, a')) return;
    event.preventDefault();
    if (!kbMode && !phones) kbMode = true;   // nobody connected and a key was pressed: one person drives all four
    const digit = /^Digit([1-4])$/.exec(event.code);
    if (digit) sel = Number(digit[1]) - 1;
    keys.add(event.code);
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', () => sounds.resume());
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  let phones = 0;
  const isPhone = key => typeof key === 'number' && key >= 1_000_000;
  const keyboard = () => {
    const has = code => keys.has(code);
    return {x: (has('ArrowRight') || has('KeyD')) - (has('ArrowLeft') || has('KeyA')), jump: has('ArrowUp') || has('KeyW') || has('Space'),
      ability: has('KeyE') || has('ShiftLeft') || has('ShiftRight')};
  };
  window.couchJoinstick?.onStudioMessage((index, message) => {
    const name = String(message?.name ?? '').replace(/[^\p{L}' -]/gu, '').trim().slice(0, 12);
    if (name) names.set(index, name);
  });
  window.couchJoinstick?.describe(() => desc);

  function pause(value = !paused) {
    if (mode !== 'play') return;
    paused = value; $('#paused').hidden = !paused;
    if (paused) $('#resume').focus();
  }
  function begin() {
    if (mode !== 'lobby') return;
    sounds.resume(); sounds.play('click');
    mode = 'play'; $('#menu').hidden = true; $('#chips').hidden = false;
    $('#keyhint').hidden = !kbMode;
    for (const c of s.chars) { c.x = s.world.spawn.x + c.i * 70; c.y = s.world.spawn.y - c.h; c.vx = c.vy = 0; }
    s.cp = {...s.world.spawn}; art.reset();
  }
  function toLobby() {
    mode = 'lobby'; paused = false; $('#paused').hidden = $('#chips').hidden = $('#keyhint').hidden = true; $('#menu').hidden = false;
  }
  const clicked = (selector, action) => $(selector).addEventListener('click', event => { event.currentTarget.blur(); action(); });
  clicked('#start', begin);
  clicked('#resume', () => pause(false));
  clicked('#quit', toLobby);
  $('#sound').addEventListener('click', event => {
    const on = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', on);
    event.currentTarget.textContent = on ? '🔊' : '🔇';
    sounds.mute(!on);
  });
  addEventListener('keydown', event => { if (event.code === 'Enter' && mode === 'lobby' && !event.target.closest?.('button, a') && !$('#start').disabled) begin(); });

  // ---------- seats ----------
  const labelOf = key => {
    if (names.has(key)) return names.get(key);
    if (isPhone(key)) return window.couchJoinstick.profile(key)?.name || 'Joining…';
    return typeof key === 'number' ? 'Pad ' + (key + 1) : 'Keys';
  };
  function seatPlayers(pads) {
    const present = new Map(pads.map(pad => [pad.index, pad]));
    const extra = new Set();
    for (const pad of pads) {
      const i = sim.join(roster, pad.index, t);
      if (i < 0) extra.add(pad.index);
      else if (!known.has(pad.index)) { known.add(pad.index); sounds.play('join'); cards[i].li.classList.remove('pop'); void cards[i].li.offsetWidth; cards[i].li.classList.add('pop'); }
    }
    roster.seats.forEach(seat => { if (seat && !present.has(seat.key)) sim.drop(roster, seat.key, t); });
    desc = {};
    roles = roster.seats.map((seat, i) => {
      if (seat) {
        desc[seat.key] = {c: i, n: seat.state === 'on' ? labelOf(seat.key) : undefined};
        return {state: seat.state, name: labelOf(seat.key), key: seat.key};
      }
      return kbMode ? {state: 'on', name: 'Keys ' + (i + 1), key: ''} : {state: 'empty', name: '', key: ''};
    });
    for (const key of extra) desc[key] = {c: -1};
    return present;
  }
  function applyInput(present) {
    const kb = keyboard();
    roles.forEach((role, i) => {
      const c = s.chars[i], pad = present.get(role.key);
      c.active = role.state !== 'empty';
      if (pad && role.state === 'on') {
        const axis = pad.axes?.[0] || 0;
        sim.setInput(s, i, {x: Math.abs(axis) > .2 ? axis : 0, jump: Boolean(pad.buttons?.[0]?.pressed), ability: Boolean(pad.buttons?.[2]?.pressed)});
      } else if (kbMode && role.key === '' && role.state === 'on' && i === sel) sim.setInput(s, i, kb);
      else sim.setInput(s, i);
    });
    art.select(kbMode ? sel : -1);
  }

  function haptic(i, pattern) {
    const key = roles[i]?.key;
    if (!isPhone(key) || t < buzzAt[i]) return;
    buzzAt[i] = t + .08;
    window.couchJoinstick.haptic(key, pattern);
  }
  function handle(events) {
    for (const e of events) {
      art.event(s, e);
      switch (e.t) {
        case 'jump': sounds.play('jump'); break;
        case 'land': if (e.v > 350) { sounds.play('land'); haptic(e.i, 22); } break;
        case 'stomp': sounds.play('stomp'); haptic(e.i, 35); haptic(e.on, 35); break;
        case 'ability': sounds.play('pop'); haptic(e.i, 45); break;
        case 'respawn': sounds.play('respawn'); haptic(e.i, [60, 40, 60]); break;
        case 'checkpoint': sounds.play('checkpoint'); break;
      }
    }
  }

  // ---------- lobby text ----------
  function renderLobby() {
    const count = roles.filter(r => r.state !== 'empty' && r.key !== '').length;
    roles.forEach((role, i) => {
      const card = cards[i], seat = roster.seats[i], empty = role.state === 'empty';
      card.li.classList.toggle('empty', empty); card.li.classList.toggle('dropped', role.state === 'dropped');
      updateGameText(card.name, empty ? '—' : role.name);
      updateGameText(card.state, empty ? 'Scan to join' : role.state === 'dropped' ? 'Reconnecting…' : seat ? 'Connected' : 'Keyboard');
      art.portrait(card.canvas, i, role.state, t);
    });
    $('#start').disabled = !(count || kbMode);
    updateGameText($('#hint'), count || kbMode ? (kbMode && !count ? 'Keyboard test: 1-4 pick a character, arrows run, space jumps, E uses the ability' : 'Press Start when everyone is in. Late joiners can still scan.')
      : window.couchJoinstick?.invite() ? 'Scan the code with your phone camera, then type your first name' : 'No phone room open. Press any arrow key or 1-4 to test with the keyboard');
    const invite = window.couchJoinstick?.invite();
    $('#invite').hidden = !invite;
    if (invite && qrFor !== invite.code) { qrFor = invite.code; makeQr(invite); }
  }
  // Point the QR straight at this game's phone page, so a new phone lands on the name prompt (not the lobby plaza).
  async function makeQr(invite) {
    updateGameText($('#code'), invite.code);
    if (invite.qrImage) $('#qr').src = invite.qrImage;
    try {
      const url = new URL(invite.inviteUrl);
      updateGameText($('#where'), url.host + url.pathname.replace(/\/$/, ''));
      url.searchParams.set('g', 'synergize'); url.searchParams.set('p', '1');
      const {renderSVG} = await import(couchJoinstickServer + '/phone/qr.js');
      $('#qr').src = 'data:image/svg+xml,' + encodeURIComponent(renderSVG(url.href, {border: 4}));
    } catch { /* the launcher's own QR (lobby link) still works: the phone is switched into this game */ }
  }

  // ---------- the loop ----------
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000);
    last = now; t += dt;
    const pads = gameControllerInputs();
    phones = pads.filter(pad => isPhone(pad.index)).length;
    const present = seatPlayers(pads);
    applyInput(present);
    if (!paused) handle(sim.step(s, dt));
    if (mode === 'lobby') renderLobby();
    else chips.forEach((li, i) => {
      li.className = roles[i].state === 'on' ? '' : roles[i].state;
      updateGameText(li.lastChild, roles[i].state === 'empty' ? sim.CHARS[i].name : roles[i].name + (roles[i].state === 'dropped' ? ' …' : ''));
    });
    art.draw(s, paused ? 0 : dt, t, roles);
    requestAnimationFrame(frame);
  }

  window.__synergize = {get state() { return s; }, get roster() { return roster; }, get roles() { return roles; }, get mode() { return mode; }, get kbMode() { return kbMode; }, begin};
  requestAnimationFrame(frame);
})();

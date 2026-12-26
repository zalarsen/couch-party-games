'use strict';
// Blitz Soccer: drawing, effects, sound and input. The rules live in sim.js.
(() => {
  const sim = window.blitzSoccer;
  const {L, R, T, B, CY, GH, GD, CHARGE, ZING} = sim;
  const canvas = document.querySelector('#stage'), ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const $ = selector => document.querySelector(selector);
  const TEAMS = [{name: 'MANGO MOB', color: '#ffb347', dark: '#c46b12'}, {name: 'BLUEBERRY BANDITS', color: '#66d9ff', dark: '#1b86b0'}];
  const ICON = {rocket: '🚀', mega: '🍄', magnet: '🧲', banana: '🍌', turbo: '⚡'};
  const ITEM_NAME = {rocket: 'ROCKET KICK', mega: 'MEGA HEAD', magnet: 'MAGNET', banana: 'BANANA', turbo: 'TURBO'};
  const keys = new Set(), seats = new Map();
  let game = sim.create(Math.random), mode = 'title', paused = false, muted = false, audio = null;
  let acc = 0, last = performance.now(), freeze = 0, shake = 0, zoom = 0, punch = 0, banner = null, flash = 0, kickLatch = false, pauseLatch = false;
  const fx = [], pops = [];

  // ---------- sound ----------
  const tone = (f, d, type = 'square', v = .06, delay = 0, end = f) => { if (!muted) playGameTone(audio, f, d, type, v, delay, end); };
  const sounds = {
    kick: power => { tone(180 + power / 8, .09, 'triangle', .12, 0, 90); tone(520, .04, 'square', .03); },
    zing: () => { tone(880, .12, 'sawtooth', .07, 0, 1760); tone(1320, .2, 'triangle', .06, .05); },
    bonk: () => { tone(140, .16, 'square', .13, 0, 50); tone(90, .2, 'sawtooth', .08); },
    wall: s => tone(260 + Math.min(300, s / 4), .05, 'triangle', .05, 0, 160),
    dash: () => tone(300, .14, 'sawtooth', .04, 0, 900),
    pick: () => { tone(660, .07, 'square', .05); tone(990, .1, 'square', .05, .06); },
    item: () => { tone(420, .18, 'sawtooth', .06, 0, 840); },
    whistle: () => { tone(1500, .22, 'sine', .08, 0, 1700); },
    whiff: () => tone(200, .08, 'sine', .04, 0, 120),
    slip: () => { tone(700, .3, 'sine', .07, 0, 140); },
    goal: () => { for (let i = 0; i < 5; i++) tone(392 * [1, 1.26, 1.5, 1.26, 2][i], .22, 'square', .07, i * .1); tone(110, 1.2, 'sawtooth', .09, 0, 90); },
    tick: () => tone(900, .06, 'square', .05),
  };
  function wake() {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  }
  $('#sound').onclick = () => { muted = !muted; $('#sound').textContent = muted ? 'Sound off' : 'Sound on'; $('#sound').setAttribute('aria-pressed', String(!muted)); wake(); };

  // ---------- input ----------
  addEventListener('keydown', e => {
    if (e.repeat) return;
    wake();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === 'KeyP') togglePause();
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('pointerdown', wake);
  const keyboardPad = () => {
    if (!keys.size && !seats.has('keyboard')) return null;
    const has = (...c) => c.some(code => keys.has(code));
    return {index: 'keyboard', axes: [Number(has('ArrowRight', 'KeyD')) - Number(has('ArrowLeft', 'KeyA')), Number(has('ArrowDown', 'KeyS')) - Number(has('ArrowUp', 'KeyW'))],
      buttons: [{pressed: has('Space')}, {pressed: has('ShiftLeft', 'ShiftRight')}, {pressed: has('KeyE', 'KeyF')}]};
  };
  const nameOf = index => index === 'keyboard' ? 'KEYS' : window.couchJoinstick?.label(index) ?? 'PAD ' + (Number(index) + 1);
  const buzz = (id, ms) => { const p = game.players[id]; if (p && typeof p.slot === 'number') window.couchJoinstick?.haptic(p.slot, ms); };

  function readPads(now) {
    const pads = gameControllerInputs();
    const kb = keyboardPad();
    if (kb) pads.push(kb);
    let start = false;
    for (const pad of pads) {
      const down = i => !!pad.buttons[i]?.pressed;
      let seat = seats.get(pad.index);
      if (!seat) {
        const p = sim.join(game, pad.index, nameOf(pad.index));
        if (!p) continue;
        seat = {p, seen: now};
        seats.set(pad.index, seat);
        pops.push({text: nameOf(pad.index) + ' joined', x: p.x, y: p.y - 70, t: 1.2, color: TEAMS[p.team].color});
        renderRoster();
      }
      seat.seen = now;
      const mag = Math.hypot(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
      const k = mag > 1 ? 1 / mag : 1;
      Object.assign(seat.p.in, {x: (pad.axes[0] ?? 0) * k, y: (pad.axes[1] ?? 0) * k, kick: down(0), dash: down(1), item: down(2)});
      if (down(0)) start = true;
      if (down(9) && !pauseLatch) { pauseLatch = true; togglePause(); }
      if (!down(9) && pad === pads[pads.length - 1]) pauseLatch = false;
      if (mode === 'over' && down(1) && now > resultAt + 1200) window.couchJoinstick?.backToLobby() ?? (location.href = '/');
    }
    for (const [index, seat] of seats) if (now - seat.seen > 2500) { sim.leave(game, index); seats.delete(index); renderRoster(); }
    if (start && !kickLatch && (mode === 'title' || (mode === 'over' && now > resultAt + 900))) newMatch();
    kickLatch = start;
  }
  function renderRoster() {
    const names = [...seats.values()].map(s => `<span style="color:${TEAMS[s.p.team].color}">${s.p.name}</span>`);
    $('#roster').innerHTML = names.length ? names.join(' · ') : '';
  }

  // ---------- flow ----------
  let resultAt = 0;
  const cardHTML = $('#card').innerHTML;
  // The one card is the title, the pause menu and the final score.
  function showCard(kicker, title, prompt, {how = false, go} = {}) {
    const card = $('#card');
    card.innerHTML = cardHTML;
    $('#kicker').textContent = kicker; card.querySelector('h1').innerHTML = title; $('#prompt').textContent = prompt;
    $('#how').hidden = !how; $('#keys').hidden = !how;
    $('#go').textContent = go;
    card.hidden = false; renderRoster();
  }
  function newMatch() {
    const old = [...seats.entries()];
    game = sim.create(Math.random);
    for (const [index, seat] of old) { const p = sim.join(game, index, seat.p.name); if (p) seat.p = p; }
    mode = 'play'; paused = false; fx.length = 0; pops.length = 0; banner = null; wake();
    $('#card').hidden = true;
    lastCount = 4;
  }
  function togglePause() {
    if (mode !== 'play') return;
    paused = !paused;
    if (paused) showCard('Paused', 'Paused', 'Press Pause to resume', {go: 'Resume'}); else $('#card').hidden = true;
  }
  function showResult() {
    mode = 'over'; resultAt = performance.now();
    const w = game.winner;
    showCard(w === null ? 'Full time' : 'Full time · ' + TEAMS[w].name + ' win',
      `<span style="color:${TEAMS[0].color}">${game.score[0]}</span> : <span style="color:${TEAMS[1].color}">${game.score[1]}</span>`, 'Kick: rematch · Dash: back to lobby', {go: 'Rematch'});
  }
  // A real button, for the mouse and for Player 1's phone menu. showCard rewrites the card, so listen on the card.
  $('#card').addEventListener('click', e => {
    if (e.target.id !== 'go') return;
    if (paused) togglePause(); else newMatch();
    e.target.blur();
  });
  $('#back').addEventListener('click', e => { if (window.couchJoinstick) { e.preventDefault(); window.couchJoinstick.backToLobby(); } });

  // ---------- effects ----------
  const rnd = (a, b) => a + Math.random() * (b - a);
  function burst(x, y, n, {color = '#fff', speed = 300, life = .5, size = 6, g = 0, up = 0} = {}) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 7, s = rnd(.3, 1) * speed;
      fx.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - up, life: rnd(.6, 1) * life, max: life, size: rnd(.6, 1.2) * size, color, g}); }
  }
  const word = (text, x, y, color = '#fff', size = 54) => pops.push({text, x, y, t: .9, color, size});
  const cheer = team => { punch = 1; };

  function react(e) {
    const p = game.players[e.id], ball = game.ball;
    switch (e.type) {
      case 'kick': {
        sounds.kick(e.power); burst(e.x, e.y, e.zing ? 22 : 8, {color: e.zing ? '#ffe36b' : '#fff', speed: e.zing ? 520 : 260, life: .4});
        shake = Math.max(shake, e.zing ? 12 : e.power > 900 ? 6 : 2); buzz(e.id, e.zing ? [30, 20, 30] : 18);
        if (e.zing) { sounds.zing(); word('ZING!', e.x, e.y - 50, '#ffe36b', 64); freeze = .06; }
        break; }
      case 'touch': if (e.power > 420) sounds.tick(); break;
      case 'bonk': sounds.bonk(); burst(e.x, e.y, 18, {color: '#fff3a6', speed: 420, life: .5, size: 8}); word(['BONK!', 'OOF!', 'WHAM!'][(Math.random() * 3) | 0], e.x, e.y - 40, '#ff9ec3', 58);
        shake = 14; freeze = .07; buzz(e.id, [60, 30, 60]); break;
      case 'wall': sounds.wall(e.speed); burst(e.x, e.y, 5, {color: '#ffffffcc', speed: 160, life: .3, size: 4}); break;
      case 'dash': sounds.dash(); burst(e.x, e.y + 18, 9, {color: '#e8d9b0', speed: 150, life: .45, size: 9}); break;
      case 'pick': sounds.pick(); burst(e.x, e.y, 14, {color: '#fff', speed: 280}); word(ITEM_NAME[e.kind], e.x, e.y - 50, '#ffe36b', 34); buzz(e.id, 25); break;
      case 'item': sounds.item(); burst(e.x, e.y, 16, {color: '#ffe36b', speed: 300}); break;
      case 'slip': sounds.slip(); word('WHOOPS!', e.x, e.y - 40, '#ffe36b', 46); burst(e.x, e.y, 10, {color: '#ffe36b', speed: 200}); break;
      case 'whiff': sounds.whiff(); word('whiff', e.x, e.y - 50, '#ffffff99', 26); break;
      case 'whistle': sounds.whistle(); break;
      case 'overtime': word('GOLDEN GOAL!', W / 2, CY, '#ffe36b', 100); banner = {text: 'GOLDEN GOAL', t: 2.5, color: '#ffe36b'}; sounds.whistle(); break;
      case 'goal': {
        sounds.goal(); const c = TEAMS[e.team].color;
        for (let i = 0; i < 90; i++) fx.push({x: e.x < W / 2 ? L : R, y: CY, vx: (e.x < W / 2 ? 1 : -1) * rnd(100, 900), vy: rnd(-700, 250), life: rnd(1.2, 2.2), max: 2.2,
          size: rnd(6, 12), color: ['#fff', c, '#ffe36b', '#ff7aa8'][i % 4], g: 900, spin: rnd(-9, 9), conf: true});
        shake = 26; punch = 1; flash = 1;
        banner = {text: e.own ? 'OWN GOAL!' : 'GOOOAL!', sub: e.own ? '' : (game.players[e.by]?.bot === false ? game.players[e.by].name : TEAMS[e.team].name), t: 2.3, color: c};
        if (e.by !== null) buzz(e.by, [80, 40, 80, 40, 160]);
        break; }
      case 'final': showResult(); break;
    }
  }

  // ---------- drawing ----------
  const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
  (function paintBackground() {
    const c = bg.getContext('2d');
    c.fillStyle = '#0d1020'; c.fillRect(0, 0, W, H);
    const g = c.createLinearGradient(0, 0, 0, T); g.addColorStop(0, '#1a1f45'); g.addColorStop(1, '#2a2058'); c.fillStyle = g; c.fillRect(0, 0, W, T);
    c.fillStyle = '#12162f'; c.fillRect(0, B, W, H - B);
    const band = (R - L) / 14;
    for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? '#2f9a4f' : '#35a857'; c.fillRect(L + i * band, T, band + 1, B - T); }
    c.lineWidth = 6; c.strokeStyle = '#ffffffd9'; c.lineJoin = 'round';
    c.strokeRect(L, T, R - L, B - T);
    c.beginPath(); c.moveTo((L + R) / 2, T); c.lineTo((L + R) / 2, B); c.stroke();
    c.beginPath(); c.arc((L + R) / 2, CY, 120, 0, 7); c.stroke();
    c.fillStyle = '#ffffffd9'; c.beginPath(); c.arc((L + R) / 2, CY, 9, 0, 7); c.fill();
    for (const s of [0, 1]) {
      const x = s ? R : L, d = s ? -1 : 1;
      c.strokeRect(s ? R - 240 : L, CY - 220, 240, 440);
      c.strokeRect(s ? R - 100 : L, CY - 130, 100, 260);
      c.beginPath(); c.arc(x + d * 170, CY, 8, 0, 7); c.fill();
      // Net.
      c.fillStyle = '#0b1c1055'; c.fillRect(s ? R : L - GD, CY - GH, GD, GH * 2);
      c.save(); c.beginPath(); c.rect(s ? R : L - GD, CY - GH, GD, GH * 2); c.clip();
      c.lineWidth = 2; c.strokeStyle = '#ffffff66';
      for (let k = -GD; k < GH * 2 + GD; k += 18) { c.beginPath(); c.moveTo((s ? R : L - GD) + k, CY - GH); c.lineTo((s ? R : L - GD) + k - GH, CY + GH); c.stroke(); c.beginPath(); c.moveTo((s ? R : L - GD) - k, CY - GH); c.lineTo((s ? R : L - GD) - k + GH, CY + GH); c.stroke(); }
      c.restore();
      c.lineWidth = 10; c.strokeStyle = TEAMS[s ? 0 : 1].color;     // posts glow in the colour of the team that scores here
      c.beginPath(); c.moveTo(s ? R + GD : L - GD, CY - GH); c.lineTo(x, CY - GH); c.moveTo(s ? R + GD : L - GD, CY + GH); c.lineTo(x, CY + GH); c.moveTo(s ? R + GD : L - GD, CY - GH); c.lineTo(s ? R + GD : L - GD, CY + GH); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x, CY - GH, 9, 0, 7); c.arc(x, CY + GH, 9, 0, 7); c.fill();
    }
    c.lineWidth = 6; c.strokeStyle = '#ffffffd9';
  })();

  const heads = ['#f6c9a0', '#e0a97a', '#c68a5c', '#8d5b3b', '#f2d6b8', '#a56d48'];
  function drawCrowd(t) {
    for (let row = 0; row < 3; row++) for (let i = 0; i < 70; i++) {
      const x = 14 + i * 23 + (row % 2) * 11, hop = Math.max(0, Math.sin(t * (3 + (i % 5) * .4) + i)) * (punch * 14 + 2) ;
      const y = 124 - row * 28 - hop;
      ctx.fillStyle = (i * 7 + row) % 5 === 0 ? TEAMS[0].color : (i * 3 + row) % 5 === 0 ? TEAMS[1].color : ['#6a5acd', '#d35a8a', '#3fa7a0', '#d8b35a'][(i + row) % 4];
      ctx.fillRect(x - 7, y + 2, 14, 12);
      ctx.fillStyle = heads[(i * 5 + row) % heads.length]; ctx.beginPath(); ctx.arc(x, y - 3, 8, 0, 7); ctx.fill();
    }
  }

  function drawBall(b, t) {
    for (let i = 0; i < b.trail.length; i += 2) {
      const k = i / b.trail.length;
      ctx.fillStyle = b.fire > 0 ? `rgba(255,${120 + k * 100 | 0},40,${k * .5})` : `rgba(255,255,255,${k * .16})`;
      ctx.beginPath(); ctx.arc(b.trail[i], b.trail[i + 1], 17 * k * (b.fire > 0 ? 1.1 : .7), 0, 7); ctx.fill();
    }
    const sp = Math.hypot(b.vx, b.vy), ang = b.roll = (b.roll ?? 0) + sp * .0009;
    ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(b.x + 4, b.y + 12, 17, 8, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(b.x, b.y);
    if (sp > 500) { ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.scale(1 + Math.min(.28, sp / 4500), 1 - Math.min(.16, sp / 7500)); ctx.rotate(-Math.atan2(b.vy, b.vx)); }
    if (b.fire > 0) { ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 28; }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
    ctx.shadowBlur = 0; ctx.rotate(ang);
    ctx.fillStyle = '#222'; for (let k = 0; k < 5; k++) { ctx.rotate(Math.PI * 2 / 5); ctx.beginPath(); ctx.arc(10, 0, 4.2, 0, 7); ctx.fill(); }
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#0003'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 16, 0, 7); ctx.stroke();
    ctx.restore();
  }

  function drawPlayer(p, t) {
    const k = p.r / 30, team = TEAMS[p.team], speed = Math.hypot(p.vx, p.vy);
    const dashing = p.dashT > 0, run = Math.min(1, speed / 330), step = Math.sin(t * 16 + p.id) * run;
    ctx.fillStyle = '#0005'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 26 * k, 26 * k, 9 * k, 0, 0, 7); ctx.fill();
    if (!p.bot) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.ellipse(p.x, p.y + 26 * k, 34 * k, 13 * k, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    if (p.turbo > 0 && speed > 100) { ctx.fillStyle = '#ffe36bbb'; ctx.beginPath(); ctx.ellipse(p.x - p.vx * .05, p.y + 20 * k - p.vy * .05, 22 * k, 8 * k, 0, 0, 7); ctx.fill(); }
    ctx.save();
    ctx.translate(p.x, p.y + 20 * k);
    if (p.stun > 0) ctx.rotate(Math.sin(t * 25) * .22);
    let sx = 1 + p.squash * .22, sy = 1 - p.squash * .22 + Math.abs(step) * -.05;
    if (dashing) { const a = Math.atan2(p.vy, p.vx); ctx.rotate(a); ctx.scale(1.35, .78); ctx.rotate(-a); }
    ctx.scale(k * sx, k * sy); ctx.translate(0, -20);
    // Feet, body, head.
    ctx.fillStyle = '#1b1530';
    ctx.beginPath(); ctx.ellipse(-9 + step * 4, 22, 9, 6, 0, 0, 7); ctx.ellipse(9 - step * 4, 22, 9, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = team.color; ctx.strokeStyle = team.dark; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-17, -2, 34, 26, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '800 15px system-ui'; ctx.textAlign = 'center'; ctx.fillText(String(p.i + 1), 0, 17);
    const hy = -16 + Math.abs(step) * -2;
    ctx.fillStyle = heads[p.id % heads.length]; ctx.strokeStyle = '#0003'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, hy, 24, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = team.color; ctx.beginPath(); ctx.roundRect(-24, hy - 14, 48, 9, 4); ctx.fill();
    // Eyes follow the ball, or spin when stunned.
    const lx = Math.cos(Math.atan2(game.ball.y - p.y, game.ball.x - p.x)), ly = Math.sin(Math.atan2(game.ball.y - p.y, game.ball.x - p.x));
    for (const s of [-1, 1]) {
      const ex = s * 9, ey = hy + 1;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, 7.5, 0, 7); ctx.fill();
      if (p.stun > 0) { ctx.strokeStyle = '#222'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4); ctx.moveTo(ex + 4, ey - 4); ctx.lineTo(ex - 4, ey + 4); ctx.stroke(); }
      else { ctx.fillStyle = '#1a1a2a'; ctx.beginPath(); ctx.arc(ex + lx * 3, ey + ly * 3, 3.6, 0, 7); ctx.fill(); }
    }
    ctx.strokeStyle = '#4a2a2a'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
    if (p.stun > 0) ctx.arc(0, hy + 17, 4, 0, 7); else if (p.charge >= 0 || dashing) ctx.ellipse(0, hy + 14, 5, 6, 0, 0, 7); else ctx.arc(0, hy + 10, 7, .15, Math.PI - .15);
    ctx.stroke();
    ctx.restore();
    if (p.stun > 0) for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; ctx.fillStyle = '#ffe36b'; ctx.font = '700 20px system-ui'; ctx.textAlign = 'center'; ctx.fillText('★', p.x + Math.cos(a) * 26 * k, p.y - 46 * k + Math.sin(a) * 8); }
    // Kick meter: fills, flashes gold in the ZING window.
    if (p.charge >= 0) {
      const f = Math.min(1, p.charge / CHARGE), hot = p.charge >= ZING[0] && p.charge <= ZING[1];
      ctx.lineWidth = hot ? 9 : 6; ctx.lineCap = 'round';
      ctx.strokeStyle = '#0006'; ctx.beginPath(); ctx.arc(p.x, p.y, 48 * k, 0, 7); ctx.stroke();
      ctx.strokeStyle = hot ? (Math.floor(t * 30) % 2 ? '#fff6a8' : '#ffd23d') : p.charge > ZING[1] ? '#ff7a7a' : '#ffffffdd';
      if (hot) { ctx.shadowColor = '#ffd23d'; ctx.shadowBlur = 22; }
      ctx.beginPath(); ctx.arc(p.x, p.y, 48 * k, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
    }
    if (p.item) { ctx.font = '30px system-ui'; ctx.textAlign = 'center'; ctx.fillText(ICON[p.item], p.x, p.y - 64 * k + Math.sin(t * 6) * 3); }
    if (p.magnet > 0 || p.mega > 0 || p.fire) { ctx.strokeStyle = p.fire ? '#ff7a1a' : p.magnet > 0 ? '#9ad1ff' : '#ff9ec3'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(p.x, p.y, 42 * k + Math.sin(t * 8) * 2, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    if (!p.bot) {
      ctx.font = '800 17px system-ui'; ctx.textAlign = 'center'; const y = p.y - (p.item ? 100 : 68) * k;
      ctx.lineWidth = 5; ctx.strokeStyle = '#0a0d1ecc'; ctx.strokeText(p.name, p.x, y); ctx.fillStyle = team.color; ctx.fillText(p.name, p.x, y);
    }
  }

  function drawHud(t) {
    const s = game.score;
    ctx.save();
    ctx.fillStyle = '#0a0d1ee6'; ctx.beginPath(); ctx.roundRect(W / 2 - 250, 14, 500, 92, 22); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#ffffff22'; ctx.stroke();
    ctx.textAlign = 'center';
    for (const team of [0, 1]) {
      const x = W / 2 + (team ? 170 : -170);
      ctx.fillStyle = TEAMS[team].color; ctx.font = '900 62px system-ui'; ctx.fillText(String(s[team]), x, 76);
      ctx.font = '800 12px system-ui'; ctx.fillStyle = TEAMS[team].color + 'cc'; ctx.fillText(TEAMS[team].name, x, 98);
    }
    const left = Math.ceil(game.clock), clock = game.overtime ? 'OT' : Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    ctx.font = '900 46px system-ui'; ctx.fillStyle = !game.overtime && left <= 10 && Math.floor(t * 4) % 2 ? '#ff7a7a' : '#fff6e0'; ctx.fillText(clock, W / 2, 66);
    ctx.font = '700 12px system-ui'; ctx.fillStyle = '#9aa3d8'; ctx.fillText(game.overtime ? 'GOLDEN GOAL' : 'TIME', W / 2, 90);
    ctx.restore();
  }

  function drawFrame(now, dt) {
    const t = now / 1000;
    if (shake > 0) shake = Math.max(0, shake - dt * 60); punch = Math.max(0, punch - dt * 1.4); flash = Math.max(0, flash - dt * 2.2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    drawCrowd(t);
    const sc = 1 + punch * .03;
    ctx.save();
    ctx.translate(W / 2 + rnd(-shake, shake) * .8, H / 2 + rnd(-shake, shake) * .8);
    ctx.scale(sc, sc); ctx.translate(-W / 2, -H / 2);
    for (const c of game.crates) {
      const bob = Math.sin(t * 4 + c.spin) * 5, pop = Math.min(1, c.age * 4);
      ctx.save(); ctx.translate(c.x, c.y + bob); ctx.scale(pop, pop); ctx.rotate(Math.sin(t * 2 + c.spin) * .15);
      ctx.fillStyle = '#0005'; ctx.beginPath(); ctx.ellipse(0, 24 - bob, 22, 7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd23d'; ctx.strokeStyle = '#a86d00'; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(-22, -22, 44, 44, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#7a4a00'; ctx.font = '900 30px system-ui'; ctx.textAlign = 'center'; ctx.fillText('?', 0, 11); ctx.restore();
    }
    for (const h of game.hazards) { ctx.font = '34px system-ui'; ctx.textAlign = 'center'; ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(.5); ctx.fillText('🍌', 0, 10); ctx.restore(); }
    const order = [...game.players].sort((a, b) => a.y - b.y);
    let ballDone = false;
    for (const p of order) { if (!ballDone && p.y > game.ball.y) { drawBall(game.ball, t); ballDone = true; } drawPlayer(p, t); }
    if (!ballDone) drawBall(game.ball, t);
    for (const f of fx) {
      const k = f.life / f.max; ctx.globalAlpha = Math.min(1, k * 1.6); ctx.fillStyle = f.color;
      if (f.conf) { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate((f.rot = (f.rot ?? 0) + f.spin * dt)); ctx.fillRect(-f.size / 2, -f.size / 4, f.size, f.size / 2); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (.4 + k * .6), 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    for (const w of pops) {
      const k = w.t / .9, s = 1 + Math.max(0, k - .75) * 2.4; ctx.save(); ctx.globalAlpha = Math.min(1, k * 2.5); ctx.translate(w.x, w.y - (1 - k) * 46); ctx.scale(s, s);
      ctx.font = `900 ${w.size ?? 28}px system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = 8; ctx.strokeStyle = '#0a0d1e'; ctx.lineJoin = 'round'; ctx.strokeText(w.text, 0, 0); ctx.fillStyle = w.color; ctx.fillText(w.text, 0, 0); ctx.restore();
    }
    ctx.restore();
    drawHud(t);
    if (banner) {
      const k = Math.min(1, (2.3 - banner.t) * 6), out = Math.min(1, banner.t * 3);
      ctx.save(); ctx.globalAlpha = out; ctx.translate(W / 2, 470); ctx.rotate(-.04); const s = .6 + .4 * Math.min(1.2, k * 1.2) + Math.sin(t * 10) * .02; ctx.scale(s, s);
      ctx.font = '900 150px system-ui'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 20; ctx.strokeStyle = '#0a0d1e'; ctx.strokeText(banner.text, 0, 0); ctx.fillStyle = banner.color; ctx.fillText(banner.text, 0, 0);
      if (banner.sub) { ctx.font = '800 44px system-ui'; ctx.lineWidth = 10; ctx.strokeText(banner.sub, 0, 70); ctx.fillStyle = '#fff'; ctx.fillText(banner.sub, 0, 70); }
      ctx.restore();
    }
    if (game.phase === 'kickoff' && mode === 'play') {
      const n = Math.ceil(game.hold); if (n > 0 && n <= 3) { const f = game.hold % 1; ctx.save(); ctx.globalAlpha = .35 + f * .65; ctx.font = `900 ${150 + (1 - f) * 70}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#0a0d1e'; ctx.lineWidth = 16; ctx.lineJoin = 'round'; ctx.strokeText(n, W / 2, 520); ctx.fillText(n, W / 2, 520); ctx.restore(); }
    }
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * .35})`; ctx.fillRect(0, 0, W, H); }
    if (mode !== 'play' || paused) { ctx.fillStyle = '#0a0d1e66'; ctx.fillRect(0, 0, W, H); }
  }

  // ---------- loop ----------
  let lastCount = 4;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    readPads(now);
    if (mode === 'title') { game.hold = 5; }                      // the field idles with bots practising behind the card
    if (freeze > 0) freeze -= dt;
    else if (!paused) {
      acc += dt;
      while (acc >= sim.TICK) {
        acc -= sim.TICK;
        if (mode === 'title') { demo(); }
        else sim.step(game);
        for (const e of game.events) react(e);
        if (mode === 'play' && game.phase === 'kickoff') { const n = Math.ceil(game.hold); if (n !== lastCount && n >= 1 && n <= 3) { sounds.tick(); lastCount = n; } }
      }
    }
    for (const f of fx) { f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += f.g * dt; f.vx *= f.conf ? 1 : .95; if (!f.conf) f.vy *= .95; }
    for (let i = fx.length - 1; i >= 0; i--) if (fx[i].life <= 0) fx.splice(i, 1);
    for (const w of pops) w.t -= dt;
    for (let i = pops.length - 1; i >= 0; i--) if (pops[i].t <= 0) pops.splice(i, 1);
    if (banner && (banner.t -= dt) <= 0) banner = null;
    drawFrame(now, dt);
    requestAnimationFrame(frame);
  }
  // Behind the title card the bots play a slow practice game.
  function demo() {
    game.phase = 'play'; game.clock = 99; game.hold = 0;
    sim.step(game);
    if (game.phase === 'goal') game.hold = 0;
    game.events.length = 0;
  }
  window.blitzSoccerDebug = {get game() { return game; }, get mode() { return mode; }, newMatch};
  requestAnimationFrame(frame);
})();

'use strict';

// The shared main lobby: once a phone room is open, every paired phone gets a
// runner in a little plaza. Players can run, dash into each other, honk and
// kick a ball around. Standing on a game pad is a vote; when the group agrees
// the game launches for everyone.
(() => {
  const W = 1760, H = 990;
  const PAD_W = 300, PAD_H = 165, PAD_GAP = 24;
  const R = 26, BALL_R = 34;
  const RUN = 340, DASH = 820, DASH_COOLDOWN = .75;
  const ALL_IN = 3, MAJORITY = 7;
  const HONKS = ['HONK!', 'Hey!', 'Over here!', 'Woo!', 'Let’s go!', 'Beep!', 'Yo!', 'Ha!'];
  const COLORS = ['#65e7cb', '#7abaff', '#be99ff', '#ff90bd', '#ffab73', '#ffda74', '#b4ee78', '#f5f0e3'];

  const section = document.querySelector('#lobby-world');
  // Big Room mode uses big-lobby.js instead of the plaza.
  if (!section || window.couchMode !== 'party') return;
  const canvas = section.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  // One pad per game in the registry (games.js), split between a top and a bottom row.
  // Pads shrink to fit as games are added.
  const games = (window.couchGames ?? []).filter(game => document.querySelector(`nav .game[data-game="${game.key}"]`));
  const perRow = [Math.ceil(games.length / 2), Math.floor(games.length / 2)];
  const pads = games.map((game, i) => {
    const key = game.key;
    const link = document.querySelector(`nav .game[data-game="${key}"]`);
    const row = i < perRow[0] ? 0 : 1;
    const col = row ? i - perRow[0] : i;
    const n = perRow[row];
    const w = Math.min(PAD_W, (W - 120 - (n - 1) * PAD_GAP) / n);
    const cover = new Image();
    const img = link.querySelector('img');
    if (img) {
      // SVG covers only have a viewBox, so give them the card's declared size.
      cover.width = Number(img.getAttribute('width')) || 960;
      cover.height = Number(img.getAttribute('height')) || 450;
      cover.onerror = () => { cover.failed = true; };
      cover.src = img.currentSrc || img.src;
    }
    return {
      key, link, cover, title: game.title, players: game.pad ?? game.players, color: game.accent,
      w, h: PAD_H, x: n === 1 ? (W - w) / 2 : 60 + col * ((W - 120 - w) / (n - 1)), y: row ? H - 24 - PAD_H : 24,
      voters: 0,
    };
  });
  const runners = new Map();
  const ball = {x: W / 2, y: H / 2, vx: 0, vy: 0};
  const score = {left: 0, right: 0};
  const effects = [];
  const iconCache = new Map();
  let active = false, last = 0, raf = 0, countdown = null, audio, keyboardRunner = false;
  const keys = new Set();

  function launcher() { return window.couchPartyLauncher; }

  function iconFor(profile) {
    const api = window.couchProfiles;
    if (!api || !profile) return null;
    const id = profile.avatar + ':' + profile.color;
    if (!iconCache.has(id)) {
      const svg = api.avatar(profile.avatar, profile.color);
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      svg.setAttribute('color', api.colors[profile.color][1]);
      svg.removeAttribute('style');
      const image = new Image();
      image.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
      iconCache.set(id, image);
    }
    return iconCache.get(id);
  }

  function colorFor(id, profile) {
    const api = window.couchProfiles;
    if (profile && api?.colors[profile.color]) return api.colors[profile.color][1];
    return COLORS[(Number(id) || 0) % COLORS.length];
  }

  function spawn(id) {
    const angle = Math.random() * Math.PI * 2;
    return {
      id, x: W / 2 + Math.cos(angle) * 140, y: H / 2 + Math.sin(angle) * 110, vx: 0, vy: 0,
      face: 1, dashT: 0, cool: 0, spin: 0, stun: 0, bob: Math.random() * 6,
      honk: null, honkT: 0, prev: {}, hint: '', pad: null, lastHint: 0,
    };
  }

  function tone(freq, duration = .12, type = 'square', volume = .05, end = freq) {
    try {
      audio ??= new AudioContext();
      if (audio.state !== 'running') audio.resume();
      if (audio.state !== 'running') return;
      const osc = audio.createOscillator(), gain = audio.createGain();
      const t = audio.currentTime;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (end !== freq) osc.frequency.exponentialRampToValueAtTime(end, t + duration);
      gain.gain.setValueAtTime(volume, t);
      gain.gain.exponentialRampToValueAtTime(.001, t + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + duration + .02);
    } catch {}
  }

  function burst(x, y, color, count = 10, speed = 260) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (.4 + Math.random() * .6);
      effects.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: .6 + Math.random() * .3, color});
    }
  }

  function inputs() {
    const list = launcher()?.lobbyPads?.() ?? [];
    if (keyboardRunner) {
      const has = k => Number(keys.has(k));
      list.push({
        slot: 'kb', profile: {name: 'HOST', avatar: 'trophy', color: 'white'},
        x: (has('ArrowRight') || has('KeyD')) - (has('ArrowLeft') || has('KeyA')),
        y: (has('ArrowDown') || has('KeyS')) - (has('ArrowUp') || has('KeyW')),
        dash: keys.has('Space'), honk: keys.has('KeyH'),
      });
    }
    return list;
  }

  // A pad's vote zone runs out to the nearest walls, so nobody can overshoot it.
  function padAt(r) {
    return pads.find(p => {
      const top = p.y < H / 2;
      const left = p.x < 100 ? 0 : p.x, right = p.x + p.w > W - 100 ? W : p.x + p.w;
      return r.x > left && r.x < right && (top ? r.y < p.y + p.h : r.y > p.y);
    }) ?? null;
  }

  function step(dt) {
    const seen = new Set();
    for (const input of inputs()) {
      seen.add(input.slot);
      let r = runners.get(input.slot);
      if (!r) {
        r = spawn(input.slot);
        runners.set(input.slot, r);
        burst(r.x, r.y, colorFor(r.id, input.profile), 16);
        tone(520, .12, 'triangle', .05, 880);
      }
      r.profile = input.profile;
      r.name = input.profile?.name || (input.slot === 'kb' ? 'HOST' : 'P' + input.slot);
      r.color = colorFor(input.slot, input.profile);
      let {x, y} = input;
      const mag = Math.hypot(x, y);
      if (mag < .15) x = y = 0;
      else if (mag > 1) { x /= mag; y /= mag; }
      if (x) r.face = Math.sign(x);
      if (mag > .15) r.dir = Math.atan2(y, x);
      r.cool = Math.max(0, r.cool - dt);
      r.stun = Math.max(0, r.stun - dt);
      r.dashT = Math.max(0, r.dashT - dt);
      if (input.dash && !r.prev.dash && r.cool <= 0 && r.stun <= 0) {
        const a = r.dir ?? (r.face > 0 ? 0 : Math.PI);
        r.vx = Math.cos(a) * DASH;
        r.vy = Math.sin(a) * DASH;
        r.dashT = .22;
        r.cool = DASH_COOLDOWN;
        burst(r.x, r.y, '#ffffff88', 6, 120);
        tone(240, .1, 'sawtooth', .03, 120);
      }
      if (input.honk && !r.prev.honk) {
        r.honk = HONKS[Math.floor(Math.random() * HONKS.length)];
        r.honkT = 1.3;
        const base = 300 + ((Number(input.slot) || 9) * 47) % 260;
        tone(base, .18, 'square', .045, base * 1.25);
      }
      r.prev = {dash: input.dash, honk: input.honk};
      const control = r.stun > 0 ? .15 : r.dashT > 0 ? .05 : 1;
      const k = 1 - Math.exp(-12 * control * dt);
      r.vx += (x * RUN - r.vx) * k;
      r.vy += (y * RUN - r.vy) * k;
    }
    for (const [id, r] of runners) {
      if (!seen.has(id)) {
        burst(r.x, r.y, r.color ?? '#fff', 12);
        runners.delete(id);
      }
    }

    const list = [...runners.values()];
    for (const r of list) {
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.honkT = Math.max(0, r.honkT - dt);
      r.spin *= Math.exp(-4 * dt);
      r.bob += Math.hypot(r.vx, r.vy) * dt * .045;
      if (r.x < R) { r.x = R; r.vx = Math.abs(r.vx) * .4; }
      if (r.x > W - R) { r.x = W - R; r.vx = -Math.abs(r.vx) * .4; }
      if (r.y < R) { r.y = R; r.vy = Math.abs(r.vy) * .4; }
      if (r.y > H - R) { r.y = H - R; r.vy = -Math.abs(r.vy) * .4; }
    }
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
        if (d >= R * 2) continue;
        const nx = dx / d, ny = dy / d, overlap = R * 2 - d;
        a.x -= nx * overlap / 2; a.y -= ny * overlap / 2;
        b.x += nx * overlap / 2; b.y += ny * overlap / 2;
        for (const [hitter, target, sign] of [[a, b, 1], [b, a, -1]]) {
          if (hitter.dashT <= 0 || target.stun > 0) continue;
          target.vx = nx * sign * 700 + hitter.vx * .3;
          target.vy = ny * sign * 700 + hitter.vy * .3;
          target.stun = .7;
          target.spin = 14 * (Math.random() < .5 ? -1 : 1);
          hitter.vx *= .25; hitter.vy *= .25; hitter.dashT = 0;
          burst((a.x + b.x) / 2, (a.y + b.y) / 2, '#ffe27a', 14, 300);
          effects.push({x: target.x, y: target.y - 50, text: 'BONK', t: .8, vx: 0, vy: -60});
          tone(160, .16, 'square', .06, 70);
          launcher()?.lobbySend?.(target.id, {couchLobbyBuzz: 60});
        }
      }
      // Kick the ball.
      const r = list[i];
      const dx = ball.x - r.x, dy = ball.y - r.y, d = Math.hypot(dx, dy) || 1;
      if (d < R + BALL_R) {
        const nx = dx / d, ny = dy / d;
        ball.x = r.x + nx * (R + BALL_R);
        ball.y = r.y + ny * (R + BALL_R);
        const power = r.dashT > 0 ? 1.6 : 1.05;
        const rel = (r.vx - ball.vx) * nx + (r.vy - ball.vy) * ny;
        if (rel > 0) {
          ball.vx += nx * rel * power + r.vx * .2;
          ball.vy += ny * rel * power + r.vy * .2;
          if (rel > 300) tone(200, .06, 'triangle', .04, 160);
        }
      }
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const drag = Math.exp(-1.1 * dt);
    ball.vx *= drag; ball.vy *= drag;
    const goalTop = H / 2 - 90, goalBottom = H / 2 + 90;
    if (ball.y > goalTop && ball.y < goalBottom && (ball.x < 0 || ball.x > W)) {
      const right = ball.x > W;
      score[right ? 'left' : 'right']++;
      burst(right ? W - 20 : 20, ball.y, '#fff', 30, 420);
      effects.push({x: W / 2, y: H / 2 - 60, text: 'GOAL!', t: 1.4, vx: 0, vy: -30, big: true});
      tone(523, .14, 'triangle', .06); tone(784, .3, 'triangle', .05);
      Object.assign(ball, {x: W / 2, y: H / 2, vx: 0, vy: 0});
    } else {
      const inMouth = ball.y > goalTop && ball.y < goalBottom;
      if (!inMouth && ball.x < BALL_R) { ball.x = BALL_R; ball.vx = Math.abs(ball.vx) * .8; }
      if (!inMouth && ball.x > W - BALL_R) { ball.x = W - BALL_R; ball.vx = -Math.abs(ball.vx) * .8; }
      if (ball.y < BALL_R) { ball.y = BALL_R; ball.vy = Math.abs(ball.vy) * .8; }
      if (ball.y > H - BALL_R) { ball.y = H - BALL_R; ball.vy = -Math.abs(ball.vy) * .8; }
    }

    for (const e of effects) {
      e.t -= dt;
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (!e.text) { e.vx *= .92; e.vy *= .92; }
    }
    for (let i = effects.length - 1; i >= 0; i--) if (effects[i].t <= 0) effects.splice(i, 1);

    vote(dt, list);
  }

  function vote(dt, list) {
    for (const p of pads) p.voters = 0;
    for (const r of list) {
      r.pad = padAt(r);
      if (r.pad) r.pad.voters++;
    }
    const total = list.length;
    let leader = null;
    for (const p of pads) if (p.voters && (!leader || p.voters > leader.voters)) leader = p;
    const all = leader && leader.voters === total;
    const majority = leader && leader.voters >= 2 && leader.voters > total / 2;
    const wanted = all ? ALL_IN : majority ? MAJORITY : 0;
    if (!wanted) countdown = null;
    else if (countdown?.pad !== leader) {
      countdown = {pad: leader, left: wanted, total: wanted, tick: Math.ceil(wanted)};
    } else if (countdown.total !== wanted) {
      countdown.left = Math.min(countdown.left, wanted);
      countdown.total = wanted;
    }
    if (countdown) {
      countdown.left -= dt;
      const tick = Math.ceil(countdown.left);
      if (tick !== countdown.tick && tick > 0) { countdown.tick = tick; tone(660, .08, 'square', .04); }
      if (countdown.left <= 0) {
        const pad = countdown.pad;
        countdown = null;
        tone(880, .35, 'triangle', .06, 1320);
        launch(pad);
        return;
      }
    }
    for (const r of list) {
      if (r.id === 'kb') continue;
      let hint;
      if (r.pad && countdown?.pad === r.pad) hint = `${r.pad.title} starts in ${Math.ceil(countdown.left)}…`;
      else if (r.pad) hint = `Voting ${r.pad.title} · ${r.pad.voters} of ${total} here. Get everyone on the pad!`;
      else if (countdown) hint = `${countdown.pad.title} starts in ${Math.ceil(countdown.left)}. Run onto its pad to vote.`;
      else hint = 'Run onto a game pad to vote. Dash to bump friends, Honk to shout.';
      if (hint !== r.hint) {
        r.hint = hint;
        launcher()?.lobbySend?.(r.id, {couchLobby: hint});
      }
    }
  }

  function launch(pad) {
    if (!launcher()?.lobbyLaunch?.(pad.key)) pad.link.click();
  }

  // Drawing ------------------------------------------------------------------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawFloor(t) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, W * .65);
    g.addColorStop(0, '#2b3350');
    g.addColorStop(1, '#151927');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffffff0b';
    ctx.lineWidth = 2;
    for (let x = 0; x <= W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    // Center circle and goals for the kickabout.
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 120, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W / 2, 230); ctx.lineTo(W / 2, H - 230); ctx.stroke();
    for (const [x, side] of [[0, 1], [W, -1]]) {
      ctx.fillStyle = '#ffffff14';
      ctx.fillRect(side > 0 ? 0 : W - 18, H / 2 - 90, 18, 180);
      ctx.strokeStyle = '#ffffff55';
      ctx.strokeRect(side > 0 ? 0 : W - 18, H / 2 - 90, 18, 180);
    }
    ctx.fillStyle = '#ffffff30';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${score.left}  ·  ${score.right}`, W / 2, H / 2 + 175);
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('KICKABOUT', W / 2, H / 2 + 220);
  }

  function drawPad(p, t) {
    const PAD_W = p.w, PAD_H = p.h;
    const lit = p.voters > 0;
    const counting = countdown?.pad === p;
    ctx.save();
    ctx.shadowColor = p.color;
    ctx.shadowBlur = counting ? 40 + Math.sin(t * 12) * 12 : lit ? 24 : 0;
    roundRect(p.x, p.y, PAD_W, PAD_H, 20);
    ctx.fillStyle = '#10131d';
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(p.x, p.y, PAD_W, PAD_H, 20);
    ctx.clip();
    const cw = p.cover.naturalWidth || p.cover.width, ch = p.cover.naturalHeight || p.cover.height;
    if (p.cover.complete && !p.cover.failed && cw && ch) {
      const scale = Math.max(PAD_W / cw, PAD_H / ch);
      const w = cw * scale, h = ch * scale;
      ctx.globalAlpha = lit ? .75 : .45;
      ctx.drawImage(p.cover, p.x + (PAD_W - w) / 2, p.y + (PAD_H - h) / 2, w, h);
      ctx.globalAlpha = 1;
    }
    const shade = ctx.createLinearGradient(0, p.y, 0, p.y + PAD_H);
    shade.addColorStop(0, '#0000');
    shade.addColorStop(1, '#000c');
    ctx.fillStyle = shade;
    ctx.fillRect(p.x, p.y, PAD_W, PAD_H);
    ctx.restore();
    roundRect(p.x, p.y, PAD_W, PAD_H, 20);
    ctx.lineWidth = lit ? 6 : 3;
    ctx.setLineDash(lit ? [] : [12, 10]);
    ctx.strokeStyle = lit ? p.color : p.color + '99';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText(p.title, p.x + 16, p.y + PAD_H - 40, PAD_W - 32);
    ctx.fillStyle = '#d6d8e4';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillText(p.players, p.x + 16, p.y + PAD_H - 15, PAD_W - 90);
    if (lit) {
      ctx.textAlign = 'right';
      ctx.fillStyle = p.color;
      ctx.font = '800 24px system-ui, sans-serif';
      ctx.fillText(`${p.voters}/${runners.size}`, p.x + PAD_W - 16, p.y + PAD_H - 15);
    }
    if (counting) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000a';
      roundRect(p.x + PAD_W / 2 - 46, p.y + 14, 92, 64, 16);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.font = '900 52px system-ui, sans-serif';
      ctx.fillText(String(Math.ceil(countdown.left)), p.x + PAD_W / 2, p.y + 48);
    }
  }

  function drawRunner(r, t) {
    const moving = Math.hypot(r.vx, r.vy) > 30;
    const hop = moving ? Math.abs(Math.sin(r.bob)) * 7 : Math.sin(t * 3 + r.bob) * 1.5;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.fillStyle = '#0006';
    ctx.beginPath(); ctx.ellipse(0, R - 2, R * .9, 8, 0, 0, Math.PI * 2); ctx.fill();
    if (r.pad) {
      ctx.strokeStyle = r.pad.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, R - 2, R + 6, 12, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.translate(0, -hop);
    ctx.rotate(r.spin * .05 * Math.sin(t * 20));
    // Feet.
    ctx.fillStyle = '#20232f';
    const stride = moving ? Math.sin(r.bob * 2) * 7 : 0;
    ctx.beginPath(); ctx.ellipse(-10 + stride, R - 4, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10 - stride, R - 4, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Body.
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.ellipse(0, 0, R, R * 1.05, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff40';
    ctx.beginPath(); ctx.ellipse(-8, -10, 8, 6, -.5, 0, Math.PI * 2); ctx.fill();
    // Eyes look where they are going.
    const lx = Math.cos(r.dir ?? 0) * 4 * (moving ? 1 : 0) + r.face * 3;
    const ly = Math.sin(r.dir ?? 0) * 3 * (moving ? 1 : 0) - 4;
    if (r.stun > 0) {
      ctx.strokeStyle = '#1b1e2a';
      ctx.lineWidth = 3;
      for (const ex of [-9, 9]) {
        ctx.beginPath(); ctx.moveTo(ex - 4 + lx, ly - 4); ctx.lineTo(ex + 4 + lx, ly + 4);
        ctx.moveTo(ex + 4 + lx, ly - 4); ctx.lineTo(ex - 4 + lx, ly + 4); ctx.stroke();
      }
    } else {
      for (const ex of [-9, 9]) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(ex + lx * .6, ly, 6, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b1e2a';
        ctx.beginPath(); ctx.arc(ex + lx, ly + 1, 3.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (r.honkT > 0) {
      ctx.fillStyle = '#1b1e2a';
      ctx.beginPath(); ctx.ellipse(lx, 10, 6, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    // Name tag with profile badge.
    ctx.save();
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const icon = iconFor(r.profile);
    const tw = ctx.measureText(r.name).width + (icon ? 30 : 0) + 18;
    const ty = Math.max(18, r.y - R - 30 - hop);
    ctx.fillStyle = '#0009';
    roundRect(r.x - tw / 2, ty - 15, tw, 30, 15);
    ctx.fill();
    ctx.fillStyle = r.color;
    if (icon?.complete && icon.naturalWidth) ctx.drawImage(icon, r.x - tw / 2 + 6, ty - 12, 24, 24);
    ctx.fillText(r.name, r.x + (icon ? 15 : 0), ty + 1);
    if (r.honkT > 0) {
      const a = Math.min(1, r.honkT * 3);
      ctx.globalAlpha = a;
      ctx.font = '900 26px system-ui, sans-serif';
      const hw = ctx.measureText(r.honk).width + 24;
      const hy = Math.max(24, ty - 42 - (1.3 - r.honkT) * 18);
      ctx.fillStyle = '#fff';
      roundRect(r.x - hw / 2, hy - 20, hw, 40, 14);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(r.x - 8, hy + 18); ctx.lineTo(r.x, hy + 30); ctx.lineTo(r.x + 8, hy + 18); ctx.fill();
      ctx.fillStyle = '#1b1e2a';
      ctx.fillText(r.honk, r.x, hy + 1);
    }
    ctx.restore();
  }

  function drawBall(t) {
    ctx.save();
    ctx.fillStyle = '#0006';
    ctx.beginPath(); ctx.ellipse(ball.x, ball.y + BALL_R - 4, BALL_R * .9, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(ball.x, ball.y);
    ctx.rotate((ball.x + ball.y) / 40);
    const colors = ['#ff6b6b', '#ffd166', '#4cc9f0', '#f8f7f5'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = colors[i];
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.arc(0, 0, BALL_R, i * Math.PI / 2, (i + 1) * Math.PI / 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff55';
    ctx.beginPath(); ctx.arc(-10, -12, 9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawOverlay(t) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (!runners.size) {
      ctx.fillStyle = '#000a';
      roundRect(W / 2 - 360, 300, 720, 110, 24);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '800 40px system-ui, sans-serif';
      const room = launcher()?.roomOpen;
      ctx.fillText(room ? 'Scan the QR code to jump in' : 'Click here, then run with the arrow keys', W / 2, 340);
      ctx.fillStyle = '#c2c4d3';
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillText(room ? 'Your phone is the controller. Run around, then stand on a game to play it.'
        : 'Space dashes, H honks. Stand on a game to play it. Phones can join once a room is open.', W / 2, 382, 680);
    } else if (countdown) {
      const msg = `${countdown.pad.title} in ${Math.ceil(countdown.left)}…` +
        (countdown.pad.voters < runners.size ? '  Hop on the pad to vote!' : '');
      ctx.font = '800 30px system-ui, sans-serif';
      const w = ctx.measureText(msg).width + 48;
      ctx.fillStyle = '#000b';
      roundRect(W / 2 - w / 2, 214, w, 52, 26);
      ctx.fill();
      ctx.fillStyle = countdown.pad.color;
      ctx.fillText(msg, W / 2, 241);
    }
    for (const e of effects) {
      if (e.text) {
        ctx.globalAlpha = Math.min(1, e.t * 2);
        ctx.font = e.big ? '900 110px system-ui, sans-serif' : '900 28px system-ui, sans-serif';
        ctx.lineWidth = e.big ? 10 : 6;
        ctx.strokeStyle = '#1b1e2a';
        ctx.strokeText(e.text, e.x, e.y);
        ctx.fillStyle = e.big ? '#ffe27a' : '#fff';
        ctx.fillText(e.text, e.x, e.y);
      } else {
        ctx.globalAlpha = Math.min(1, e.t * 2);
        ctx.fillStyle = e.color;
        ctx.beginPath(); ctx.arc(e.x, e.y, 5, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw(t) {
    drawFloor(t);
    for (const p of pads) drawPad(p, t);
    const things = [...runners.values(), {ball: true, y: ball.y}].sort((a, b) => a.y - b.y);
    for (const thing of things) thing.ball ? drawBall(t) : drawRunner(thing, t);
    drawOverlay(t);
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000 || 0);
    last = now;
    raf = requestAnimationFrame(frame);
    step(dt);
    try {
      draw(now / 1000);
    } catch (error) {
      // Never freeze the lobby over a drawing glitch.
      console.warn('Lobby draw failed:', error);
    }
  }

  function resize() {
    const ratio = Math.min(2, devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  }

  canvas.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyH'].includes(event.code)) return;
    event.preventDefault();
    keyboardRunner = true;
    keys.add(event.code);
  });
  canvas.addEventListener('keyup', event => keys.delete(event.code));
  // Mouse and touch pick a game directly, since there is no card list under the plaza.
  canvas.addEventListener('click', event => {
    const box = canvas.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width * W, y = (event.clientY - box.top) / box.height * H;
    const pad = pads.find(p => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h);
    if (pad) launch(pad);
  });
  canvas.addEventListener('blur', () => keys.clear());
  new ResizeObserver(resize).observe(canvas);

  window.couchLobbyWorld = {
    get active() { return active; },
    show(on) {
      if (on === active) return;
      active = on;
      document.body.classList.toggle('lobby-live', on);
      section.hidden = !on;
      cancelAnimationFrame(raf);
      if (on) {
        resize();
        last = performance.now();
        countdown = null;
        // Phones come back from a game: give everyone a fresh start.
        runners.clear();
        raf = requestAnimationFrame(frame);
      } else {
        keys.clear();
      }
    },
    focus() { if (active) canvas.focus({preventScroll: true}); },
    // Test hook: run the simulation without drawing.
    debug: () => ({runners: [...runners.values()].map(({id, x, y, pad, stun}) => ({id, x, y, pad: pad?.key ?? null, stun})),
      ball: {...ball}, score: {...score}, countdown: countdown && {pad: countdown.pad.key, left: countdown.left},
      pads: pads.map(({key, x, y, w, h}) => ({key, x, y, w, h}))}),
  };

  // The plaza is the main menu: open straight into it on a TV or computer. Phones get the
  // join form instead, until someone chooses to host on the phone (joinstick-host.js).
  if (!matchMedia('(pointer: coarse) and (max-width: 56rem)').matches) window.couchLobbyWorld.show(true);
})();

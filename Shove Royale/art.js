'use strict';
// Shove Royale drawing: one 2D canvas, a fixed overview of the whole floating arena, up to 64 blobs from cached
// sprites, tiles from prebuilt paths, a pooled particle system. Reads sim state directly; the hot path allocates nothing.
(() => {
  const TAU = Math.PI * 2, FONT = 'ui-rounded, system-ui, sans-serif';
  const CONFETTI = ['#ff5fa2', '#ffd166', '#4de8ff', '#7dffb0', '#b8a2ff', '#ff8a5c'];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MAXP = 360;

  window.shoveArt = (canvas, sim) => {
    const ctx = canvas.getContext('2d', {alpha: false});
    const reduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let W = 1920, H = 1080, k = 20, dpr = 1, cx = 960, cy = 540, st = null, tiles = [], tileFor = null, bg = null, stripe = null;
    const art = {shake: 0, onEvent: null, tagged: new Set(), crown: -1, reduced};
    const sprites = new Map(), fx = [], sorted = [];
    const P = {x: new Float32Array(MAXP), y: new Float32Array(MAXP), vx: new Float32Array(MAXP), vy: new Float32Array(MAXP), life: new Float32Array(MAXP), max: new Float32Array(MAXP), size: new Float32Array(MAXP), g: new Float32Array(MAXP), color: new Array(MAXP).fill('#fff'), n: 0};
    const stars = Array.from({length: 110}, (_, i) => ({x: (i * 7919 % 1000) / 1000, y: (i * 104729 % 1000) / 1000, r: .5 + (i % 4) * .5, ph: i * 1.7}));

    function resize() {
      dpr = Math.min(devicePixelRatio || 1, 1.25);
      const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
      if (canvas.width === w && canvas.height === h && bg) return;
      canvas.width = w; canvas.height = h; W = w; H = h;
      k = H * .93 / (2 * (st ? st.R : 12)) / dpr;
      cx = innerWidth / 2; cy = innerHeight / 2 + innerHeight * .005;
      bg = document.createElement('canvas'); bg.width = w; bg.height = h;
      const b = bg.getContext('2d'), g = b.createRadialGradient(w / 2, h * .5, h * .1, w / 2, h * .5, h * .95);
      g.addColorStop(0, '#2b2170'); g.addColorStop(.55, '#150f45'); g.addColorStop(1, '#07051f');
      b.fillStyle = g; b.fillRect(0, 0, w, h);
      b.fillStyle = '#fff';
      for (const s of stars) { b.globalAlpha = .25 + s.r * .22; b.beginPath(); b.arc(s.x * w, s.y * h, s.r * dpr, 0, TAU); b.fill(); }
    }
    function makeStripe() {
      const c = document.createElement('canvas'); c.width = c.height = 16;
      const g = c.getContext('2d'); g.fillStyle = '#ffb300'; g.fillRect(0, 0, 16, 16); g.fillStyle = '#3a1500';
      g.beginPath(); g.moveTo(0, 8); g.lineTo(8, 0); g.lineTo(16, 0); g.lineTo(0, 16); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(16, 8); g.lineTo(8, 16); g.lineTo(16, 16); g.closePath(); g.fill();
      const pat = ctx.createPattern(c, 'repeat'); pat.setTransform(new DOMMatrix([.03, 0, 0, .03, 0, 0])); return pat;
    }
    function sprite(color) {
      let c = sprites.get(color);
      if (c) return c;
      c = document.createElement('canvas'); c.width = c.height = 128;
      const g = c.getContext('2d'), grad = g.createRadialGradient(46, 40, 6, 64, 66, 62);
      grad.addColorStop(0, '#fff'); grad.addColorStop(.18, color); grad.addColorStop(1, color);
      g.fillStyle = '#1a1240'; g.beginPath(); g.arc(64, 64, 62, 0, TAU); g.fill();
      g.fillStyle = color; g.beginPath(); g.arc(64, 64, 55, 0, TAU); g.fill();
      g.fillStyle = grad; g.globalAlpha = .55; g.beginPath(); g.arc(64, 64, 55, 0, TAU); g.fill();
      g.globalAlpha = .22; g.fillStyle = '#000'; g.beginPath(); g.ellipse(64, 108, 38, 9, 0, 0, TAU); g.fill();
      sprites.set(color, c); return c;
    }
    function buildTiles() {
      tiles = [];
      for (let kk = 0; kk < st.K; kk++) for (let j = 0; j < st.N; j++) {
        const path = new Path2D(), a0 = -Math.PI + j * TAU / st.N, a1 = a0 + TAU / st.N, r0 = st.rc + kk * st.w, r1 = r0 + st.w;
        path.arc(0, 0, r1, a0, a1); path.arc(0, 0, r0, a1, a0, true); path.closePath();
        tiles.push({path, mid: (a0 + a1) / 2, rm: (r0 + r1) / 2, odd: (kk + j) & 1, ring: kk});
      }
      tileFor = st;
    }
    art.reset = state => { st = state; fx.length = 0; P.n = 0; art.shake = 0; bg = null; resize(); buildTiles(); stripe ??= makeStripe(); rank(); };

    // ---------- particles ----------
    function puff(x, y, n, color, speed, life, size, g = 0) {
      if (reduced) n = Math.ceil(n / 3);
      for (let i = 0; i < n && P.n < MAXP; i++) {
        const a = Math.random() * TAU, v = speed * (.3 + Math.random() * .7), q = P.n++;
        P.x[q] = x; P.y[q] = y; P.vx[q] = Math.cos(a) * v; P.vy[q] = Math.sin(a) * v; P.life[q] = P.max[q] = life * (.6 + Math.random() * .4); P.size[q] = size * (.6 + Math.random() * .6); P.g[q] = g; P.color[q] = color;
      }
    }
    function confetti(n = 90) {
      for (let i = 0; i < n && P.n < MAXP; i++) {
        const q = P.n++, a = Math.random() * TAU;
        P.x[q] = (Math.random() - .5) * st.R * 1.6; P.y[q] = -st.R * 1.1 - Math.random() * 6; P.vx[q] = Math.cos(a) * 1.5; P.vy[q] = 4 + Math.random() * 4; P.life[q] = P.max[q] = 3 + Math.random() * 2; P.size[q] = .25 + Math.random() * .2; P.g[q] = 0; P.color[q] = CONFETTI[i % 6];
      }
    }
    art.burst = () => confetti(160);
    function stepParticles(dt) {
      for (let i = 0; i < P.n;) {
        P.life[i] -= dt;
        if (P.life[i] <= 0) { const l = --P.n; for (const key of ['x', 'y', 'vx', 'vy', 'life', 'max', 'size', 'g']) P[key][i] = P[key][l]; P.color[i] = P.color[l]; continue; }
        P.vy[i] += P.g[i] * dt; P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; i++;
      }
    }

    // ---------- events ----------
    const who = id => st.byId.get(id);
    art.event = e => {
      if (!st || fx.length > 50) return;
      switch (e.t) {
        case 'shove': fx.push({t: 0, type: 'shove', x: e.x, y: e.y, a: Math.atan2(e.fy, e.fx), hits: e.hits}); break;
        case 'dash': fx.push({t: 0, type: 'dash', x: e.x, y: e.y, a: Math.atan2(e.fy, e.fx)}); break;
        case 'hit': { const p = who(e.id); if (p) puff(p.x, p.y, 7, '#fff', 5, .45, .14); break; }
        case 'bump': puff(e.x, e.y, 3, '#ffffffcc', 3, .35, .12); break;
        case 'warn': art.shake = Math.max(art.shake, .5); break;
        case 'drop': { const t = tiles[e.tile]; if (t) puff(Math.cos(t.mid) * t.rm, Math.sin(t.mid) * t.rm, 3, '#cdbcff', 3, .8, .2, 6); break; }
        case 'fall': { const p = who(e.id); if (p) { puff(p.x, p.y, 14, p.color, 6, .8, .2, 5); fx.push({t: 0, type: 'ring', x: p.x, y: p.y, c: p.color, r: 2.2}); } break; }
        case 'meteorWarn': break;
        case 'meteor': art.shake = reduced ? 0 : 1; fx.push({t: 0, type: 'boom', x: e.x, y: e.y}); puff(e.x, e.y, 26, '#ffb347', 9, .8, .22); puff(e.x, e.y, 10, '#fff', 6, .5, .3); break;
        case 'roundEnd': confetti(120); break;
        case 'sd': art.shake = 1; break;
      }
      art.onEvent?.(e);
    };

    // ---------- ranking (names, crown) ----------
    function rank() {
      if (!st) return;
      const list = sim.standings(st), tag = art.tagged;
      tag.clear();
      let alive = 0, humans = 0;
      for (const p of st.players) { if (p.alive) alive++; if (!p.cpu) humans++; }
      const topN = list.slice(0, 5);
      art.crown = topN[0] && topN[0].points > 0 && topN[0].alive ? topN[0].idx : -1;
      for (const p of topN) tag.add(p.idx);
      for (const p of st.players) if (p.alive && (alive <= 14 || (!p.cpu && humans <= 12))) tag.add(p.idx);
    }
    art.rank = rank;

    // ---------- drawing ----------
    function tilePath(i) { return tiles[i]; }
    function drawFloor(t) {
      const s = st, ph = Math.floor(t * 6) & 1;
      // underside: gives the floor thickness so it reads as floating
      ctx.save(); ctx.translate(0, .55); ctx.fillStyle = '#2a1d6b';
      if (s.coreR > 0) { ctx.beginPath(); ctx.arc(0, 0, s.coreR, 0, TAU); ctx.fill(); }
      for (let i = 0; i < tiles.length; i++) if (s.tileState[i] !== 2) ctx.fill(tiles[i].path);
      ctx.restore();
      // core
      if (s.coreR > 0) {
        ctx.fillStyle = '#efe6ff'; ctx.beginPath(); ctx.arc(0, 0, s.coreR, 0, TAU); ctx.fill();
        ctx.save(); ctx.beginPath(); ctx.arc(0, 0, s.coreR, 0, TAU); ctx.clip();
        for (let i = 4; i >= 1; i--) { ctx.fillStyle = i & 1 ? '#ff7aa8' : '#fff3fa'; ctx.beginPath(); ctx.arc(0, 0, s.rc * i / 4.6, 0, TAU); ctx.fill(); }
        ctx.restore();
        ctx.lineWidth = .1; ctx.strokeStyle = s.sd ? (ph && !reduced ? '#fff' : '#ff3b57') : '#b79cf5'; ctx.beginPath(); ctx.arc(0, 0, s.coreR, 0, TAU); ctx.stroke();
      }
      ctx.lineWidth = .06; ctx.strokeStyle = '#a58ae6';
      for (let i = 0; i < tiles.length; i++) {
        const tl = tiles[i], state = s.tileState[i];
        if (state === 2) {
          const age = s.t - s.tileDrop[i];
          if (age > 1.1 || age < 0) continue;
          ctx.save(); ctx.globalAlpha = 1 - age / 1.1; ctx.translate(0, age * age * 9); ctx.scale(1 - age * .35, 1 - age * .35);
          ctx.fillStyle = '#d9ccff'; ctx.fill(tl.path); ctx.restore(); continue;
        }
        ctx.fillStyle = tl.odd ? '#ddd0fb' : '#f1eaff';
        if (state === 1) {
          const left = s.tileDrop[i] - s.t;
          ctx.save();
          if (left < .5 && !reduced) ctx.translate(Math.sin(t * 90 + i) * .06, 0);
          ctx.fillStyle = stripe; ctx.fill(tl.path);
          ctx.globalAlpha = reduced ? .25 : ph ? .55 : .1; ctx.fillStyle = '#ff2f4d'; ctx.fill(tl.path);
          ctx.restore();
        } else ctx.fill(tl.path);
        ctx.stroke(tl.path);
      }
    }

    function drawBlob(p, t, dt, tag, lead) {
      const r = sim.BR * 1.12, spd = Math.hypot(p.vx + p.kx, p.vy + p.ky);
      let sq = 1 + .1 * Math.sin(t * 30 + p.idx) * p.wobble, wob = p.wobble > .05 ? Math.sin(t * 22 + p.idx) * .14 * p.wobble : 0;
      if (reduced) { sq = 1; wob = 0; }
      const fall = p.falling ? clamp(p.fall / sim.CFG.fallTime, 0, 1) : 0, sc = 1 - fall * .85;
      ctx.save(); ctx.translate(p.x, p.y + (p.falling ? fall * fall * 2.5 : 0)); ctx.rotate(wob + (p.falling ? fall * 3 : 0)); ctx.scale(sc * sq, sc / sq);
      if (p.falling) ctx.globalAlpha = 1 - fall * .7;
      if (p.dashT > 0 || p.flash > 0) { ctx.fillStyle = p.dashT > 0 ? '#ffffff88' : '#ffffffaa'; ctx.beginPath(); ctx.arc(0, 0, r * 1.35, 0, TAU); ctx.fill(); }
      ctx.drawImage(sprite(p.color), -r, -r, 2 * r, 2 * r);
      if (!p.cpu) { ctx.lineWidth = .1; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r * .96, 0, TAU); ctx.stroke(); }
      // face looks where the blob is heading; eyes squint when wobbling
      const ex = p.fx * r * .26, ey = p.fy * r * .26, e = r * .3;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ex - r * .3, ey - r * .12, e, 0, TAU); ctx.arc(ex + r * .3, ey - r * .12, e, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a1240';
      const dizzy = p.wobble > .8 || p.falling;
      if (dizzy) { ctx.lineWidth = .06; ctx.strokeStyle = '#1a1240'; ctx.beginPath(); for (const sx of [-1, 1]) { const x = ex + sx * r * .3, y = ey - r * .12; ctx.moveTo(x - e * .5, y - e * .5); ctx.lineTo(x + e * .5, y + e * .5); ctx.moveTo(x + e * .5, y - e * .5); ctx.lineTo(x - e * .5, y + e * .5); } ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(ex - r * .3 + p.fx * e * .45, ey - r * .12 + p.fy * e * .45, e * .5, 0, TAU); ctx.arc(ex + r * .3 + p.fx * e * .45, ey - r * .12 + p.fy * e * .45, e * .5, 0, TAU); ctx.fill(); }
      ctx.lineWidth = .07; ctx.lineCap = 'round'; ctx.strokeStyle = '#1a1240'; ctx.beginPath();
      if (dizzy || p.stun > 0) ctx.ellipse(ex, ey + r * .45, r * .14, r * .17, 0, 0, TAU); else ctx.arc(ex, ey + r * .3, r * .22, .15 * Math.PI, .85 * Math.PI);
      ctx.stroke();
      ctx.restore();
      if (p.wobble > .35 && !p.falling) { // orbiting stars = "I am easy to launch right now"
        ctx.fillStyle = '#ffe14d';
        for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.09; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * r * .85, p.y - r * 1.05 + Math.sin(a) * r * .3, r * .17, 0, TAU); ctx.fill(); }
      }
      if (lead && !p.falling) { // crown
        const y = p.y - r * 1.2, w = r * .7;
        ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = .06;
        ctx.beginPath(); ctx.moveTo(p.x - w, y); ctx.lineTo(p.x - w, y - r * .6); ctx.lineTo(p.x - w * .5, y - r * .25); ctx.lineTo(p.x, y - r * .75); ctx.lineTo(p.x + w * .5, y - r * .25); ctx.lineTo(p.x + w, y - r * .6); ctx.lineTo(p.x + w, y); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      if (tag && !p.falling) {
        const px = 1 / k, size = clamp(r * 1.05, 17 * px, 30 * px);
        ctx.font = `800 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.lineWidth = size * .22; ctx.strokeStyle = '#120c33'; ctx.lineJoin = 'round'; ctx.fillStyle = '#fff';
        const label = p.name, y = p.y - r * (lead ? 2.05 : 1.25);
        ctx.strokeText(label, p.x, y); ctx.fillText(label, p.x, y);
      }
    }

    function drawGhost(p, i, t) {
      const a = i * 2.39996 + t * (.05 + (i % 5) * .01), rad = st.R * (1.13 + (i % 3) * .05) + Math.sin(t * .8 + i) * .5;
      const x = Math.cos(a) * rad, y = Math.sin(a) * rad + Math.sin(t * 1.5 + i) * .25, r = sim.BR * .9;
      ctx.globalAlpha = .55; ctx.fillStyle = p.color; ctx.strokeStyle = '#1a1240'; ctx.lineWidth = .07;
      ctx.beginPath(); ctx.arc(x, y, r, Math.PI, 0); ctx.lineTo(x + r, y + r); ctx.lineTo(x + r * .5, y + r * .6); ctx.lineTo(x, y + r); ctx.lineTo(x - r * .5, y + r * .6); ctx.lineTo(x - r, y + r); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1240'; ctx.beginPath(); ctx.arc(x - r * .35, y - r * .1, r * .17, 0, TAU); ctx.arc(x + r * .35, y - r * .1, r * .17, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawMeteor(m, t) {
      const u = clamp(1 - m.t / sim.CFG.meteorWarn, 0, 1), pulse = reduced ? 1 : .75 + .25 * Math.sin(t * 20);
      ctx.save(); ctx.translate(m.x, m.y);
      ctx.fillStyle = `rgba(255,60,80,${.1 + .18 * u})`; ctx.beginPath(); ctx.arc(0, 0, m.r, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(255,60,80,${.25 * u})`; ctx.beginPath(); ctx.arc(0, 0, m.r * u, 0, TAU); ctx.fill();
      ctx.lineWidth = .14; ctx.strokeStyle = `rgba(255,235,235,${pulse})`; ctx.setLineDash([.45, .4]); ctx.lineDashOffset = reduced ? 0 : -t * 3;
      ctx.beginPath(); ctx.arc(0, 0, m.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#ff3b57'; ctx.lineWidth = .1; ctx.beginPath(); ctx.moveTo(-.8, 0); ctx.lineTo(.8, 0); ctx.moveTo(0, -.8); ctx.lineTo(0, .8); ctx.stroke();
      // the rock with googly eyes falls out of the sky
      const h = (1 - u) * (1 - u), rx = -h * 9, ry = -h * 16, rr = .9 + h * 1.4;
      ctx.translate(rx, ry); ctx.rotate(-.5);
      ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.moveTo(-rr * .5, 0); ctx.quadraticCurveTo(-rr * 4, -rr * 2.2, -rr * 6, -rr * 3.2); ctx.quadraticCurveTo(-rr * 3.2, -rr * .6, -rr * .5, rr * .5); ctx.fill();
      ctx.fillStyle = '#7a5a4a'; ctx.strokeStyle = '#2a1a14'; ctx.lineWidth = .1; ctx.beginPath(); ctx.arc(0, 0, rr, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-rr * .35, -rr * .25, rr * .3, 0, TAU); ctx.arc(rr * .3, -rr * .3, rr * .26, 0, TAU); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-rr * .3, -rr * .2, rr * .13, 0, TAU); ctx.arc(rr * .35, -rr * .25, rr * .11, 0, TAU); ctx.fill();
      ctx.fillStyle = '#400'; ctx.beginPath(); ctx.ellipse(0, rr * .4, rr * .3, rr * .2 + .1 * u, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function drawFx(dt) {
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i]; f.t += dt;
        const life = f.type === 'boom' ? .7 : f.type === 'ring' ? .8 : .28;
        if (f.t > life) { fx.splice(i, 1); continue; }
        const u = f.t / life;
        ctx.save(); ctx.translate(f.x, f.y); ctx.globalAlpha = 1 - u;
        if (f.type === 'shove') { ctx.rotate(f.a); ctx.strokeStyle = f.hits ? '#fff' : '#ffffff88'; ctx.lineWidth = .16; ctx.beginPath(); ctx.arc(0, 0, 1 + u * 1.4, -1.05, 1.05); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, .6 + u * 1.9, -.7, .7); ctx.stroke(); }
        else if (f.type === 'dash') { ctx.rotate(f.a); ctx.strokeStyle = '#fff'; ctx.lineWidth = .1; ctx.beginPath(); for (let j = -1; j <= 1; j++) { ctx.moveTo(-.8 - u, j * .35); ctx.lineTo(-2.6 - u * 2, j * .35); } ctx.stroke(); }
        else if (f.type === 'ring') { ctx.strokeStyle = f.c; ctx.lineWidth = .18; ctx.beginPath(); ctx.arc(0, 0, .5 + u * f.r, 0, TAU); ctx.stroke(); }
        else { ctx.strokeStyle = '#fff'; ctx.lineWidth = .35 * (1 - u); ctx.beginPath(); ctx.arc(0, 0, 1 + u * st.cfg.meteorR * 1.25, 0, TAU); ctx.stroke(); ctx.fillStyle = '#ffd7a0'; ctx.globalAlpha = (1 - u) * .45; ctx.beginPath(); ctx.arc(0, 0, u * st.cfg.meteorR, 0, TAU); ctx.fill(); }
        ctx.restore();
      }
    }

    function drawParticles() {
      for (let i = 0; i < P.n; i++) {
        ctx.globalAlpha = clamp(P.life[i] / P.max[i] * 1.5, 0, 1); ctx.fillStyle = P.color[i];
        const s = P.size[i]; ctx.fillRect(P.x[i] - s / 2, P.y[i] - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }

    art.draw = (state, dt, t) => {
      if (state !== st) art.reset(state);
      resize();
      if (dt > 0) { stepParticles(dt); art.shake = Math.max(0, art.shake - dt * 2.4); }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
      const sh = reduced ? 0 : art.shake * .22, bob = reduced ? 0 : Math.sin(t * .9) * .12;
      ctx.setTransform(k * dpr, 0, 0, k * dpr, cx * dpr + (Math.random() - .5) * sh * k * dpr, cy * dpr + bob * k * dpr + (Math.random() - .5) * sh * k * dpr);
      // clouds drifting far below the arena
      if (!reduced) { ctx.fillStyle = '#ffffff0a'; for (let i = 0; i < 5; i++) { const x = ((t * (.6 + i * .2) + i * 11) % 60) - 30; ctx.beginPath(); ctx.ellipse(x * 1.2, st.R * (.6 + i * .25) * (i & 1 ? 1 : -1), 6 + i, 1.3, 0, 0, TAU); ctx.fill(); } }
      // soft shadow far under the floating floor
      ctx.fillStyle = '#00000044'; ctx.beginPath(); ctx.ellipse(0, st.R * 1.05, st.R * .8, st.R * .1, 0, 0, TAU); ctx.fill();
      drawFloor(t);
      for (const m of st.meteors) drawMeteor(m, t);
      sorted.length = 0;
      const players = st.players;
      for (const p of players) if (p.falling) drawBlob(p, t, dt, false, false);
      for (const p of players) if (p.alive) sorted.push(p);
      sorted.sort((a, b) => a.y - b.y);
      for (const p of sorted) drawBlob(p, t, dt, art.tagged.has(p.idx), p.idx === art.crown || (st.phase !== 'play' && p.id === st.winner));
      drawFx(dt); drawParticles();
      let g = 0;
      for (const p of players) if (!p.alive && g < 40) drawGhost(p, g++, t);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    // champion screen: top three blobs bobbing under confetti
    art.podium = (list, t, dt) => {
      if (!st) return;
      resize(); stepParticles(dt); if (Math.random() < .35) confetti(4);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0);
      const s = k * dpr * 1.6;
      ctx.setTransform(s, 0, 0, s, cx * dpr, cy * dpr + H * .2);
      const spots = [[0, -1.4, 3.1], [-5.2, .5, 1.9], [5.2, 1.3, 1.9]];
      list.slice(0, 3).forEach((p, i) => {
        const [x, y, sc] = spots[i], hop = reduced ? 0 : Math.abs(Math.sin(t * 3 + i)) * .6;
        ctx.fillStyle = '#2a1d6b'; ctx.beginPath(); ctx.ellipse(x, y + sc * .55, sc * .7, sc * .14, 0, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(x, y - hop); ctx.scale(sc, sc); const o = {x: 0, y: 0, color: p.color, cpu: p.cpu, fx: 0, fy: 1, wobble: 0, stun: 0, falling: false, dashT: 0, flash: 0, idx: i, name: '', vx: 0, vy: 0, kx: 0, ky: 0};
        drawBlob(o, t, dt, false, i === 0); ctx.restore();
      });
      drawParticles();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    addEventListener('resize', () => { bg = null; });
    return art;
  };
})();

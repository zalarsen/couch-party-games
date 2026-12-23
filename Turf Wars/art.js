'use strict';
// Turf Wars drawing. The floor is painted into an offscreen canvas and only the tiles the sim marked dirty are redrawn;
// every frame then blits that canvas and draws painters, bomb rings, power tiles and particles on top.
(() => {
  const TAU = Math.PI * 2;
  const FONT = 'ui-rounded, system-ui, sans-serif';
  const CONFETTI = ['#ff4f9a', '#2fa0ff', '#7be03a', '#a875ff', '#ffd21f', '#ffffff'];

  window.turfArt = (canvas, sim) => {
    const ctx = canvas.getContext('2d', {alpha: false});
    const reduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const floor = document.createElement('canvas'), fctx = floor.getContext('2d');
    let W = 1920, H = 1080, u = 1, st = null, gen = -1, tp = 24, ax = 0, ay = 0, bg = null, sprites = null, bodies = null, time = 0;
    const art = {shake: 0, onPower: null};

    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(320, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(180, Math.round(canvas.clientHeight * dpr));
      W = canvas.width; H = canvas.height; u = H / 1080;
      bg = null; gen = -1; // rebuild the floor at the new size
    }
    addEventListener('resize', resize);
    resize();

    // ---------- sprites ----------
    function pattern(c, kind, s, color) {
      c.fillStyle = color;
      c.strokeStyle = color; c.lineWidth = Math.max(1.5, s * .1);
      if (kind === 'dots') { for (const [x, y] of [[.28, .28], [.72, .72]]) { c.beginPath(); c.arc(x * s, y * s, s * .13, 0, TAU); c.fill(); } }
      else if (kind === 'stripes') { c.beginPath(); for (let k = -1; k <= 1; k++) { c.moveTo(s * (.3 + k * .5), 0); c.lineTo(s * (.3 + k * .5 + 1), s); } c.stroke(); }
      else if (kind === 'checks') { c.fillRect(0, 0, s / 2, s / 2); c.fillRect(s / 2, s / 2, s / 2, s / 2); }
      else { c.beginPath(); c.moveTo(s / 2, s * .2); c.lineTo(s * .8, s / 2); c.lineTo(s / 2, s * .8); c.lineTo(s * .2, s / 2); c.closePath(); c.fill(); }
    }
    function shade(hex, f) { const n = parseInt(hex.slice(1), 16); const m = c => Math.max(0, Math.min(255, Math.round(c * f))); return `rgb(${m(n >> 16)},${m(n >> 8 & 255)},${m(n & 255)})`; }
    function tileCanvas(draw) { const c = document.createElement('canvas'); c.width = c.height = tp; draw(c.getContext('2d')); return c; }
    function buildSprites() {
      sprites = {team: [], neutral: [], pillar: null, water: []};
      st.teams.forEach(t => sprites.team.push(tileCanvas(c => {
        c.fillStyle = t.color; c.fillRect(0, 0, tp, tp);
        pattern(c, t.pattern, tp, 'rgba(255,255,255,.34)');
        c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(0, tp - 2, tp, 2); c.fillRect(tp - 2, 0, 2, tp);
        c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(0, 0, tp, 2); c.fillRect(0, 0, 2, tp);
      })));
      for (const col of ['#1b2248', '#202957']) sprites.neutral.push(tileCanvas(c => { c.fillStyle = col; c.fillRect(0, 0, tp, tp); c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(0, 0, tp, 1); c.fillRect(0, 0, 1, tp); }));
      sprites.pillar = tileCanvas(c => {
        c.fillStyle = '#5d6490'; c.fillRect(0, 0, tp, tp);
        c.fillStyle = '#7d85b8'; c.fillRect(0, 0, tp, tp * .4);
        c.fillStyle = '#3c4268'; c.fillRect(0, tp * .8, tp, tp * .2); c.fillRect(tp - 3, 0, 3, tp);
      });
      for (const col of ['#12507e', '#165a8c']) sprites.water.push(tileCanvas(c => {
        c.fillStyle = col; c.fillRect(0, 0, tp, tp);
        c.strokeStyle = 'rgba(160,225,255,.45)'; c.lineWidth = Math.max(1.5, tp * .08);
        c.beginPath(); c.moveTo(tp * .1, tp * .4); c.quadraticCurveTo(tp * .3, tp * .2, tp * .5, tp * .4); c.quadraticCurveTo(tp * .7, tp * .6, tp * .9, tp * .4); c.stroke();
      }));
      const bs = Math.ceil(tp * 1.3);
      bodies = st.teams.map(t => {
        const c = document.createElement('canvas'); c.width = c.height = bs;
        const g = c.getContext('2d'), r = bs / 2 - 2;
        g.fillStyle = t.color; g.strokeStyle = shade(t.color, .45); g.lineWidth = 3;
        g.beginPath(); g.arc(bs / 2, bs / 2, r, 0, TAU); g.fill(); g.stroke();
        g.save(); g.beginPath(); g.arc(bs / 2, bs / 2, r - 1, 0, TAU); g.clip(); g.translate(bs / 2 - bs * .35, bs / 2 - bs * .35); g.scale(.7, .7); pattern(g, t.pattern, bs, 'rgba(255,255,255,.22)'); g.restore();
        g.font = `${Math.round(bs * .62)}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.icon, bs / 2, bs / 2 + bs * .04);
        return c;
      });
    }
    function drawTile(i) {
      const x = i % st.W, y = (i / st.W) | 0, o = st.own[i], k = st.solid[i];
      const spr = k === 1 ? sprites.pillar : k === 2 ? sprites.water[(x + y) & 1] : o ? sprites.team[o - 1] : sprites.neutral[(x + y) & 1];
      fctx.drawImage(spr, x * tp, y * tp);
    }
    function layoutArena() {
      const topPx = H * .175, availW = W - 24 * u, availH = H - topPx - 52 * u;
      tp = Math.max(6, Math.floor(Math.min(availW / st.W, availH / st.H)));
      ax = Math.round((W - tp * st.W) / 2); ay = Math.round(topPx + (availH - tp * st.H) / 2);
      floor.width = tp * st.W; floor.height = tp * st.H;
      buildSprites();
      for (let i = 0; i < st.W * st.H; i++) drawTile(i);
      st.dirtyN = 0; st.dflag.fill(0);
      const g = ctx.createRadialGradient(W / 2, H / 2, H * .1, W / 2, H / 2, H * .9);
      g.addColorStop(0, '#171c46'); g.addColorStop(1, '#090b21');
      bg = document.createElement('canvas'); bg.width = W; bg.height = H;
      const b = bg.getContext('2d'); b.fillStyle = g; b.fillRect(0, 0, W, H);
      b.fillStyle = 'rgba(255,255,255,.04)';
      for (let y = 0; y < H; y += 48 * u) for (let x = ((y / (48 * u)) % 2) * 24 * u; x < W; x += 48 * u) { b.beginPath(); b.arc(x, y, 3 * u, 0, TAU); b.fill(); }
      b.fillStyle = '#000a'; b.fillRect(ax - 10 * u, ay - 10 * u, tp * st.W + 20 * u, tp * st.H + 20 * u);
      b.strokeStyle = '#8f98e0'; b.lineWidth = 4 * u; b.strokeRect(ax - 4 * u, ay - 4 * u, tp * st.W + 8 * u, tp * st.H + 8 * u);
      gen = st.gen;
    }

    // ---------- particles (fixed pool) ----------
    const NP = 600, px = new Float32Array(NP), py = new Float32Array(NP), pvx = new Float32Array(NP), pvy = new Float32Array(NP);
    const pl = new Float32Array(NP), pm = new Float32Array(NP), ps = new Float32Array(NP), pk = new Uint8Array(NP), pc = new Array(NP).fill('#fff');
    let pcur = 0;
    function spawn(kind, x, y, vx, vy, life, size, color) {
      for (let n = 0; n < NP; n++) {
        const i = (pcur + n) % NP;
        if (pl[i] <= 0) { pcur = i + 1; px[i] = x; py[i] = y; pvx[i] = vx; pvy[i] = vy; pl[i] = pm[i] = life; ps[i] = size; pk[i] = kind; pc[i] = color; return; }
      }
    }
    const tx = x => ax + x * tp, ty = y => ay + y * tp;
    function confetti(x, y, n, color) { const m = reduced ? Math.ceil(n / 5) : n; for (let i = 0; i < m; i++) spawn(2, x, y, (Math.random() - .5) * 700 * u, (-200 - Math.random() * 500) * u, 1.5 + Math.random(), (5 + Math.random() * 5) * u, color || CONFETTI[i % 6]); }
    function splat(x, y, n, color, speed) { const m = reduced ? Math.ceil(n / 4) : n; for (let i = 0; i < m; i++) { const a = Math.random() * TAU, v = (.3 + Math.random()) * speed * u; spawn(0, x, y, Math.cos(a) * v, Math.sin(a) * v, .35 + Math.random() * .35, (4 + Math.random() * 6) * u, color); } }

    art.event = e => {
      if (!st) return;
      const col = e.team !== undefined ? st.teams[e.team].color : '#fff';
      switch (e.t) {
        case 'bomb': spawn(1, tx(e.x), ty(e.y), 0, 0, .55, st.cfg.bombR * tp * 1.15, col); splat(tx(e.x), ty(e.y), 26, col, 520); art.shake = Math.max(art.shake, reduced ? 0 : 9 * u); break;
        case 'boost': break;
        case 'bump': splat(tx(e.x), ty(e.y), 6, '#fff', 260); break;
        case 'powerSpawn': spawn(1, tx(e.x), ty(e.y), 0, 0, .9, tp * 6, '#ffd21f'); break;
        case 'power': spawn(1, tx(e.x), ty(e.y), 0, 0, .8, tp * 9, col); spawn(1, tx(e.x), ty(e.y), 0, 0, 1.1, tp * 14, '#ffd21f'); confetti(tx(e.x), ty(e.y), 40, null); break;
        case 'roundEnd': confetti(W / 2, H * .3, 60); break;
      }
    };
    art.burst = () => { for (let i = 0; i < 5; i++) confetti(W * (.15 + i * .175), H * .8, 40); };
    art.reset = state => { st = state; gen = -1; };
    art.arena = () => ({x: ax, y: ay, w: tp * (st?.W || 0), h: tp * (st?.H || 0), tp});

    // ---------- the frame ----------
    function draw(state, dt, t) {
      st = state; time = t;
      if (gen !== st.gen || !bg) layoutArena();
      if (art.shake > .1) art.shake *= Math.pow(.001, dt); else art.shake = 0;
      for (let n = 0; n < st.dirtyN; n++) { const i = st.dirty[n]; st.dflag[i] = 0; drawTile(i); }
      st.dirtyN = 0;
      ctx.drawImage(bg, 0, 0);
      ctx.save();
      if (art.shake) ctx.translate((Math.random() - .5) * art.shake, (Math.random() - .5) * art.shake);
      ctx.drawImage(floor, ax, ay);
      drawPowers();
      drawBombs();
      drawPlayers();
      drawParticles(dt);
      ctx.restore();
      if (st.frenzy && st.phase === 'play') {
        const a = .1 + .06 * Math.sin(t * 9);
        const g = ctx.createRadialGradient(W / 2, H / 2, H * .55, W / 2, H / 2, H * .95);
        g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(1, `rgba(255,50,40,${a * 2.2})`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }

    function drawPowers() {
      for (const pw of st.powers) {
        const x = tx(pw.x), y = ty(pw.y), pulse = .5 + .5 * Math.sin(time * 6), blink = pw.life < 3 && Math.sin(time * 24) < 0;
        if (blink) continue;
        const beam = ctx.createLinearGradient(0, y - tp * 14, 0, y);
        beam.addColorStop(0, 'rgba(255,214,60,0)'); beam.addColorStop(1, 'rgba(255,214,60,.7)');
        ctx.fillStyle = beam; ctx.fillRect(x - tp * .8, y - tp * 14, tp * 1.6, tp * 14);
        const g = ctx.createRadialGradient(x, y, tp * .2, x, y, tp * (2.4 + pulse));
        g.addColorStop(0, 'rgba(255,230,120,.95)'); g.addColorStop(1, 'rgba(255,200,40,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, tp * (2.4 + pulse), 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffd21f'; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = 3 * u;
        const s = tp * (.9 + .1 * pulse);
        ctx.beginPath(); ctx.roundRect(x - s, y - s, s * 2, s * 2, s * .35); ctx.fill(); ctx.stroke();
        ctx.font = `900 ${Math.round(tp * 1.5)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#7a4a00'; ctx.fillText('⚡', x, y + tp * .06);
        ctx.strokeStyle = `rgba(255,230,120,${.8 - .8 * ((time * 1.4) % 1)})`; ctx.lineWidth = 3 * u;
        ctx.beginPath(); ctx.arc(x, y, tp * (.8 + 3 * ((time * 1.4) % 1)), 0, TAU); ctx.stroke();
      }
    }

    function drawBombs() {
      const R = st.cfg.bombR * tp;
      for (const p of st.players) {
        if (p.bombFuse <= 0) continue;
        const k = 1 - p.bombFuse / st.cfg.bombFuse, col = st.teams[p.team].color, x = tx(p.bombX), y = ty(p.bombY);
        ctx.globalAlpha = .18 + .22 * Math.abs(Math.sin(k * 14));
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4 * u; ctx.setLineDash([tp * .6, tp * .5]); ctx.lineDashOffset = -time * 60;
        ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        ctx.strokeStyle = col; ctx.lineWidth = 6 * u; ctx.beginPath(); ctx.arc(x, y, R * k, 0, TAU); ctx.stroke();
        ctx.font = `${Math.round(tp * 1.3)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💣', x, y - Math.abs(Math.sin(k * 10)) * tp * .4);
      }
    }

    function drawPlayers() {
      const n = st.players.length, bs = bodies[0].width, tags = n <= 16;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = `800 ${Math.round(13 * u)}px ${FONT}`; ctx.lineJoin = 'round';
      for (const p of st.players) {
        const x = tx(p.x), y = ty(p.y), moving = Math.abs(p.vx) + Math.abs(p.vy) > 1;
        const bob = moving ? Math.abs(Math.sin((p.x + p.y) * 2.4)) * tp * .12 : 0;
        const buffed = st.buff[p.team] > 0;
        if (p.boostT > 0 && !reduced) {
          for (let k = 1; k <= 3; k++) { ctx.globalAlpha = .28 / k; ctx.drawImage(bodies[p.team], x - p.vx * k * .02 * tp - bs / 2, y - p.vy * k * .02 * tp - bs / 2); }
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + tp * .35, tp * .42, tp * .18, 0, 0, TAU); ctx.fill();
        if (buffed) { ctx.strokeStyle = `rgba(255,214,60,${.55 + .35 * Math.sin(time * 14)})`; ctx.lineWidth = 3 * u; ctx.beginPath(); ctx.arc(x, y - bob, tp * .78, 0, TAU); ctx.stroke(); }
        if (p.bumpT > 0) { const w = p.bumpT * 40; ctx.save(); ctx.translate(x + Math.sin(w) * 3 * u, y - bob); ctx.drawImage(bodies[p.team], -bs / 2, -bs / 2); ctx.restore(); }
        else ctx.drawImage(bodies[p.team], x - bs / 2, y - bs / 2 - bob);
        if (!p.buddy) { ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(2.5, tp * .12); ctx.beginPath(); ctx.arc(x, y - bob, bs / 2 - 1, 0, TAU); ctx.stroke(); }
        if (p.bombCd <= 0 && st.phase === 'play' && !p.cpu && !p.auto) { ctx.font = `${Math.round(tp * .55)}px ${FONT}`; ctx.fillText('💥', x + tp * .55, y - tp * .5 - bob); ctx.font = `800 ${Math.round(13 * u)}px ${FONT}`; }
        if (!p.cpu && !p.buddy ? true : tags && !p.buddy) {
          const label = p.name.slice(0, 10);
          ctx.lineWidth = 4 * u; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(label, x, y - tp * .85 - bob);
          ctx.fillStyle = '#fff'; ctx.fillText(label, x, y - tp * .85 - bob);
        }
      }
    }

    function drawParticles(dt) {
      for (let i = 0; i < NP; i++) {
        if (pl[i] <= 0) continue;
        pl[i] -= dt;
        const k = Math.max(0, pl[i] / pm[i]);
        if (pk[i] === 1) { // expanding ring, ps is the final radius
          ctx.globalAlpha = k; ctx.strokeStyle = pc[i]; ctx.lineWidth = 8 * u * k + 2;
          ctx.beginPath(); ctx.arc(px[i], py[i], ps[i] * (1 - k * k), 0, TAU); ctx.stroke();
          continue;
        }
        px[i] += pvx[i] * dt; py[i] += pvy[i] * dt;
        if (pk[i] === 2) pvy[i] += 900 * u * dt; else { pvx[i] *= .94; pvy[i] *= .94; }
        ctx.globalAlpha = Math.min(1, k * 1.6); ctx.fillStyle = pc[i];
        const s = ps[i] * (pk[i] === 0 ? .4 + k * .6 : 1);
        ctx.fillRect(px[i] - s / 2, py[i] - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }

    art.draw = draw;
    art.resize = resize;
    return art;
  };
})();

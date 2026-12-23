'use strict';
// Chain Gang drawing: one 2D canvas, a smooth lead-pack camera, parallax scenery, the course, up to ~48 blobby characters,
// ropes, particles and the bottom progress rail. Reads the sim state directly so the hot path allocates nothing.
(() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const FONT = 'ui-rounded, system-ui, sans-serif';
  const THEMES = [
    {sky: ['#5cc8ff', '#d6f3ff'], far: '#8fb7e0', mid: '#6cc07a', near: '#3f9f55', grass: '#5ed062', grassDk: '#349a45', dirt: '#8d5b3a', dirtDk: '#6f4529', sun: '#fff3b0'},
    {sky: ['#ff8f6b', '#ffd9a1'], far: '#c47a9a', mid: '#a86a7f', near: '#7e4f6b', grass: '#b6d35a', grassDk: '#86a63c', dirt: '#8a5340', dirtDk: '#6a3d30', sun: '#fff0c0'},
    {sky: ['#4b3f9e', '#e58fb4'], far: '#6c5aa8', mid: '#4f4486', near: '#3a3270', grass: '#7bd0a0', grassDk: '#4aa078', dirt: '#5d4466', dirtDk: '#45324e', sun: '#ffe0f0'},
    {sky: ['#080c2e', '#2e3a82'], far: '#25306e', mid: '#1c2658', near: '#141c44', grass: '#4cc2a0', grassDk: '#2c8f78', dirt: '#3c4468', dirtDk: '#2b3250', sun: '#e8efff', stars: true},
    {sky: ['#3a0b0b', '#b83a14'], far: '#6d1d12', mid: '#521510', near: '#3b0e0b', grass: '#ffb347', grassDk: '#d9742a', dirt: '#5a2a22', dirtDk: '#401a15', sun: '#ffd27a'},
  ];
  const CONFETTI = ['#ff5fa2', '#ffd166', '#4de8ff', '#7dffb0', '#b8a2ff', '#ff8a5c'];
  const ROPE = Array.from({length: 9}, (_, i) => { const t = i / 8; return `rgb(${Math.round(214 + 41 * t)},${Math.round(176 - 130 * t)},${Math.round(106 - 60 * t)})`; });
  const pairColors = [];
  function pairColor(id) {
    return pairColors[id] ??= `hsl(${Math.round((id * 137.508 + 12) % 360)} ${id % 2 ? 88 : 78}% ${id % 3 === 0 ? 58 : id % 3 === 1 ? 66 : 52}%)`;
  }

  window.chainArt = (canvas, sim) => {
    const ctx = canvas.getContext('2d', {alpha: false});
    const reduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let W = 1920, H = 1080, u = 1, st = null, theme = THEMES[0], skyGrad = null, skyTheme = -1;
    const cam = {x: 0, y: 0, k: 40};
    const art = {pairColor, rankOf: [], order: [], orderN: 0, focus: 0, shake: 0, onLand: null, tilt: 0};

    function resize() {
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(320, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(180, Math.round(canvas.clientHeight * dpr));
      W = canvas.width; H = canvas.height; u = H / 1080; skyTheme = -1;
    }
    addEventListener('resize', resize);
    resize();

    // ---------- particles (a fixed pool, nothing is allocated while playing) ----------
    const NP = 700, px = new Float32Array(NP), py = new Float32Array(NP), pvx = new Float32Array(NP), pvy = new Float32Array(NP);
    const pl = new Float32Array(NP), pm = new Float32Array(NP), ps = new Float32Array(NP), pk = new Uint8Array(NP), pr = new Float32Array(NP), pc = new Array(NP).fill('#fff');
    let pcur = 0;
    function spawn(kind, x, y, vx, vy, life, size, color) {
      for (let n = 0; n < NP; n++) {
        const i = (pcur + n) % NP;
        if (pl[i] <= 0) { pcur = i + 1; px[i] = x; py[i] = y; pvx[i] = vx; pvy[i] = vy; pl[i] = pm[i] = life; ps[i] = size; pk[i] = kind; pc[i] = color; pr[i] = Math.random() * TAU; return; }
      }
    }
    const dust = (x, y, n, color = '#f4e6c8') => { if (reduced) return; for (let i = 0; i < n; i++) spawn(0, x + (Math.random() - .5) * .6, y + .05, (Math.random() - .5) * 3, 1 + Math.random() * 1.5, .45 + Math.random() * .3, .12 + Math.random() * .12, color); };
    const ring = (x, y, color, size = 1.4) => spawn(1, x, y, 0, 0, .45, size, color);
    function confetti(x, y, n) { const m = reduced ? Math.ceil(n / 5) : n; for (let i = 0; i < m; i++) spawn(2, x, y, (Math.random() - .5) * 14, 6 + Math.random() * 9, 1.6 + Math.random() * 1.2, .16 + Math.random() * .1, CONFETTI[i % 6]); }
    const puff = (x, y, color) => { for (let i = 0; i < (reduced ? 3 : 10); i++) spawn(3, x, y, (Math.random() - .5) * 8, Math.random() * 7, .5 + Math.random() * .3, .14 + Math.random() * .12, color); };

    // ---------- per-run state ----------
    let anim = null, gateAnim = [], padBoing = [], anvils = [], popups = [], N = 0, groundFinish = 0;
    const pops = Array.from({length: 10}, () => ({life: 0, x: 0, y: 0, text: '', color: '#fff'}));
    const idxOf = new Map();
    function reset(state, snap = true) {
      st = state; N = st.players.length;
      if (!anim || anim.imp.length !== N) anim = {imp: new Float32Array(N), wasG: new Uint8Array(N), lastVy: new Float32Array(N), flash: new Float32Array(N), dustT: new Float32Array(N)};
      idxOf.clear(); st.players.forEach((p, i) => idxOf.set(p.id, i));
      theme = THEMES[(st.stageIndex) % THEMES.length];
      gateAnim = st.course.gates.map(() => 0); padBoing = st.course.pads.map(() => 0);
      anvils.length = 0; for (const p of pops) p.life = 0; pl.fill(0);
      const c = st.course; let g = 0; for (const b of c.solids) if (c.finishX >= b.x && c.finishX <= b.x + b.w) g = b.y + b.h;
      groundFinish = g;
      rank();
      if (snap) { aim(1); cam.x = tx; cam.y = ty; cam.k = tk; }
    }

    // ---------- ranking (called a few times a second) ----------
    function rank() {
      let n = 0;
      for (const pc of st.pairs) { art.rankOf[pc.id] = 99; if (!pc.out) art.order[n++] = pc.id; }
      const key = id => { const pc = st.pairs[id]; return pc.finished ? 1e6 - pc.rank : pc.progress; };
      for (let i = 1; i < n; i++) { const v = art.order[i], kv = key(v); let j = i - 1; while (j >= 0 && key(art.order[j]) < kv) { art.order[j + 1] = art.order[j]; j--; } art.order[j + 1] = v; }
      art.orderN = n;
      for (let i = 0; i < n; i++) art.rankOf[art.order[i]] = i + 1;
      art.focus = n ? art.order[0] : 0;
      for (let i = 0; i < n; i++) if (!st.pairs[art.order[i]].finished) { art.focus = art.order[i]; break; }
    }
    art.rank = () => { if (st) rank(); };

    // ---------- camera ----------
    let tx = 0, ty = 0, tk = 40;
    function aim() {
      let lead = -1, best = -1e9;
      for (const pc of st.pairs) if (!pc.out && !pc.finished && pc.progress > best) { best = pc.progress; lead = pc.id; }
      const minK = 40 * u, maxK = 70 * u;
      if (lead < 0) { tx = st.course.finishX - 2; ty = groundFinish + 3; tk = 55 * u; return; }
      const L = st.pairs[lead], a = L.players[0], b = L.players[1];
      let hi = Math.max(a.x, b.x), lo = Math.min(a.x, b.x);
      for (const pc of st.pairs) if (!pc.out && !pc.finished && pc.progress > best - 25) { const p0 = pc.players[0], p1 = pc.players[1]; if (p0.x < lo) lo = p0.x; if (p1.x < lo) lo = p1.x; }
      tk = clamp((.62 * W - 140 * u) / (hi - lo + 3), minK, maxK);
      tx = hi - .13 * W / tk;
      ty = (a.y + b.y) / 2 + 2.2;
    }
    const w2x = x => (x - cam.x) * cam.k + W / 2;
    let gy = 0;
    const w2y = y => gy - (y - cam.y) * cam.k;

    // ---------- little shapes ----------
    function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
    function text(t, x, y, size, color, align = 'center', stroke = '#000') {
      ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
      if (stroke) { ctx.lineWidth = size * .22; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(t, x, y); }
      ctx.fillStyle = color; ctx.fillText(t, x, y);
    }

    // A blobby capsule: x,y is the feet in pixels, k pixels per metre, q squash (+) or stretch (-).
    function drawChar(x, y, k, color, band, face, q, alpha, t, i, stunned, flash) {
      const bw = .92 * k * (1 + q), bh = 1.5 * k * (1 - q), ink = '#17122e';
      ctx.globalAlpha = alpha;
      rr(x - bw / 2, y - bh - .1 * k, bw, bh, bw * .46);
      ctx.fillStyle = color; ctx.fill();
      ctx.lineWidth = Math.max(1.5, .07 * k); ctx.strokeStyle = ink; ctx.stroke();
      ctx.fillStyle = band; rr(x - bw * .4, y - .1 * k - bh * .3, bw * .8, bh * .13, bh * .06); ctx.fill();
      ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.ellipse(x - bw * .18, y - bh * .78 - .1 * k, bw * .13, bh * .09, -.5, 0, TAU); ctx.fill();
      // eyes
      const ey = y - .1 * k - bh * .62, blink = Math.sin(t * .9 + i * 2.3) > .985;
      if (stunned) {
        ctx.strokeStyle = ink; ctx.lineWidth = .06 * k; ctx.beginPath();
        for (const dx of [-.2, .2]) { const ex = x + dx * k; ctx.moveTo(ex - .07 * k, ey - .07 * k); ctx.lineTo(ex + .07 * k, ey + .07 * k); ctx.moveTo(ex + .07 * k, ey - .07 * k); ctx.lineTo(ex - .07 * k, ey + .07 * k); }
        ctx.stroke();
      } else {
        const sh = face * .07 * k;
        for (const dx of [-.19, .19]) {
          const ex = x + dx * k + sh;
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ex, ey, .15 * k, blink ? .02 * k : .17 * k, 0, 0, TAU); ctx.fill();
          if (!blink) { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(ex + face * .06 * k, ey + .02 * k, .075 * k, 0, TAU); ctx.fill(); }
        }
      }
      if (flash > 0) { ctx.globalAlpha = alpha * clamp(flash * 2.2, 0, 1); ctx.fillStyle = '#fff'; rr(x - bw / 2, y - bh - .1 * k, bw, bh, bw * .46); ctx.fill(); }
      ctx.globalAlpha = alpha;
    }
    function drawFeet(x, y, k, face, moving, air, t, i) {
      const s = moving ? Math.sin(t * 16 + i) * .17 * k : 0, lift = air ? .12 * k : 0;
      ctx.fillStyle = '#17122e';
      ctx.beginPath(); ctx.ellipse(x - .2 * k + s, y - .06 * k - lift, .17 * k, .1 * k, 0, 0, TAU); ctx.ellipse(x + .2 * k - s, y - .06 * k - lift, .17 * k, .1 * k, 0, 0, TAU); ctx.fill();
    }
    function drawAnvil(x, y, k, alpha) {
      ctx.globalAlpha = alpha;
      const pts = [[-.45, 0], [.45, 0], [.36, .26], [.2, .4], [.72, .46], [.78, .86], [-.7, .86], [-1.1, .72], [-.72, .58], [-.2, .5], [-.3, .26]];
      ctx.beginPath(); pts.forEach(([a, b], n) => n ? ctx.lineTo(x + a * k, y - b * k) : ctx.moveTo(x + a * k, y - b * k)); ctx.closePath();
      ctx.fillStyle = '#343946'; ctx.fill(); ctx.lineWidth = .06 * k; ctx.strokeStyle = '#0c0a18'; ctx.stroke();
      ctx.fillStyle = '#7d8598'; ctx.fillRect(x - .7 * k, y - .86 * k, 1.45 * k, .1 * k);
      ctx.globalAlpha = 1;
    }
    function drawCrown(x, y, k) {
      ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = .04 * k; ctx.beginPath();
      ctx.moveTo(x - .3 * k, y); ctx.lineTo(x - .34 * k, y - .3 * k); ctx.lineTo(x - .15 * k, y - .15 * k); ctx.lineTo(x, y - .38 * k); ctx.lineTo(x + .15 * k, y - .15 * k); ctx.lineTo(x + .34 * k, y - .3 * k); ctx.lineTo(x + .3 * k, y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    function rope(ax, ay, bx, by, tension, slackM, k, alpha, thick) {
      const t8 = Math.round(clamp(tension, 0, 1) * 8), mx = (ax + bx) / 2, my = (ay + by) / 2;
      const sag = tension > .02 ? 0 : slackM * k;
      ctx.globalAlpha = alpha; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my + sag, bx, by);
      if (thick) { ctx.lineWidth = .2 * k; ctx.strokeStyle = '#17122e'; ctx.stroke(); }
      ctx.lineWidth = (thick ? .11 : .09) * k; ctx.strokeStyle = ROPE[t8]; ctx.stroke();
    }

    // ---------- scenery ----------
    function sky() {
      if (skyTheme !== st.stageIndex % THEMES.length || !skyGrad) {
        skyTheme = st.stageIndex % THEMES.length; skyGrad = ctx.createLinearGradient(0, 0, 0, H);
        skyGrad.addColorStop(0, theme.sky[0]); skyGrad.addColorStop(.75, theme.sky[1]); skyGrad.addColorStop(1, theme.sky[1]);
      }
      ctx.fillStyle = skyGrad; ctx.fillRect(0, 0, W, H);
      if (theme.stars) { ctx.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { ctx.globalAlpha = .4 + (i % 4) * .15; ctx.fillRect((i * 461) % W, (i * 137) % (H * .5), 2 * u + (i % 3), 2 * u + (i % 3)); } ctx.globalAlpha = 1; }
      ctx.fillStyle = theme.sun; ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(W * .8 - cam.x * .3 % 40, H * .2, 70 * u, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
    function ridge(par, base, amp, color, wave, snap) {
      const off = cam.x * cam.k * par; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
      const step = 36;
      for (let x = 0; x <= W + step; x += step) { const wx = (x + off) / u * .01; ctx.lineTo(x, base - amp * (Math.sin(wx * wave) * .5 + Math.sin(wx * wave * 2.3 + 1.7) * .3 + .6)); }
      ctx.lineTo(W + step, H); ctx.closePath(); ctx.fill(); void snap;
    }
    function clouds() {
      ctx.fillStyle = '#ffffff'; ctx.globalAlpha = theme.stars ? .08 : .55;
      const span = 2400 * u, off = cam.x * cam.k * .12;
      for (let i = 0; i < 7; i++) {
        let cx = ((i * 431 * u - off) % span + span) % span - 200 * u; const cy = (120 + (i * 67) % 200) * u;
        ctx.beginPath(); ctx.ellipse(cx, cy, 90 * u, 28 * u, 0, 0, TAU); ctx.ellipse(cx + 60 * u, cy - 14 * u, 60 * u, 30 * u, 0, 0, TAU); ctx.ellipse(cx - 55 * u, cy + 4 * u, 50 * u, 22 * u, 0, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ---------- the course ----------
    const vis = (x0, x1) => x1 >= -80 && x0 <= W + 80;
    function drawSolids(c) {
      const k = cam.k;
      for (const b of c.solids) {
        const x0 = w2x(b.x), x1 = w2x(b.x + b.w);
        if (!vis(x0, x1)) continue;
        const top = w2y(b.y + b.h);
        ctx.fillStyle = theme.dirt; ctx.fillRect(x0, top, x1 - x0, H - top);
        ctx.fillStyle = theme.dirtDk;
        for (let wx = Math.max(b.x, Math.floor((cam.x - W / 2 / k) / 2.5) * 2.5); wx < Math.min(b.x + b.w, cam.x + W / 2 / k + 3); wx += 2.5) {
          const h = (wx * 12.9898 % 1 + 1) % 1, sx = w2x(wx + h * 1.5);
          if (sx > x0 + 4 && sx < x1 - 4) { ctx.beginPath(); ctx.ellipse(sx, top + (1.2 + h * 3.4) * k, .3 * k, .16 * k, 0, 0, TAU); ctx.fill(); }
        }
        ctx.fillStyle = theme.grassDk; ctx.fillRect(x0, top, x1 - x0, .6 * k);
        ctx.fillStyle = theme.grass; ctx.fillRect(x0, top, x1 - x0, .42 * k);
        ctx.fillStyle = '#ffffff30'; ctx.fillRect(x0, top, x1 - x0, .1 * k);
        ctx.fillStyle = '#17122e99'; ctx.fillRect(x0, top + .42 * k, x1 - x0, 2);
      }
    }
    function drawMovers(c, t) {
      const k = cam.k;
      for (const m of c.movers) {
        const x = sim.moverX(m, t), x0 = w2x(m.x0 - m.ax - m.w / 2), x1 = w2x(m.x0 + m.ax + m.w / 2);
        if (!vis(x0, x1)) continue;
        const y = w2y(m.y + m.h) + m.h * k * .5;
        ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 2; ctx.setLineDash(DASH); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.setLineDash(NODASH);
        const bx = w2x(x - m.w / 2), by = w2y(m.y + m.h);
        ctx.fillStyle = '#b5834f'; rr(bx, by, m.w * k, m.h * k + 4, 6); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.stroke();
        ctx.fillStyle = '#5a5f75'; ctx.fillRect(bx + 4, by + 2, 10, m.h * k - 2); ctx.fillRect(bx + m.w * k - 14, by + 2, 10, m.h * k - 2);
        ctx.fillStyle = '#ffffff90'; text('↔', bx + m.w * k / 2, by + m.h * k / 2 + 1, Math.max(12, k * .5), '#fff', 'center', '#17122e66');
      }
    }
    const DASH = [8, 10], NODASH = [];
    function drawCrumbles(c, fp, now) {
      const k = cam.k;
      for (let i = 0; i < c.crumbles.length; i++) {
        const b = c.crumbles[i], cr = fp.crumbles[i], x0 = w2x(b.x);
        if (!vis(x0, x0 + b.w * k)) continue;
        let ox = 0, oy = 0, a = 1;
        if (cr.fell) { const fall = 3 - cr.reset; if (fall > 1) continue; oy = (fall * fall * 14) * k; a = 1 - fall; ox = Math.sin(fall * 30) * .1 * k; }
        else if (cr.stand > 0 && !reduced) { const s = cr.stand / .65; ox = Math.sin(now * 60) * s * .09 * k; oy = Math.cos(now * 47) * s * .04 * k; }
        else if (cr.stand === 0 && cr.reset > -1 && cr.reset > 0) a = 1;
        const bx = x0 + ox, by = w2y(b.y + b.h) + oy;
        ctx.globalAlpha = a; ctx.fillStyle = cr.stand > .3 ? '#c8a98a' : '#b9a58a'; rr(bx, by, b.w * k, b.h * k + 3, 7); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.stroke();
        ctx.strokeStyle = '#17122e88'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx + b.w * k * .3, by); ctx.lineTo(bx + b.w * k * .4, by + b.h * k * .6); ctx.lineTo(bx + b.w * k * .34, by + b.h * k); ctx.moveTo(bx + b.w * k * .7, by + 2); ctx.lineTo(bx + b.w * k * .62, by + b.h * k * .7); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    function drawHazards(c, t) {
      const k = cam.k;
      for (const h of c.hazards) {
        if (h.kind === 'spike') {
          const x0 = w2x(h.x); if (!vis(x0, x0 + h.w * k)) continue;
          const n = Math.max(2, Math.round(h.w / .5)), tw = h.w * k / n, by = w2y(h.y);
          ctx.beginPath(); for (let i = 0; i < n; i++) { ctx.moveTo(x0 + i * tw, by + 2); ctx.lineTo(x0 + (i + .5) * tw, by - h.h * k); ctx.lineTo(x0 + (i + 1) * tw, by + 2); }
          ctx.fillStyle = '#e8edf5'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.lineJoin = 'round'; ctx.stroke();
          ctx.fillStyle = '#e0364a'; for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x0 + (i + .5) * tw, by - h.h * k + 3, 3, 0, TAU); ctx.fill(); }
        } else {
          const b = sim.sawBox(h, t), cx = w2x(b.x + b.w / 2), cy = w2y(b.y + b.h / 2), r = b.w / 2 * k, lx0 = w2x(h.x0 - h.ax), lx1 = w2x(h.x0 + h.ax);
          if (!vis(lx0 - r, lx1 + r)) continue;
          ctx.strokeStyle = '#17122e99'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(lx0, cy); ctx.lineTo(lx1, cy); ctx.stroke();
          if (cx < -r || cx > W + r) continue;
          const spin = t * 9; ctx.beginPath();
          for (let i = 0; i < 16; i++) { const a = spin + i * TAU / 16, rad = i % 2 ? r * .78 : r * 1.12; ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
          ctx.closePath(); ctx.fillStyle = '#cfd6e3'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.stroke();
          ctx.fillStyle = '#e0364a'; ctx.beginPath(); ctx.arc(cx, cy, r * .3, 0, TAU); ctx.fill(); ctx.stroke();
        }
      }
    }
    function drawPads(c, dt) {
      const k = cam.k;
      for (let i = 0; i < c.pads.length; i++) {
        const p = c.pads[i], x0 = w2x(p.x); padBoing[i] = Math.max(0, padBoing[i] - dt * 3);
        if (!vis(x0, x0 + p.w * k)) continue;
        const sq = padBoing[i], h = (.62 - .4 * sq) * k, by = w2y(p.y), cx = x0 + p.w * k / 2;
        ctx.fillStyle = '#17122e'; ctx.fillRect(x0 - 2, by - .12 * k, p.w * k + 4, .14 * k + 2);
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = .1 * k; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(cx - .4 * k, by - .1 * k);
        for (let j = 1; j <= 5; j++) ctx.lineTo(cx + (j % 2 ? .4 : -.4) * k, by - .1 * k - h * j / 6);
        ctx.stroke();
        ctx.fillStyle = '#ff5fa2'; rr(x0 + .05 * k, by - .1 * k - h - .14 * k, p.w * k - .1 * k, .2 * k, 6); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.stroke();
        text('▲', cx, by - .1 * k - h - .04 * k, k * .22, '#fff', 'center', null);
      }
    }
    function drawGates(c, fp, dt) {
      const k = cam.k;
      for (let i = 0; i < c.gates.length; i++) {
        const g = c.gates[i], open = fp.gates[i].open;
        gateAnim[i] += ((open ? 1 : 0) - gateAnim[i]) * (1 - Math.exp(-dt * 5));
        const x0 = w2x(g.plates[0].x - 1), x1 = w2x(g.x + 2);
        if (!vis(x0, x1)) continue;
        const a = gateAnim[i];
        // the wall sinks into the ground behind the terrain
        if (a < .98) {
          const wx = w2x(g.x), wy = w2y(g.y + g.h) + a * g.h * k, wh = g.h * k;
          ctx.fillStyle = '#8a8fa6'; ctx.fillRect(wx, wy, g.w * k, wh); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.strokeRect(wx, wy, g.w * k, wh);
          ctx.fillStyle = '#ffd166'; for (let s = 0; s < 9; s++) ctx.fillRect(wx + 2, wy + s * wh / 9, g.w * k - 4, wh / 18);
          text('🔒', wx + g.w * k / 2, wy + wh * .35, k * .6, '#fff', 'center', null);
        }
        const base = w2y(g.y);
        for (let kk = 0; kk < 2; kk++) {
          const pl = g.plates[kk], on = fp.players.some(p => p.plate === i * 2 + kk), lit = on || open, col = kk ? '#ff5fa2' : '#4de8ff', bx = w2x(pl.x);
          if (on && !open) { const gr = ctx.createLinearGradient(0, base - 3 * k, 0, base); gr.addColorStop(0, '#0000'); gr.addColorStop(1, col + 'aa'); ctx.fillStyle = gr; ctx.fillRect(bx, base - 3 * k, pl.w * k, 3 * k); }
          ctx.fillStyle = lit ? col : '#3a3f5c'; rr(bx, base - .2 * k, pl.w * k, .26 * k, 5); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.stroke();
          if (lit) { ctx.globalAlpha = .35; ctx.fillStyle = col; rr(bx - 4, base - .28 * k, pl.w * k + 8, .36 * k, 8); ctx.fill(); ctx.globalAlpha = 1; }
          text(kk ? '2' : '1', bx + pl.w * k / 2, base - .62 * k, k * .5, lit ? col : '#fff', 'center', '#17122e');
        }
      }
    }
    function drawFlags(c, fp, now) {
      const k = cam.k;
      for (const cp of c.checkpoints) {
        const x = w2x(cp.x); if (!vis(x - 20, x + 80)) continue;
        const got = fp.cp.x >= cp.x, by = w2y(cp.y), top = by - 3 * k;
        ctx.fillStyle = '#17122e'; ctx.fillRect(x - 3, top, 6, 3 * k);
        const fy = got ? top : top + 1.1 * k, wave = got ? Math.sin(now * 6) * .08 * k : 0;
        ctx.fillStyle = got ? '#7dffb0' : '#9aa0b8'; ctx.beginPath(); ctx.moveTo(x + 3, fy); ctx.lineTo(x + 1.5 * k, fy + .4 * k + wave); ctx.lineTo(x + 3, fy + .8 * k); ctx.closePath(); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.stroke();
        text(got ? '✓' : '⚑', x + .7 * k, fy + .4 * k, k * .4, '#17122e', 'center', null);
      }
    }
    function drawFinish(c) {
      const k = cam.k, x0 = w2x(c.finishX), x1 = w2x(c.finishX + 4.5);
      if (!vis(x0 - 40, x1 + 40)) return;
      const by = w2y(groundFinish), ty = by - 6.2 * k;
      ctx.fillStyle = '#17122e'; ctx.fillRect(x0 - 5, ty, 10, by - ty); ctx.fillRect(x1 - 5, ty, 10, by - ty);
      const bh = 1.3 * k, cs = bh / 3;
      for (let r = 0; r < 3; r++) for (let q = 0; q * cs < x1 - x0 + cs; q++) { ctx.fillStyle = (q + r) % 2 ? '#111' : '#fff'; ctx.fillRect(x0 + q * cs, ty + r * cs, Math.min(cs, x1 - x0 - q * cs), cs); }
      text('FINISH', (x0 + x1) / 2, ty + bh / 2, k * .8, '#ffd166', 'center', '#17122e');
      const cs2 = k * .3; for (let q = 0; q < 2; q++) for (let r = 0; r < 6; r++) { ctx.fillStyle = (q + r) % 2 ? '#111' : '#fff'; ctx.fillRect(x0 + q * cs2, by + r * cs2 * .35 - 2, cs2, cs2 * .35); }
    }

    // ---------- characters ----------
    const hash = id => ((id * 2654435761) >>> 0) / 4294967296;
    function drawPair(pc, top, t, dt, now) {
      const k = cam.k, a = pc.players[0], b = pc.players[1], ia = pc.id * 2, ib = ia + 1;
      const rk = art.rankOf[pc.id], ox = top ? 0 : (hash(pc.id) - .5) * .7, alpha = top ? 1 : pc.finished ? .5 : .62;
      const ax = w2x(a.x + ox), bx = w2x(b.x + ox);
      if (Math.max(ax, bx) < -120 || Math.min(ax, bx) > W + 120) return;
      for (let n = 0; n < 2; n++) {
        const p = pc.players[n], i = n ? ib : ia, sx = w2x(p.x + ox), sy = w2y(p.y);
        // land / squash bookkeeping
        const g = p.grounded;
        if (g && !anim.wasG[i] && anim.lastVy[i] < -5) { const s = clamp(-anim.lastVy[i] * .018, .1, .38); anim.imp[i] = s; if (top || rk <= 5) dust(p.x, p.y, top ? 4 : 2); if (art.onLand) art.onLand(i, s, rk); }
        anim.wasG[i] = g ? 1 : 0; anim.lastVy[i] = p.vy;
        anim.imp[i] *= Math.exp(-dt * 11); anim.flash[i] = Math.max(0, anim.flash[i] - dt);
        if (g && Math.abs(p.vx) > 4 && (anim.dustT[i] -= dt) < 0) { anim.dustT[i] = .13; if (top) dust(p.x - p.face * .3, p.y, 1); }
        if (sx < -120 || sx > W + 120) continue;
        if (!p.alive || p.respawn > 0) continue;
      }
      // rope under the bodies
      const rAlive = a.alive && b.alive && a.respawn <= 0 && b.respawn <= 0;
      if (rAlive) {
        const d = Math.hypot(b.x - a.x, b.y - a.y), slack = Math.sqrt(Math.max(0, 4.2 * 4.2 - d * d)) * .42;
        rope(ax, w2y(a.y + .8), bx, w2y(b.y + .8), Math.max(a.tension, b.tension), slack, k, alpha, top);
      }
      for (let n = 0; n < 2; n++) {
        const p = pc.players[n], i = n ? ib : ia;
        if (!p.alive || p.respawn > 0) continue;
        const sx = w2x(p.x + ox), sy = w2y(p.y);
        if (sx < -120 || sx > W + 120) continue;
        const air = !p.grounded, q = anim.imp[i] + (air ? -Math.min(.24, Math.abs(p.vy) * .016) : 0) + (p.stun > 0 ? .18 : 0);
        ctx.globalAlpha = alpha;
        drawFeet(sx, sy, k, p.face, p.grounded && Math.abs(p.vx) > .6, air, t, i);
        drawChar(sx, sy, k, pairColor(pc.id), p.color, p.face, q, alpha, t, i, p.stun > 0, anim.flash[i]);
        if (p.stun > 0) {
          ctx.globalAlpha = 1; ctx.fillStyle = '#ffe66d';
          for (let s = 0; s < 3; s++) { const ang = t * 7 + s * 2.1; ctx.beginPath(); ctx.arc(sx + Math.cos(ang) * .45 * k, sy - 1.62 * k + Math.sin(ang) * .12 * k, .07 * k, 0, TAU); ctx.fill(); }
        }
        if (rk === 1 && pc.finished === false) drawCrown(sx, sy - 1.62 * k, k);
        if (top) {
          const size = Math.max(16, 18 * u + k * .1), ty = sy - 2.3 * k - (rk - 1) * size * 1.4;
          ctx.font = `900 ${size}px ${FONT}`; const tw = ctx.measureText(p.name).width + size * .7;
          ctx.fillStyle = pairColor(pc.id); rr(sx - tw / 2, ty - size * .65, tw, size * 1.3, size * .65); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#17122e'; ctx.stroke();
          text(p.name, sx, ty + 1, size, '#17122e', 'center', null);
        }
      }
      ctx.globalAlpha = 1;
    }

    // ---------- the rail along the bottom ----------
    function drawRail() {
      const c = st.course, L = c.finishX, bx = 64 * u, bw = W - 128 * u, by = H - 56 * u, bh = 16 * u, X = pr => bx + clamp(pr / L, 0, 1) * bw;
      ctx.fillStyle = '#0a0820cc'; rr(bx - 24 * u, by - 124 * u, bw + 48 * u, 176 * u, 18 * u); ctx.fill();
      ctx.fillStyle = '#3b3868'; rr(bx, by - bh / 2, bw, bh, bh / 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; for (const cp of c.checkpoints) ctx.fillRect(X(cp.x) - 2, by - bh, 4, bh * 2);
      for (let q = 0; q < 4; q++) { ctx.fillStyle = q % 2 ? '#111' : '#fff'; ctx.fillRect(bx + bw - 3 * u, by - bh + q * bh / 2, 18 * u, bh / 2); ctx.fillStyle = q % 2 ? '#fff' : '#111'; ctx.fillRect(bx + bw + 15 * u, by - bh + q * bh / 2, 18 * u, bh / 2); }
      ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 2 * u; ctx.strokeRect(X(cam.x - W / 2 / cam.k), by - bh * 1.3, X(cam.x + W / 2 / cam.k) - X(cam.x - W / 2 / cam.k), bh * 2.6);
      for (const pc of st.pairs) if (pc.out) { ctx.fillStyle = '#8c8aa0'; ctx.fillRect(X(pc.progress) - 3 * u, by - 3 * u, 6 * u, 6 * u); }
      for (let i = art.orderN - 1; i >= 0; i--) {
        const pc = st.pairs[art.order[i]], x = X(pc.progress), top = i < 3;
        ctx.fillStyle = pairColor(pc.id); ctx.beginPath(); ctx.arc(x, by, (top ? 11 : 7) * u, 0, TAU); ctx.fill(); ctx.lineWidth = (top ? 3 : 2) * u; ctx.strokeStyle = top ? '#fff' : '#17122e'; ctx.stroke();
      }
      for (let i = Math.min(2, art.orderN - 1); i >= 0; i--) {
        const pc = st.pairs[art.order[i]], x = X(pc.progress), s = 26 * u;
        const label = `${i + 1} ${pc.players[0].name}+${pc.players[1].name}`;
        ctx.font = `900 ${s}px ${FONT}`; const w = ctx.measureText(label).width;
        text(label, clamp(x, bx + w / 2, bx + bw - w / 2), by - (34 + i * 30) * u, s, pairColor(pc.id), 'center', '#17122e');
      }
    }

    // ---------- main race draw ----------
    let drawT = 0;
    art.draw = (state, dt, now) => {
      if (state !== st) reset(state);
      const c = st.course, t = st.t;
      drawT += dt;
      aim();
      const ease = 1 - Math.exp(-dt * 4), easeK = 1 - Math.exp(-dt * 2.2);
      cam.x += (tx - cam.x) * ease; cam.y += (ty - cam.y) * (1 - Math.exp(-dt * 3)); cam.k += (tk - cam.k) * easeK;
      gy = H * .6;
      const fp = st.pairs[art.focus];
      art.shake = Math.max(0, art.shake - dt * 30);
      const shx = reduced ? 0 : (Math.random() - .5) * art.shake * u, shy = reduced ? 0 : (Math.random() - .5) * art.shake * u;
      ctx.setTransform(1, 0, 0, 1, shx, shy);
      sky(); clouds();
      ridge(.12, H * .56, 180 * u, theme.far, 1.1); ridge(.3, H * .66, 120 * u, theme.mid, 1.7); ridge(.55, H * .76, 80 * u, theme.near, 2.6);
      drawGates(c, fp, dt); drawSolids(c); drawFinish(c); drawFlags(c, fp, now); drawCrumbles(c, fp, now); drawMovers(c, t); drawHazards(c, t); drawPads(c, dt);
      for (const pc of st.pairs) if (!pc.out && art.rankOf[pc.id] > 3) drawPair(pc, false, now, dt, now);
      for (let r = 3; r >= 1; r--) { const id = art.order[r - 1]; if (id !== undefined && art.rankOf[id] === r) drawPair(st.pairs[id], true, now, dt, now); }
      drawEffects(dt, now);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawRail();
    };

    function drawEffects(dt, now) {
      const k = cam.k;
      // anvils
      for (let n = anvils.length - 1; n >= 0; n--) {
        const a = anvils[n], p = st.players[a.i]; a.age += dt;
        const fall = Math.min(1, a.age / .32), land = a.age >= .32;
        if (land && !a.hit) { a.hit = true; art.shake = 14; anim.imp[a.i] = .45; dust(p.x, p.y, 10, '#c9c9d6'); ring(p.x, p.y + .1, '#fff', 2); if (art.onAnvil) art.onAnvil(a.i); }
        const ay = p.y + 1.7 + (1 - fall * fall) * 16, alpha = land ? clamp(1 - (a.age - .75) * 3, 0, 1) : 1;
        if (alpha <= 0) { anvils.splice(n, 1); continue; }
        drawAnvil(w2x(p.x), w2y(ay), k * 1.1, alpha);
        if (land) text('BONK!', w2x(p.x), w2y(p.y + 3.2) - (a.age - .32) * 40 * u, Math.max(26, k * .75), '#ffd166', 'center', '#17122e');
      }
      // particles
      for (let i = 0; i < NP; i++) {
        if (pl[i] <= 0) continue;
        pl[i] -= dt; const f = clamp(pl[i] / pm[i], 0, 1), kd = pk[i];
        if (kd !== 1) { pvy[i] -= (kd === 2 ? 14 : 5) * dt; px[i] += pvx[i] * dt; py[i] += pvy[i] * dt; if (kd === 2) pvx[i] *= .99; }
        const sx = w2x(px[i]), sy = w2y(py[i]);
        if (sx < -50 || sx > W + 50) continue;
        ctx.globalAlpha = kd === 1 ? f * .9 : Math.min(1, f * 1.6);
        if (kd === 1) { ctx.strokeStyle = pc[i]; ctx.lineWidth = Math.max(2, .12 * k * f); ctx.beginPath(); ctx.ellipse(sx, sy, ps[i] * k * (1.1 - f), ps[i] * k * (1.1 - f) * .35, 0, 0, TAU); ctx.stroke(); }
        else if (kd === 2) { ctx.fillStyle = pc[i]; ctx.fillRect(sx, sy, ps[i] * k * Math.abs(Math.cos(pr[i] + pl[i] * 9)) + 1, ps[i] * k * 1.4); }
        else { ctx.fillStyle = pc[i]; ctx.beginPath(); ctx.arc(sx, sy, ps[i] * k * (kd === 0 ? 1.6 - f * .8 : 1), 0, TAU); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      for (const p of pops) {
        if (p.life <= 0) continue;
        p.life -= dt; const f = clamp(p.life / 1.4, 0, 1);
        ctx.globalAlpha = Math.min(1, f * 3); text(p.text, w2x(p.x), w2y(p.y + (1 - f) * 3), Math.max(28, k * .9), p.color, 'center', '#17122e');
      }
      ctx.globalAlpha = 1; void now;
    }
    function popup(x, y, textStr, color) { const p = pops.find(q => q.life <= 0) || pops[0]; p.life = 1.4; p.x = x; p.y = y; p.text = textStr; p.color = color; }

    // ---------- events from the sim ----------
    art.event = e => {
      if (!st) return;
      const c = st.course, pl0 = e.id !== undefined ? st.players[idxOf.get(e.id)] : null, i = pl0 ? idxOf.get(e.id) : -1;
      const top = e.pair !== undefined ? art.rankOf[e.pair] <= 3 : false;
      switch (e.t) {
        case 'jump': if (pl0) { anim.imp[i] = -.3; if (top) dust(pl0.x, pl0.y, 3); } break;
        case 'kill': if (pl0) puff(pl0.x, pl0.y + .8, '#ff5a5a'); if (pl0 && top) ring(pl0.x, pl0.y + .8, '#ff5a5a', 2.2); break;
        case 'respawn': if (pl0) { anim.flash[i] = .5; if (top) ring(pl0.x, pl0.y + .8, '#fff', 1.8); } break;
        case 'pad': if (pl0) { let bi = 0, bd = 1e9; c.pads.forEach((p, n) => { const d = Math.abs(p.x + p.w / 2 - pl0.x); if (d < bd) { bd = d; bi = n; } }); padBoing[bi] = 1; ring(pl0.x, pl0.y + .1, '#ffd166', 1.8); } break;
        case 'crumble': if (e.pair === art.focus) { const b = c.crumbles[e.i]; dust(b.x + b.w / 2, b.y + .3, 8, '#c9b79a'); } break;
        case 'gate': if (e.pair === art.focus) { const g = c.gates[e.i]; ring(g.x + .35, g.y + 2, '#7dffb0', 3); confetti(g.x + .35, g.y + 1, 14); } break;
        case 'checkpoint': if (e.pair === art.focus) popup(st.pairs[e.pair].cp.x, st.pairs[e.pair].cp.y + 3.5, '✓ CHECKPOINT', '#7dffb0'); break;
        case 'finish': { const pc = st.pairs[e.pair]; confetti(c.finishX + 1.5, groundFinish + 1.5, e.rank === 1 ? 70 : 28); popup(c.finishX - 1, groundFinish + 4 + (e.rank % 3), '#' + e.rank, pairColor(pc.id)); break; }
        case 'bonk': { const v = idxOf.get(e.id); anvils.push({i: v, age: 0, hit: false}); break; }
        case 'stage': reset(st, true); break;
        case 'over': { const w = st.pairs[e.pair]; confetti(w.players[0].x, w.players[0].y + 2, 60); break; }
      }
    };

    // ---------- winner screen ----------
    // podium: [{pair, name}] winner first. The winning pair stands huge on the middle block.
    art.winner = (pods, now, dt, strip) => {
      const k0 = 135 * u;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const g = ctx.createRadialGradient(W / 2, H * .5, 40, W / 2, H * .55, H); g.addColorStop(0, '#3d2a7a'); g.addColorStop(1, '#0b0a1f'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff10';
      for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(W / 2, -40); ctx.lineTo(W * (i / 6) - W * .1 + Math.sin(now * .5 + i) * 60, H); ctx.lineTo(W * (i / 6) + W * .1 + Math.sin(now * .5 + i) * 60, H); ctx.fill(); }
      const layout = [[0, W / 2, H * .76, 520 * u, 250 * u, k0], [1, W / 2 - 560 * u, H * .76, 400 * u, 170 * u, k0 * .55], [2, W / 2 + 560 * u, H * .76, 400 * u, 110 * u, k0 * .55]];
      for (const [r, cx, floor, bw, bh, k] of layout) {
        const pd = pods[r]; if (!pd) continue;
        const pc = st.pairs[pd.pair], top = floor - bh;
        ctx.fillStyle = r === 0 ? '#ffd166' : r === 1 ? '#c9d2e0' : '#d9955a'; rr(cx - bw / 2, top, bw, bh + 80 * u, 14 * u); ctx.fill(); ctx.lineWidth = 5 * u; ctx.strokeStyle = '#17122e'; ctx.stroke();
        text(String(r + 1), cx, top + bh * .55, bh * .65, '#17122e66', 'center', null);
        const sep = 1.7, hop = r === 0 ? Math.abs(Math.sin(now * 4)) * .5 * k : 0;
        const ax = cx - sep * k / 2, bx2 = cx + sep * k / 2;
        for (let n = 0; n < 2; n++) {
          const p = pc.players[n], x = n ? bx2 : ax, y = top - hop;
          if (n === 0) { rope(ax, y - .8 * k, bx2, y - .8 * k, 0, 1.0, k, 1, true); }
          drawFeet(x, y, k, 0, false, false, now, n);
          drawChar(x, y, k, pairColor(pc.id), p.color, n ? -1 : 1, Math.sin(now * 5 + n) * .06, 1, now, n, false, 0);
          if (r === 0) drawCrown(x, y - 1.62 * k, k);
        }
        text(`${pc.players[0].name} & ${pc.players[1].name}`, cx, top + bh + 36 * u, 40 * u, '#17122e', 'center', null);
      }
      ctx.globalAlpha = 1;
      // keep confetti raining
      if (!reduced && Math.random() < dt * 40) spawn(2, cam.x + (Math.random() - .5) * 40, cam.y + 12, (Math.random() - .5) * 4, 0, 3, .18, CONFETTI[(Math.random() * 6) | 0]);
      const kk = cam.k; cam.k = 40 * u;
      for (let i = 0; i < NP; i++) {
        if (pl[i] <= 0) continue;
        pl[i] -= dt; pvy[i] -= 6 * dt; px[i] += pvx[i] * dt; py[i] += pvy[i] * dt;
        const sx = (px[i] - cam.x) * cam.k + W / 2, sy = H * .5 - (py[i] - cam.y) * cam.k;
        ctx.fillStyle = pc[i]; ctx.fillRect(sx, sy, ps[i] * cam.k * Math.abs(Math.cos(pr[i] + pl[i] * 9)) + 1, ps[i] * cam.k * 1.4);
      }
      cam.k = kk; void strip;
    };
    art.burst = () => { cam.x = 0; cam.y = 0; pl.fill(0); confetti(0, 6, 160); };
    art.reset = reset;
    art.resize = resize;
    art.cam = cam;
    return art;
  };
})();

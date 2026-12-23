'use strict';
// Everything you see: the arena, the four characters (squash and stretch), particles and the camera.
// The sim never knows about drawing; game.js calls art.draw each frame and art.event for sim events.
(() => {
  // 24x24 ability icons, shared by the characters' name tags and the lobby cards.
  const ICONS = {
    coil: 'M6 3l12 3.5L6 10l12 3.5L6 17l12 3.5',
    hammer: 'M4 21l8-9M11 4l9 9-3.5 3.5-9-9z',
    block: 'M5 5h14v14H5zM9 9h6v6H9z',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  };
  const paths = Object.fromEntries(Object.entries(ICONS).map(([k, d]) => [k, new Path2D(d)]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function icon(ctx, kind, x, y, size, color, width = 2.4) {
    ctx.save();
    ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(paths[kind]);
    ctx.restore();
  }

  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

  // Draw one character with its feet at (0, 0), centered on x = 0, already translated and scaled by the caller.
  // look: {sx, sy, face, lookY, state: 'on' | 'dropped' | 'empty', t}
  function body(ctx, def, look) {
    const {w, h} = def, empty = look.state === 'empty';
    const fill = empty ? '#8a8fa8' : def.color, edge = empty ? '#575b73' : def.dark;
    ctx.lineWidth = 4; ctx.strokeStyle = edge; ctx.fillStyle = fill; ctx.lineJoin = 'round';
    let eyeY = -h * .62, eyeGap = w * .22, eyeR = Math.max(5, w * .17);
    if (def.id === 'spring') {
      // coil legs under a tall capsule
      const legH = 15;
      ctx.beginPath(); ctx.moveTo(-w * .3, 0);
      for (let k = 0; k < 5; k++) ctx.lineTo(k % 2 ? -w * .3 : w * .3, -legH * (k + 1) / 5);
      ctx.strokeStyle = edge; ctx.lineWidth = 5; ctx.stroke(); ctx.lineWidth = 4;
      rr(ctx, -w / 2, -h, w, h - legH + 6, w / 2); ctx.fill(); ctx.stroke();
      eyeY = -h * .72;
    } else if (def.id === 'builder') {
      rr(ctx, -w / 2, -h + 6, w, h - 6, 14); ctx.fill(); ctx.stroke();
      // hard hat
      ctx.fillStyle = empty ? '#a9adbf' : '#ffd23f'; ctx.beginPath();
      ctx.arc(0, -h + 12, w * .45, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillRect(-w * .58, -h + 11, w * 1.16, 5); ctx.strokeRect(-w * .58, -h + 11, w * 1.16, 5);
      // little hammer on the shoulder
      ctx.save(); ctx.translate(look.face * w * .5, -h * .4); ctx.rotate(look.face * -.5);
      ctx.fillStyle = '#8a5a3a'; ctx.fillRect(-2.5, -4, 5, 22); ctx.fillStyle = '#9aa0b4'; ctx.fillRect(-9, -10, 18, 9); ctx.strokeRect(-9, -10, 18, 9);
      ctx.restore();
      eyeY = -h * .5;
    } else if (def.id === 'heavy') {
      rr(ctx, -w / 2, -h, w, h, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = empty ? '#6f738c' : def.dark;
      for (const [rx, ry] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(rx * (w / 2 - 9) - 3, -h / 2 + ry * (h / 2 - 9) - 3, 6, 6);
      eyeY = -h * .6; eyeGap = w * .2; eyeR = 7;
    } else {   // scout: one big periscope eye
      rr(ctx, -w / 2, -h, w, h, w / 2.2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = empty ? '#a9adbf' : '#fff'; ctx.beginPath(); ctx.ellipse(0, -h * .58, w * .36, h * .27, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1a2a'; ctx.beginPath();
      ctx.arc(look.face * 4, -h * .58 + clamp(look.lookY, -1, 1) * 4, 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(look.face * 4 + 1, -h * .58 - 5, 3, 3);
      return;
    }
    // two eyes
    for (const side of [-1, 1]) {
      const ex = side * eyeGap + look.face * 2;
      if (empty) { ctx.strokeStyle = '#2b2d3d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex - eyeR * .7, eyeY); ctx.lineTo(ex + eyeR * .7, eyeY); ctx.stroke(); continue; }
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, eyeY, eyeR, 0, 7); ctx.fill();
      ctx.fillStyle = '#1a1a2a'; ctx.beginPath(); ctx.arc(ex + look.face * eyeR * .35, eyeY + clamp(look.lookY, -1, 1) * eyeR * .3, eyeR * .5, 0, 7); ctx.fill();
    }
    if (def.id === 'heavy' && !empty) {   // heavy brows
      ctx.strokeStyle = '#13294d'; ctx.lineWidth = 4; ctx.beginPath();
      ctx.moveTo(-eyeGap - 9, eyeY - 12); ctx.lineTo(-eyeGap + 8, eyeY - 7); ctx.moveTo(eyeGap + 9, eyeY - 12); ctx.lineTo(eyeGap - 8, eyeY - 7); ctx.stroke();
    }
  }

  function drawChar(ctx, def, x, y, look, scale = 1) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(scale * look.sx, scale * look.sy);
    if (look.state === 'dropped') ctx.globalAlpha = .55;
    body(ctx, def, look);
    ctx.restore();
  }

  window.synergizeArt = (canvas, sim) => {
    const ctx = canvas.getContext('2d');
    const looks = sim.CHARS.map(() => ({sq: 0, sv: 0, sx: 1, sy: 1}));
    const fx = [];
    let camX = 0, camSet = false, selected = -1;
    const view = {scale: 1, w: 1280};

    function size() {
      const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }
    const burst = (x, y, color, n, speed = 260) => {
      for (let k = 0; k < n; k++) {
        const a = k / n * 6.283 + k * .7;
        fx.push({x, y, vx: Math.cos(a) * speed * (.4 + (k % 3) * .3), vy: Math.sin(a) * speed * (.4 + (k % 2) * .5) - 80, life: .55, max: .55, color, r: 4 + k % 3});
      }
    };
    function event(s, e) {
      const c = s.chars[e.i], d = sim.CHARS[e.i], L = looks[e.i];
      switch (e.t) {
        case 'jump': L.sq = -.7; break;
        case 'land': L.sq = Math.min(1, e.v / 900); burst(c.x + c.w / 2, c.y + c.h, '#fff', 4, 120); break;
        case 'stomp': L.sq = .9; { const o = s.chars[e.on]; burst(o.x + o.w / 2, o.y, '#ffe27a', 7, 220); looks[e.on].sq = .7; } break;
        case 'respawn': burst(c.x + c.w / 2, c.y + c.h / 2, d.color, 12, 300); L.sq = -.8; break;
        case 'ability': fx.push({ring: true, x: e.x, y: e.y, life: .45, max: .45, color: d.color}); burst(e.x, e.y, d.color, 6, 180); break;
        case 'checkpoint': burst(s.cp.x, s.cp.y - 100, '#ffd166', 16, 320); break;
      }
    }

    function drawWorld(s, t) {
      const w = s.world, S = view.scale, H = ctx.canvas.height;
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#68c8f6'); sky.addColorStop(1, '#fdeeb4');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, ctx.canvas.width, H);
      ctx.save(); ctx.scale(S, S);
      // parallax hills and clouds
      ctx.fillStyle = '#7fd69a';
      for (let k = -1; k < 8; k++) { const x = k * 420 - camX * .35 % 420; ctx.beginPath(); ctx.ellipse(x + 210, 640, 300, 190, 0, Math.PI, 0); ctx.fill(); }
      ctx.fillStyle = '#ffffffd9';
      for (let k = 0; k < 6; k++) { const x = ((k * 560 - camX * .15 - t * 6) % 3400 + 3400) % 3400 - 300; ctx.beginPath(); ctx.ellipse(x, 90 + k * 37 % 120, 90, 28, 0, 0, 7); ctx.ellipse(x + 55, 80 + k * 37 % 120, 60, 24, 0, 0, 7); ctx.fill(); }
      ctx.translate(-camX, 0);
      ctx.fillStyle = '#3a2a55'; ctx.fillRect(0, 620, w.w, 100);   // whatever shows between the ground pieces is a pit
      for (const o of w.solids) {
        const ground = o.h > 60, wall = o.w < 60;
        ctx.fillStyle = wall ? '#9a93a8' : '#8a5a3a'; rr(ctx, o.x, o.y, o.w, o.h, wall ? 8 : 6); ctx.fill();
        if (wall) { ctx.strokeStyle = '#6c6580'; ctx.lineWidth = 3; ctx.beginPath(); for (let y = o.y + 28; y < o.y + o.h; y += 28) { ctx.moveTo(o.x, y); ctx.lineTo(o.x + o.w, y); } ctx.stroke(); }
        else { ctx.fillStyle = '#44b862'; rr(ctx, o.x - 2, o.y - 2, o.w + 4, ground ? 20 : 14, 8); ctx.fill(); }
      }
      for (const cp of w.checkpoints) {
        const on = s.cp === cp;
        ctx.fillStyle = '#4a3426'; ctx.fillRect(cp.x - 3, cp.y - 120, 6, 120);
        ctx.fillStyle = on ? '#ffd166' : '#9a93a8'; ctx.beginPath(); ctx.moveTo(cp.x + 3, cp.y - 118); ctx.lineTo(cp.x + 58 + (on ? Math.sin(t * 6) * 4 : 0), cp.y - 98); ctx.lineTo(cp.x + 3, cp.y - 78); ctx.fill();
      }
      ctx.restore();
    }

    // roles: [{state: 'on' | 'dropped' | 'empty', name}] per character, from game.js
    function draw(s, dt, t, roles) {
      size();
      view.scale = ctx.canvas.height / s.world.h;
      view.w = ctx.canvas.width / view.scale;
      const act = s.chars.filter((c, i) => roles[i].state !== 'empty');
      const list = act.length ? act : s.chars;
      const mid = list.reduce((a, c) => a + c.x + c.w / 2, 0) / list.length;
      const want = clamp(mid - view.w / 2, 0, Math.max(0, s.world.w - view.w));
      camX = camSet ? camX + (want - camX) * Math.min(1, dt * 5) : want; camSet = true;
      drawWorld(s, t);
      const S = view.scale;
      ctx.save(); ctx.scale(S, S); ctx.translate(-camX, 0);
      // characters, with a soft damped spring for squash and stretch
      for (const c of s.chars) {
        const L = looks[c.i], def = sim.CHARS[c.i], role = roles[c.i];
        L.sv += (-90 * L.sq - 12 * L.sv) * dt; L.sq += L.sv * dt;   // sq > 0 squashes, < 0 stretches
        const air = c.ground ? 0 : clamp(Math.abs(c.vy) / 1400, 0, .3) * (role.state === 'empty' ? 0 : 1);
        const run = c.ground && Math.abs(c.vx) > 40 ? Math.sin(t * 22) * .05 : 0;
        const sy = clamp(1 - L.sq * .32 + air + run, .55, 1.5);
        L.sx = 1 / sy; L.sy = sy;
        ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.ellipse(c.x + c.w / 2, Math.min(c.y + c.h + 3, s.world.fall), c.w * .5, 5, 0, 0, 7);
        if (c.ground) ctx.fill();
        if (selected === c.i) {
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 30;
          ctx.beginPath(); ctx.ellipse(c.x + c.w / 2, c.y + c.h / 2, c.w * .75 + 8, c.h * .75 + 8, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
        }
        const bob = role.state === 'empty' ? Math.sin(t * 2 + c.i) * .02 : 0;
        drawChar(ctx, def, c.x + c.w / 2, c.y + c.h, {sx: L.sx, sy: L.sy + bob, face: c.face, lookY: clamp(c.vy / 700, -1, 1), state: role.state, t}, 1);
      }
      // name tags last, so a stack of characters never hides them
      for (const c of s.chars) {
        const L = looks[c.i], def = sim.CHARS[c.i], role = roles[c.i];
        // name tag
        const tx = c.x + c.w / 2, ty = c.y - 14 * L.sy - (def.h * (L.sy - 1));
        ctx.font = '800 22px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
        const label = role.state === 'empty' ? 'zZ' : role.name || def.name;
        ctx.globalAlpha = role.state === 'dropped' ? .6 : 1;
        ctx.lineWidth = 6; ctx.strokeStyle = '#10142a'; ctx.strokeText(label, tx + 10, ty - 6);
        ctx.fillStyle = role.state === 'empty' ? '#c8cbe0' : def.color; ctx.fillText(label, tx + 10, ty - 6);
        const half = ctx.measureText(label).width / 2;
        if (role.state !== 'empty') icon(ctx, def.icon, tx + 10 - half - 16, ty - 13, 20, def.color, 2.8);
        ctx.globalAlpha = 1;
        if (role.state === 'dropped') { ctx.fillStyle = '#fff'; ctx.fillText('· · ·', tx, ty - 32 + Math.sin(t * 5) * 3); }
      }
      // effects
      for (let k = fx.length - 1; k >= 0; k--) {
        const p = fx[k]; p.life -= dt;
        if (p.life <= 0) { fx.splice(k, 1); continue; }
        const a = p.life / p.max;
        ctx.globalAlpha = a;
        if (p.ring) { ctx.strokeStyle = p.color; ctx.lineWidth = 8 * a; ctx.beginPath(); ctx.arc(p.x, p.y, 20 + (1 - a) * 70, 0, 7); ctx.stroke(); }
        else { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * a + 1, 0, 7); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // For the lobby cards: a character on its own little canvas.
    function portrait(c2, i, state, t) {
      const x = c2.getContext('2d'), def = sim.CHARS[i], w = c2.width, h = c2.height;
      x.clearRect(0, 0, w, h);
      const hop = state === 'on' ? Math.abs(Math.sin(t * 3 + i)) : 0, sq = state === 'on' && hop < .08 ? 1 + (.08 - hop) * 2 : 1;
      const sc = Math.min(w / (def.w * 2.4), h / (def.h * 1.7));
      x.fillStyle = '#0004'; x.beginPath(); x.ellipse(w / 2, h * .9, def.w * sc * .6, 6, 0, 0, 7); x.fill();
      drawChar(x, def, w / 2, h * .9 - hop * 26 * sc, {sx: 1 / (sq * (1 + hop * .08)), sy: sq * (1 + hop * .08), face: 1, lookY: 0, state, t}, sc);
    }

    return {draw, event, portrait, icon, select(i) { selected = i; }, reset() { camSet = false; fx.length = 0; looks.forEach(l => { l.sq = l.sv = 0; }); }, ICONS};
  };
})();

'use strict';

// Drawing helpers for the stadium, the athletes and their props. Everything is drawn
// in a 1920x1080 space that the game scales to the screen.
const W = 1920;
const H = 1080;
const FONT = '"Barlow Condensed", Impact, sans-serif';
const SKINS = ['#f6c9a4', '#e2a77f', '#c68660', '#9c6443', '#6f442c', '#f1d1b5', '#d79a6c', '#b57751'];

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * (1 + amount))));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

const Art = {
  // Sky, stands and crowd. camPx scrolls the stands with a little parallax.
  stadium(ctx, camPx, t, hype) {
    const sky = ctx.createLinearGradient(0, 0, 0, 380);
    sky.addColorStop(0, '#2a1d4f');
    sky.addColorStop(.55, '#7a3b74');
    sky.addColorStop(1, '#f08a5d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 380);
    // Floodlights.
    for (const lx of [180, 760, 1340, 1880]) {
      const x = ((lx - camPx * .05) % 2100 + 2100) % 2100 - 90;
      ctx.fillStyle = '#1b1530';
      ctx.fillRect(x - 4, 20, 8, 110);
      ctx.fillStyle = '#fff6d8';
      ctx.fillRect(x - 34, 12, 68, 22);
      const glow = ctx.createRadialGradient(x, 22, 4, x, 22, 120);
      glow.addColorStop(0, 'rgba(255,245,200,.55)');
      glow.addColorStop(1, 'rgba(255,245,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 120, -100, 240, 240);
    }
    // Stands: two tiers of crowd heads.
    ctx.fillStyle = '#231a38';
    ctx.fillRect(0, 120, W, 230);
    const scroll = camPx * .35;
    const size = 26;
    for (let row = 0; row < 8; row++) {
      const y = 140 + row * 26;
      const offset = (row % 2) * 13;
      const first = Math.floor((scroll - offset) / size) - 1;
      for (let c = first; c < first + W / size + 3; c++) {
        const h = hash(c * 13 + row * 7);
        if (h < .12) continue;
        const x = c * size + offset - scroll;
        const bounce = Math.max(0, Math.sin(t * (6 + h * 5) + c)) * hype * 9;
        ctx.fillStyle = ['#ff6b5e', '#4fc3ff', '#ffd23f', '#7cf26b', '#c77dff', '#ff8fd1', '#ffffff', '#ff9f43'][Math.floor(h * 8)];
        ctx.fillRect(x - 9, y + 10 - bounce, 18, 16);
        ctx.fillStyle = SKINS[Math.floor(hash(c + row * 3) * 8)];
        ctx.beginPath();
        ctx.arc(x, y + 4 - bounce, 8, 0, Math.PI * 2);
        ctx.fill();
        if (hype > .55 && h > .7) {
          ctx.strokeStyle = SKINS[Math.floor(hash(c + row * 3) * 8)];
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x - 8, y + 12 - bounce);
          ctx.lineTo(x - 13, y - 8 - bounce);
          ctx.moveTo(x + 8, y + 12 - bounce);
          ctx.lineTo(x + 13, y - 8 - bounce);
          ctx.stroke();
        }
      }
    }
    // Advertising boards.
    ctx.fillStyle = '#120d1f';
    ctx.fillRect(0, 344, W, 34);
    ctx.font = `italic 900 26px ${FONT}`;
    ctx.textBaseline = 'middle';
    const boards = ['BLITZ TRACK', 'SNACK BAR →', 'NO RUNNING IN THE STANDS', 'GOOSE-FREE ZONE*', 'HONK IF YOU’RE FAST', '*NOT GUARANTEED'];
    const boardW = 420;
    const startBoard = Math.floor(camPx * .8 / boardW) - 1;
    for (let b = startBoard; b < startBoard + 7; b++) {
      const x = b * boardW - camPx * .8;
      ctx.fillStyle = b % 2 ? '#d4fa87' : '#ff9f43';
      ctx.fillText(boards[((b % boards.length) + boards.length) % boards.length], x + 20, 362);
    }
  },

  // Track lanes. scene gives lane geometry and the metres-to-pixels mapping.
  lanes(ctx, scene, {surface = '#c8553d', markEvery = 10, length = 0} = {}) {
    const {y0, laneH, n} = scene;
    ctx.fillStyle = surface;
    ctx.fillRect(0, y0, W, laneH * n);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.03)';
      ctx.fillRect(0, y0 + i * laneH, W, laneH);
    }
    ctx.strokeStyle = 'rgba(255,255,255,.8)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath();
      ctx.moveTo(0, y0 + i * laneH);
      ctx.lineTo(W, y0 + i * laneH);
      ctx.stroke();
    }
    if (markEvery) {
      ctx.font = `800 22px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      const left = scene.toX(0) < 0 ? Math.floor(scene.worldAt(0) / markEvery) * markEvery : 0;
      for (let m = Math.max(0, left); m <= (length || 400); m += markEvery) {
        const x = scene.toX(m);
        if (x < -40) continue;
        if (x > W + 40) break;
        ctx.fillRect(x - 1, y0, 2, laneH * n);
        ctx.fillText(m + ' m', x, y0 + laneH * n + 18);
      }
      ctx.textAlign = 'left';
    }
    // Infield grass below.
    const grass = ctx.createLinearGradient(0, y0 + laneH * n, 0, H);
    grass.addColorStop(0, '#3f8f4a');
    grass.addColorStop(1, '#2c6b38');
    ctx.fillStyle = grass;
    ctx.fillRect(0, y0 + laneH * n + 30, W, H);
    ctx.fillStyle = '#e9dccb';
    ctx.fillRect(0, y0 + laneH * n, W, 30);
    ctx.fillStyle = 'rgba(255,255,255,.08)';
    for (let x = -((scene.toX(0) % 160) + 160) % 160; x < W; x += 160) ctx.fillRect(x, y0 + laneH * n + 30, 80, H);
  },

  finishLine(ctx, scene, x) {
    const px = scene.toX(x);
    const {y0, laneH, n} = scene;
    for (let row = 0; row < Math.ceil(laneH * n / 12); row++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (row + c) % 2 ? '#111' : '#fff';
        ctx.fillRect(px - 12 + c * 12, y0 + row * 12, 12, 12);
      }
    }
    ctx.fillStyle = '#fff';
    ctx.fillRect(px - 3, y0 - 120, 6, 120);
    ctx.fillStyle = '#ff3b6b';
    ctx.fillRect(px - 60, y0 - 128, 120, 30);
    ctx.font = `italic 900 26px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText('FINISH', px, y0 - 112);
    ctx.textAlign = 'left';
  },

  // An athlete standing at (x, y) = ground point under their feet.
  athlete(ctx, x, y, s, a, pose) {
    const {mode = 'run', cycle = 0, rot = 0, look = 1, face = 'happy', big = 1, legs = 1, lean = 0} = pose;
    const color = a.color;
    const dark = shade(color, -.35);
    const skin = a.skin;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s * look, s);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(0, -(pose.lift || 0));
    if (rot) {
      ctx.translate(0, -60);
      ctx.rotate(rot);
      ctx.translate(0, 60);
    }
    const L = 26 * legs;
    const hipY = -2 * L;
    const limb = (x0, y0, a1, l1, a2, l2, w, c) => {
      const kx = x0 + Math.sin(a1) * l1;
      const ky = y0 + Math.cos(a1) * l1;
      const fx = kx + Math.sin(a2) * l2;
      const fy = ky + Math.cos(a2) * l2;
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(kx, ky);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      return [fx, fy];
    };
    // Leg and arm angles by pose. Angles are measured from straight down, positive = forward.
    let legA, legB, armA, armB;
    const sw = Math.sin(cycle);
    const wiggle = Math.sin(pose.t * 30 || 0);
    switch (mode) {
      case 'idle': {
        const bob = Math.sin(cycle) * .08;
        legA = [.08 + bob, 0]; legB = [-.08 - bob, 0];
        armA = [.25, -.3]; armB = [-.2, -.3];
        break;
      }
      case 'jog': {
        legA = [sw * .45, -Math.max(0, sw) * .9]; legB = [-sw * .45, -Math.max(0, -sw) * .9];
        armA = [-sw * .6, 1.4]; armB = [sw * .6, 1.4];
        break;
      }
      case 'air':
        legA = [1.5, 1.6]; legB = [-.9, -2.2];
        armA = [2.2, 2.4]; armB = [-1.2, -.6];
        break;
      case 'flail':
        legA = [wiggle * 1.2, -1]; legB = [-wiggle * 1.2, -1];
        armA = [2.6 + wiggle, 2]; armB = [-2.4 - wiggle, -2];
        break;
      case 'tumble':
        legA = [wiggle * 1.6, 1]; legB = [-wiggle * 1.4, -1];
        armA = [2.5 - wiggle, 2]; armB = [-2.5 + wiggle, -2];
        break;
      case 'flat':
        legA = [-.1, 0]; legB = [.1, 0];
        armA = [2.9, 2.9]; armB = [2.7, 2.7];
        break;
      case 'dive':
        legA = [-.4, -.3]; legB = [-.7, -.6];
        armA = [2.8, 2.9]; armB = [2.6, 2.7];
        break;
      case 'flex':
        legA = [.3, 0]; legB = [-.3, 0];
        armA = [1.6, 3.2]; armB = [-1.6, -3.2];
        break;
      case 'cheer':
        legA = [.25, 0]; legB = [-.25, 0];
        armA = [2.7 + Math.sin(pose.t * 9) * .2, 2.9]; armB = [-2.7 - Math.sin(pose.t * 9) * .2, -2.9];
        break;
      case 'sad':
        legA = [.05, 0]; legB = [-.05, 0];
        armA = [.1, .1]; armB = [-.05, -.05];
        break;
      case 'spin':
        legA = [.35, 0]; legB = [-.35, 0];
        armA = [1.57, 1.57]; armB = [-1.57, -1.57];
        break;
      case 'throw': {
        const p = pose.progress ?? 0;
        legA = [.5, 0]; legB = [-.5, 0];
        armA = [-1.9 + p * 4.6, -1.9 + p * 4.4]; armB = [.6, 1];
        break;
      }
      case 'hang':
        legA = [.2, .3]; legB = [-.1, .2];
        armA = [3.0, 3.1]; armB = [2.9, 3.1];
        break;
      default: { // run
        const knee = Math.max(0, sw);
        const knee2 = Math.max(0, -sw);
        legA = [sw * .95, sw * .95 - (1 - knee) * 1.6 * (sw < 0 ? 1 : .3)];
        legB = [-sw * .95, -sw * .95 - (1 - knee2) * 1.6 * (sw > 0 ? 1 : .3)];
        armA = [-sw * 1.1, -sw * 1.1 + 1.5]; armB = [sw * 1.1, sw * 1.1 + 1.5];
      }
    }
    ctx.rotate(lean);
    // Back limbs first.
    const shoe = ([fx, fy], c) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(fx + 4, fy, 9, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    shoe(limb(-3, hipY, legB[0], L, legB[1], L, 13, shade(skin, -.12)), shade(a.shoes || '#f4f1ea', -.2));
    const shoulderY = hipY - 38;
    limb(-2, shoulderY + 4, armB[0], 20, armB[1], 19, 10, shade(skin, -.12));
    // Shorts and shoes.
    shoe(limb(3, hipY, legA[0], L, legA[1], L, 14, skin), a.shoes || '#f4f1ea');
    ctx.fillStyle = '#251d33';
    ctx.beginPath();
    ctx.roundRect(-12, hipY - 8, 24, 18, 6);
    ctx.fill();
    // Torso.
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-14, shoulderY - 4, 28, 46, 12);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.fillRect(-9, shoulderY + 12, 18, 15);
    ctx.fillStyle = '#251d33';
    ctx.font = `900 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(a.bib, 0, shoulderY + 20);
    // Front arm.
    const hand = limb(4, shoulderY + 4, armA[0], 20, armA[1], 19, 11, skin);
    pose.hand = hand;
    // Head.
    const hr = 19 * big;
    const hx = 3;
    const hy = shoulderY - 14 - hr * .85;
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.fill();
    // Hair tuft and headband.
    ctx.fillStyle = a.hair;
    ctx.beginPath();
    ctx.arc(hx - 2 * big, hy - hr * .35, hr * .92, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(hx - hr, hy - hr * .55, hr * 2, hr * .32);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(hx - hr + 2, hy - hr * .45);
    ctx.lineTo(hx - hr - 14 * big - Math.sin((pose.t ?? 0) * 18) * 3, hy - hr * .15 + Math.sin((pose.t ?? 0) * 14) * 4);
    ctx.lineTo(hx - hr + 2, hy - hr * .2);
    ctx.fill();
    // Face: two googly eyes and a mouth.
    const ex = hx + hr * .38;
    const ey = hy - hr * .02;
    for (const [dx, r] of [[0, hr * .3], [hr * .42, hr * .26]]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex + dx, ey, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a1424';
      const jitter = face === 'dizzy' ? Math.sin((pose.t ?? 0) * 12 + dx) * r * .4 : 0;
      ctx.beginPath();
      ctx.arc(ex + dx + r * .35 + jitter, ey + (face === 'sad' ? r * .3 : 0) + (face === 'dizzy' ? Math.cos((pose.t ?? 0) * 12 + dx) * r * .4 : 0), r * .5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5a2430';
    ctx.fillStyle = '#5a2430';
    ctx.lineWidth = 3;
    const mx = hx + hr * .55;
    const my = hy + hr * .5;
    ctx.beginPath();
    if (face === 'strain' || face === 'shock') {
      ctx.ellipse(mx, my, hr * .18, hr * (face === 'shock' ? .26 : .16), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (face === 'sad' || face === 'dizzy') {
      ctx.arc(mx, my + hr * .2, hr * .22, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else {
      ctx.arc(mx, my - hr * .12, hr * .26, Math.PI * .15, Math.PI * .85);
      ctx.stroke();
    }
    if (face === 'dizzy') {
      for (let k = 0; k < 3; k++) {
        const ang = (pose.t ?? 0) * 5 + k * 2.1;
        Art.star(ctx, hx + Math.cos(ang) * hr * 1.2, hy - hr * 1.1 + Math.sin(ang) * hr * .35, 7, '#ffd23f');
      }
    }
    ctx.restore();
  },

  star(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 ? r * .45 : r;
      ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
    }
    ctx.fill();
  },

  goose(ctx, x, y, s, t, angry) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 40, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    const step = Math.sin(t * 16);
    ctx.strokeStyle = '#ff9a1f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-6, -36);
    ctx.lineTo(-6 + step * 12, 0);
    ctx.moveTo(6, -36);
    ctx.lineTo(6 - step * 12, 0);
    ctx.stroke();
    ctx.fillStyle = '#f7f4ee';
    ctx.beginPath();
    ctx.ellipse(-4, -54, 44, 26, -.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9d4ca';
    ctx.beginPath();
    ctx.ellipse(-14, -58, 26, 14, -.3, 0, Math.PI * 2);
    ctx.fill();
    // Neck stretches forward when it is about to peck.
    const reach = angry ? 18 + Math.sin(t * 30) * 6 : 0;
    ctx.strokeStyle = '#f7f4ee';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(28, -64);
    ctx.quadraticCurveTo(38 + reach * .5, -100, 44 + reach, -118 + reach * .6);
    ctx.stroke();
    ctx.fillStyle = '#1a1424';
    ctx.beginPath();
    ctx.arc(46 + reach, -122 + reach * .6, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff9a1f';
    ctx.beginPath();
    ctx.moveTo(54 + reach, -126 + reach * .6);
    ctx.lineTo(76 + reach, -118 + reach * .6 + (angry ? Math.sin(t * 40) * 4 : 0));
    ctx.lineTo(54 + reach, -114 + reach * .6);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(49 + reach, -125 + reach * .6, 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (angry) {
      ctx.strokeStyle = '#ff3b3b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(42 + reach, -134 + reach * .6);
      ctx.lineTo(54 + reach, -129 + reach * .6);
      ctx.stroke();
    }
    ctx.restore();
  },

  hurdle(ctx, x, y, s, fallen, color = '#fff') {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (fallen) ctx.rotate(Math.min(1.45, fallen * 7));
    ctx.fillStyle = '#d9d9d9';
    ctx.fillRect(-3, -42, 6, 42);
    ctx.fillRect(-14, -3, 28, 5);
    ctx.fillStyle = color;
    ctx.fillRect(-9, -48, 18, 12);
    ctx.fillStyle = '#1b1530';
    ctx.fillRect(-9, -44, 18, 4);
    ctx.restore();
  },

  banana(ctx, x, y, s, spin = 0) {
    ctx.save();
    ctx.translate(x, y - 6 * s);
    ctx.rotate(spin);
    ctx.scale(s, s);
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -10, 14, Math.PI * .15, Math.PI * .85);
    ctx.stroke();
    ctx.strokeStyle = '#6a4b10';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(12, -2);
    ctx.lineTo(16, 2);
    ctx.stroke();
    ctx.restore();
  },

  label(ctx, x, y, text, color, {size = 22, bg = 'rgba(18,13,31,.82)'} = {}) {
    ctx.font = `800 ${size}px ${FONT}`;
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - size * .7, w, size * 1.35, 7);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.textAlign = 'left';
  },

  shout(ctx, x, y, text, color, size, alpha = 1, rot = 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.font = `italic 900 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = size / 6;
    ctx.strokeStyle = '#120d1f';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  },
};

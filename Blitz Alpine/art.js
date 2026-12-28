'use strict';

// Drawing helpers for the slope, the skiers and everything they hit. Everything is drawn in a
// 1920x1080 space that the game scales to the screen. Loaded after sim.js.
const W = 1920;
const H = 1080;
const FONT = '"Barlow Condensed", Impact, sans-serif';
const INK = '#120d1f';
const COLORS = ['#ff6b5e', '#4fc3ff', '#ffd23f', '#5fd860', '#c77dff', '#ff8fd1', '#ff9f43', '#3fdcc0'];
const SKINS = ['#f6c9a4', '#e2a77f', '#c68660', '#9c6443', '#6f442c', '#f1d1b5', '#d79a6c', '#b57751'];
const PPM = H / Alpine.VIEW;
const SIGNS = ['TREES DO NOT MOVE', 'YETI CROSSING', 'SNACK BAR, UPHILL', 'NO YODELING*', '*PLEASE YODEL', 'SLOW DOWN, OR DON’T', 'SKI SCHOOL DROPOUTS', 'YOU ARE HERE. OUCH'];

function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * (1 + amount))));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

const Art = (() => {
  const sprites = new Map();

  // Trees are drawn once per look and then copied, because a screen holds a lot of them.
  function treeSprite(look) {
    if (sprites.has(look)) return sprites.get(look);
    const c = document.createElement('canvas');
    c.width = 180;
    c.height = 220;
    const g = c.getContext('2d');
    g.translate(90, 200);
    g.fillStyle = '#5b3a2c';
    g.fillRect(-9, -26, 18, 26);
    const green = ['#1f6f5c', '#2a7d5a', '#235f6b', '#2f7a68'][look];
    for (let i = 0; i < 3; i++) {
      const w = 66 - i * 15, y = -20 - i * 46, h = 74;
      g.fillStyle = shade(green, i * .12);
      g.beginPath();
      g.moveTo(-w, y);
      g.quadraticCurveTo(0, y + 16, w, y);
      g.lineTo(0, y - h);
      g.fill();
      g.fillStyle = '#f4f8ff';
      g.beginPath();
      g.moveTo(-w * .5, y - h * .5);
      g.quadraticCurveTo(-w * .2, y - h * .3, 0, y - h * .46);
      g.quadraticCurveTo(w * .25, y - h * .28, w * .5, y - h * .5);
      g.lineTo(0, y - h);
      g.fill();
    }
    sprites.set(look, c);
    return c;
  }

  const art = {
    tree(ctx, x, y, s, look = 0, sway = 0) {
      ctx.fillStyle = 'rgba(40,50,110,.2)';
      ctx.beginPath();
      ctx.ellipse(x + 14 * s, y, 52 * s, 13 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      if (sway) ctx.rotate(Math.sin(sway * 30) * sway * .14);
      ctx.scale(s, s);
      ctx.drawImage(treeSprite(Math.floor(look * 4) % 4), -90, -200);
      ctx.restore();
    },

    // The groomed run, the powder beside it and the forest.
    slope(ctx, cam, off, finish) {
      const X = x => W / 2 + off + x * PPM;
      const Y = y => (y - cam) * PPM;
      ctx.fillStyle = '#b4c3ec';
      ctx.fillRect(-20, -20, W + 40, H + 40);
      const edge = side => {
        for (let y = cam - 2; y <= cam + Alpine.VIEW + 2; y += 1.5) ctx.lineTo(X(Alpine.middle(y) + side * Alpine.HALF), Y(y));
      };
      ctx.fillStyle = '#eef3ff';
      ctx.beginPath();
      edge(-1);
      for (let y = cam + Alpine.VIEW + 2; y >= cam - 2; y -= 1.5) ctx.lineTo(X(Alpine.middle(y) + Alpine.HALF), Y(y));
      ctx.fill();
      // Groomer corduroy, sliding by, is what makes the speed readable.
      ctx.strokeStyle = 'rgba(120,145,215,.2)';
      ctx.lineWidth = 3;
      for (let y = Math.floor(cam / 3) * 3; y < cam + Alpine.VIEW + 2; y += 3) {
        const m = Alpine.middle(y);
        ctx.beginPath();
        ctx.moveTo(X(m - Alpine.HALF + 1), Y(y));
        ctx.quadraticCurveTo(X(m), Y(y + 1.2), X(m + Alpine.HALF - 1), Y(y));
        ctx.stroke();
      }
      // Marker poles with string lights.
      for (let y = Math.floor(cam / 9) * 9; y < cam + Alpine.VIEW + 4; y += 9) for (const side of [-1, 1]) {
        const x = X(Alpine.middle(y) + side * Alpine.HALF), py = Y(y);
        ctx.fillStyle = side < 0 ? '#ff6b5e' : '#3b7bff';
        ctx.fillRect(x - 4, py - 44, 8, 44);
        const nx = X(Alpine.middle(y + 9) + side * Alpine.HALF), ny = Y(y + 9);
        for (let k = 1; k < 5; k++) {
          const t = k / 5;
          ctx.fillStyle = COLORS[(Math.floor(y / 9) * 5 + k + 80) % 8];
          ctx.beginPath();
          ctx.arc(x + (nx - x) * t, py - 42 + (ny - py) * t + Math.sin(t * Math.PI) * 16, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (finish !== undefined) {
        const m = Alpine.middle(finish), y = Y(finish), size = 22;
        if (y > -200 && y < H + 200) {
          for (let x = X(m - Alpine.HALF), i = 0; x < X(m + Alpine.HALF); x += size, i++) for (const row of [0, 1]) {
            ctx.fillStyle = (i + row) % 2 ? INK : '#fff';
            ctx.fillRect(x, y + row * size, size, size);
          }
        }
      }
    },

    // Forest trees and rude signs, sorted with everything else by the caller.
    forest(cam) {
      const list = [];
      for (let y = Math.floor((cam - 1) / 4) * 4; y < cam + Alpine.VIEW + 9; y += 4) for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
        const n = y * 13 + k * 7 + side * 3;
        const x = Alpine.middle(y) + side * (Alpine.WALL + 1 + k * 4.2 + hash(n) * 3);
        if (Math.abs(x) > 44) continue; // Off the side of the screen.
        list.push({kind: 'pine', x, y: y + hash(n + 1) * 3, s: .95 + hash(n + 2) * .5, look: hash(n + 3)});
      }
      for (let y = Math.floor(cam / 34) * 34; y < cam + Alpine.VIEW + 8; y += 34) {
        const i = Math.round(y / 34);
        if (i > 0) list.push({kind: 'sign', x: Alpine.middle(y) + (i % 2 ? -1 : 1) * (Alpine.HALF + 3.2), y, text: SIGNS[i % SIGNS.length]});
      }
      return list;
    },

    sign(ctx, x, y, text) {
      ctx.fillStyle = '#6a4631';
      ctx.fillRect(x - 5, y - 50, 10, 50);
      ctx.font = `italic 900 24px ${FONT}`;
      const w = ctx.measureText(text).width + 26;
      ctx.fillStyle = '#8a5a3c';
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y - 88, w, 42, 6);
      ctx.fill();
      ctx.fillStyle = '#fff1d7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y - 66);
      ctx.textAlign = 'left';
    },

    snowman(ctx, x, y, s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(40,50,110,.2)';
      ctx.beginPath();
      ctx.ellipse(8, 0, 36, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#8fa4dc';
      ctx.fillStyle = '#fff';
      for (const [cy, r] of [[-22, 27], [-62, 20]]) {
        ctx.beginPath();
        ctx.arc(0, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = INK;
      for (const e of [-7, 7]) { ctx.beginPath(); ctx.arc(e, -66, 3.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ff8a2b';
      ctx.beginPath();
      ctx.moveTo(-3, -60); ctx.lineTo(4, -60); ctx.lineTo(2, -46);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.fillRect(-20, -84, 40, 6);
      ctx.fillRect(-13, -106, 26, 24);
      ctx.restore();
    },

    ramp(ctx, x, y, r) {
      ctx.fillStyle = '#8fa8ea';
      ctx.beginPath();
      ctx.moveTo(x - r, y + 26); ctx.lineTo(x + r, y + 26); ctx.lineTo(x + r * .8, y - 34); ctx.lineTo(x - r * .8, y - 34);
      ctx.fill();
      ctx.fillStyle = '#5d78cc';
      ctx.fillRect(x - r, y + 22, r * 2, 14);
      ctx.fillStyle = '#ffd23f';
      for (const dy of [-20, 0]) {
        ctx.beginPath();
        ctx.moveTo(x - 20, y + dy); ctx.lineTo(x, y + dy + 14); ctx.lineTo(x + 20, y + dy); ctx.lineTo(x + 20, y + dy - 9); ctx.lineTo(x, y + dy + 5); ctx.lineTo(x - 20, y + dy - 9);
        ctx.fill();
      }
    },

    ice(ctx, x, y, r) {
      ctx.fillStyle = '#7fdcff';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * .66, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (const [dx, dy, l] of [[-24, -10, 26], [2, 6, 34], [-14, 18, 16]]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx + l, y + dy - 6);
        ctx.stroke();
      }
    },

    // Seen from the front, coming down at you. x, y is the snow between the skis.
    // pose: {angle, tuck, brake, tumble, t, speed, happy}
    skier(ctx, x, y, s, a, pose = {}) {
      const {angle = 0, tuck = false, brake = false, tumble = 0, t = 0, speed = 0, happy = false, skis = true} = pose;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      if (tumble) {
        ctx.translate(0, -26);
        ctx.rotate(t * 13);
        ctx.translate(0, 26);
      } else ctx.rotate(-angle * .3);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (skis) {
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(side * 13, 0);
          ctx.rotate(tumble ? side * .9 + Math.sin(t * 17) * .5 : -angle * .8 + (brake ? side * .55 : 0));
          ctx.strokeStyle = INK;
          ctx.lineWidth = 11;
          ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(0, 34); ctx.stroke();
          ctx.strokeStyle = shade(a.color, .25);
          ctx.lineWidth = 6;
          ctx.stroke();
          ctx.restore();
        }
      }
      const drop = tuck ? 12 : 0;
      const flap = Math.sin(t * 16 + a.lane) * 5;
      // Scarf streams back up the hill.
      ctx.strokeStyle = shade(a.color, -.3);
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(8, -48 + drop);
      ctx.quadraticCurveTo(24 + flap, -62 + drop - speed * .8, 16 - flap, -66 + drop - speed * 1.7);
      ctx.stroke();
      // Legs, body, arms and poles.
      ctx.strokeStyle = '#2b2340';
      ctx.lineWidth = 12;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(side * 7, -20 + drop * .6); ctx.lineTo(side * 11, -4); ctx.stroke();
      }
      ctx.strokeStyle = '#4b4565';
      ctx.lineWidth = 4;
      for (const side of [-1, 1]) {
        const up = happy ? -52 : 0;
        ctx.beginPath();
        if (tuck) { ctx.moveTo(side * 20, -26); ctx.lineTo(side * 26, -50); } else { ctx.moveTo(side * 26, -28 + up); ctx.lineTo(side * 34, -2 + up * 1.4); }
        ctx.stroke();
      }
      ctx.fillStyle = a.color;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-18, -50 + drop, 36, 36 - drop * .4, 13);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = shade(a.color, -.18);
      ctx.lineWidth = 10;
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(side * 17, -42 + drop);
        ctx.lineTo(side * (tuck ? 19 : 27), happy ? -74 : -28 + drop * .4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.font = `900 20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(a.lane + 1), 0, -30 + drop * .7);
      // Head: goggles pushed up, googly eyes, bobble hat.
      const hy = -66 + drop;
      ctx.fillStyle = a.skin;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, hy, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(side * 7.5, hy + 1, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(side * 7.5 + angle * 3, hy + (tumble ? Math.sin(t * 20 + side) * 3 : 3), 3.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (tumble) ctx.arc(0, hy + 13, 4, 0, Math.PI * 2);
      else ctx.arc(0, hy + 7, 6, .3, Math.PI - .3);
      ctx.stroke();
      ctx.fillStyle = shade(a.color, .1);
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, hy - 5, 20, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.roundRect(-22, hy - 10, 44, 9, 4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(flap * .5, hy - 29, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    },

    // The rescue St. Bernard, dragging somebody back into the race.
    dog(ctx, x, y, s, t) {
      const hop = Math.abs(Math.sin(t * 11)) * 8;
      ctx.save();
      ctx.translate(x, y - hop);
      ctx.scale(s, s);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.roundRect(-24, -44, 48, 40, 18); ctx.fill(); ctx.stroke();
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.roundRect(side * 14 - 7, -12, 14, 18, 6); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, -52, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#a9622f';
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * 20, -52, 9, 17, side * .3, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = INK;
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 8, -56, 3.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); ctx.ellipse(0, -46, 6, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff7d8d';
      ctx.beginPath(); ctx.ellipse(4, -36, 5, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9863a';
      ctx.beginPath(); ctx.roundRect(-13, -28, 26, 16, 6); ctx.fill(); ctx.stroke();
      ctx.restore();
    },

    // A wall of rolling snow whose leading edge is at screen y.
    avalanche(ctx, y, t, angry) {
      if (y < -120) return;
      const g = ctx.createLinearGradient(0, y - 420, 0, y);
      g.addColorStop(0, '#8ea3e2');
      g.addColorStop(1, '#ffffff');
      ctx.fillStyle = 'rgba(60,75,150,.25)';
      ctx.fillRect(-20, y, W + 40, 34);
      ctx.fillStyle = g;
      ctx.fillRect(-20, -20, W + 40, y + 10);
      for (let row = 2; row >= 0; row--) for (let i = -1; i < 17; i++) {
        const roll = t * (2.4 + row * .5) + i * 1.7 + row;
        const r = 74 + Math.sin(roll) * 16 + hash(i + row * 31) * 26;
        const cx = i * 124 + row * 50 + Math.sin(roll * .7) * 12, cy = y - row * 74 - 40 + Math.cos(roll) * 14;
        ctx.fillStyle = ['#ffffff', '#dbe5ff', '#bccbf5'][row];
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(105,130,205,.45)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(cx, cy, r * .66, roll % 6.28, roll % 6.28 + 1.9); ctx.stroke();
      }
      // The avalanche has a face, and it is enjoying this.
      ctx.save();
      ctx.translate(W / 2 + Math.sin(t * .9) * 260, y - 118 + Math.sin(t * 5) * 8);
      for (const side of [-1, 1]) {
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.ellipse(side * 62, 0, 24, 32, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(side * 62 + 6, 8, 9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 12;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(side * 96, -52); ctx.lineTo(side * 34, -34); ctx.stroke();
      }
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.ellipse(0, 58, 60 + angry * 20, 22 + angry * 34 + Math.sin(t * 12) * 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },

    snow(ctx, t, wind = 1) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let i = 0; i < 70; i++) {
        const x = (hash(i) * W + t * 60 * (hash(i + 9) - .3) * wind + W * 40) % W;
        const y = H - ((hash(i + 3) * H + t * (90 + hash(i + 5) * 160) * wind) % H);
        const r = 2 + hash(i + 7) * 4;
        ctx.fillRect(x, y, r, r);
      }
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
      ctx.strokeStyle = INK;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = color;
      ctx.fillText(text, 0, 0);
      ctx.restore();
    },
  };
  return art;
})();

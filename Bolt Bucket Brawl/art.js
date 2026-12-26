'use strict';

// Everything painted: the junkyard arena, the parts and the effects. Canvas 2D only, no image files.
window.brawlArt = ctx => {
  const TAU = Math.PI * 2, INK = '#1a1220';
  const TEAMS = [
    {name: 'TEAM MUSTARD', color: '#ffc933', light: '#ffe68a', dark: '#b97a0c'},
    {name: 'TEAM GRAPE', color: '#a874ff', light: '#d5bcff', dark: '#5b31a8'},
  ];
  const NEUTRAL = {color: '#9aa4bd', light: '#dfe4f2', dark: '#565f78'};
  const KINDS = {body: ['#5fb3ff', 'ARMOR'], move: ['#4fe0a0', 'MOVEMENT'], weapon: ['#ff6b6b', 'WEAPON'], junk: ['#ffa63d', 'SABOTAGE']};
  const random = (a, b) => a + Math.random() * (b - a);

  // ---------- shapes ----------
  const circle = (x, y, r, fill, line) => {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.lineWidth = line; ctx.strokeStyle = INK; ctx.stroke(); }
  };
  const box = (x, y, w, h, radius, fill, line) => {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, radius);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.lineWidth = line; ctx.strokeStyle = INK; ctx.stroke(); }
  };
  const polygon = (points, fill, line) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (line) { ctx.lineWidth = line; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.stroke(); }
  };
  const fade = (x0, y0, x1, y1, ...colors) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    return g;
  };
  const glow = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00');
    circle(x, y, r, g);
  };
  function text(value, x, y, size, color = '#fff6e0', align = 'center', tilt = 0) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt);
    ctx.font = `900 ${size}px "Arial Black", system-ui, sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size / 5); ctx.strokeStyle = INK;
    ctx.strokeText(value, 0, size * .06); ctx.strokeText(value, 0, 0);
    ctx.fillStyle = color; ctx.fillText(value, 0, 0);
    ctx.restore();
  }

  // ---------- parts ----------
  const rivets = (h, at = .62) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { circle(a * h * at, b * h * at, h * .09, '#0007'); circle(a * h * at - h * .02, b * h * at - h * .02, h * .045, '#fff9'); } };
  function plate(h, colors) {
    box(-h * .96, -h * .96, h * 1.92, h * 1.92, h * .24, fade(0, -h, 0, h, ...colors), h * .11);
    box(-h * .78, -h * .84, h * 1.56, h * .22, h * .1, '#ffffff38');
    box(-h * .78, h * .64, h * 1.56, h * .2, h * .1, '#00000033');
  }
  function eyes(h, info) {
    const now = performance.now(), blink = (now + h * 991) % 3100 < 110, hurt = info.hurt, dead = info.dead;
    for (const side of [-1, 1]) {
      const ex = side * h * .37, ey = -h * .12;
      circle(ex, ey, h * .34, '#fff', h * .08);
      if (dead) {
        ctx.strokeStyle = INK; ctx.lineWidth = h * .1;
        ctx.beginPath(); ctx.moveTo(ex - h * .16, ey - h * .16); ctx.lineTo(ex + h * .16, ey + h * .16); ctx.moveTo(ex + h * .16, ey - h * .16); ctx.lineTo(ex - h * .16, ey + h * .16); ctx.stroke();
      } else if (blink) box(ex - h * .3, ey - h * .05, h * .6, h * .1, h * .05, INK);
      else {
        const look = info.look ?? 0;
        circle(ex + look * h * .12 + (hurt ? random(-.05, .05) * h : 0), ey + h * .05, h * (hurt ? .09 : .16), INK);
        circle(ex + look * h * .12 + h * .05, ey - h * .02, h * .05, '#fff');
      }
    }
    if (hurt || dead) circle(0, h * .5, h * .18, INK);
    else { ctx.beginPath(); ctx.arc(0, h * .28, h * .36, .25, Math.PI - .25); ctx.lineWidth = h * .11; ctx.strokeStyle = INK; ctx.stroke(); }
  }

  const SHAPES = {
    wheel(h, team, info, r = h) {
      ctx.rotate(info.spin ?? 0);
      for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); box(-r * .13, -r * 1.06, r * .26, r * .24, r * .05, '#231d2b', r * .06); }
      circle(0, 0, r * .94, '#2d2736', r * .1);
      circle(0, 0, r * .66, '#1f1a27');
      circle(0, 0, r * .56, fade(-r, -r, r, r, team.light, team.dark), r * .07);
      for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); circle(0, -r * .33, r * .1, INK); }
      circle(0, 0, r * .17, '#e9edf7', r * .06);
    },
    monster(h, team, info) { SHAPES.wheel(h, team, info, h * 1.44); },
    core(h, team, info) {
      box(-h * .07, -h * 1.45, h * .14, h * .55, h * .05, '#8d93a8', h * .05);
      circle(0, -h * 1.45, h * .16, info.hurt ? '#ff5555' : '#7ef0ff', h * .07);
      plate(h, [team.light, team.color, team.dark]);
      rivets(h, .7);
      eyes(h, info);
    },
    frame(h, team) {
      plate(h, ['#b79474', '#80604c', '#5d4438']);
      ctx.save(); ctx.lineCap = 'round';
      for (const [w, color] of [[h * .36, INK], [h * .22, team.color]]) {
        ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath();
        ctx.moveTo(-h * .55, -h * .55); ctx.lineTo(h * .55, h * .55); ctx.moveTo(h * .55, -h * .55); ctx.lineTo(-h * .55, h * .55); ctx.stroke();
      }
      ctx.restore();
      circle(0, 0, h * .14, '#d8dce8', h * .07);
    },
    armor(h, team) {
      plate(h, ['#ffffff', '#cfdbe6', '#8fa0b4']);
      box(-h * .96, -h * .14, h * 1.92, h * .1, 0, INK);
      box(h * .44, -h * .72, h * .2, h * .44, h * .09, '#778398', h * .07);
      box(h * .44, h * .1, h * .2, h * .52, h * .09, '#778398', h * .07);
      box(-h * .62, -h * .66, h * .48, h * .36, h * .06, team.color, h * .06);
      circle(-h * .46, h * .42, h * .17, '#ff6b81', h * .05);
    },
    spike(h, team) {
      for (const [y, long] of [[-.55, 1.25], [0, 1.65], [.55, 1.25]]) polygon([[h * .5, (y - .28) * h], [h * long, y * h], [h * .5, (y + .28) * h]], fade(0, (y - .3) * h, 0, (y + .3) * h, '#ffffff', '#8d97ab'), h * .09);
      plate(h, [team.color, team.dark]);
      box(h * .42, -h * .9, h * .34, h * 1.8, h * .1, '#677089', h * .09);
      rivets(h, .55);
    },
    saw(h, team) {
      plate(h, [team.color, team.dark]);
      box(-h * .2, -h * .2, h * .9, h * .4, h * .1, '#677089', h * .08);
      ctx.save(); ctx.translate(h * .7, 0); ctx.rotate(performance.now() / 55);
      const points = Array.from({length: 24}, (_, i) => { const r = h * (i % 2 ? .72 : 1.02); return [Math.cos(i * TAU / 24 + (i % 2) * .12) * r, Math.sin(i * TAU / 24 + (i % 2) * .12) * r]; });
      polygon(points, fade(-h, -h, h, h, '#ffffff', '#9aa5bd', '#dfe4f2'), h * .08);
      circle(0, 0, h * .36, '#e8545f', h * .08);
      for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 3); circle(h * .2, 0, h * .06, '#7a1f2c'); }
      ctx.restore();
    },
    glove(h, team, info) {
      plate(h, [team.color, team.dark]);
      const out = h * (.25 + Math.max(0, 1 - (info.since ?? 9) * 4) * 2.8);
      ctx.strokeStyle = '#cfd5e6'; ctx.lineWidth = h * .14; ctx.beginPath(); ctx.moveTo(0, 0);
      for (let i = 1; i <= 7; i++) ctx.lineTo(out * i / 7, i === 7 ? 0 : (i % 2 ? -1 : 1) * h * .28);
      ctx.stroke();
      ctx.translate(out + h * .45, 0);
      circle(0, 0, h * .56, fade(0, -h * .5, 0, h * .5, '#ff7b7b', '#c21f3a'), h * .1);
      circle(-h * .05, -h * .46, h * .24, '#e83c50', h * .08);
      box(-h * .66, -h * .34, h * .3, h * .68, h * .08, '#fff6e0', h * .08);
      circle(h * .2, -h * .18, h * .12, '#ffffff66');
    },
    flipper(h, team, info) {
      plate(h, ['#e8ecf5', '#9aa4bd', '#6c7590']);
      box(-h * .55, -h * .68, h * .26, h * 1.36, h * .09, INK);
      box(-h * .1, -h * .68, h * .26, h * 1.36, h * .09, INK);
      const swing = Math.max(0, 1 - (info.since ?? 9) * 3);
      ctx.translate(h * .75, h * .8); ctx.rotate(-swing * 1.3);
      box(-h * .06, -h * 1.75, h * .42, h * 1.8, h * .12, fade(0, -h, h * .4, 0, team.light, team.dark), h * .1);
      circle(h * .12, 0, h * .18, '#cfd5e6', h * .07);
    },
    hammer(h, team, info) {
      plate(h, [team.color, team.dark]);
      const since = info.since ?? 9, swing = since < .16 ? since / .16 : Math.max(0, 1 - (since - .16) * 1.6);
      ctx.rotate(-Math.PI * .62 + swing * Math.PI * .72);
      box(0, -h * .13, h * 1.7, h * .26, h * .1, '#b07a4a', h * .09);
      box(h * 1.45, -h * .62, h * .72, h * 1.24, h * .14, fade(h * 1.45, 0, h * 2.2, 0, '#c9d1e3', '#5c667f'), h * .1);
      circle(0, 0, h * .22, '#e9edf7', h * .08);
    },
    rocket(h, team, info) {
      if (info.thrust) {
        const long = h * random(1.3, 2.1);
        glow(-h * 1.1, 0, h * 1.3, '#ffb30366');
        polygon([[-h * .7, -h * .36], [-h * .7 - long, 0], [-h * .7, h * .36]], '#ff8c1a');
        polygon([[-h * .7, -h * .2], [-h * .7 - long * .55, 0], [-h * .7, h * .2]], '#fff3a8');
      }
      polygon([[-h * .8, -h * .86], [-h * .15, -h * .4], [-h * .8, -h * .3]], team.color, h * .09);
      polygon([[-h * .8, h * .86], [-h * .15, h * .4], [-h * .8, h * .3]], team.color, h * .09);
      box(-h * .85, -h * .5, h * 1.55, h, h * .2, fade(0, -h * .5, 0, h * .5, '#8ff5e6', '#1f9e95'), h * .1);
      box(-h * .35, -h * .5, h * .55, h, 0, '#ff5d73', h * .07);
      box(h * .7, -h * .22, h * .3, h * .44, h * .08, '#fff6e0', h * .08);
      box(-h * .6, -h * .36, h * 1.1, h * .14, h * .07, '#ffffff66');
    },
    balloon(h, team) {
      ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = h * .07; ctx.beginPath(); ctx.moveTo(0, h * .6); ctx.quadraticCurveTo(h * .25, h * .85, 0, h); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, -h * .3, h * .82, h * 1.02, 0, 0, TAU);
      ctx.fillStyle = fade(-h, -h, h, h * .4, '#ffb3c9', '#ff4f8b', '#c2245f'); ctx.fill(); ctx.lineWidth = h * .1; ctx.strokeStyle = INK; ctx.stroke();
      polygon([[-h * .18, h * .8], [0, h * .62], [h * .18, h * .8]], '#ff4f8b', h * .07);
      ctx.beginPath(); ctx.ellipse(-h * .32, -h * .72, h * .16, h * .3, .6, 0, TAU); ctx.fillStyle = '#ffffff99'; ctx.fill();
      circle(0, -h * .3, h * .2, team.color, h * .07);
    },
    magnet(h, team) {
      plate(h, [team.color, team.dark]);
      ctx.lineCap = 'butt';
      for (const [w, color] of [[h * .66, INK], [h * .48, '#e8384f']]) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, -h * .08, h * .5, 0, Math.PI); ctx.stroke(); }
      for (const side of [-1, 1]) box(side * h * .5 - h * .24, -h * .55, h * .48, h * .48, h * .04, '#e9edf7', h * .08);
      ctx.strokeStyle = '#7ef0ff'; ctx.lineWidth = h * .08;
      const pulse = performance.now() / 300 % 1;
      ctx.globalAlpha *= 1 - pulse; ctx.beginPath(); ctx.arc(0, -h * .4, h * (.6 + pulse), Math.PI * 1.2, Math.PI * 1.8); ctx.stroke();
    },
    bomb(h) {
      circle(0, h * .08, h * .84, fade(-h, -h, h, h, '#5a5a70', '#1b1b26'), h * .1);
      box(-h * .26, -h * 1.02, h * .52, h * .34, h * .07, '#8d93a8', h * .08);
      ctx.strokeStyle = '#d9b37a'; ctx.lineWidth = h * .1; ctx.beginPath(); ctx.moveTo(0, -h); ctx.quadraticCurveTo(h * .15, -h * 1.45, h * .5, -h * 1.3); ctx.stroke();
      glow(h * .5, -h * 1.3, h * random(.35, .6), '#ffd54acc');
      circle(h * .5, -h * 1.3, h * .1, '#fff');
      circle(-h * .3, -h * .28, h * .16, '#ffffff55');
      polygon([[-h * .5, h * .12], [-h * .1, h * .26], [-h * .48, h * .34]], '#ff5d73');
      polygon([[h * .5, h * .12], [h * .1, h * .26], [h * .48, h * .34]], '#ff5d73');
    },
    anvil(h) {
      polygon([[-h * 1.02, -h * .72], [h, -h * .72], [h, -h * .36], [h * .42, -h * .16], [h * .34, h * .36], [h * .82, h * .66], [h * .82, h * .96], [-h * .82, h * .96], [-h * .82, h * .66], [-h * .34, h * .36], [-h * .42, -h * .16]], fade(0, -h, 0, h, '#8a93ad', '#474e66', '#2b3044'), h * .11);
      box(-h * .88, -h * .64, h * 1.7, h * .14, h * .06, '#ffffff55');
      text('16T', 0, h * .08, h * .34, '#cfd5e6');
    },
    chicken(h) {
      const bob = Math.sin(performance.now() / 130) * h * .06;
      for (const x of [-.25, .15]) box(h * x, h * .55, h * .1, h * .42, h * .04, '#ff9f1c');
      circle(-h * .05, h * .14, h * .72, '#fff8ea', h * .09);
      polygon([[-h * .65, -h * .1], [-h * 1.02, -h * .5], [-h * .4, -h * .42]], '#fff8ea', h * .09);
      ctx.translate(0, bob);
      for (const [x, y] of [[.28, -.98], [.48, -1.02], [.66, -.9]]) circle(h * x, h * y, h * .14, '#ef3e52', h * .06);
      circle(h * .44, -h * .55, h * .4, '#fff8ea', h * .09);
      circle(h * .55, -h * .63, h * .09, INK);
      polygon([[h * .8, -h * .6], [h * 1.18, -h * .45], [h * .78, -h * .32]], '#ff9f1c', h * .07);
      ctx.beginPath(); ctx.ellipse(-h * .15, h * .18, h * .38, h * .24, -.3, 0, TAU); ctx.fillStyle = '#e8dcc4'; ctx.fill();
    },
    wrench(h) {
      ctx.rotate(-.75);
      box(-h * .2, -h * .45, h * .4, h * 1.45, h * .16, fade(-h * .2, 0, h * .2, 0, '#ffffff', '#8d97ab'), h * .09);
      polygon([[-h * .5, -h * .95], [-h * .18, -h], [-h * .18, -h * .62], [h * .18, -h * .62], [h * .18, -h], [h * .5, -h * .95], [h * .5, -h * .42], [0, -h * .2], [-h * .5, -h * .42]], '#cfd5e6', h * .09);
      circle(0, h * .76, h * .1, INK);
    },
    flail(h, team) {
      plate(h, [team.color, team.dark]);
      rivets(h, .66);
      box(-h * .13, -h * .9, h * .26, h * .9, h * .08, '#8d93a8', h * .08);
      circle(0, -h * .1, h * .36, '#cfd5e6', h * .1);
      circle(0, -h * .1, h * .15, INK);
    },
    ball(h, team) {
      const r = h * 1.1;
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8; polygon([[Math.cos(a - .22) * r * .9, Math.sin(a - .22) * r * .9], [Math.cos(a) * r * 1.42, Math.sin(a) * r * 1.42], [Math.cos(a + .22) * r * .9, Math.sin(a + .22) * r * .9]], '#cfd5e6', h * .09); }
      circle(0, 0, r, fade(-r, -r, r, r, '#8a93ad', '#2b3044'), h * .11);
      circle(-r * .35, -r * .35, r * .2, '#ffffff66');
      circle(0, 0, r * .3, team.color, h * .08);
    },
  };

  // One part centred at (x, y), s pixels to a cell. angle is the body's tilt; dir the way the part faces.
  function part(type, x, y, s, team, angle = 0, dir = 0, info = {}) {
    const h = s / 2, colors = TEAMS[team] ?? NEUTRAL;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (info.turns) {
      ctx.rotate(dir * Math.PI / 2);
      if (dir === 2) ctx.scale(1, -1);   // keep left-facing parts the right way up
    }
    ctx.lineJoin = 'round';
    SHAPES[type](h, colors, info);
    ctx.restore();
    const wear = info.wear ?? 0;
    if (wear > .3) cracks(x, y, s, angle, wear);
  }
  function cracks(x, y, s, angle, wear) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.strokeStyle = '#1a1220cc'; ctx.lineWidth = s * .045;
    const lines = [[[-.45, -.2], [-.15, -.05], [-.25, .15], [.02, .28]], [[.42, -.4], [.18, -.18], [.3, .02]], [[.4, .38], [.14, .2], [.02, .42]]];
    for (const line of lines.slice(0, wear > .75 ? 3 : wear > .5 ? 2 : 1)) {
      ctx.beginPath(); line.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](a * s, b * s)); ctx.stroke();
    }
    ctx.restore();
  }

  function chain(x0, y0, x1, y1, s) {
    const links = 7, a = Math.atan2(y1 - y0, x1 - x0), sag = Math.max(0, 2.1 * s - Math.hypot(x1 - x0, y1 - y0)) * .4;
    for (let i = 0; i <= links; i++) {
      const t = i / links;
      ctx.save(); ctx.translate(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag); ctx.rotate(a);
      ctx.beginPath(); ctx.ellipse(0, 0, s * .18, s * (i % 2 ? .06 : .12), 0, 0, TAU);
      ctx.lineWidth = s * .1; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = s * .045; ctx.strokeStyle = '#cfd5e6'; ctx.stroke();
      ctx.restore();
    }
  }

  // ---------- the junkyard ----------
  // The still parts of the scenery are painted once onto their own layers.
  function layer(paint) {
    const canvas = document.createElement('canvas');
    canvas.width = 1800; canvas.height = 1000;
    const main = ctx;
    ctx = canvas.getContext('2d');
    ctx.translate(100, 50);
    paint();
    ctx = main;
    return canvas;
  }
  let seed = 7;
  const still = (a, b) => a + (seed = seed * 16807 % 2147483647) / 2147483647 * (b - a);
  const sky = layer(() => {
    ctx.fillStyle = fade(0, 0, 0, 800, '#1d1440', '#56296b', '#c2506a', '#ff9e57'); ctx.fillRect(-100, -50, 1800, 1000);
    for (let i = 0; i < 90; i++) circle(still(-100, 1700), still(-50, 330), still(.6, 2), `rgba(255,246,224,${still(.2, .8).toFixed(2)})`);
    glow(1120, 560, 420, '#ffcf7a66');
    circle(1120, 560, 120, fade(0, 440, 0, 680, '#fff2b0', '#ff8a5c'));
    for (let y = 556; y < 690; y += 26) box(980, y, 280, (y - 540) / 11, 0, '#c2506a55');
  });
  const scrap = layer(() => {
    const heap = (baseY, height, color, step) => {
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-100, 900);
      for (let x = -100; x <= 1700; x += step) ctx.lineTo(x, baseY - still(0, height));
      ctx.lineTo(1700, 900); ctx.fill();
      for (let i = 0; i < 60; i++) {
        const x = still(-60, 1660), y = baseY - still(-20, height * .7), r = still(10, 30);
        if (i % 3) box(x, y, r * 2, r, 4, color); else { circle(x, y, r, color); circle(x, y, r * .4, '#ffffff10'); }
      }
    };
    heap(640, 140, '#6b2f62', 90);
    for (const [x, tall] of [[230, 430], [1420, 370]]) {
      ctx.strokeStyle = '#4a2352'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(x, 640); ctx.lineTo(x, 640 - tall); ctx.lineTo(x + (x < 800 ? 260 : -260), 640 - tall + 20); ctx.stroke();
      ctx.lineWidth = 4;
      for (let y = 640; y > 660 - tall; y -= 50) { ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y - 50); ctx.stroke(); }
      const hook = x + (x < 800 ? 220 : -220);
      ctx.beginPath(); ctx.moveTo(hook, 655 - tall); ctx.lineTo(hook, 760 - tall); ctx.stroke();
      circle(hook, 780 - tall, 30, '#4a2352');
    }
    heap(720, 110, '#3d1d47', 60);
  });
  const stands = layer(() => {
    box(-100, 660, 1800, 260, 0, '#2a1838');
    for (let x = -80; x < 1700; x += 190) box(x, 655, 10, 150, 3, '#150d22');
    box(-100, 772, 1800, 14, 0, '#150d22');
  });

  function background(time, zoom = 1, camX = 800, excitement = 0) {
    const drift = (depth, image) => {
      const k = 1 + (zoom - 1) * depth;
      ctx.drawImage(image, 800 - 900 * k - (camX - 800) * depth, 800 - 850 * k, 1800 * k, 1000 * k);
    };
    drift(.05, sky);
    drift(.12, scrap);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [x, phase] of [[180, 0], [1420, 2.4]]) {
      const lean = Math.sin(time * .7 + phase) * 260;
      polygon([[x, -40], [x + lean - 130, 760], [x + lean + 130, 760]], '#fff2b012');
    }
    ctx.restore();
    drift(.22, stands);
    const k = 1 + (zoom - 1) * .22;
    for (let i = 0; i < 74; i++) {
      const x = 800 + (i * 23.5 - 850 + (i % 3) * 7) * k - (camX - 800) * .22, hop = Math.max(0, Math.sin(time * (5 + i % 4) + i * 1.7)) * (3 + excitement * 18);
      const y = 800 - (58 - (i % 2) * 22) * k - hop, color = ['#ff6b81', '#4fe0a0', '#5fb3ff', '#ffc933', '#a874ff'][i * 7 % 5];
      box(x - 9 * k, y, 18 * k, 34 * k, 8, '#1f1230');
      circle(x, y - 5 * k, 9 * k, '#1f1230');
      if (i % 9 === 0) { box(x, y - 40 * k, 3, 38 * k, 1, '#150d22'); polygon([[x + 3, y - 40 * k], [x + 30 * k, y - 32 * k + Math.sin(time * 6 + i) * 4], [x + 3, y - 24 * k]], color); }
    }
  }

  // The floor and the closing walls, in arena pixels.
  function floor(y, walls, width) {
    box(-200, y, 2000, 300, 0, fade(0, y, 0, y + 110, '#6d6484', '#2a2338'));
    box(-200, y, 2000, 12, 0, '#1a1220');
    for (let x = -200; x < 1800; x += 64) polygon([[x, y + 12], [x + 32, y + 12], [x + 14, y + 30], [x - 18, y + 30]], '#ffc933');
    box(-200, y + 30, 2000, 5, 0, '#1a1220');
    for (let x = -190; x < 1800; x += 100) { circle(x, y + 55, 5, '#1a1220'); box(x + 40, y + 36, 3, 90, 1, '#1a122066'); }
    for (const side of [0, 1]) {
      const inset = side ? width - walls[1] : walls[0];
      const edge = side ? walls[1] : walls[0], out = side ? 1 : -1;
      const deep = Math.max(inset, 0) + 120, left = side ? edge : edge - deep;
      box(left, -100, deep, y + 100, 0, fade(edge, 0, edge + out * 90, 0, '#8d3146', '#2e1526'), 5);
      for (let row = -60; row < y; row += 66) polygon([[edge, row], [edge - out * 30, row + 22], [edge, row + 44]], '#e9edf7', 4);
      for (let row = -20; row < y - 40; row += 120) box(left + 14, row, Math.max(0, deep - 28), 14, 6, '#00000033');
    }
  }

  // ---------- effects ----------
  let bits = [];
  const add = bit => { if (bits.length < 600) bits.push({age: 0, ...bit}); };
  const fx = {
    sparks(x, y, count, color = '#ffe27a') { for (let i = 0; i < count; i++) { const a = random(0, TAU), v = random(150, 750); add({kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 150, life: random(.2, .5), color}); } },
    smoke(x, y, count, size = 14, color = '#d8cfe0') { for (let i = 0; i < count; i++) add({kind: 'smoke', x: x + random(-12, 12), y: y + random(-8, 8), vx: random(-60, 60), vy: random(-90, -10), life: random(.5, 1), size: random(size * .6, size * 1.4), color}); },
    debris(x, y, color, count) { for (let i = 0; i < count; i++) add({kind: 'debris', x, y, vx: random(-420, 420), vy: random(-700, -100), life: random(1, 2), size: random(5, 13), a: random(0, TAU), w: random(-12, 12), color: i % 3 ? color : '#cfd5e6', gear: i % 4 === 0}); },
    ring(x, y, size, color = '#fff6e0') { add({kind: 'ring', x, y, vx: 0, vy: 0, life: .45, size, color}); },
    word(value, x, y, color, size = 46) { add({kind: 'word', x, y, vx: random(-30, 30), vy: -90, life: .9, value, color, size, a: random(-.25, .25)}); },
    feathers(x, y) { for (let i = 0; i < 18; i++) add({kind: 'feather', x, y, vx: random(-260, 260), vy: random(-340, 40), life: random(1, 2.2), a: random(0, TAU)}); },
    confetti(count) { for (let i = 0; i < count; i++) add({kind: 'confetti', x: random(0, 1600), y: random(-500, -20), vx: random(-60, 60), vy: random(120, 260), life: 6, a: random(0, TAU), w: random(-9, 9), color: ['#ff6b81', '#4fe0a0', '#5fb3ff', '#ffc933', '#a874ff'][i % 5]}); },
    clear() { bits = []; },
    update(dt, ground) {
      for (const b of bits) {
        b.age += dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.kind === 'spark' || b.kind === 'debris') b.vy += 1700 * dt;
        if (b.kind === 'feather') { b.vx *= .96; b.vy = b.vy * .95 + 6; b.a += Math.sin(b.age * 8) * .1; }
        if (b.kind === 'debris' || b.kind === 'confetti') b.a += b.w * dt;
        if (b.kind === 'debris' && ground && b.y > ground && b.vy > 0) { b.y = ground; b.vy *= -.45; b.vx *= .7; b.w *= .7; }
      }
      bits = bits.filter(b => b.age < b.life);
    },
    draw() {
      for (const b of bits) {
        const left = 1 - b.age / b.life;
        ctx.save();
        ctx.globalAlpha = Math.min(1, left * 2.5);
        if (b.kind === 'spark') {
          ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = b.color; ctx.lineWidth = 2 + left * 3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * .03, b.y - b.vy * .03); ctx.stroke();
        } else if (b.kind === 'smoke') { ctx.globalAlpha = left * .45; circle(b.x, b.y, b.size * (1.6 - left), b.color); }
        else if (b.kind === 'ring') { ctx.globalAlpha = left; ctx.strokeStyle = b.color; ctx.lineWidth = 3 + left * 16; ctx.beginPath(); ctx.arc(b.x, b.y, b.size * (1 - left * left), 0, TAU); ctx.stroke(); }
        else if (b.kind === 'word') text(b.value, b.x, b.y, b.size * Math.min(1, .4 + b.age * 7), b.color, 'center', b.a);
        else {
          ctx.translate(b.x, b.y); ctx.rotate(b.a);
          if (b.kind === 'feather') { ctx.beginPath(); ctx.ellipse(0, 0, 12, 4, 0, 0, TAU); ctx.fillStyle = '#fff8ea'; ctx.fill(); }
          else if (b.kind === 'confetti') box(-7, -4 * Math.abs(Math.sin(b.age * 7)), 14, 8 * Math.abs(Math.sin(b.age * 7)), 1, b.color);
          else if (b.gear) { for (let i = 0; i < 6; i++) { ctx.rotate(TAU / 6); box(-2.5, -b.size - 3, 5, 6, 1, b.color); } circle(0, 0, b.size, b.color, 2); circle(0, 0, b.size * .35, INK); }
          else polygon([[-b.size, -b.size * .5], [b.size, -b.size * .3], [b.size * .2, b.size * .8]], b.color, 2.5);
        }
        ctx.restore();
      }
    },
  };

  return {TEAMS, KINDS, INK, circle, box, polygon, fade, glow, text, part, chain, background, floor, fx};
};

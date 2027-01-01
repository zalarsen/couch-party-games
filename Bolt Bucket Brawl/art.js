'use strict';

// Everything painted: the junkyard arena, the parts and the effects. Canvas 2D only, no image files.
window.brawlArt = ctx => {
  const TAU = Math.PI * 2, INK = '#1a1220';
  const TEAMS = [
    {name: 'TEAM MUSTARD', color: '#ffc933', light: '#ffe68a', dark: '#b97a0c'},
    {name: 'TEAM GRAPE', color: '#a874ff', light: '#d5bcff', dark: '#5b31a8'},
    {name: 'TEAM MINT', color: '#2fd9b0', light: '#a5f5df', dark: '#0d7a66'},
    {name: 'TEAM SALSA', color: '#ff6a5a', light: '#ffb8ac', dark: '#b02a22'},
  ];
  const NEUTRAL = {color: '#9aa4bd', light: '#dfe4f2', dark: '#565f78'};
  const KINDS = {body: ['#5fb3ff', 'ARMOR'], move: ['#4fe0a0', 'MOVEMENT'], weapon: ['#ff6b6b', 'WEAPON'], junk: ['#ffa63d', 'SABOTAGE']};
  const random = (a, b) => a + Math.random() * (b - a);
  const TIER_COLORS = ['#b9b3cc', '#4fb4ff', '#d273ff', '#ffc933'];
  // Controller buttons 0-3, in the colours and places a gamepad uses.
  const BUTTONS = [['A', '#4fd06a'], ['B', '#ff5d6c'], ['X', '#4f9cff'], ['Y', '#ffc933']];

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
  // Outlined text is slow to draw, so each label is painted once and then stamped.
  const labels = new Map();
  function label(value, size, color, res) {
    const key = `${value}|${size}|${color}|${res}`;
    let made = labels.get(key);
    if (made) return made;
    const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), font = `900 ${size}px "Arial Black", system-ui, sans-serif`;
    pen.font = font;
    const line = Math.max(3, size / 5), w = pen.measureText(value).width + line * 2 + size * .3, h = size * 1.7 + line * 2;
    canvas.width = Math.ceil(w * res); canvas.height = Math.ceil(h * res);
    pen.scale(res, res);
    pen.font = font; pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'round';
    pen.lineWidth = line; pen.strokeStyle = INK;
    pen.strokeText(value, w / 2, h / 2 + size * .06); pen.strokeText(value, w / 2, h / 2);
    pen.fillStyle = color; pen.fillText(value, w / 2, h / 2);
    made = {canvas, w, h, inner: w - line * 2 - size * .3};
    if (labels.size > 300) labels.clear();
    labels.set(key, made);
    return made;
  }
  function text(value, x, y, size, color = '#fff6e0', align = 'center', tilt = 0) {
    const m = ctx.getTransform(), res = Math.ceil(Math.hypot(m.a, m.b) * 4) / 4 || 1;
    const {canvas, w, h, inner} = label(String(value), Math.max(1, Math.round(size)), color, res);
    const shift = align === 'left' ? inner / 2 : align === 'right' ? -inner / 2 : 0;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt);
    ctx.drawImage(canvas, shift - w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // Which button fires a gadget; the ring is the owner's colour.
  function button(key, x, y, r, ring = INK) {
    circle(x, y, r + 2.5, ring);
    circle(x, y, r, BUTTONS[key][1], 2.5);
    text(BUTTONS[key][0], x, y + r * .05, r * 1.25);
  }
  // A rarity gem pinned to the corner of a rare part.
  function gem(x, y, s, tier) {
    const gx = x - s * .34, gy = y - s * .34, r = s * .14;
    polygon([[gx, gy - r], [gx + r, gy], [gx, gy + r], [gx - r, gy]], TIER_COLORS[tier], 2.5);
    circle(gx - r * .2, gy - r * .25, r * .18, '#fff');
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
    slick(h, team, info) {
      SHAPES.wheel(h, team, info, h * .94);
      circle(0, 0, h * .78, null, h * .1);
      ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = h * .12;
      for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(0, 0, h * .74, i * Math.PI, i * Math.PI + 1.3); ctx.stroke(); }
    },
    studded(h, team, info) {
      SHAPES.wheel(h, team, info, h * 1.02);
      for (let i = 0; i < 10; i++) { ctx.rotate(TAU / 10); polygon([[-h * .15, -h * .98], [0, -h * 1.36], [h * .15, -h * .98]], '#e9edf7', h * .07); }
    },
    glasscannon(h, team, info) {
      plate(h, [team.color, team.dark]);
      glow(h * .6, 0, h * ((info.since ?? 9) < .3 ? 1.7 : .8), '#bff4ffaa');
      box(-h * .7, -h * .46, h * 1.9, h * .92, h * .3, '#bff4ff99', h * .09);
      box(-h * .5, -h * .32, h * 1.5, h * .18, h * .09, '#ffffffcc');
      box(h * 1.02, -h * .56, h * .24, h * 1.12, h * .08, '#e8fdff', h * .08);
      for (const x of [-.3, .25]) polygon([[x * h, -h * .1], [x * h + h * .34, 0], [x * h, h * .26]], '#ff5d73', h * .06);
    },
    missile(h) {
      polygon([[-h * .9, -h * .5], [-h * random(2.2, 3.6), 0], [-h * .9, h * .5]], '#ffb303');
      polygon([[-h, -h], [-h * .2, -h * .5], [-h, 0]], '#8d93a8', h * .14);
      polygon([[-h, h], [-h * .2, h * .5], [-h, 0]], '#8d93a8', h * .14);
      box(-h, -h * .55, h * 1.8, h * 1.1, h * .3, '#e9edf7', h * .16);
      polygon([[h * .6, -h * .6], [h * 1.6, 0], [h * .6, h * .6]], '#ff3d5a', h * .16);
    },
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
    cannon(h, team) {
      plate(h, [team.color, team.dark]);
      box(-h * .5, -h * .5, h * 1.95, h, h * .2, fade(0, -h * .5, 0, h * .5, '#aab4cc', '#4b546c'), h * .11);
      box(h * 1.2, -h * .62, h * .38, h * 1.24, h * .1, '#596279', h * .1);
      circle(h * 1.5, 0, h * .24, INK);
      circle(-h * .5, 0, h * .34, '#d9a066', h * .08);
      for (const [x, y] of [[-.6, -.08], [-.42, .12]]) circle(x * h, y * h, h * .05, '#8a5a2b');
    },
    harpoon(h, team, info) {
      plate(h, [team.color, team.dark]);
      box(-h * .35, -h * .3, h * 1.2, h * .6, h * .15, '#677089', h * .09);
      circle(-h * .3, 0, h * .3, '#cfd5e6', h * .09);
      circle(-h * .3, 0, h * .09, INK);
      if ((info.since ?? 9) > 2.2) {
        box(h * .8, -h * .1, h * .6, h * .2, h * .05, '#b07a4a', h * .07);
        polygon([[h * 1.35, -h * .16], [h * 1.75, -h * .55], [h * 1.75, h * .55], [h * 1.35, h * .16]], '#e8384f', h * .09);
      }
    },
    zapper(h, team, info) {
      plate(h, [team.color, team.dark]);
      const hot = (info.since ?? 9) < .25;
      glow(0, 0, h * (hot ? 1.8 : 1), hot ? '#b9f6ffee' : '#7ef0ff66');
      box(-h * .46, -h * .7, h * .92, h * 1.4, h * .3, '#3b2b6b', h * .09);
      ctx.strokeStyle = hot ? '#ffffff' : '#7ef0ff'; ctx.lineWidth = h * .13; ctx.beginPath();
      ctx.moveTo(h * .15, -h * .5); ctx.lineTo(-h * .18, h * .04); ctx.lineTo(h * .12, h * .04); ctx.lineTo(-h * .12, h * .52); ctx.stroke();
    },
    fan(h, team) {
      plate(h, ['#e8ecf5', '#9aa4bd']);
      circle(0, 0, h * .78, '#2d2736', h * .09);
      ctx.save(); ctx.rotate(performance.now() / 45);
      for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.ellipse(h * .34, 0, h * .4, h * .2, .5, 0, TAU); ctx.fillStyle = team.color; ctx.fill(); }
      ctx.restore();
      circle(0, 0, h * .15, '#fff6e0', h * .06);
      ctx.strokeStyle = '#ffffff77'; ctx.lineWidth = h * .07;
      const drift = performance.now() / 260 % 1;
      for (const y of [-.5, 0, .5]) { ctx.beginPath(); ctx.moveTo(h * (1 + drift), y * h); ctx.lineTo(h * (1.5 + drift), y * h); ctx.stroke(); }
    },
    spring(h, team, info) {
      const squash = (info.since ?? 9) < .3 ? 1.5 : 1;
      box(-h * .9, -h * .96, h * 1.8, h * .46, h * .15, fade(0, -h, 0, -h * .5, team.light, team.dark), h * .1);
      ctx.strokeStyle = INK; ctx.lineWidth = h * .3; ctx.lineJoin = 'round';
      const coil = () => { ctx.beginPath(); ctx.moveTo(0, -h * .5); for (let i = 1; i <= 4; i++) ctx.lineTo((i % 2 ? .55 : -.55) * h, -h * .5 + i * h * .31 * squash); ctx.lineTo(0, h * .82 * squash); ctx.stroke(); };
      coil(); ctx.strokeStyle = '#dfe4f2'; ctx.lineWidth = h * .14; coil();
      box(-h * .66, h * .76 * squash, h * 1.32, h * .24, h * .1, '#e8545f', h * .09);
    },
    bumper(h, team, info) {
      glow(0, 0, h * 1.35, '#ff9ff366');
      circle(0, 0, h * .98, fade(-h, -h, h, h, '#ff9ff3', '#b02a8f'), h * .1);
      circle(0, 0, h * .66, '#fff6e0', h * .08);
      circle(0, 0, h * .4, team.color, h * .08);
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8; circle(Math.cos(a) * h * .82, Math.sin(a) * h * .82, h * .08, (performance.now() / 200 | 0) % 2 === i % 2 ? '#ffe066' : '#ffffff'); }
    },
    shield(h, team) {
      plate(h, [team.color, team.dark]);
      circle(0, 0, h * .76, fade(-h, -h, h, h, '#ffffff', '#8d97ab'), h * .1);
      circle(0, 0, h * .5, null, h * .06);
      circle(0, 0, h * .2, '#2d2736', h * .07);
      circle(-h * .3, -h * .32, h * .12, '#ffffffaa');
    },
    toolkit(h, team) {
      box(-h * .42, -h * .95, h * .84, h * .55, h * .2, null, h * .2);
      box(-h * .96, -h * .58, h * 1.92, h * 1.52, h * .18, fade(0, -h * .6, 0, h, '#ff6b6b', '#a8243a'), h * .11);
      box(-h * .96, -h * .12, h * 1.92, h * .12, 0, INK);
      circle(0, h * .36, h * .36, '#fff6e0', h * .08);
      box(-h * .08, h * .14, h * .16, h * .44, 0, team.dark);
      box(-h * .22, h * .28, h * .44, h * .16, 0, team.dark);
    },
    drill(h, team) {
      plate(h, [team.color, team.dark]);
      box(-h * .2, -h * .42, h * .9, h * .84, h * .15, '#ffc933', h * .09);
      const turn = performance.now() / 60 % 1;
      polygon([[h * .68, -h * .52], [h * 1.85, 0], [h * .68, h * .52]], fade(0, -h * .5, 0, h * .5, '#ffffff', '#7d869c'), h * .09);
      ctx.strokeStyle = INK; ctx.lineWidth = h * .08;
      for (let i = 0; i < 3; i++) { const x = h * (.8 + (i + turn) * .3), r = h * .46 * (1 - (x / h - .68) / 1.17); ctx.beginPath(); ctx.moveTo(x, -r); ctx.lineTo(x + h * .14, r); ctx.stroke(); }
    },
    cactus(h, team) {
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12; polygon([[Math.cos(a - .12) * h * .8, Math.sin(a - .12) * h * .8], [Math.cos(a) * h * 1.3, Math.sin(a) * h * 1.3], [Math.cos(a + .12) * h * .8, Math.sin(a + .12) * h * .8]], '#fff6e0', h * .06); }
      circle(0, 0, h * .88, fade(-h, -h, h, h, '#8ee06b', '#2c7a36'), h * .1);
      ctx.strokeStyle = '#1d5a28aa'; ctx.lineWidth = h * .08;
      for (const x of [-.38, 0, .38]) { ctx.beginPath(); ctx.ellipse(0, 0, Math.abs(x) * h + h * .04, h * .8, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2, x < 0 ? Math.PI * 1.5 : Math.PI / 2); ctx.stroke(); }
      circle(h * .3, -h * .62, h * .24, '#ff6fa8', h * .07);
      circle(h * .3, -h * .62, h * .08, team.color);
    },
    flamer(h, team, info) {
      plate(h, [team.color, team.dark]);
      if (info.burn) {
        const long = h * random(4.6, 6);
        ctx.save(); ctx.globalAlpha = .9;
        polygon([[h, -h * .15], [h + long, -h * 1.2], [h + long * 1.12, 0], [h + long, h * 1.2], [h, h * .15]], '#ff6a1a');
        polygon([[h, -h * .1], [h + long * .65, -h * .6], [h + long * .75, 0], [h + long * .65, h * .6], [h, h * .1]], '#ffd23f');
        ctx.restore();
      }
      box(-h * .75, -h * .62, h * .75, h * 1.24, h * .3, '#e8545f', h * .1);
      box(-h * .1, -h * .24, h * 1.05, h * .48, h * .1, '#677089', h * .09);
      box(h * .8, -h * .34, h * .3, h * .68, h * .08, '#cfd5e6', h * .08);
      circle(h * 1.14, -h * .42, h * .1, '#7ef0ff');
    },
    laser(h, team, info) {
      plate(h, ['#3b2b6b', '#1f1540']);
      glow(h * .9, 0, h * ((info.since ?? 9) < .3 ? 1.6 : .7), '#ff3d7faa');
      box(-h * .55, -h * .34, h * 1.2, h * .68, h * .3, fade(0, -h * .34, 0, h * .34, '#e9edf7', '#8d93a8'), h * .09);
      for (const x of [-.25, .1, .45]) box(x * h, -h * .48, h * .16, h * .96, h * .07, team.color, h * .06);
      circle(h * .9, 0, h * .28, '#ff3d7f', h * .09);
      circle(h * .84, -h * .08, h * .09, '#fff');
    },
    boombox(h, team, info) {
      const beat = (info.since ?? 9) < .3 ? 1.35 : 1 + Math.sin(performance.now() / 150) * .06;
      box(-h * .5, -h * .98, h, h * .4, h * .15, null, h * .14);
      box(-h * .98, -h * .66, h * 1.96, h * 1.5, h * .2, fade(0, -h, 0, h, team.light, team.dark), h * .11);
      box(-h * .6, -h * .5, h * 1.2, h * .26, h * .06, '#1a1220');
      for (const x of [-.48, .48]) { circle(x * h, h * .28, h * .38 * beat, '#2d2736', h * .08); circle(x * h, h * .28, h * .14 * beat, '#cfd5e6'); }
    },
    propeller(h, team, info) {
      plate(h, ['#ffe066', '#e0a21a']);
      box(-h * .08, -h * .95, h * .16, h * .5, h * .05, '#8d93a8', h * .06);
      const wide = Math.abs(Math.cos(performance.now() / (info.hover ? 30 : 160)));
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * h * .62 * wide, -h, h * .62 * wide + h * .04, h * .2, 0, 0, TAU); ctx.fillStyle = side < 0 ? '#ff5d73' : '#5fb3ff'; ctx.fill(); ctx.lineWidth = h * .08; ctx.strokeStyle = INK; ctx.stroke(); }
      circle(0, -h, h * .15, team.color, h * .07);
      circle(0, h * .2, h * .46, team.color, h * .09);
      rivets(h, .7);
    },
    mine(h, team, info) {
      plate(h, [team.color, team.dark]);
      box(-h * .5, -h * .6, h * 1.25, h * 1.2, h * .12, '#677089', h * .1);
      box(h * .68, -h * .5, h * .28, h, h * .06, INK);
      if ((info.since ?? 9) > 1) circle(h * .7, 0, h * .34, '#2d2736', h * .08);
      circle(-h * .1, 0, h * .2, performance.now() / 300 % 1 < .5 ? '#ff5d5d' : '#7a1f2c', h * .07);
    },
    battery(h, team) {
      box(-h * .3, -h * 1.05, h * .6, h * .3, h * .08, '#cfd5e6', h * .08);
      box(-h * .72, -h * .82, h * 1.44, h * 1.78, h * .24, fade(-h, 0, h, 0, '#b6f36b', '#2f9a4a'), h * .11);
      box(-h * .72, -h * .2, h * 1.44, h * .56, 0, team.color, h * .06);
      polygon([[h * .12, -h * .62], [-h * .36, h * .16], [-h * .02, h * .16], [-h * .14, h * .7], [h * .36, -h * .08], [h * .02, -h * .08]], '#fff6a8', h * .07);
    },
    trap(h) {
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + .3; box(Math.cos(a) * h * .8 - h * .14, Math.sin(a) * h * .8 - h * .14, h * .28, h * .28, h * .08, '#677089', h * .1); }
      circle(0, 0, h * .8, '#2d2736', h * .14);
      circle(0, 0, h * .3, performance.now() / 250 % 1 < .5 ? '#ff5d5d' : '#7a1f2c', h * .1);
    },
    bees(h, team) {
      plate(h, [team.color, team.dark]);
      for (const [y, w] of [[-.52, .42], [-.18, .66], [.18, .76], [.52, .6]]) box(-h * w, y * h - h * .2, h * w * 2, h * .4, h * .2, fade(0, y * h - h * .2, 0, y * h + h * .2, '#ffd76a', '#b5761c'), h * .07);
      circle(0, h * .28, h * .2, INK);
      for (let i = 0; i < 3; i++) { const a = performance.now() / 190 + i * 2.1, bx = Math.cos(a) * h * 1.05, by = Math.sin(a * 1.6) * h * .8; circle(bx, by, h * .14, '#ffe066', h * .07); circle(bx, by - h * .14, h * .08, '#fff'); }
    },
    disco(h, team) {
      plate(h, ['#2d2736', '#15111d']);
      const turn = performance.now() / 500;
      glow(0, 0, h * 1.6, ['#ff5d7355', '#5fb3ff55', '#8ef06b55', '#ffe06655'][Math.floor(turn * 2) % 4]);
      circle(0, 0, h * .72, fade(-h, -h, h, h, '#ffffff', '#8d97ab', '#e9edf7'), h * .09);
      ctx.strokeStyle = '#5c667f'; ctx.lineWidth = h * .05;
      for (const y of [-.34, 0, .34]) { ctx.beginPath(); ctx.moveTo(-h * .66, y * h); ctx.lineTo(h * .66, y * h); ctx.stroke(); }
      for (let i = 0; i < 3; i++) { const x = ((turn + i / 3) % 1 - .5) * h * 1.3; ctx.beginPath(); ctx.moveTo(x, -h * .64); ctx.lineTo(x, h * .64); ctx.stroke(); }
      circle(-h * .26, -h * .28, h * .1, '#fff');
    },
    blackhole(h, team) {
      plate(h, [team.color, team.dark]);
      const turn = performance.now() / 260;
      glow(0, 0, h * 1.5, '#a874ffaa');
      circle(0, 0, h * .66, '#05030a', h * .09);
      ctx.lineWidth = h * .1;
      for (let i = 0; i < 3; i++) { ctx.strokeStyle = ['#d5bcff', '#7ef0ff', '#ff9ff3'][i]; ctx.beginPath(); ctx.arc(0, 0, h * (.24 + i * .15), turn * (i + 1) % TAU, turn * (i + 1) % TAU + 2.2); ctx.stroke(); }
    },
    flip(h, team) {
      plate(h, ['#e8ecf5', '#9aa4bd']);
      circle(0, 0, h * .74, fade(0, -h, 0, h, '#ff7b7b', '#a8243a'), h * .11);
      const bob = Math.sin(performance.now() / 220) * h * .08;
      polygon([[0, -h * .5 + bob], [h * .4, -h * .05 + bob], [h * .16, -h * .05 + bob], [h * .16, h * .46 + bob], [-h * .16, h * .46 + bob], [-h * .16, -h * .05 + bob], [-h * .4, -h * .05 + bob]], '#fff6e0', h * .07);
    },
    swap(h, team) {
      plate(h, ['#7ef0ff', '#1f8fb5']);
      ctx.save(); ctx.rotate(performance.now() / 600 % TAU);
      for (let i = 0; i < 2; i++) {
        ctx.rotate(Math.PI);
        ctx.strokeStyle = i ? team.color : '#fff6e0'; ctx.lineWidth = h * .22; ctx.beginPath(); ctx.arc(0, 0, h * .52, .5, 2.6); ctx.stroke();
        polygon([[Math.cos(2.6) * h * .25, Math.sin(2.6) * h * .25], [Math.cos(2.6) * h * .85, Math.sin(2.6) * h * .85], [Math.cos(3.25) * h * .5, Math.sin(3.25) * h * .5]], i ? team.color : '#fff6e0', h * .06);
      }
      ctx.restore();
    },
    duck(h, team) {
      plate(h, [team.color, team.dark]);
      SHAPES.bigduck(h * .36);
      for (let i = 0; i < 2; i++) { ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = h * .08; ctx.beginPath(); ctx.arc(h * .55, -h * .2, h * (.22 + i * .2), -.8, .5); ctx.stroke(); }
    },
    bigduck(h) {
      const r = h * 2.3;
      ctx.beginPath(); ctx.ellipse(-r * .08, r * .28, r * .86, r * .62, 0, 0, TAU); ctx.fillStyle = fade(0, -r * .3, 0, r, '#fff08a', '#e0a21a'); ctx.fill(); ctx.lineWidth = h * .24; ctx.strokeStyle = INK; ctx.stroke();
      polygon([[-r * .8, r * .1], [-r * 1.12, -r * .3], [-r * .55, -r * .05]], '#ffd23f', h * .2);
      circle(r * .3, -r * .42, r * .46, fade(0, -r, 0, 0, '#fff08a', '#f0b72a'), h * .24);
      polygon([[r * .66, -r * .48], [r * 1.14, -r * .34], [r * .66, -r * .2]], '#ff8c1a', h * .2);
      circle(r * .42, -r * .52, r * .09, INK);
      circle(r * .45, -r * .55, r * .03, '#fff');
      ctx.beginPath(); ctx.ellipse(-r * .15, r * .26, r * .36, r * .22, .3, 0, TAU); ctx.strokeStyle = '#b5761c'; ctx.lineWidth = h * .18; ctx.stroke();
    },
    raccoon(h, team, info) {
      const grab = (info.since ?? 9) < .35;
      for (const side of [-1, 1]) polygon([[side * h * .25, -h * .5], [side * h * .85, -h * 1.05], [side * h * .95, -h * .2]], '#6c7590', h * .09);
      circle(0, 0, h * .92, fade(0, -h, 0, h, '#aab4cc', '#5c667f'), h * .1);
      for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(side * h * .4, -h * .14, h * .36, h * .24, side * .35, 0, TAU); ctx.fillStyle = '#231d2b'; ctx.fill(); circle(side * h * .34, -h * .16, h * .12, '#fff'); circle(side * h * .34, -h * .14, h * .06, INK); }
      circle(0, h * .3, h * .36, '#e9edf7');
      circle(0, h * .18, h * .14, INK);
      if (grab) for (const side of [-1, 1]) circle(h * 1.15, side * h * .35, h * .24, '#231d2b', h * .08);
      box(-h * .3, h * .66, h * .6, h * .16, h * .08, team.color, h * .06);
    },
    popcorn(h, team) {
      plate(h, [team.color, team.dark]);
      box(-h * .7, -h * .55, h * 1.1, h * 1.1, h * .1, '#fff6e0', h * .09);
      for (const y of [-.34, .06]) box(-h * .7, y * h, h * 1.1, h * .24, 0, '#e8384f');
      box(h * .35, -h * .3, h * .75, h * .6, h * .08, '#677089', h * .09);
      for (const [x, y] of [[-.45, -.68], [-.1, -.8], [.22, -.64]]) circle(x * h, y * h, h * .22, '#ffe68a', h * .07);
    },
    banana(h, team) {
      plate(h, [team.color, team.dark]);
      ctx.lineCap = 'round';
      for (const [w, color] of [[h * .62, INK], [h * .42, '#ffe135']]) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(-h * .1, -h * .35, h * .85, .2, Math.PI * .72); ctx.stroke(); }
      circle(h * .74, -h * .16, h * .13, '#6b4320');
    },
    bowling(h, team) {
      plate(h, [team.color, team.dark]);
      box(-h * .65, -h * .66, h * 1.85, h * 1.32, h * .3, fade(0, -h * .66, 0, h * .66, '#aab4cc', '#454d66'), h * .1);
      circle(h * 1.1, 0, h * .56, '#1a1220', h * .1);
      circle(h * 1.05, 0, h * .36, '#2a5bd7');
    },
    freezer(h, team, info) {
      plate(h, ['#dff8ff', '#6fb7d1']);
      glow(h * .9, 0, h * ((info.since ?? 9) < .3 ? 1.7 : .8), '#7ef0ffaa');
      box(-h * .65, -h * .3, h * 1.3, h * .6, h * .28, '#e9edf7', h * .09);
      for (const x of [-.3, .05, .4]) circle(x * h, 0, h * .36, null, h * .09);
      polygon([[h * .6, -h * .4], [h * 1.25, 0], [h * .6, h * .4]], '#7ef0ff', h * .09);
      circle(-h * .1, -h * .62, h * .2, team.color, h * .07);
    },
    firework(h, team) {
      plate(h, [team.color, team.dark]);
      box(-h * .75, -h * .38, h * 1.6, h * .76, h * .1, '#e8384f', h * .1);
      for (const x of [-.45, .1]) box(x * h, -h * .38, h * .2, h * .76, 0, '#fff6e0');
      polygon([[h * .85, -h * .46], [h * 1.35, 0], [h * .85, h * .46]], '#ffd23f', h * .09);
      glow(-h * .85, 0, h * random(.3, .6), '#ffb303aa');
    },
    glue(h, team) {
      plate(h, [team.color, team.dark]);
      box(-h * .62, -h * .4, h * 1.24, h * 1.12, h * .2, '#e9edf7', h * .09);
      box(-h * .5, -h * .75, h, h * .34, h * .1, '#ff8c1a', h * .08);
      for (const [x, long] of [[-.4, .55], [.05, .9], [.42, .35]]) box(x * h - h * .1, -h * .42, h * .2, long * h, h * .1, '#fff6a8', h * .05);
    },
    butter(h, team) {
      plate(h, [team.color, team.dark]);
      box(-h * .72, -h * .4, h * 1.44, h * .95, h * .12, fade(0, -h * .4, 0, h * .55, '#fff6a8', '#f0b72a'), h * .09);
      box(-h * .72, -h * .4, h * .5, h * .95, h * .12, '#e9edf7', h * .08);
      circle(h * .5, h * .68, h * .2, '#ffe066', h * .07);
    },
    pinata(h, team) {
      for (const x of [-.55, -.2, .25, .6]) box(x * h - h * .09, h * .35, h * .18, h * .6, h * .05, team.color, h * .07);
      for (const [i, color] of ['#ff5d73', '#ffc933', '#4fe0a0', '#5fb3ff'].entries()) box(-h * .85, (-.45 + i * .26) * h, h * 1.5, h * .28, h * .06, color, h * .06);
      box(h * .3, -h * .95, h * .62, h * .6, h * .14, '#ff9ff3', h * .08);
      polygon([[h * .36, -h * .9], [h * .42, -h * 1.25], [h * .58, -h * .92]], '#ffc933', h * .07);
      circle(h * .66, -h * .72, h * .09, INK);
    },
    clock(h, team) {
      for (const x of [-.55, .55]) circle(x * h, -h * .7, h * .32, '#ffc933', h * .09);
      circle(0, h * .08, h * .84, fade(0, -h, 0, h, team.light, team.dark), h * .11);
      circle(0, h * .08, h * .58, '#fff6e0', h * .08);
      const a = performance.now() / 500;
      ctx.strokeStyle = INK; ctx.lineWidth = h * .1; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(Math.sin(a) * h * .4, h * .08 - Math.cos(a) * h * .4); ctx.lineTo(0, h * .08); ctx.lineTo(h * .26, h * .08); ctx.stroke();
    },
    fangs(h, team) {
      plate(h, [team.color, team.dark]);
      const bite = Math.abs(Math.sin(performance.now() / 180)) * h * .14;
      box(-h * .72, -h * .5, h * 1.44, h + bite, h * .34, '#5a0f22', h * .1);
      for (const x of [-.45, .45]) polygon([[x * h - h * .2, -h * .46], [x * h + h * .2, -h * .46], [x * h, h * .18]], '#fff6e0', h * .07);
      for (const x of [-.2, .2]) polygon([[x * h - h * .14, h * .46 + bite], [x * h + h * .14, h * .46 + bite], [x * h, h * .08 + bite]], '#fff6e0', h * .06);
    },
    goose(h, team) {
      plate(h, ['#b79474', '#5d4438']);
      for (const x of [-.5, 0, .5]) box(x * h - h * .08, -h * .7, h * .16, h * 1.4, h * .05, '#4a3328');
      SHAPES.honker(h * .7);
      box(-h * .85, h * .55, h * 1.7, h * .28, h * .08, team.color, h * .07);
    },
    honker(h) {
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(-h * .2, h * .3, h * .85, h * .55, 0, 0, TAU); ctx.fillStyle = '#fff6e0'; ctx.fill(); ctx.lineWidth = h * .14; ctx.strokeStyle = INK; ctx.stroke();
      for (const [w, color] of [[h * .5, INK], [h * .28, '#fff6e0']]) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(h * .35, h * .2); ctx.quadraticCurveTo(h * .8, -h * .1, h * .5, -h * .75); ctx.stroke(); }
      circle(h * .55, -h * .78, h * .3, '#fff6e0', h * .1);
      polygon([[h * .75, -h * .9], [h * 1.3, -h * .68], [h * .75, -h * .6]], '#ff8c1a', h * .09);
      circle(h * .6, -h * .85, h * .08, INK);
    },
    jackhammer(h, team, info) {
      plate(h, [team.color, team.dark]);
      const pound = (info.since ?? 9) < .4 ? Math.abs(Math.sin(performance.now() / 25)) * h * .3 : 0;
      box(-h * .55, -h * .85, h * 1.1, h * .24, h * .1, '#2d2736', h * .08);
      box(-h * .32, -h * .66, h * .64, h * .95, h * .14, '#ffc933', h * .1);
      box(-h * .1, h * .25 + pound, h * .2, h * .6, 0, '#cfd5e6', h * .08);
      polygon([[-h * .18, h * .82 + pound], [h * .18, h * .82 + pound], [0, h * 1.1 + pound]], '#8d93a8', h * .08);
    },
    cloud(h, team) {
      plate(h, ['#3b4a7a', '#1f2547']);
      for (const [x, y, r] of [[-.45, -.1, .42], [.05, -.35, .54], [.5, -.05, .4]]) circle(x * h, y * h, r * h, '#cfd5e6', h * .08);
      box(-h * .75, -h * .12, h * 1.5, h * .38, h * .18, '#cfd5e6');
      polygon([[h * .08, h * .18], [-h * .34, h * .6], [-h * .04, h * .58], [-h * .16, h * .95], [h * .32, h * .42], [h * .03, h * .44]], '#ffe066', h * .07);
      circle(-h * .2, -h * .2, h * .08, team.dark); circle(h * .25, -h * .2, h * .08, team.dark);
    },
    ghost(h, team) {
      ctx.beginPath(); ctx.arc(0, -h * .2, h * .75, Math.PI, 0);
      for (let i = 0; i <= 6; i++) ctx.lineTo(h * (.75 - i * .25), h * (i % 2 ? .62 : .95));
      ctx.closePath(); ctx.fillStyle = '#f4f6ff'; ctx.fill(); ctx.lineWidth = h * .1; ctx.strokeStyle = INK; ctx.stroke();
      for (const x of [-.28, .28]) circle(x * h, -h * .25, h * .16, INK);
      circle(0, h * .15, h * .17, INK);
      box(-h * .5, h * .4, h, h * .14, h * .07, team.color);
    },
    reverse(h, team) {
      box(-h * .7, -h * .95, h * 1.4, h * 1.9, h * .18, '#e8384f', h * .11);
      ctx.save(); ctx.rotate(-.6);
      for (const side of [1, -1]) {
        ctx.save(); ctx.scale(side, side);
        polygon([[-h * .4, -h * .26], [h * .1, -h * .26], [h * .1, -h * .48], [h * .52, -h * .16], [h * .1, h * .14], [h * .1, -h * .06], [-h * .4, -h * .06]], '#fff6e0', h * .07);
        ctx.restore();
      }
      ctx.restore();
      circle(h * .45, h * .68, h * .14, team.color, h * .06);
    },
    kernel(h) { for (const [x, y] of [[-.4, 0], [.4, -.2], [.1, .45]]) circle(x * h * 2, y * h * 2, h * 1.1, '#ffe68a', h * .25); },
    nana(h) {
      ctx.lineCap = 'round';
      for (const [w, color] of [[h * .8, INK], [h * .52, '#ffe135']]) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, -h * .5, h * .95, .35, Math.PI - .35); ctx.stroke(); }
    },
    bowl(h) {
      circle(0, 0, h * 1.24, fade(-h, -h, h, h, '#5fb3ff', '#1d3a8a'), h * .14);
      for (const [x, y] of [[.2, -.55], [.62, -.25], [.15, -.08]]) circle(x * h, y * h, h * .17, INK);
    },
    skyrocket(h) {
      polygon([[-h * .9, -h * .4], [-h * random(2.4, 3.4), 0], [-h * .9, h * .4]], '#ffb303');
      box(-h, -h * .5, h * 1.7, h, h * .2, '#e8384f', h * .16);
      polygon([[h * .7, -h * .7], [h * 1.6, 0], [h * .7, h * .7]], '#ffd23f', h * .16);
    },
    shot(h) {
      ctx.beginPath(); ctx.ellipse(0, 0, h * 1.15, h * .9, 0, 0, TAU); ctx.fillStyle = fade(-h, -h, h, h, '#f0c27b', '#8a5a2b'); ctx.fill(); ctx.lineWidth = h * .18; ctx.strokeStyle = INK; ctx.stroke();
      for (const [x, y] of [[-.4, -.2], [.3, .2], [.45, -.35]]) circle(x * h, y * h, h * .1, '#6b4320');
    },
    beach(h) {
      const r = h * 2.75;
      circle(0, 0, r, '#fff6e0', h * .14);
      for (const [i, color] of ['#ff5d73', '#5fb3ff', '#ffc933'].entries()) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r * .95, i * TAU / 3, i * TAU / 3 + TAU / 6); ctx.fillStyle = color; ctx.fill(); }
      circle(0, 0, r, null, h * .14);
      circle(0, 0, r * .16, '#fff6e0', h * .1);
      circle(-r * .42, -r * .42, r * .14, '#ffffffbb');
    },
    ball(h, team) {
      const r = h * 1.1;
      for (let i = 0; i < 8; i++) { const a = i * TAU / 8; polygon([[Math.cos(a - .22) * r * .9, Math.sin(a - .22) * r * .9], [Math.cos(a) * r * 1.42, Math.sin(a) * r * 1.42], [Math.cos(a + .22) * r * .9, Math.sin(a + .22) * r * .9]], '#cfd5e6', h * .09); }
      circle(0, 0, r, fade(-r, -r, r, r, '#8a93ad', '#2b3044'), h * .11);
      circle(-r * .35, -r * .35, r * .2, '#ffffff66');
      circle(0, 0, r * .3, team.color, h * .08);
    },
  };

  // ---------- the newer fifty ----------
  // Small helpers in units of half a cell, so each drawing reads as a list of blobs.
  const kit = h => ({
    o: (x, y, r, fill, line = .08) => circle(x * h, y * h, r * h, fill, line * h),
    b: (x, y, w, t, r, fill, line = .08) => box(x * h, y * h, w * h, t * h, r * h, fill, line * h),
    p: (points, fill, line = .08) => polygon(points.map(([x, y]) => [x * h, y * h]), fill, line * h),
    l: (points, color, width = .12) => { ctx.strokeStyle = color; ctx.lineWidth = width * h; ctx.lineCap = 'round'; ctx.beginPath(); points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * h, y * h)); ctx.stroke(); },
    e: (x, y, rx, ry, fill, turn = 0, line = .08) => { ctx.beginPath(); ctx.ellipse(x * h, y * h, rx * h, ry * h, turn, 0, TAU); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (line) { ctx.lineWidth = line * h; ctx.strokeStyle = INK; ctx.stroke(); } },
  });
  const clock = () => performance.now() / 1000;
  const fresh = info => (info.since ?? 9) < .4;

  Object.assign(SHAPES, {
    mattress(h) {
      const {b, o, l} = kit(h);
      b(-1, -.62, 2, 1.24, .3, '#eadfc8');
      for (const y of [-.34, 0, .34]) l([[-.9, y], [.9, y]], '#c7a2b8', .07);
      for (const x of [-.6, -.2, .2, .6]) for (const y of [-.17, .17]) o(x, y, .06, '#8a6a80', 0);
      b(.2, .1, .52, .36, .06, '#9a7b52', .06); l([[-.85, .6], [-.7, .95], [-.55, .62]], '#8d93a8', .07);
    },
    bubblewrap(h, team, info) {
      const {b, o} = kit(h), left = info.bubbles ?? 6;
      b(-.95, -.95, 1.9, 1.9, .2, '#bff4ff66');
      for (let i = 0; i < 9; i++) {
        const x = (i % 3 - 1) * .56, y = (Math.floor(i / 3) - 1) * .56;
        if (i < Math.min(left, 9)) { o(x, y, .25, '#e8fdffcc', .05); o(x - .08, y - .08, .07, '#fff', 0); }
        else o(x, y, .14, '#7fa6b8', .04);
      }
      text(left, h * .72, h * .72, h * .62, '#fff');
    },
    trolley(h, team, info) {
      const {o, b, l} = kit(h);
      ctx.save(); ctx.rotate(Math.sin(clock() * 14) * (fresh(info) ? .4 : .08));
      b(-.18, -1.05, .36, .55, .1, '#8d93a8');
      l([[-.6, .1], [0, -.75], [.6, .1]], '#cfd5e6', .2);
      ctx.translate(0, h * .18); ctx.rotate(info.spin ?? 0);
      o(0, 0, .82, '#2d2736'); o(0, 0, .5, '#9aa4bd'); for (const a of [0, 2.1, 4.2]) o(Math.cos(a) * .3, Math.sin(a) * .3, .09, INK, 0); o(0, 0, .14, team.color);
      ctx.restore();
    },
    umbrella(h, team) {
      const {l, p} = kit(h);
      l([[0, -.3], [0, .7], [.28, .85], [.4, .6]], '#8a5a2b', .16);
      ctx.beginPath(); ctx.arc(0, -h * .2, h * 1.15, Math.PI, 0);
      for (let i = 2; i >= -2; i -= 1) ctx.quadraticCurveTo((i + .5 - .5) * h * .46 + h * .23, -h * .45, i * h * .46 - h * .0, -h * .2);
      ctx.closePath(); ctx.fillStyle = team.color; ctx.fill(); ctx.lineWidth = h * .09; ctx.strokeStyle = INK; ctx.stroke();
      p([[0, -1.3], [-.4, -.4], [.4, -.4]], '#fff6e0', .05); l([[0, -1.35], [0, -1.55]], INK, .1);
    },
    stabiliser(h, team, info) {
      const {o, l} = kit(h);
      l([[0, -.7], [-.7, .55]], team.color, .22); l([[0, -.7], [.7, .55]], team.color, .22);
      o(0, -.7, .24, '#e9edf7');
      for (const x of [-.7, .7]) { o(x, .55, .42, '#2d2736'); o(x, .55, .18, '#ffe066'); l([[x, .55], [x + Math.cos(info.spin ?? 0) * .3, .55 + Math.sin(info.spin ?? 0) * .3]], INK, .07); }
    },
    paintballoon(h, team) {
      const {e, p, o, b} = kit(h);
      b(-.95, -.2, .7, .4, .08, '#8d93a8');
      e(.22, 0, .82, .68, '#ff4fa3', 0); p([[-.55, -.2], [-.85, 0], [-.55, .2]], '#ff4fa3', .06);
      o(.45, -.25, .16, '#ffffff99', 0); o(.9, .55, .14, '#ff4fa3', .05); o(.2, .85, .09, '#ff4fa3', .04);
    },
    splat(h) { const {o} = kit(h); for (let i = 0; i < 6; i++) o(Math.cos(i) * .8, Math.sin(i) * .8, .45, '#ff4fa3', 0); o(0, 0, 1, '#ff4fa3', .2); o(-.3, -.3, .25, '#fff9', 0); },
    lunch(h, team, info) {
      const {b, p, l} = kit(h);
      b(-.95, -.35, 1.9, 1.25, .2, team.color); l([[-.4, -.35], [-.4, -.7], [.4, -.7], [.4, -.35]], INK, .16);
      if (info.used) { b(-.8, -.2, 1.6, .9, .1, '#2d2736'); return; }
      p([[-.6, .6], [.6, .6], [0, -.35]], '#f2d39b'); l([[-.45, .42], [.45, .42]], '#6fc94a', .14); l([[-.3, .22], [.3, .22]], '#e8384f', .12);
    },
    whoopee(h, team, info) {
      const {e, b, o} = kit(h), squash = fresh(info) ? .6 : 1;
      e(-.15, .1, .85, .72 * squash, '#e8487f'); b(.55, -.12 * squash, .6, .34 * squash, .1, '#c22f66'); e(-.15, .1, .45, .36 * squash, null);
      if (fresh(info)) for (let i = 0; i < 3; i++) o(1.35 + i * .25, -.3 + i * .25, .18, '#9ad14b', .04);
    },
    parkingboot(h) {
      const {o, b, p, l} = kit(h);
      p([[-1, -.6], [.35, -.85], [1, .15], [.7, .85], [-.9, .75]], '#ffc933', .11);
      o(-.15, .05, .55, '#2d2736'); o(-.15, .05, .2, '#9aa4bd');
      for (const x of [-.85, -.35, .15]) l([[x, -.62], [x + .4, -.75]], INK, .16);
      b(.4, .15, .45, .4, .08, '#e9edf7'); o(.62, .35, .08, INK, 0);
    },
    boatanchor(h, team, info) {
      const {o, l, p} = kit(h);
      ctx.lineJoin = 'round';
      for (const [color, w] of [[INK, .38], ['#8d93a8', .2]]) {
        l([[0, -.6], [0, .82]], color, w); l([[-.45, -.32], [.45, -.32]], color, w);
        ctx.strokeStyle = color; ctx.lineWidth = w * h; ctx.beginPath(); ctx.arc(0, h * .15, h * .72, .25, Math.PI - .25); ctx.stroke();
      }
      o(0, -.82, .24, null, .16);
      for (const side of [-1, 1]) p([[side * .92, .22], [side * .5, .22], [side * .78, .62]], '#8d93a8', .07);
      if (info.anchored) glow(0, 0, h * 1.8, '#5fb3ffaa');
    },
    gnome(h) {
      const {e, o, p} = kit(h);
      e(0, .6, .62, .45, '#3d7bd6'); o(0, 0, .5, '#f3c29b');
      e(0, .36, .52, .42, '#fff6e0'); p([[-.62, -.22], [.62, -.22], [.18, -1.45]], '#e8384f', .09);
      for (const x of [-.18, .18]) o(x, -.06, .07, INK, 0); o(0, .12, .13, '#ff8a80', .05);
    },
    extinguisher(h, team) {
      const {b, l, o} = kit(h);
      b(-.48, -.55, .96, 1.55, .35, fade(-h, 0, h, 0, '#ff6b6b', '#a81f2f')); b(-.2, -.85, .4, .32, .08, '#2d2736');
      l([[-.2, -.75], [-.75, -.85]], INK, .16); l([[.18, -.75], [.8, -.5], [.72, .25]], INK, .18);
      b(-.48, -.05, .96, .4, 0, '#fff6e0', .05); o(0, .15, .13, team.color, .05);
    },
    sandbag(h, team, info) {
      const {e, b, o, l} = kit(h), full = info.full ?? 1, w = .45 + full * .5;
      e(0, .45 + (1 - full) * .2, w, .3 + full * .5, '#c9a46a'); b(-.25, -.55 + (1 - full) * .6, .5, .3, .1, '#a8834d');
      l([[-.3, -.4 + (1 - full) * .6], [.3, -.4 + (1 - full) * .6]], '#5c4326', .1);
      if (full > 0) for (let i = 0; i < 3; i++) o(.6, .7 + (clock() * 2 + i / 3) % 1 * .7, .08, '#f2d39b', 0);
    },
    tape(h, team, info) {
      const {o, b, l} = kit(h);
      o(0, 0, .95, '#aab4cc', .1); o(0, 0, .82, null, .04); o(0, 0, .42, '#6b5a72', .09);
      b(.55, .1, .75, .42, .04, info.used ? '#6c7590' : '#cfd5e6', .07); l([[.7, .15], [.85, .45]], '#8d93a8', .05);
    },
    crate(h) {
      const {b, l} = kit(h);
      b(-.95, -.95, 1.9, 1.9, .08, '#c98b4a', .11); for (const y of [-.6, .6]) l([[-.95, y], [.95, y]], '#8a5a2b', .14);
      l([[-.8, .6], [.8, -.6]], '#8a5a2b', .2); text('?', 0, 0, h * 1.2, '#ffe066');
    },
    airhorn(h, team, info) {
      const {b, p, o} = kit(h);
      b(-.9, -.28, .75, 1.15, .18, '#e9edf7'); b(-.9, .05, .75, .4, 0, team.color, .05); b(-.75, -.55, .45, .28, .06, '#2d2736');
      p([[-.3, -.5], [1.05, -1], [1.05, .3], [-.3, -.18]], '#e8384f'); o(1.05, -.35, .22, '#a81f2f', .07);
      if (fresh(info)) for (let i = 1; i < 4; i++) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = h * .12; ctx.beginPath(); ctx.arc(h, -h * .35, h * (.35 + i * .35), -.7, .7); ctx.stroke(); }
    },
    hamster(h, team, info) {
      const {o, l, e} = kit(h), spin = info.spin ?? clock() * 5;
      o(0, 0, 1.18, '#1f1a2766', .16);
      for (let i = 0; i < 8; i++) { const a = spin + i * TAU / 8; l([[Math.cos(a) * .35, Math.sin(a) * .35], [Math.cos(a) * 1.15, Math.sin(a) * 1.15]], team.color, .06); }
      const hop = Math.abs(Math.sin(spin * 3)) * .12;
      e(0, .6 - hop, .5, .34, '#e8a85a'); o(.42, .42 - hop, .24, '#f2c98a'); o(.5, .36 - hop, .05, INK, 0); o(.3, .2 - hop, .1, '#e8a85a', .04);
    },
    racket(h, team, info) {
      const {e, l} = kit(h);
      ctx.save(); if (info.swat) ctx.rotate(Math.sin(clock() * 22) * .8);
      l([[-.95, .7], [-.2, .15]], '#8a5a2b', .26);
      e(.35, -.25, .68, .86, '#ffffff22', .75, .18);
      for (const k of [-.25, .05, .35]) { l([[k, -.85], [k + .2, .25]], '#cfd5e6', .035); l([[-.15, k - .5], [.9, k - .2]], '#cfd5e6', .035); }
      e(.35, -.25, .68, .86, null, .75, .08); ctx.strokeStyle = team.color; ctx.restore();
    },
    espresso(h, team, info) {
      const {b, o, l} = kit(h);
      b(-.7, -.15, 1.2, 1, .25, '#fff6e0'); o(.65, .25, .28, null, .16); b(-.62, -.08, 1.04, .22, .08, '#6b4320', 0); b(-.9, .82, 1.6, .18, .08, team.color, .05);
      for (const x of [-.4, .15]) { const sway = Math.sin(clock() * 4 + x * 9) * .15; l([[x, -.35], [x + sway, -.65], [x - sway, -.95]], '#ffffffaa', .1); }
      text('×2', -h * .1, h * .4, h * .55, '#6b4320');
    },
    mousetrap(h, team, info) {
      const {b, l, p} = kit(h), set = !((info.cooling ?? 0) > 0);
      b(-1.05, .35, 2.1, .6, .08, '#d9a05b'); for (const x of [-.7, -.2, .3]) l([[x, .35], [x + .25, .35]], '#8a5a2b', .1);
      p([[-.35, .35], [.15, .35], [-.05, .02]], '#ffd23f', .06);
      if (set) { l([[.7, .35], [-.95, .1], [-.95, -.35]], '#cfd5e6', .15); b(-1.08, -.55, .26, .3, .05, '#e8384f', .06); }
      else l([[.7, .35], [.95, -.2], [.4, -.75]], '#cfd5e6', .15);
      text(set ? 'SET' : '…', 0, h * .68, h * .36, set ? '#ff5d5d' : '#fff');
    },
    vacuum(h, team, info) {
      const {o, p, b, l} = kit(h), n = info.stored ?? 0;
      o(-.35, .15, .7 + n * .05, fade(-h, -h, h, h, team.light, team.dark)); p([[.1, -.25], [1.25, -.6], [1.25, .75], [.1, .45]], '#677089'); b(1.15, -.65, .22, 1.45, .08, INK);
      for (const x of [-.55, -.15]) o(x, -.05, .16, '#fff', .05), o(x + .05, -.03, .07, INK, 0);
      l([[-.75, -.38], [-.4, -.22]], INK, .12); l([[-.03, -.22], [.25, -.4]], INK, .12);
      if (n) text(n, -h * .35, h * .55, h * .5, '#fff');
    },
    sock(h, team, info) {
      const {p, l, o} = kit(h), c = info.charge ?? 0;
      p([[-.5, -1], [.3, -1], [.3, .1], [.95, .35], [.95, .9], [-.1, .9], [-.5, .45]], '#e9edf7', .1);
      for (const y of [-.75, -.4]) l([[-.46, y], [.26, y]], team.color, .18); o(.72, .62, .22, team.color, 0);
      for (let i = 0; i < Math.round(c * 5); i++) { const a = i * 1.4 + clock() * 9; l([[Math.cos(a) * .85, Math.sin(a) * .85], [Math.cos(a + .25) * 1.15, Math.sin(a + .25) * 1.15], [Math.cos(a + .05) * 1.4, Math.sin(a + .05) * 1.4]], '#ffe066', .08); }
    },
    trampoline(h, team) {
      const {e, l} = kit(h);
      for (const x of [-.7, 0, .7]) l([[x, .15], [x * 1.2, .9]], '#8d93a8', .18);
      e(0, .05, 1.05, .42, team.color); e(0, .02, .78, .27, '#231d2b', 0, .05); l([[-.35, -.35], [0, -.75], [.35, -.35]], '#fff6e0', .14);
    },
    recycler(h) {
      const {b, p, l} = kit(h);
      p([[-.78, -.5], [.78, -.5], [.58, .95], [-.58, .95]], '#3fae6a', .1); b(-.92, -.82, 1.84, .32, .1, '#2f8551'); l([[-.25, -.9], [.25, -.9]], INK, .14);
      text('♻', 0, h * .2, h * 1.05, '#eafff2');
    },
    pepper(h, team) {
      const {b, o} = kit(h);
      b(-.45, -.45, .9, 1.4, .22, '#6b4320'); b(-.55, -.85, 1.1, .45, .2, '#cfd5e6'); for (const x of [-.22, 0, .22]) o(x, -.64, .06, INK, 0);
      b(-.45, .15, .9, .38, 0, team.color, .05); for (let i = 0; i < 4; i++) o(.7 + i * .12, -.75 + ((clock() + i / 4) % 1) * .6, .07, '#b9a9c4', .03);
    },
    ejector(h, team, info) {
      const {b, p, l, o} = kit(h);
      if (!info.used) for (const x of [-.45, .45]) p([[x - .18, .8], [x, 1.3 + Math.sin(clock() * 20) * .1], [x + .18, .8]], '#ffb303', .05);
      b(-.65, -1.05, .45, 1.6, .18, '#e8384f'); b(-.65, .25, 1.4, .38, .12, '#e8384f'); for (const x of [-.45, .45]) l([[x, .65], [x, .85]], '#8d93a8', .24);
      l([[-.15, -.7], [.45, .25]], '#ffc933', .14); o(.62, -.5, .25, '#ffc933'); text('!', h * .62, -h * .5, h * .35, INK);
    },
    windup(h, team, info) {
      const {b, e} = kit(h);
      b(-.5, .25, 1, .7, .15, team.color); b(-.14, -.35, .28, .65, .05, '#b97a0c');
      const turn = Math.cos((info.wound ?? 0) * 16 + clock() * 2);
      for (const side of [-1, 1]) e(side * .52 * turn, -.6, Math.abs(turn) * .46 + .08, .42, '#ffc933', 0, .1);
      for (let i = 0; i < 5; i++) b(-.48 + i * .2, .65, .15, .18, .03, i < (info.wound ?? 0) * 5 ? '#8ef06b' : '#0006', 0);
    },
    kickme(h) {
      const {b, l} = kit(h);
      l([[-.7, -1], [0, -.65], [.7, -1]], '#fff6e0', .07);
      ctx.save(); ctx.rotate(-.12); b(-1.05, -.65, 2.1, 1.45, .06, '#fff6a8', .09); text('KICK', 0, -h * .2, h * .68, '#e8384f'); text('ME', 0, h * .42, h * .68, '#e8384f'); ctx.restore();
    },
    dice(h, team, info) {
      const {b, o} = kit(h), pips = {1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]};
      for (const [x, y, turn, face, color] of [[-.35, .25, -.2, info.roll ?? 5, '#fff6e0'], [.45, -.4, .35, 3, '#e8384f']]) {
        ctx.save(); ctx.translate(x * h, y * h); ctx.rotate(turn + (fresh(info) ? clock() * 14 : 0));
        b(-.55, -.55, 1.1, 1.1, .2, color, .09); for (const [i, j] of pips[face]) o(i * .28, j * .28, .1, face && color === '#fff6e0' ? INK : '#fff', 0);
        ctx.restore();
      }
    },
    gum(h) {
      const {o, b, l} = kit(h);
      b(-.65, .35, 1.3, .65, .15, '#e8384f'); o(0, .35, .3, '#8d93a8', .07);
      const puff = .6 + Math.sin(clock() * 3) * .08;
      o(0, .25 - puff, puff, '#ff8fd0', .09); o(-.22, .02 - puff, .16, '#fff9', 0); l([[0, .28], [0, .42]], '#ff8fd0', .22);
    },
    helium(h, team) {
      const {b, l, e} = kit(h);
      b(-.95, -.55, .75, 1.5, .34, '#5fb3ff'); text('He', -h * .57, h * .2, h * .44, '#fff'); b(-.75, -.82, .35, .3, .05, '#8d93a8');
      l([[-.55, -.8], [.15, -1], [.25, -.2], [.65, 0]], INK, .2); b(.55, -.22, .65, .44, .1, '#cfd5e6'); e(.35, .75, .24, .3, team.color); l([[.35, .45], [.6, .05]], '#fff6e0', .04);
    },
    gas(h) { const {o} = kit(h); o(0, 0, 1.1, '#bff4ff99', .14); o(-.35, -.35, .3, '#fff', 0); text('He', 0, h * .15, h * 1, '#1f6f99'); },
    voodoo(h) {
      const {o, b, l} = kit(h);
      b(-.38, -.2, .76, .9, .2, '#c9a46a'); l([[-.35, 0], [-.95, .3]], '#c9a46a', .3); l([[.35, 0], [.95, .3]], '#c9a46a', .3); l([[-.2, .65], [-.4, 1.05]], '#c9a46a', .3); l([[.2, .65], [.4, 1.05]], '#c9a46a', .3);
      o(0, -.55, .5, '#d9b87f'); l([[-.28, -.7], [-.08, -.5]], INK, .08); l([[-.08, -.7], [-.28, -.5]], INK, .08); o(.2, -.6, .09, INK, 0); l([[-.15, -.28], [.18, -.28]], INK, .06);
      for (const [x, y] of [[.9, -.75], [.75, .65], [-.9, -.25]]) { l([[x * .25, y * .4 + .1], [x, y]], '#cfd5e6', .06); o(x, y, .13, '#e8384f', .05); }
    },
    present(h, team, info) {
      const {b, l, o} = kit(h);
      b(-.85, -.35, 1.7, 1.3, .1, '#a874ff'); b(-.95, -.55, 1.9, .34, .08, '#d5bcff'); b(-.16, -.55, .32, 1.5, 0, '#ffe066', .05);
      for (const side of [-1, 1]) l([[0, -.6], [side * .5, -1], [side * .55, -.65], [0, -.58]], '#ffe066', .13);
      if (clock() * 3 % 1 < .5) o(0, .28, .2, '#ff5d5d', .05);
    },
    gift(h) { SHAPES.present(h * 1.2, NEUTRAL, {}); },
    bricks(h, team) {
      const {b, p, l} = kit(h);
      for (const [x, y] of [[-1, .45], [-.02, .45], [-.5, -.02]]) b(x, y, .96, .45, .05, '#c65a3f', .07);
      l([[.1, -.35], [.5, -.75]], '#8a5a2b', .18); p([[.4, -.95], [1.2, -.75], [.75, -.45]], '#cfd5e6', .07);
      b(-1, .93, 1.94, .14, .03, team.color, 0);
    },
    brick(h) { const {b, l} = kit(h); b(-1, -1, 2, 2, .06, '#c65a3f', .1); for (const y of [-.34, .34]) l([[-1, y], [1, y]], '#f2d3c0', .09); for (const [x, y] of [[0, -.67], [-.45, 0], [.45, 0], [0, .67]]) l([[x, y - .3], [x, y + .3]], '#f2d3c0', .09); },
    snowglobe(h, team) {
      const {o, p} = kit(h);
      p([[-.72, .5], [.72, .5], [.9, 1.05], [-.9, 1.05]], team.color, .09); o(0, -.2, .85, '#bfe9ff99', .1);
      p([[-.35, .4], [0, -.45], [.35, .4]], '#2f9a6a', .05);
      for (let i = 0; i < 7; i++) o(Math.sin(i * 2.4 + clock()) * .6, -.75 + ((clock() * .5 + i / 7) % 1) * 1.15, .07, '#fff', 0);
    },
    opera(h, team, info) {
      const {e, o, p, b} = kit(h), sing = fresh(info);
      p([[-.75, .95], [.75, .95], [.35, .15], [-.35, .15]], team.color, .09); o(0, -.3, .55, '#f3c29b');
      e(0, -.75, .7, .3, '#6b4320'); o(0, -1.02, .22, '#6b4320');
      for (const x of [-.2, .2]) b(x - .09, -.45, .18, .06, .03, INK, 0);
      e(0, -.06, sing ? .22 : .12, sing ? .3 : .09, '#5a0f22', 0, .06);
      if (sing) { text('♪', h * .95, -h * .6, h * .7, '#ffe066'); text('♫', h * 1.25, h * .05, h * .6, '#ff9ff3'); }
    },
    piggy(h, team, info) {
      const {e, o, p, b} = kit(h), fat = 1 + (info.fat ?? 0) * .35;
      ctx.save(); ctx.scale(fat, fat);
      for (const x of [-.5, .3]) b(x, .45, .28, .4, .08, '#e87fa8');
      e(-.05, .05, .85, .65, '#ff9ec4'); p([[.15, -.52], [.45, -.95], [.6, -.4]], '#ff9ec4', .07); e(.82, .1, .24, .3, '#ff7bb0'); o(.8, .02, .05, INK, 0); o(.8, .2, .05, INK, 0);
      o(.42, -.2, .09, INK, 0); b(-.4, -.6, .42, .1, .04, INK, 0); o(-.18, -.82, .2, '#ffc933', .06);
      ctx.restore();
    },
    coin(h) { const {o} = kit(h); o(0, 0, 1.15, '#ffc933', .18); o(0, 0, .7, null, .12); text('$', 0, 0, h * 1.4, '#fff6a8'); },
    dryer(h, team, info) {
      const {b, o, l} = kit(h);
      b(-.95, -.95, 1.9, 1.9, .2, '#e9edf7', .11); o(0, .15, .65, '#5c667f', .1); o(0, .15, .5, '#1a2438', .05);
      const a = clock() * (info.spinning ? 22 : 1.5);
      for (const [i, color] of ['#ff5d73', '#5fb3ff', '#ffe066'].entries()) o(Math.cos(a + i * 2.1) * .28, .15 + Math.sin(a + i * 2.1) * .28, .15, color, .04);
      o(-.6, -.68, .12, team.color, .05); l([[.2, -.68], [.65, -.68]], '#8d93a8', .12);
    },
    porcupine(h, team, info) {
      const {p, e, o} = kit(h), shed = info.shed ?? 0;
      for (let i = 0; i < 13; i++) { const a = Math.PI * (.9 + i * .1), long = i % 4 < shed ? .75 : 1.45; p([[Math.cos(a - .12) * .6, .25 + Math.sin(a - .12) * .6], [Math.cos(a) * long, .25 + Math.sin(a) * long], [Math.cos(a + .12) * .6, .25 + Math.sin(a + .12) * .6]], '#6b5a48', .05); }
      e(0, .3, .82, .6, '#a8876a'); e(.62, .42, .35, .3, '#e0c3a0'); o(.93, .45, .11, INK, 0); o(.58, .28, .08, INK, 0);
    },
    quill(h) { const {p} = kit(h); p([[-1, 0], [.2, -.28], [.95, 0], [.2, .28]], '#f2d3a0', .12); },
    treadmill(h, team, info) {
      const {b, o, l} = kit(h), roll = (clock() * 1.6) % .45;
      b(-1.1, .2, 2.2, .6, .3, '#2d2736'); for (const x of [-.8, .8]) o(x, .5, .2, '#9aa4bd', .05);
      for (let i = 0; i < 5; i++) l([[-.95 + i * .45 + roll, .27], [-.75 + i * .45 + roll, .27]], '#ffc933', .1);
      l([[.75, .2], [.95, -.85]], '#8d93a8', .18); b(.5, -1.05, .65, .4, .1, team.color);
      l([[-.6, -.4], [.05, -.4], [-.2, -.65]], '#fff6e0', .13); l([[.05, -.4], [-.2, -.15]], '#fff6e0', .13);
    },
    crashdummy(h, team, info) {
      const {o, b, l} = kit(h), thumb = (info.thumbed ?? 0) > 0;
      b(-.55, .15, 1.1, .85, .2, '#ffc933'); o(0, -.4, .62, '#ffc933', .1);
      for (const [x, y] of [[0, -.4]]) { ctx.beginPath(); ctx.moveTo(x * h, y * h); ctx.arc(x * h, y * h, h * .45, -Math.PI / 2, 0); ctx.fillStyle = INK; ctx.fill(); ctx.beginPath(); ctx.moveTo(x * h, y * h); ctx.arc(x * h, y * h, h * .45, Math.PI / 2, Math.PI); ctx.fill(); }
      o(0, -.4, .45, null, .06);
      if (thumb) { l([[.5, .45], [.95, .2]], '#ffc933', .25); l([[.98, .18], [.98, -.25]], '#ffc933', .2); o(.98, .22, .2, '#ffc933', .07); }
    },
    jackbox(h, team, info) {
      const {b, l, o, p} = kit(h), up = fresh(info);
      b(-.75, .05, 1.5, .95, .1, '#5b31a8', .1); b(-.75, .35, 1.5, .25, 0, '#ffc933', .04); l([[.75, .5], [1.05, .5], [1.05, .25]], '#cfd5e6', .14);
      if (!up) { b(-.85, -.2, 1.7, .28, .08, team.color); text('♪', h * (.3 + Math.sin(clock() * 5) * .15), -h * .6, h * .55, '#fff6e0'); return; }
      l([[0, .05], [-.25, -.25], [.25, -.55], [-.15, -.85]], '#cfd5e6', .16); o(0, -1.25, .45, '#fff6e0'); o(0, -1.18, .13, '#e8384f', 0); for (const x of [-.18, .18]) o(x, -1.36, .07, INK, 0); p([[-.4, -1.55], [0, -2.15], [.4, -1.55]], '#e8384f', .07);
    },
    copier(h, team, info) {
      const {b, l, o} = kit(h);
      b(-1, -.5, 2, 1.45, .15, '#dfe4f2', .11); b(-1.05, -.85, 1.7, .36, .1, '#8d93a8'); b(-.8, .55, 1.6, .2, .04, '#fff', .05);
      b(-.75, -.32, 1.1, .72, .08, '#103a2c'); o(.68, -.15, .14, '#8ef06b', .05);
      if (info.copied && SHAPES[info.copied] && info.copied !== 'copier') { ctx.save(); ctx.translate(-h * .2, h * .04); ctx.scale(.34, .34); SHAPES[info.copied](h, team, {}); ctx.restore(); }
      else text('?', -h * .2, h * .06, h * .55, '#8ef06b');
      if (fresh(info)) l([[-.9, -.5], [.6, -.5]], '#bfffd8', .14);
    },
    portals(h) {
      const {e} = kit(h), a = clock() * 4;
      for (const [x, color] of [[-.55, '#ff9a2e'], [.55, '#3fa9ff']]) { glow(x * h, 0, h, color + '88'); e(x, 0, .42, .95, '#0b0714', 0, .1); ctx.strokeStyle = color; ctx.lineWidth = h * .18; ctx.beginPath(); ctx.ellipse(x * h, 0, h * .42, h * .95, 0, a % TAU, a % TAU + 4.5); ctx.stroke(); }
    },
    cat(h, team) {
      const {e, o, p, l} = kit(h);
      l([[-.55, .65], [-1.05, .3], [-.9 + Math.sin(clock() * 3) * .15, -.3]], '#3a3346', .24);
      e(0, .45, .62, .55, '#3a3346'); o(.05, -.35, .55, '#3a3346');
      for (const side of [-1, 1]) p([[side * .15, -.75], [side * .52, -1.22], [side * .55, -.5]], '#3a3346', .07), e(.05 + side * .23, -.4, .13, .17, '#ffe066', 0, .04), e(.05 + side * .23, -.4, .035, .14, INK, 0, 0);
      o(.05, -.17, .07, '#ff8fa3', 0); text('9', 0, h * .52, h * .6, team.color);
    },
    remote(h, team, info) {
      const {b, o, l} = kit(h);
      ctx.save(); ctx.rotate(-.35);
      b(-.5, -1.05, 1, 2.1, .25, '#2d2736', .1); o(0, -.65, .2, '#e8384f', .06); o(0, -.05, .34, '#677089', .05); o(Math.sin(clock() * 5) * .14, -.05, .14, team.color, .05);
      for (const y of [.45, .72]) for (const x of [-.22, .22]) o(x, y, .1, '#cfd5e6', 0);
      if (fresh(info)) for (const r of [.3, .55]) { ctx.strokeStyle = '#ff5d73'; ctx.lineWidth = h * .1; ctx.beginPath(); ctx.arc(0, -h * 1.05, h * r, -2.4, -.7); ctx.stroke(); }
      ctx.restore();
    },
    wand(h) {
      const {l, p} = kit(h);
      l([[-.9, .9], [.25, -.25]], INK, .34); l([[-.9, .9], [.25, -.25]], '#5b31a8', .2); l([[.02, -.02], [.25, -.25]], '#fff6e0', .22);
      const star = []; for (let i = 0; i < 10; i++) { const a = i * TAU / 10 - Math.PI / 2, r = i % 2 ? .22 : .58; star.push([.48 + Math.cos(a) * r, -.5 + Math.sin(a) * r]); }
      p(star, '#ffe066', .07); for (let i = 0; i < 3; i++) { const u = (clock() + i / 3) % 1; text('✦', h * (-.2 - i * .3), h * (-.8 + u * .9), h * .36, '#ff9ff3'); }
    },
    pausebutton(h) {
      const {o, b} = kit(h);
      o(0, .1, 1, '#454d66', .11); o(0, -.08, .85, fade(0, -h, 0, h, '#8fd0ff', '#2a6fc0'), .09);
      for (const x of [-.36, .12]) b(x, -.52, .24, .88, .07, '#fff', .05);
    },
    scales(h, team) {
      const {l, o, b} = kit(h), tip = Math.sin(clock() * 2) * .16;
      l([[0, -.8], [0, .85]], '#e0a21a', .17); b(-.55, .78, 1.1, .24, .08, '#b97a0c'); l([[-.9, -.6 + tip], [.9, -.6 - tip]], '#ffc933', .14); o(0, -.75, .17, team.color);
      for (const side of [-1, 1]) { const y = -.6 - side * tip; l([[side * .9, y], [side * .9 - .3, y + .6]], '#cfd5e6', .04); l([[side * .9, y], [side * .9 + .3, y + .6]], '#cfd5e6', .04); ctx.beginPath(); ctx.arc(side * h * .9, (y + .6) * h, h * .34, 0, Math.PI); ctx.fillStyle = '#ffc933'; ctx.fill(); ctx.lineWidth = h * .08; ctx.strokeStyle = INK; ctx.stroke(); }
    },
    redbutton(h, team, info) {
      const {b, e, l} = kit(h), down = info.used || fresh(info);
      b(-1.05, .2, 2.1, .75, .12, '#ffc933', .1); for (const x of [-.85, -.25, .35]) l([[x, .9], [x + .45, .26]], INK, .2);
      e(0, .1, .72, .22, '#454d66'); b(-.6, down ? -.15 : -.55, 1.2, down ? .28 : .68, .1, '#d6203a', 0); e(0, down ? -.15 : -.55, .6, .25, '#ff4d5e');
      if (!down) text('✋', h * .85, -h * .7, h * .45, '#fff');
    },
    junk(h) { const {p, o} = kit(h); p([[-1, -.4], [-.2, -1.1], [.9, -.6], [1.1, .5], [.1, 1], [-.9, .7]], '#8d93a8', .18); o(0, 0, .35, '#454d66', .12); },
  });

  // One part centred at (x, y), s pixels to a cell. angle is the body's tilt; dir the way the part faces.
  function part(type, x, y, s, team, angle = 0, dir = 0, info = {}) {
    const h = s / 2, colors = TEAMS[team] ?? NEUTRAL;
    // Super rare parts pulse through the rainbow and wear a star.
    const shine = info.super && ['#ff5d73', '#ffc933', '#4fe0a0', '#5fb3ff', '#d273ff'][Math.floor(performance.now() / 170) % 5];
    if (shine) glow(x, y, s * 1.05, shine + 'ee');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (info.turns) {
      ctx.rotate(dir * Math.PI / 2);
      if (dir === 2) ctx.scale(1, -1);   // keep left-facing parts the right way up
    }
    if (info.flip) ctx.scale(1, -1);
    ctx.lineJoin = 'round';
    if (info.used) ctx.globalAlpha *= .45;   // a once-per-fight part that has had its turn
    SHAPES[type](h, colors, info);
    ctx.restore();
    if (info.used) { ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = s * .09; ctx.beginPath(); ctx.moveTo(x - s * .3, y - s * .3); ctx.lineTo(x + s * .3, y + s * .3); ctx.moveTo(x + s * .3, y - s * .3); ctx.lineTo(x - s * .3, y + s * .3); ctx.stroke(); }
    // Things stuck on from outside.
    if (info.painted) for (const [dx, dy, r] of [[-.2, -.15, .17], [.18, .05, .22], [-.05, .25, .13]]) circle(x + dx * s, y + dy * s, r * s, '#ff4fa3cc');
    if (info.gift) { ctx.save(); ctx.translate(x, y - s * .55); SHAPES.present(s * .24, NEUTRAL, {}); ctx.restore(); text(Math.max(1, Math.ceil(info.gift)), x + s * .32, y - s * .75, s * .4, '#ffe066'); }
    const wear = info.wear ?? 0;
    if (wear > .3) cracks(x, y, s, angle, wear);
    if (shine) { circle(x, y, s * .6, null, s * .1); ctx.lineWidth = s * .055; ctx.strokeStyle = shine; ctx.stroke(); text('★', x + s * .38, y - s * .38, s * .36, '#ffe066'); }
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

  // The plunger line: a taut cord with a suction cup stuck on the far end.
  function cord(x0, y0, x1, y1, s) {
    ctx.strokeStyle = INK; ctx.lineWidth = s * .14; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = s * .06; ctx.stroke();
    ctx.save(); ctx.translate(x1, y1); ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
    polygon([[-s * .2, -s * .08], [s * .08, -s * .34], [s * .08, s * .34], [-s * .2, s * .08]], '#e8384f', 3);
    ctx.restore();
  }

  // ---------- the arenas ----------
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
  const LOOKS = {
    yard:    {sky: ['#1d1440', '#56296b', '#c2506a', '#ff9e57'], far: '#6b2f62', near: '#3d1d47', stands: '#2a1838', sun: ['#fff2b0', '#ff8a5c'], floor: ['#6d6484', '#2a2338'], stripe: '#ffc933'},
    moon:    {sky: ['#03040d', '#0b0f26', '#1b2148', '#343a66'], far: '#585d7a', near: '#3b3f59', stands: '#20233a', sun: ['#9fe0ff', '#2b6fd6'], floor: ['#b9bdd0', '#565a74'], stripe: '#7ef0ff'},
    ice:     {sky: ['#0d2547', '#1d5c86', '#62b3c9', '#d6f4f2'], far: '#8fc6d8', near: '#4f8aa8', stands: '#23506e', sun: ['#ffffff', '#bfeaf5'], floor: ['#e6fbff', '#6fb7d1'], stripe: '#ffffff'},
    hill:    {sky: ['#14263f', '#2f5d6b', '#d98a5f', '#ffd28a'], far: '#4d6b52', near: '#2c4438', stands: '#1c2e2a', sun: ['#fff2b0', '#ffb057'], floor: ['#8a6f55', '#3d2f28'], stripe: '#8ef06b'},
    pinball: {sky: ['#0a0524', '#2a0a55', '#6b127a', '#c2247f'], far: '#3b1170', near: '#240a4a', stands: '#180636', sun: ['#ff9ff3', '#7b2ff7'], floor: ['#4b2a86', '#1a0d38'], stripe: '#ff4fd8'},
    sumo:    {sky: ['#1a0710', '#4a0f1c', '#a3281f', '#ff7a2f'], far: '#5a1a22', near: '#330d16', stands: '#240912', sun: ['#ffe27a', '#ff5a1f'], floor: ['#7a5560', '#33202a'], stripe: '#ffb02e'},
  };
  let seed = 7;
  const still = (a, b) => a + (seed = seed * 16807 % 2147483647) / 2147483647 * (b - a);
  const painted = new Map();
  function scenery(name) {
    if (painted.has(name)) return painted.get(name);
    const look = LOOKS[name];
    seed = 7;
    const sky = layer(() => {
      ctx.fillStyle = fade(0, 0, 0, 800, ...look.sky); ctx.fillRect(-100, -50, 1800, 1000);
      for (let i = 0; i < (name === 'moon' ? 320 : 90); i++) circle(still(-100, 1700), still(-50, name === 'moon' ? 700 : 330), still(.6, 2), `rgba(255,246,224,${still(.2, .8).toFixed(2)})`);
      const [sx, sy, r] = name === 'moon' ? [400, 230, 110] : [1120, 560, 120];
      glow(sx, sy, r * 3.4, look.sun[1] + '66');
      circle(sx, sy, r, fade(0, sy - r, 0, sy + r, ...look.sun));
      if (name === 'moon') for (const [x, y, w] of [[-40, -30, 50], [30, 20, 36], [-10, 60, 26]]) circle(sx + x, sy + y, w, '#4fbf7a99');
      else for (let y = sy - 4; y < sy + 130; y += 26) box(sx - 140, y, 280, (y - sy + 20) / 11, 0, look.sky[2] + '55');
      if (name === 'pinball') {
        ctx.strokeStyle = '#ff4fd844'; ctx.lineWidth = 2;
        for (let x = -100; x < 1800; x += 80) { ctx.beginPath(); ctx.moveTo(800 + (x - 800) * .3, 420); ctx.lineTo(x, 800); ctx.stroke(); }
        for (let y = 430; y < 800; y += (y - 400) / 4) { ctx.beginPath(); ctx.moveTo(-100, y); ctx.lineTo(1700, y); ctx.stroke(); }
      }
    });
    const scrap = layer(() => {
      const heap = (baseY, height, color, step) => {
        ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-100, 900);
        for (let x = -100; x <= 1700; x += step) ctx.lineTo(x, baseY - still(0, height));
        ctx.lineTo(1700, 900); ctx.fill();
        if (name === 'ice' || name === 'moon') return;
        for (let i = 0; i < 60; i++) {
          const x = still(-60, 1660), y = baseY - still(-20, height * .7), r = still(10, 30);
          if (i % 3) box(x, y, r * 2, r, 4, color); else { circle(x, y, r, color); circle(x, y, r * .4, '#ffffff10'); }
        }
      };
      heap(640, name === 'sumo' ? 260 : 140, look.far, name === 'ice' ? 60 : 90);
      if (name === 'yard') for (const [x, tall] of [[230, 430], [1420, 370]]) {
        ctx.strokeStyle = '#4a2352'; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.moveTo(x, 640); ctx.lineTo(x, 640 - tall); ctx.lineTo(x + (x < 800 ? 260 : -260), 640 - tall + 20); ctx.stroke();
        const hook = x + (x < 800 ? 220 : -220);
        ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hook, 655 - tall); ctx.lineTo(hook, 760 - tall); ctx.stroke();
        circle(hook, 780 - tall, 30, '#4a2352');
      }
      heap(720, 110, look.near, 60);
    });
    const stands = layer(() => {
      box(-100, 660, 1800, 260, 0, look.stands);
      for (let x = -80; x < 1700; x += 190) box(x, 655, 10, 150, 3, '#150d22');
      box(-100, 772, 1800, 14, 0, '#150d22');
    });
    painted.set(name, [sky, scrap, stands]);
    return painted.get(name);
  }

  function background(time, zoom = 1, camX = 800, excitement = 0, name = 'yard') {
    const [sky, scrap, stands] = scenery(name);
    // top: the empty rows at the head of a layer, which are not worth blending every frame.
    const drift = (depth, image, top = 0) => {
      const k = 1 + (zoom - 1) * depth;
      ctx.drawImage(image, 0, top, 1800, 1000 - top, 800 - 900 * k - (camX - 800) * depth, 800 - (850 - top) * k, 1800 * k, (1000 - top) * k);
    };
    drift(.05, sky);
    drift(.12, scrap, 200);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const [x, phase] of [[180, 0], [1420, 2.4]]) {
      const lean = Math.sin(time * .7 + phase) * 260;
      polygon([[x, -40], [x + lean - 130, 760], [x + lean + 130, 760]], '#fff2b012');
    }
    ctx.restore();
    drift(.22, stands, 700);
    const k = 1 + (zoom - 1) * .22;
    for (let i = 0; i < 74; i++) {
      const x = 800 + (i * 23.5 - 850 + (i % 3) * 7) * k - (camX - 800) * .22, hop = Math.max(0, Math.sin(time * (5 + i % 4) + i * 1.7)) * (3 + excitement * 18);
      const y = 800 - (58 - (i % 2) * 22) * k - hop, color = ['#ff6b81', '#4fe0a0', '#5fb3ff', '#ffc933', '#a874ff'][i * 7 % 5];
      box(x - 9 * k, y, 18 * k, 34 * k, 8, '#1f1230');
      circle(x, y - 5 * k, 9 * k, '#1f1230');
      if (i % 9 === 0) { box(x, y - 40 * k, 3, 38 * k, 1, '#150d22'); polygon([[x + 3, y - 40 * k], [x + 30 * k, y - 32 * k + Math.sin(time * 6 + i) * 4], [x + 3, y - 24 * k]], color); }
    }
  }

  // The floor, its fixed bumpers and the closing walls, in arena pixels. solid is the stretch you can stand on.
  function floor(y, walls, width, name, solid, statics, time) {
    const look = LOOKS[name], lava = name === 'sumo';
    const [from, to] = lava ? solid : [-200, width + 200];
    if (lava) {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#c2281a', '#ff6a1f', '#ffc233'][i];
        ctx.beginPath(); ctx.moveTo(-200, y + 300);
        for (let x = -200; x <= width + 200; x += 40) ctx.lineTo(x, y + 66 + i * 26 + Math.sin(x / 90 + time * (2 + i) + i * 2) * (12 - i * 2));
        ctx.lineTo(width + 200, y + 300); ctx.fill();
      }
      for (let i = 0; i < 16; i++) { const t = (time * .5 + i * .37) % 1; circle((i * 263 + Math.floor(time * .5 + i * .37) * 97) % width, y + 90 - t * 60, (1 - t) * 9, '#ffd54a'); }
    }
    const depth = lava ? 56 : 300;
    box(from, y, to - from, depth, lava ? 10 : 0, fade(0, y, 0, y + 110, ...look.floor), lava ? 5 : 0);
    box(from, y, to - from, 12, 0, INK);
    for (let x = from; x < to - 40; x += 64) polygon([[x + 14, y + 12], [x + 46, y + 12], [x + 28, y + 30], [x - 4, y + 30]], look.stripe);
    box(from, y + 30, to - from, 5, 0, INK);
    for (let x = from + 10; x < to - 20; x += 100) {
      if (name === 'ice') polygon([[x, y + 40], [x + 14, y + 40], [x - 18, y + 100], [x - 28, y + 100]], '#ffffff66');
      else if (name === 'moon') { ctx.beginPath(); ctx.ellipse(x + 30, y + 62, 22, 8, 0, 0, TAU); ctx.fillStyle = '#00000033'; ctx.fill(); }
      else circle(x, y + 46, 5, INK);
    }
    for (const rock of statics) {
      const x = rock.x, ry = rock.y, r = rock.r;
      ctx.save();
      if (name === 'pinball') {
        glow(x, ry, r * 1.7, '#ff4fd866');
        circle(x, ry, r, fade(x - r, ry - r, x + r, ry + r, '#ff9ff3', '#7b2ff7'), 6);
        circle(x, ry, r * .6, '#fff6e0', 5);
        circle(x, ry, r * .3, (time * 4 | 0) % 2 ? '#ffe066' : '#ff5d73', 4);
      } else {
        ctx.beginPath(); ctx.rect(-200, -200, 2000, y + 200); ctx.clip();
        circle(x, ry, r, fade(0, ry - r, 0, y, '#8a7a62', '#4a3b30'), 6);
        for (let i = 0; i < 14; i++) { const a = -Math.PI / 2 + (i - 7) * .11, d = r - 16 - (i % 3) * 20; circle(x + Math.cos(a) * d, ry + Math.sin(a) * d, 6 + (i % 4) * 3, i % 2 ? '#b9a98a' : '#5a6b7a', 2.5); }
      }
      ctx.restore();
    }
    for (const side of [0, 1]) {
      if (lava) break;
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
    word(value, x, y, color, size = 46) { add({kind: 'word', x: Math.max(size * 3, Math.min(1600 - size * 3, x)), y, vx: random(-30, 30), vy: -90, life: .9, value, color, size, a: random(-.25, .25)}); },
    bolt(x, y, x1, y1) {
      const points = Array.from({length: 9}, (_, i) => [x + (x1 - x) * i / 8 + (i && i < 8 ? random(-22, 22) : 0), y + (y1 - y) * i / 8 + (i && i < 8 ? random(-22, 22) : 0)]);
      add({kind: 'bolt', x, y, vx: 0, vy: 0, life: .28, points});
    },
    beam(x, y, x1, y1, color = '#ff3d7f') { add({kind: 'beam', x, y, vx: 0, vy: 0, life: .35, x1, y1, color}); },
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
        else if (b.kind === 'bolt') {
          ctx.lineJoin = 'round';
          for (const [w, color] of [[14, '#3fd9ff66'], [5, '#e8fdff']]) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); b.points.forEach(([px, py], i) => ctx[i ? 'lineTo' : 'moveTo'](px, py)); ctx.stroke(); }
        }
        else if (b.kind === 'beam') {
          for (const [w, color] of [[34, b.color + '55'], [14, b.color], [5, '#ffffff']]) { ctx.strokeStyle = color; ctx.lineWidth = w * (.4 + left); ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x1, b.y1); ctx.stroke(); }
        }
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

  // The newer fifty each tell their own two-second story. g: the box, its helpers and the clock.
  const STORY = {
    mattress(g) { const d = g.t < .6 ? g.x + g.w * .45 - g.t * g.w * .6 : g.x + g.s * .7 + (g.t - .6) * g.w * .3; g.show(g.x - g.s * .4, g.mid); g.dummy(d, 0); g.say(g.t > .6 && g.t < 1.4, 'FLUMP', g.x, g.top); },
    bubblewrap(g) { const n = Math.min(6, Math.floor(g.time * 3) % 7); g.show(g.x - g.s * .4, g.mid, {bubbles: 6 - n}); g.prop('shot', g.x + g.w * .35 - (g.time * 3 % 1) * g.w * .5, g.mid); g.burst(g.x, g.mid, g.time * 3 % 1 - .6, '#e8fdff'); },
    trolley(g) { const back = g.t > 1.4, at = g.x - g.w * .3 + (back ? 1.4 - (g.t - 1.4) : g.t) * g.w * .4; g.show(at, g.floor - g.s * .5, {spin: at / 8, since: g.t > 1 && g.t < 1.4 ? 0 : 9}); g.say(g.t > 1 && g.t < 1.4, 'squeak!', at, g.top); },
    umbrella(g) { const y = g.y - g.h * .4 + Math.min(1, g.t / 1.6) * (g.mid - g.y + g.h * .4); g.show(g.x, y - g.s * .6); g.dummy(g.x, y - g.mid + g.s * .2); g.prop('beach', g.x + g.s * (g.t < .7 ? 0 : (g.t - .7) * 3), y - g.s * (g.t < .7 ? 2.6 - g.t * 2 : 1.2 + (g.t - .7) * 2), .5); },
    stabiliser(g) { const tip = g.t < .5 ? g.t * 2.4 : Math.max(0, 1.2 * Math.cos((g.t - .5) * 9) * (1.3 - g.t)); g.tilted(g.x, g.mid, tip, () => { g.dummy(g.x, -g.s * .3); g.show(g.x, g.floor - g.s * .35, {spin: g.time * 6}); }); },
    paintballoon(g) { g.show(g.px, g.mid); if (g.on && g.fired < .5) g.prop('splat', g.px + g.fired * 2 * (g.far - g.px), g.mid - Math.sin(g.fired * TAU) * g.s * .6); g.dummy(g.far); if (g.fired > .5) g.blot(g.far, g.mid); g.say(g.fired > .7, '+50%', g.far, g.top); },
    lunch(g) { const ate = g.on; g.show(g.x - g.s * .9, g.mid, {used: ate}); g.bar(g.x + g.s * .8, g.mid - g.s, ate ? Math.min(.75, .3 + g.fired) : .3); g.say(ate && g.fired < 1, '+45', g.x + g.s * .8, g.top, '#7dffb0'); },
    whoopee(g) { const d = g.t < .6 ? g.x + g.w * .45 - g.t * g.w * .6 : g.x + g.s + (g.t - .6) * g.s; g.show(g.x - g.s * .2, g.mid, {since: g.t - .6}); g.dummy(d); if (g.t > .6) for (let i = 0; i < 6; i++) circle(g.x + Math.cos(i * 2) * g.s + g.s, g.mid + Math.sin(i * 3 + g.time) * g.s * .5, g.s * .45, '#9ad14b66'); },
    parkingboot(g) { g.dummy(g.x, -g.s * .3); g.prop('wheel', g.x - g.s * .5, g.floor - g.s * .35, .75, g.t < .8 ? g.time * 9 : 0); g.show(g.x + (g.t < .8 ? g.w * .4 * (1 - g.t / .8) : 0) - g.s * .35, g.floor - g.s * .35); g.say(g.t > .9, 'CLUNK', g.x, g.top); },
    boatanchor(g) { const hit = g.t > 1; g.show(g.px + g.s, g.mid + g.s * .1, {anchored: g.on}); g.dummy(hit ? g.px + g.s * 2 + (g.t - 1) * g.w * .45 : g.far - (g.far - g.px - g.s * 2) * g.t); g.burst(g.px + g.s * 1.5, g.mid, g.t - 1); },
    gnome(g) { g.show(g.far, g.mid); g.prop('cannon', g.px, g.mid, 1); g.dummy(g.x); if (g.t > .6 && g.t < 1.2) g.prop('shot', g.px + g.s + (g.t - .6) / .6 * (g.far - g.px - g.s), g.mid - g.s * .2); g.burst(g.far, g.mid, g.t - 1.2); g.say(g.t < .7, 'OI!', g.far, g.top); },
    extinguisher(g) { g.show(g.x - g.s * .6, g.mid); g.dummy(g.x + g.s * .9); if (!g.on || g.fired < .3) { g.prop('trap', g.x + g.s * .9, g.mid - g.s * .5, .6); g.blot(g.x + g.s * .9, g.mid); } if (g.on && g.fired < .6) for (let i = 0; i < 8; i++) circle(g.x - g.s * .2 + g.fired * g.s * 3 + Math.cos(i) * g.s * .5, g.mid + Math.sin(i * 2) * g.s * .5, g.s * .25, '#f4f6ffcc'); },
    sandbag(g) { const full = 1 - g.t / 2, at = g.x - g.w * .3 + g.t * g.t * g.w * .16; g.show(at, g.mid, {full}); for (let i = 0; i < 9; i++) if (i < g.t * 5) circle(g.x - g.w * .3 + (i / 5) ** 2 * g.w * .16, g.floor - g.s * .06, g.s * .09, '#f2d39b'); g.say(g.t < .6, 'HEAVY', at, g.top); g.say(g.t > 1.4, 'light!', at, g.top); },
    tape(g) { g.show(g.x - g.s * .6, g.mid); g.block(g.x + g.s * .5, g.mid); if (g.t < 1) cracks(g.x + g.s * .5, g.mid, g.s, 0, g.t); else { box(g.x + g.s * .1, g.mid - g.s * .18, g.s * .8, g.s * .3, 3, '#cfd5e6', 2); } g.burst(g.x + g.s, g.mid, g.t - 1); },
    crate(g) { if (g.t < .9) g.show(g.x + Math.sin(g.time * 40) * g.t * 2, g.mid); else { const pick = ['cannon', 'saw', 'duck', 'clock', 'goose'][Math.floor(g.time / 2) % 5]; g.prop(pick, g.x, g.mid, 1.1); g.burst(g.x, g.mid, g.t - .9, '#ff9ff3'); g.say(true, '!!', g.x, g.top); } },
    airhorn(g) { g.show(g.px, g.mid, {since: g.fired}); g.dummy(g.on ? g.far - g.s + Math.min(1, g.fired) * g.w * .22 : g.far - g.t * g.w * .25, 0, g.on ? Math.sin(g.time * 20) * .2 : 0); g.say(g.on, '⇄', g.far, g.top, '#ff7b7b'); },
    hamster(g) { const at = g.x - g.w * .38 + (g.t / 2) ** 2 * g.w * .76; g.show(at, g.floor - g.s * .6, {spin: g.t * g.t * 9}); for (let i = 1; i <= Math.floor(g.t * 2); i++) g.stripe(at - g.s * (.6 + i * .25), g.floor - g.s * (.2 + i * .2)); },
    racket(g) { g.show(g.px, g.mid, {swat: g.t > .6 && g.t < 1.1}); g.dummy(g.far, 0, g.t > 1.6 ? g.t - 1.6 : 0); g.prop('shot', g.t < .8 ? g.far - g.t / .8 * (g.far - g.px - g.s * .7) : g.px + g.s * .7 + (g.t - .8) / .8 * (g.far - g.px - g.s), g.mid - g.s * .2); g.burst(g.far, g.mid, g.t - 1.6); },
    espresso(g) { const at = g.x - g.w * .35 + (g.t < .5 ? g.t * g.w * .1 : g.w * .05 + Math.min(1, g.t - .5) * g.w * .55); g.prop('wheel', at, g.floor - g.s * .5, 1, at / 5); g.show(at, g.floor - g.s * 1.45); if (g.t > .5 && g.t < 1.5) for (let i = 0; i < 3; i++) g.stripe(at - g.s * (1 + i * .3), g.floor - g.s * (.4 + i * .3)); },
    mousetrap(g) { const snap = g.t > .9; g.show(g.x - g.s * .6, g.floor - g.s * .45, {cooling: snap ? 1 : 0}); g.dummy(snap ? g.x + g.s * .3 + (g.t - .9) * g.w * .2 : g.x + g.w * .42 - g.t / .9 * (g.w * .42 - g.s * .3), snap ? -Math.sin(Math.min(1, g.t - .9) * Math.PI) * g.s : 0, snap ? (g.t - .9) * 5 : 0); g.say(snap && g.t < 1.5, 'SNAP!', g.x, g.top, '#ff5d5d'); },
    vacuum(g) { g.show(g.px, g.mid, {stored: g.on ? 0 : Math.min(3, Math.floor(g.t * 8))}); g.dummy(g.far, 0, g.fired > .35 ? g.fired * 3 : 0); for (let i = 0; i < 3; i++) { const u = g.on ? g.fired / .35 : g.t * 2.6 - i * .3; if (u > 0 && u < 1) g.prop('junk', g.on ? g.px + g.s + u * (g.far - g.px - g.s) : g.far - u * (g.far - g.px - g.s), g.mid + (i - 1) * g.s * (g.on ? u : 1 - u) * .7, 1, u * 7); } g.burst(g.far, g.mid, g.fired - .35); },
    sock(g) { const at = g.x - g.w * .3 + Math.min(1.2, g.t) * g.w * .34; g.show(at, g.mid, {charge: g.t < 1.2 ? g.t / 1.2 : 0}); g.dummy(g.far, 0, g.t > 1.2 ? Math.sin(g.time * 50) * .2 : 0); g.zig(g.t > 1.2 && g.t < 1.6, at + g.s * .4, g.far, g.mid, '#ffe066'); },
    trampoline(g) { g.prop('trampoline', g.x, g.floor - g.s * .35, 1.3); const u = (g.time % 1), up = Math.sin(u * Math.PI); g.dummy(g.x, -up * g.h * .45 - g.s * .2, u * TAU * (Math.floor(g.time) % 2)); },
    recycler(g) { g.show(g.x - g.s * .8, g.mid); if (g.t < .8) g.block(g.x + g.s, g.mid); else { g.burst(g.x + g.s, g.mid, g.t - .8); g.say(g.t > 1, '+30', g.x - g.s * .8, g.top, '#7dffb0'); g.say(g.t > .9 && g.t < 1.5, '♻', g.x, g.mid - g.s * (g.t - .9), '#7dffb0'); } },
    pepper(g) { g.show(g.px, g.mid); const k = g.on ? Math.floor(g.fired / .4) : 0, jerk = g.on && g.fired % .4 < .15 && k < 3; g.dummy(g.far - g.s + Math.min(3, k) * g.s * .5 + (jerk ? g.s * .2 : 0), jerk ? -g.s * .2 : 0); g.say(jerk, 'ACHOO!', g.far, g.top); if (g.on && g.fired < .3) for (let i = 0; i < 6; i++) circle(g.px + g.s + g.fired * (g.far - g.px) * 3 + i * 3, g.mid - g.s * .3 + (i % 3) * 7, g.s * .07, '#b9a9c4'); },
    ejector(g) { const go = Math.max(0, g.t - .8); g.bar(g.x - g.w * .3, g.y - g.h * .35, g.t < .8 ? .7 - g.t * .6 : .22); g.show(g.x - go * g.w * .25, g.mid - Math.sin(Math.min(1, go) * Math.PI * .8) * g.h * .45, {used: go > 1}); g.dummy(g.t < .8 ? g.far - g.t * g.w * .2 : g.far - .16 * g.w - go * g.s); },
    windup(g) { const go = g.t > 1.2, at = go ? g.px + (g.t - 1.2) * g.w * .9 : g.px; g.prop('wheel', at, g.floor - g.s * .5, 1, at / 5); g.show(at, g.floor - g.s * 1.45, {wound: go ? 0 : g.t / 1.2}); g.say(!go, 'tick tick', g.px + g.s, g.top); g.say(go, 'ZOOM!', g.x, g.top); },
    kickme(g) { const go = Math.max(0, g.t - .7); g.dummy(g.x + go * g.w * .55, -Math.sin(Math.min(1, go) * Math.PI) * g.s, go * 9); g.show(g.x + go * g.w * .55, g.mid - Math.sin(Math.min(1, go) * Math.PI) * g.s - g.s * .1); g.prop('glove', g.x - g.s * 2 + Math.min(.7, g.t) * g.s * 1.4, g.mid, 1); g.burst(g.x - g.s * .5, g.mid, g.t - .7); },
    dice(g) { const roll = [6, 2, 5, 1][Math.floor(g.time / 2) % 4]; g.show(g.px, g.mid, {since: g.fired < .5 && g.on ? g.fired : 9, roll}); g.dummy(g.far, 0, g.fired > .6 && roll > 1 ? (g.fired - .6) * roll : 0); g.say(g.fired > .5, roll, g.x, g.top, roll === 1 ? '#ff5d5d' : '#ffe066', 1.1); if (roll > 1) g.burst(g.far, g.mid, g.fired - .6); else g.burst(g.px, g.mid, g.fired - .6, '#ff5d5d'); },
    gum(g) { g.show(g.x - g.s * .8, g.mid); const u = g.on ? Math.min(1, g.fired * 2) : 0; g.block(g.x + g.s * 2 - u * g.s * 1.6, g.floor - g.s * .5 - u * (g.floor - g.mid - g.s * .5), (1 - u) * 1.4); if (g.on && u < 1) g.line(g.x - g.s * .6, g.mid - g.s * .3, g.x + g.s * 2 - u * g.s * 1.6, g.mid, '#ff8fd0'); g.burst(g.x + g.s * .4, g.mid, g.fired - .5, '#ff8fd0'); },
    helium(g) { g.show(g.px, g.mid); if (g.on && g.fired < .4) g.prop('gas', g.px + g.s + g.fired / .4 * (g.far - g.px - g.s), g.mid); const light = g.fired > .4; g.dummy(g.far, light ? -Math.abs(Math.sin((g.fired - .4) * 3)) * g.h * .38 : 0, light ? (g.fired - .4) * 4 : 0); g.say(light, 'squeak!', g.far, g.top, '#bff4ff'); },
    voodoo(g) { g.show(g.px, g.mid, {since: g.fired}); g.dummy(g.far); g.prop('core', g.far + g.s, g.mid - g.s, .55); if (g.on && g.fired % .5 < .25) { g.line(g.px + g.s * .5, g.mid - g.s * .4, g.far + g.s, g.mid - g.s, '#d273ff'); g.burst(g.far + g.s, g.mid - g.s, g.fired % .5, '#d273ff'); } },
    present(g) { g.show(g.px - g.s * .3, g.mid); const u = g.on ? Math.min(1, g.fired * 2.5) : 0, jumped = g.t > 1.2; g.dummy(g.far); g.dummy(g.x - g.s * .1); if (g.t < 1.6 && g.on) g.prop('gift', u < 1 ? g.px + u * (g.far - g.px) : jumped ? g.x - g.s * .1 : g.far, g.mid - g.s * .7); g.burst(g.x, g.mid - g.s * .5, g.t - 1.6, '#d5bcff'); g.say(jumped && g.t < 1.6, '!', g.x, g.top); },
    bricks(g) { g.show(g.px, g.mid); const n = g.on ? Math.min(3, Math.floor(g.fired * 9) + 1) : 0; for (let i = 0; i < n; i++) g.prop('brick', g.x - g.s * .3, g.floor - g.s * (.4 + i * .8), .8); g.dummy(g.far); if (g.t > .9) g.prop('shot', g.t < 1.4 ? g.far - (g.t - .9) / .5 * (g.far - g.x - g.s * .2) : g.x + g.s * .2 + (g.t - 1.4) * g.s * 3, g.mid - (g.t > 1.4 ? (g.t - 1.4) * g.h * .6 : 0)); g.burst(g.x, g.mid, g.t - 1.4); },
    snowglobe(g) { g.show(g.px, g.mid); g.dummy(g.far + (g.on ? Math.sin(g.fired * 6) * g.s : 0), 0, g.on ? Math.sin(g.fired * 6) * .25 : 0); if (g.on) { box(g.x - g.w / 2, g.floor, g.w, g.s * .3, 0, '#bff4ff'); for (let i = 0; i < 16; i++) circle(g.x - g.w / 2 + (i * 53 % 100) / 100 * g.w, g.y - g.h / 2 + ((g.time * .5 + i * .13) % 1) * g.h * .75, g.s * .07, '#fff'); } },
    opera(g) { g.show(g.px, g.mid, {since: g.fired % .2}); const broke = g.fired > .7; if (g.on && g.fired < 1) for (let i = 0; i < 3; i++) { ctx.strokeStyle = '#ff9ff3'; ctx.lineWidth = g.s * .08; ctx.beginPath(); ctx.arc(g.px, g.mid, g.s * (.8 + ((g.fired * 2 + i / 3) % 1) * 4), -.5, .5); ctx.stroke(); } if (!broke) { g.block(g.far, g.mid); cracks(g.far, g.mid, g.s, 0, .9); } else for (let i = 0; i < 5; i++) { const a = i * 1.26, r = (g.fired - .7) * g.s * 5; polygon([[g.far + Math.cos(a) * r, g.mid + Math.sin(a) * r], [g.far + Math.cos(a) * r + g.s * .2, g.mid + Math.sin(a) * r + g.s * .05], [g.far + Math.cos(a) * r, g.mid + Math.sin(a) * r + g.s * .25]], '#bff4ff', 2); } },
    piggy(g) { const spent = g.on; g.show(g.px + g.s * .2, g.mid, {fat: spent ? 0 : Math.max(0, g.t * 2)}); g.dummy(g.far, 0, g.fired > .4 ? (g.fired - .4) * 3 : 0); if (spent && g.fired < .45) for (const lane of [-.5, 0, .5]) g.prop('coin', g.px + g.s + g.fired / .45 * (g.far - g.px - g.s), g.mid + lane * g.s * g.fired * 2); g.burst(g.far, g.mid, g.fired - .45, '#ffc933'); },
    dryer(g) { const a = g.on && g.fired < 1 ? g.fired * 22 : 0, at = g.px + g.s + (g.on ? Math.min(1, g.fired * 2) * g.s * .8 : 0); g.tilted(at, g.mid - (a ? g.s * .7 : 0), a, () => { g.show(at, g.mid - (a ? g.s * .7 : 0), {spinning: Boolean(a)}); g.prop('spike', at + g.s * .9, g.mid - (a ? g.s * .7 : 0), .8); }); g.dummy(g.far - g.s * .6 + (g.fired > .4 ? (g.fired - .4) * g.w * .3 : 0), 0, g.fired > .4 ? (g.fired - .4) * 7 : 0); g.burst(g.far - g.s, g.mid, g.fired - .4); },
    porcupine(g) { const n = g.t > .7; g.show(g.x, g.mid, {shed: n ? 2 : 0}); g.prop('shot', g.x - g.w * .45 + Math.min(.7, g.t) / .7 * (g.w * .45 - g.s * .6), g.mid, n ? 0 : 1); if (n && g.t < 1.3) for (let i = 0; i < 8; i++) { const a = i * TAU / 8, r = g.s * .8 + (g.t - .7) * g.w * .6; g.prop('quill', g.x + Math.cos(a) * r, g.mid + Math.sin(a) * r, 1, a); } },
    treadmill(g) { g.show(g.px - g.s * .2, g.mid); if (g.on) { box(g.x - g.s * .5, g.floor - g.s * .1, g.w * .45, g.s * .25, 4, '#2d2736', 2); for (let i = 0; i < 4; i++) g.say(true, '›', g.x - g.s * .2 + ((g.time + i / 4) % 1) * g.w * .4, g.floor, '#ffc933', .6); } g.dummy(g.x + (g.on ? Math.min(1, g.fired / 1.3) * g.w * .35 : 0), -g.s * .15); },
    crashdummy(g) { g.prop('core', g.x - g.s * .9, g.mid); g.show(g.x + g.s * .1, g.mid, {thumbed: g.t > 1 ? 1 : 0}); g.prop('shot', g.t < .9 ? g.x + g.w * .45 - g.t / .9 * (g.w * .45 - g.s * .6) : g.x + g.s * .6 + (g.t - .9) * g.w * .3, g.mid - Math.max(0, g.t - .9) * g.h * .5); g.burst(g.x + g.s * .5, g.mid, g.t - .9); g.say(g.t > 1, '½', g.x - g.s * .9, g.top, '#7dffb0'); },
    jackbox(g) { const pop = g.t > 1.1; g.show(g.x - g.s * .6, g.mid + g.s * .15, {since: pop ? g.t - 1.1 : 9}); g.dummy(pop ? g.x + g.s * .6 + (g.t - 1.1) * g.w * .35 : g.x + g.s * .9, pop ? -Math.sin(Math.min(1, g.t - 1.1) * Math.PI) * g.h * .3 : 0, pop ? (g.t - 1.1) * 7 : 0); g.say(!pop, '♪ ♫', g.x - g.s * .6, g.top - (g.t % .4) * 10); },
    copier(g) { g.prop('airhorn', g.far, g.mid, 1); g.show(g.px + g.s * .3, g.mid, {since: g.fired, copied: g.t > .3 ? 'airhorn' : null}); if (g.t < .45) g.say(true, 'PARP', g.far, g.top); if (g.fired > .3) g.say(true, 'PARP', g.px, g.top, '#8ef06b'); if (g.t > .3 && g.t < .5) g.line(g.far, g.mid - g.s * .6, g.px, g.mid - g.s * .6, '#8ef06b'); },
    portals(g) { g.show(g.x, g.y - g.h * .28); if (!g.on) { g.dummy(g.far); return; } for (const [at, color] of [[g.px, '#ff9a2e'], [g.far + g.s, '#3fa9ff']]) { ctx.beginPath(); ctx.ellipse(at, g.mid - g.s * .2, g.s * .35, g.s * .8, 0, 0, TAU); ctx.fillStyle = '#0b0714'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = g.s * .14; ctx.stroke(); } const u = g.fired % 1; g.prop('shot', u < .5 ? g.px + g.s * 1.6 - u * 2 * g.s * 1.6 : g.far + g.s - (u - .5) * 2 * g.s * 2, g.mid - g.s * .2); g.dummy(g.x); },
    cat(g) { const dead = g.t > .8, back = g.t > 1.2; g.prop('core', g.x, g.mid, dead && !back ? .6 : 1, 0, {dead: dead && !back, hurt: dead && !back}); if (!back) g.show(g.x - g.s * 1.1, g.mid); else { ctx.globalAlpha = Math.max(0, 1 - (g.t - 1.2)); g.show(g.x - g.s * 1.1, g.mid - (g.t - 1.2) * g.h * .6); g.say(true, '😇', g.x - g.s * 1.1, g.mid - (g.t - .6) * g.h * .6); ctx.globalAlpha = 1; } g.burst(g.x, g.mid, g.t - 1.2, '#ffe066'); },
    remote(g) { g.show(g.px, g.mid, {since: g.fired % .3}); const swing = g.on ? Math.sin(g.fired * 7) * g.w * .16 : 0; g.dummy(g.x + g.w * .18 + swing, -g.s * .3); g.prop('wheel', g.x + g.w * .18 + swing, g.floor - g.s * .35, .7, swing / 6); g.say(g.on, '🎮', g.px, g.top); g.say(g.on, '?!', g.x + g.w * .18 + swing, g.top, '#ff7b7b'); },
    wand(g) { g.show(g.px, g.mid); const bird = g.on && g.fired < 1.2; g.prop(bird ? 'chicken' : 'cannon', g.far, g.mid - (bird ? Math.abs(Math.sin(g.time * 9)) * g.s * .3 : 0), 1); g.burst(g.far, g.mid, g.fired, '#ff9ff3'); g.burst(g.far, g.mid, g.fired - 1.2, '#ff9ff3'); g.say(bird, 'BWAK?', g.far, g.top); },
    pausebutton(g) { const held = g.on && g.fired < 1, clock = g.on ? (g.fired < 1 ? .5 : .5 + g.fired - 1) : g.t; g.show(g.px, g.mid); g.dummy(g.far, -g.s * .6 - Math.sin(clock * 3) * g.s * .5, clock * 3); g.prop('shot', g.x - g.s + clock * g.w * .3, g.mid - g.s * .7); if (held) { box(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h, 0, '#8fd0ff30'); for (const dx of [-.4, .1]) box(g.x + dx * g.s, g.y - g.h * .4, g.s * .3, g.s * .9, 3, '#fff6e0', 2); } },
    scales(g) { const u = g.on ? Math.min(1, g.fired * 1.5) : 0; g.show(g.x, g.mid - g.s * .3, {used: g.fired > 1}); g.prop('core', g.px - g.s * .3, g.mid, .8); g.prop('core', g.far + g.s * .3, g.mid, .8); g.bar(g.px - g.s * .3, g.mid - g.s, .2 + u * .4); g.bar(g.far + g.s * .3, g.mid - g.s, 1 - u * .4); },
    redbutton(g) { const down = g.on; g.show(g.x, g.mid, {used: down && g.fired > .5, since: down ? g.fired : 9}); g.prop('glove', g.x, g.y - g.h * .35 + Math.min(.5, g.t) * g.h * .45 - (down ? g.fired * g.h * .5 : 0), .7, Math.PI / 2); if (down) { if (g.fired < .2) box(g.x - g.w / 2, g.y - g.h / 2, g.w, g.h, 0, '#ff4d5e88'); for (const [i, mark] of ['✹', '↯', '⇅', '?'].entries()) g.say(true, mark, g.x + Math.cos(g.time * 5 + i * 1.6) * g.w * .36, g.mid + Math.sin(g.time * 5 + i * 1.6) * g.h * .25, ['#ff5d73', '#ffe066', '#7ef0ff', '#8ef06b'][i]); } },
  };

  // ---------- the how-it-works loop ----------
  // A two-second cartoon of one part doing its job, in a w by h box centred on (x, y).
  function demo(type, x, y, w, h, time, turns, boosted) {
    const s = h * .26, t = time % 2, fired = t - .5, on = fired >= 0, floor = y + h * .3, px = x - w * .24, mid = floor - s * .5;
    const dummy = (dx, dy = 0, spin = 0) => { ctx.save(); ctx.translate(dx, mid + dy); ctx.rotate(spin); plate(s / 2, ['#8d93a8', '#565d73']); eyes(s / 2, {dead: on && fired < .8, look: -1}); ctx.restore(); };
    const show = (cx, cy, info = {}) => part(type, cx, cy, s, 0, 0, 0, {turns, super: boosted, since: on ? fired : 9, ...info});
    const burst = (bx, by, age, color = '#ffe066') => { if (age < 0 || age > .35) return; for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.strokeStyle = color; ctx.lineWidth = s * .09; ctx.beginPath(); ctx.moveTo(bx + Math.cos(a) * s * (.2 + age), by + Math.sin(a) * s * (.2 + age)); ctx.lineTo(bx + Math.cos(a) * s * (.45 + age * 2), by + Math.sin(a) * s * (.45 + age * 2)); ctx.stroke(); } };
    const far = x + w * .26, knock = from => on && fired > from ? Math.min(1, (fired - from) * 3) * Math.max(0, 1 - (fired - from - .6) * 2) : 0;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h * .1); ctx.clip();
    box(x - w / 2, y - h / 2, w, h, 0, '#1a1230');
    box(x - w / 2, floor, w, h, 0, '#3a2b58');
    if (STORY[type]) {
      const top = y - h * .36;
      STORY[type]({x, y, w, h, s, t, time, fired, on, floor, px, mid, far, top, dummy, show, burst,
        // Another part's drawing, k times the size.
        prop: (what, cx, cy, k = 1, angle = 0, info = {}) => { if (k > 0) part(what, cx, cy, s * k, 0, angle, 0, {turns: false, ...info}); },
        say: (when, words, cx, cy, color = '#fff6e0', k = .45) => { if (when) text(words, cx, cy, s * k * 1.4, color); },
        tilted: (cx, cy, angle, draw) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); ctx.translate(-cx, -cy); draw(); ctx.restore(); },
        block: (cx, cy, angle = 0) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle); plate(s / 2, ['#8d93a8', '#565d73']); ctx.restore(); },
        bar: (cx, cy, full) => { box(cx - s * .6, cy, s * 1.2, s * .22, 4, '#3a2b48', 2); box(cx - s * .6, cy, s * 1.2 * Math.max(0, Math.min(1, full)), s * .22, 4, full < .35 ? '#ff5d5d' : '#8ef06b'); },
        blot: (cx, cy) => { for (const [dx, dy, r] of [[-.2, -.15, .17], [.18, .05, .22], [-.05, .25, .13]]) circle(cx + dx * s, cy + dy * s, r * s, '#ff4fa3cc'); },
        stripe: (cx, cy) => { box(cx - s * .3, cy, s * .45, s * .07, 3, '#ffffffaa'); },
        line: (x0, y0, x1, y1, color) => { ctx.strokeStyle = color; ctx.lineWidth = s * .1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); },
        zig: (when, x0, x1, cy, color) => { if (!when) return; ctx.strokeStyle = color; ctx.lineWidth = s * .1; ctx.beginPath(); ctx.moveTo(x0, cy); for (let i = 1; i <= 6; i++) ctx.lineTo(x0 + (x1 - x0) * i / 6, cy + (i < 6 ? random(-s, s) * .35 : 0)); ctx.stroke(); }});
    } else if (['wheel', 'monster', 'slick', 'studded'].includes(type)) {
      const at = x + Math.sin(time * Math.PI) * w * .28;
      show(at, floor - s * (type === 'monster' ? .72 : .5), {spin: at / (s * .5)});
    } else if (type === 'balloon' || type === 'propeller') {
      const lift = type === 'balloon' ? .5 - Math.cos(time * Math.PI) * .5 : on ? Math.max(0, Math.sin(Math.min(1, fired / 1.3) * Math.PI)) : 0;
      show(x, mid - lift * h * .36, {hover: on && fired < 1.2});
    } else if (type === 'rocket') {
      const go = on ? Math.min(1, fired * 1.1) : 0;
      show(px + go * w * .45, mid, {thrust: on && fired < .9});
    } else if (type === 'spring') {
      show(x, mid - (on && fired < .8 ? Math.sin(fired / .8 * Math.PI) * h * .36 : 0));
    } else if (type === 'frame' || type === 'armor' || type === 'shield') {
      show(x - w * .1, mid);
      if (type === 'shield' && on && fired < 1.2) circle(x - w * .1, mid, s * .95, '#7ef0ff40', 3);
      const hit = .75, sx = t < hit ? x + w * .5 - (t / hit) * w * .52 : x - w * .1 + s + (t - hit) * w * .5, sy = t < hit ? mid : mid - (t - hit) * h * .7;
      part('shot', sx, sy, s, 0, t * 6); burst(x - w * .1 + s * .6, mid, t - hit);
    } else if (type === 'bomb') {
      if (t < 1.2) show(x + Math.sin(time * 40) * (t > .7 ? 2 : 0), mid); else burst(x, mid, (t - 1.2) * .6, '#ff8c42');
      if (t > 1.2 && t < 1.55) circle(x, mid, s * (1 + (t - 1.2) * 4), '#ffb34777');
    } else if (type === 'anvil') {
      const drop = Math.min(1, t * 1.8); show(x, y - h * .4 + drop * drop * (mid - y + h * .4)); burst(x, floor, t - .56, '#c9bdf0');
    } else if (type === 'chicken') {
      show(x, mid - Math.abs(Math.sin(time * 5)) * s * .4); if (t > .5 && t < 1.2) text('BWAK', x + s * 1.3, y - h * .2, s * .45, '#fff6e0');
    } else if (type === 'wrench') {
      dummy(x - s * .5); const off = Math.max(0, t - .9); ctx.save(); ctx.translate(x + s * .5 + off * w * .2, mid - off * h * .5); ctx.rotate(off * 5); plate(s / 2, ['#8d93a8', '#565d73']); ctx.restore();
      show(x + s * 1.1, mid - s * (t < .9 ? Math.sin(t * 12) * .2 + .5 : .5));
    } else if (type === 'toolkit') {
      show(x - s * .5, mid); ctx.save(); ctx.translate(x + s * .5, mid); plate(s / 2, ['#8d93a8', '#565d73']); ctx.restore();
      if (t < 1.3) cracks(x + s * .5, mid, s, 0, 1 - t * .6);
      for (let i = 0; i < 3; i++) { const up = (time + i * .66) % 2; text('+', x + s * (.2 + i * .3), mid - up * s * .9, s * .45, '#7dffb0'); }
    } else if (type === 'battery') {
      show(x - s * .5, mid); part('zapper', x + s * .5, mid, s, 0, 0, 0, {since: time % .7});
      text('⚡', x, mid - s * (1 + (time % .7)), s * .7, '#fff6a8');
    } else if (type === 'flail') {
      const a = Math.PI / 2 + Math.sin(time * Math.PI) * 1.3, bx = x + Math.cos(a) * s * 1.7, by = mid - s + Math.sin(a) * s * 1.2;
      show(x, mid - s * .9); chain(x, mid - s * .9, bx, by, s * .8); part('ball', bx, by, s * .8, 0);
    } else if (type === 'bumper' || type === 'cactus' || type === 'spike' || type === 'saw' || type === 'drill') {
      const hit = .7, near = x - w * .1 + s * (type === 'spike' || type === 'drill' ? 1.45 : type === 'saw' ? 1.3 : 1.1);
      const dx = t < hit ? x + w * .5 - (t / hit) * (x + w * .5 - near) : type === 'bumper' || type === 'spike' ? near + (t - hit) * w * .45 : near + Math.sin(time * 40) * 3;
      show(x - w * .1, mid); dummy(dx, type === 'bumper' && t > hit ? -(t - hit) * h * .4 : 0, type === 'bumper' && t > hit ? (t - hit) * 6 : 0);
      if (t > hit) burst(near - s * .5, mid, (t - hit) % (type === 'saw' || type === 'drill' ? .35 : 9));
    } else {
      // Everything else sits on the left and does something to a dummy on the right.
      let dx = far, dy = 0, spin = 0;
      if (type === 'fan' || type === 'magnet') dx = far + (type === 'fan' ? 1 : -1) * (.5 - Math.cos(time * Math.PI) * .5) * w * .14;
      if (['glove', 'hammer', 'flipper'].includes(type)) dx = px + s * 2.6;
      if (type === 'glove') dx += knock(.1) * w * .2;
      if (type === 'flipper') { dy = -knock(.1) * h * .4; spin = knock(.1) * 3; }
      if (type === 'boombox') { dx += knock(.05) * w * .16; dy = -knock(.05) * h * .2; }
      if (type === 'harpoon' && on) dx = far - Math.min(1, Math.max(0, fired - .3)) * w * .25;
      if ((type === 'cannon' || type === 'mine') && on && fired > .5) { dx += knock(.5) * w * .14; spin = knock(.5); }
      let sx = px;
      const during = on ? Math.min(1, fired * 2.5) * Math.max(0, Math.min(1, (1.4 - fired) * 4)) : 0;
      if (type === 'disco') { dy = -Math.abs(Math.sin(time * 9)) * s * during; spin = Math.sin(time * 14) * during; }
      if (type === 'flip') { dy = -during * h * .42; spin = during * Math.PI; }
      if (type === 'blackhole') { dx -= during * w * .12; dy = -during * h * .22; spin = during * fired * 9; }
      if (type === 'swap' && on && fired > .25) { sx = far; dx = px; }
      if (type === 'bees') dx += Math.sin(time * 30) * during * s * .12;
      if (type === 'duck') { dy = on && fired > .5 ? s * .15 : 0; }
      const flies = {popcorn: 'kernel', banana: 'nana', bowling: 'bowl', firework: 'skyrocket', goose: 'honker', glasscannon: 'missile'}[type];
      if (flies && on && fired > .5) { dx += knock(.5) * w * .14; spin = knock(.5); }
      if (type === 'glue') dx = px + s * 1.05 + Math.abs(Math.sin(time * 3)) * s * .6;
      if (type === 'fangs') dx = px + s * 1.05 + Math.abs(Math.sin(time * 6)) * s * .2;
      if (type === 'butter') { dx += Math.sin(time * 9) * during * s; spin = Math.sin(time * 9) * during * .5; }
      if (type === 'jackhammer') { dy = -during * h * .36; spin = during * 2; }
      if (type === 'pinata' && on) burst(px, mid, fired % .5, '#ff9ff3');
      if (type === 'raccoon' && on) { dx = far - Math.min(1, fired * 2) * (far - px - s); dy = -Math.sin(Math.min(1, fired * 2) * Math.PI) * s; spin = fired * 8; }
      dummy(dx, dy, spin);
      if (type === 'blackhole' && during) { const hx = far - w * .14, hy = mid - h * .3; circle(hx, hy, s * .55 * during, '#05030a'); ctx.strokeStyle = '#d5bcff'; ctx.lineWidth = s * .08; ctx.beginPath(); ctx.arc(hx, hy, s * .75 * during, time * 9 % TAU, time * 9 % TAU + 4); ctx.stroke(); }
      if (type === 'disco' && during) ['#ff5d73', '#5fb3ff', '#8ef06b', '#ffe066'].forEach((c, i) => glow(x + Math.sin(time * 4 + i * 2) * w * .36, y - h * .2 + Math.cos(time * 5 + i) * h * .2, s, c + '66'));
      if (type === 'flip' && during) text('▲ ▲', far, y - h * .3 + s, s * .5, '#ff7b7b');
      if (type === 'bees' && during) for (let i = 0; i < 9; i++) { const u = Math.min(1, fired * 3), a = time * 8 + i * 1.7; circle(px + (dx - px) * u + Math.cos(a) * s * .8, mid + Math.sin(a * 1.4) * s * .7, s * .09, '#ffe066', 2); }
      if (type === 'duck' && on) { const fall = Math.min(1, fired * 2); part('bigduck', far, y - h * .7 + fall * fall * (mid - y + h * .55), s * .8, 0); burst(far, mid, fired - .5); }
      if (type === 'swap' && on && fired > .25) burst(sx, mid, fired - .25, '#7ef0ff'), burst(dx, mid, fired - .25, '#7ef0ff');
      if (type === 'zapper' || type === 'laser') {
        if (on && fired < .35) {
          ctx.strokeStyle = type === 'laser' ? '#ff3d7f' : '#9ff0ff'; ctx.lineWidth = s * (type === 'laser' ? .24 : .1); ctx.beginPath(); ctx.moveTo(px + s * .5, mid);
          if (type === 'laser') ctx.lineTo(x + w / 2, mid); else for (let i = 1; i <= 6; i++) ctx.lineTo(px + (dx - px) * i / 6, mid + (i < 6 ? random(-s, s) * .35 : 0));
          ctx.stroke(); burst(dx, mid, fired, ctx.strokeStyle);
        }
      }
      if (type === 'ghost' && during) ctx.globalAlpha = .35;
      if (!(type === 'pinata' && on && fired < 1)) show(sx, mid, {burn: on && fired < 1.1});
      ctx.globalAlpha = 1;
      if (flies && on && fired < .7) {
        const u = fired / .7, reach = type === 'banana' ? Math.sin(u * Math.PI) : u;
        for (const lane of type === 'popcorn' || type === 'glasscannon' ? [-.5, 0, .5] : [0]) part(flies, px + s + reach * (far - px - s * 1.6), mid + lane * s * u - (type === 'goose' ? Math.abs(Math.sin(u * TAU)) * s : 0), s, 0, type === 'banana' || type === 'bowling' ? time * 14 : 0);
      }
      if (type === 'firework') burst(far, mid, fired - .7, '#ff9ff3');
      if (type === 'freezer' && on && fired < .9) { ctx.strokeStyle = '#7ef0ff'; ctx.lineWidth = s * .18; ctx.beginPath(); ctx.moveTo(px + s * .6, mid); ctx.lineTo(dx, mid); ctx.stroke(); box(dx - s * .7, mid - s * .7, s * 1.4, s * 1.4, s * .2, '#bff4ff77'); }
      if (type === 'cloud' && on && fired < 1.2) { for (const [ox, r] of [[-.4, .35], [0, .48], [.4, .35]]) circle(dx + ox * s, mid - s * 1.5, r * s, '#cfd5e6'); if (fired % .4 < .15) text('ϟ', dx, mid - s * .7, s, '#ffe066'); }
      if (type === 'clock' && during) text('↺', x, mid - s * (1 + during * .5), s, '#7dffb0');
      if (type === 'reverse' && during) { part('kernel', px + s + (1 - during) * s, mid, s, 0); text('⇄', x, mid - s, s, '#ff7b7b'); }
      if (type === 'fan' || type === 'magnet') { ctx.strokeStyle = type === 'fan' ? '#ffffff88' : '#ff6b8188'; ctx.lineWidth = s * .08; for (let i = 0; i < 3; i++) { const u = (time * 1.6 + i / 3) % 1, lx = px + s + (type === 'fan' ? u : 1 - u) * (far - px - s * 2); ctx.beginPath(); ctx.moveTo(lx, mid - s * .3 + i * s * .3); ctx.lineTo(lx + s * .4, mid - s * .3 + i * s * .3); ctx.stroke(); } }
      if (type === 'harpoon' && on) cord(px + s * .5, mid, fired < .3 ? px + s * .5 + (dx - px - s) * fired / .3 : dx - s * .5, mid, s);
      if (type === 'cannon' && on && fired < .5) part('shot', px + s + (far - px - s * 1.5) * fired * 2, mid - Math.sin(fired * TAU) * s * .5, s, 0, fired * 12);
      if (type === 'cannon') burst(far - s * .5, mid, fired - .5);
      if (type === 'mine' && on) { if (fired < .5) part('trap', px + s + (far - px - s * 1.7) * fired * 2, floor - s * .2 - Math.sin(fired * TAU) * s, s, 0); else burst(far - s * .4, floor - s * .2, fired - .5, '#ff8c42'); }
      if (type === 'boombox' && on && fired < .5) for (let i = 0; i < 2; i++) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = s * .1; ctx.beginPath(); ctx.arc(px, mid, s * (.7 + fired * 7 + i * .5), -1, 1); ctx.stroke(); }
      if (['glove', 'hammer', 'flipper'].includes(type)) burst(px + s * 2.1, mid, fired - .12);
    }
    ctx.restore();
  }

  // A row of five pips for one stat.
  function pipbar(label, value, x, y, size, color = '#ffc933') {
    text(label, x, y, size, '#c9bdf0', 'left');
    for (let i = 0; i < 5; i++) box(x + size * 4.6 + i * size * 1.25, y - size * .42, size, size * .8, size * .2, i < value ? color : '#ffffff22');
  }

  return {demo, pipbar, TEAMS, KINDS, TIER_COLORS, BUTTONS, button, gem, INK, circle, box, polygon, fade, glow, text, part, chain, cord, background, floor, fx};
};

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
    SHAPES[type](h, colors, info);
    ctx.restore();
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
    if (['wheel', 'monster', 'slick', 'studded'].includes(type)) {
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

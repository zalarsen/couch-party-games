'use strict';
// Drawing that is not DOM: the cosmic backdrop (stars, drifting answer cards, shooting stars), confetti, and little SVG icons.
(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WORDS = ['pizza', 'banana', 'glitter', 'dragon', 'tuesday', 'sock', 'moon', 'cheese', 'wizard', 'taco', 'llama', 'zebra', 'cactus', 'jelly', 'robot', 'pickle', '???', 'nebula', 'waffle', 'kazoo'];
  const HUES = ['#c77dff', '#ff5fa2', '#35e0c9', '#ffd166'];

  // A little krill: curled body, big eye, feelers. Color it per player.
  const krill = (color = '#ff5fa2') => `<svg viewBox="0 0 64 40" aria-hidden="true"><path d="M8 26c4-14 20-20 34-12 6 3 10 8 12 14-6-4-10-5-15-4-9 2-12 8-22 7-4-.5-7-2-9-5z" fill="${color}"/><path d="M14 26c8-3 16-3 24-1M20 20c7-2 14-1 20 2" stroke="#0004" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="45" cy="17" r="5.5" fill="#fff"/><circle cx="46.5" cy="17.5" r="2.6" fill="#1b0f3a"/><path d="M50 12c4-5 8-6 12-5M52 15c5-2 8-2 11 0" stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M4 28l-3 6M8 31l-1 6" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/></svg>`;

  window.krillionArt = canvas => {
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1, seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const stars = Array.from({length: 150}, () => ({x: rnd(), y: rnd(), z: .2 + rnd() * .8, p: rnd() * 6.28, c: rnd() < .15 ? HUES[Math.floor(rnd() * 4)] : '#fff'}));
    const cards = Array.from({length: 9}, (_, i) => ({x: rnd(), y: rnd(), z: .5 + rnd(), word: WORDS[(i * 3) % WORDS.length], r: (rnd() - .5) * .5, hue: HUES[i % 4]}));
    let bits = [], shooter = null, nextShot = 4, speed = 1, glow = 0, glowColor = '#c77dff';

    function resize() {
      dpr = Math.min(2, devicePixelRatio || 1);
      w = canvas.width = Math.round(innerWidth * dpr); h = canvas.height = Math.round(innerHeight * dpr);
    }
    addEventListener('resize', resize); resize();

    function confetti(x = .5, y = .45, count = 90, colors = HUES.concat(['#fff'])) {
      if (reduced) count = Math.min(count, 18);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * 6.283, v = (.3 + Math.random()) * .9;
        bits.push({x: x * w, y: y * h, vx: Math.cos(a) * v * w * .5, vy: Math.sin(a) * v * h * .5 - h * .25, r: Math.random() * 6, vr: (Math.random() - .5) * 12, s: (6 + Math.random() * 10) * dpr, c: colors[i % colors.length], life: 1.6 + Math.random() * 1.4});
      }
    }
    function draw(t, dt) {
      ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w * .5, h * .35, 0, w * .5, h * .5, Math.max(w, h) * .8);
      g.addColorStop(0, '#2a0f5e'); g.addColorStop(.55, '#150a38'); g.addColorStop(1, '#07031a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // nebula glows
      for (const [cx, cy, col, a] of [[.12, .2, '#ff5fa2', .12], [.88, .8, '#35e0c9', .1], [.8, .15, '#8a5cff', .13]]) {
        const n = ctx.createRadialGradient(cx * w, cy * h, 0, cx * w, cy * h, w * .35);
        n.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, '0')); n.addColorStop(1, col + '00');
        ctx.fillStyle = n; ctx.fillRect(0, 0, w, h);
      }
      if (glow > .01) {
        const n = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * .6);
        n.addColorStop(0, glowColor + Math.round(glow * 90).toString(16).padStart(2, '0')); n.addColorStop(1, glowColor + '00');
        ctx.fillStyle = n; ctx.fillRect(0, 0, w, h); glow *= Math.pow(.2, dt);
      }
      const move = reduced ? 0 : dt * speed;
      for (const s of stars) {
        s.y += move * .006 * s.z; if (s.y > 1) { s.y = 0; s.x = rnd(); }
        ctx.globalAlpha = (.35 + .65 * Math.abs(Math.sin(t * .8 + s.p))) * s.z;
        ctx.fillStyle = s.c;
        ctx.fillRect(s.x * w, s.y * h, s.z * 2.6 * dpr, s.z * 2.6 * dpr);
      }
      ctx.globalAlpha = 1;
      // drifting answer cards
      ctx.font = `700 ${Math.round(22 * dpr)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const c of cards) {
        c.y -= move * .004 * c.z; c.x += move * .0012 * (c.r > 0 ? 1 : -1) * c.z;
        if (c.y < -.1) { c.y = 1.1; c.x = rnd(); c.word = WORDS[Math.floor(rnd() * WORDS.length)]; }
        if (c.x > 1.1) c.x = -.1; if (c.x < -.1) c.x = 1.1;
        const cw = (150 + c.word.length * 6) * dpr * c.z, ch = 56 * dpr * c.z;
        ctx.save(); ctx.translate(c.x * w, c.y * h); ctx.rotate(c.r + Math.sin(t * .4 + c.x * 9) * .05); ctx.globalAlpha = .13 * c.z;
        ctx.fillStyle = c.hue; ctx.beginPath(); ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 12 * dpr); ctx.fill();
        ctx.globalAlpha = .22 * c.z; ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(22 * dpr * c.z)}px system-ui, sans-serif`; ctx.fillText(c.word, 0, 2 * dpr); ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (!reduced) {
        nextShot -= dt;
        if (nextShot < 0 && !shooter) { shooter = {x: rnd() * .6, y: rnd() * .3, p: 0}; nextShot = 5 + rnd() * 8; }
        if (shooter) {
          shooter.p += dt * 1.4;
          const x = (shooter.x + shooter.p * .4) * w, y = (shooter.y + shooter.p * .25) * h;
          const trail = ctx.createLinearGradient(x, y, x - 140 * dpr, y - 87 * dpr);
          trail.addColorStop(0, '#fff'); trail.addColorStop(1, '#fff0');
          ctx.strokeStyle = trail; ctx.lineWidth = 3 * dpr; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 140 * dpr, y - 87 * dpr); ctx.stroke();
          if (shooter.p > 1) shooter = null;
        }
      }
      bits = bits.filter(b => (b.life -= dt) > 0 && b.y < h + 40);
      for (const b of bits) {
        b.vy += h * .9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= Math.pow(.6, dt); b.r += b.vr * dt;
        ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.globalAlpha = Math.min(1, b.life); ctx.fillStyle = b.c; ctx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2); ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    return {draw, confetti, resize, flash(color) { glow = 1; glowColor = color; }, set speed(v) { speed = v; }};
  };
  window.krillionArt.krill = krill;
})();

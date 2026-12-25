'use strict';
// Feud Night visuals that are not layout: SVG icons, the marquee bulbs, answer tiles, timer ring, the confetti canvas.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (markup, label) => {
    const wrap = document.createElement('span');
    wrap.innerHTML = markup;
    const node = wrap.firstElementChild;
    if (label) { node.setAttribute('role', 'img'); node.setAttribute('aria-label', label); } else node.setAttribute('aria-hidden', 'true');
    return node;
  };
  const ICONS = {
    x: '<svg viewBox="0 0 100 100"><path d="M18 18 82 82M82 18 18 82" stroke="currentColor" stroke-width="22" stroke-linecap="round"/></svg>',
    bell: '<svg viewBox="0 0 100 100"><path d="M50 12c-4 0-7 3-7 7-14 4-22 15-22 30v14l-9 12h76l-9-12V49c0-15-8-26-22-30 0-4-3-7-7-7zM40 82a10 10 0 0 0 20 0z" fill="currentColor"/></svg>',
    ears: '<svg viewBox="0 0 100 100"><path d="M50 14c-18 0-30 13-30 32 0 12 6 18 10 26 4 7 2 14 12 14 8 0 12-6 12-12 0-9 14-14 14-30 0-18-8-30-18-30z" fill="none" stroke="currentColor" stroke-width="8"/><path d="M8 40l16 18M92 40 76 58" stroke="currentColor" stroke-width="10" stroke-linecap="round"/></svg>',
    trophy: '<svg viewBox="0 0 100 100"><path d="M28 12h44v28c0 14-10 24-22 24S28 54 28 40zM28 20H12c0 16 6 26 18 28M72 20h16c0 16-6 26-18 28M44 62h12v14h16v12H28V76h16z" fill="currentColor"/></svg>',
    gavel: '<svg viewBox="0 0 100 100"><path d="m52 18 22 22-10 10-22-22zM38 32l22 22-6 6-22-22zM60 52l30 30-8 8-30-30z" fill="currentColor"/></svg>',
    volume: '<svg viewBox="0 0 100 100"><path d="M14 38h18l22-18v60L32 62H14z" fill="currentColor"/><path d="M68 34a22 22 0 0 1 0 32M78 22a38 38 0 0 1 0 56" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></svg>',
    mute: '<svg viewBox="0 0 100 100"><path d="M14 38h18l22-18v60L32 62H14z" fill="currentColor"/><path d="M68 38l20 24M88 38 68 62" stroke="currentColor" stroke-width="7" stroke-linecap="round"/></svg>',
  };
  const icon = (name, label) => svg(ICONS[name], label);

  // Marquee bulbs: a ring of dots around a rectangle, driven by CSS custom properties (two alternating banks chase each other).
  function marquee(host, countX = 36, countY = 18) {
    host.replaceChildren();
    const bank = (cls) => { const d = document.createElement('div'); d.className = 'bank ' + cls; host.append(d); return d; };
    for (const cls of ['a', 'b']) {
      const b = bank(cls);
      const dot = (x, y) => { const i = document.createElement('i'); i.style.left = x + '%'; i.style.top = y + '%'; b.append(i); };
      for (let i = 0; i < countX; i++) { if (i % 2 === (cls === 'a' ? 0 : 1)) { dot(i / (countX - 1) * 100, 0); dot(i / (countX - 1) * 100, 100); } }
      for (let i = 1; i < countY - 1; i++) { if (i % 2 === (cls === 'a' ? 0 : 1)) { dot(0, i / (countY - 1) * 100); dot(100, i / (countY - 1) * 100); } }
    }
  }

  // One answer slot: front shows the rank, back shows text and points. `flip` is a CSS class toggle.
  function tile(rank) {
    const root = document.createElement('li');
    root.className = 'slot';
    root.dataset.rank = rank;
    root.innerHTML = '<div class="card"><div class="face front"><b></b></div><div class="face back"><span class="txt"></span><span class="pts"></span></div></div>';
    root.querySelector('.front b').textContent = rank;
    return root;
  }
  function setTile(node, a, color) {
    const card = node.firstElementChild;
    node.classList.toggle('empty', !a);
    if (!a) { card.classList.remove('flipped', 'rest', 'team0', 'team1', 'owned'); return; }
    const txt = node.querySelector('.txt'), len = (a.text ?? '').length;
    txt.textContent = a.text ?? '';
    txt.className = 'txt' + (len > 20 ? ' l' : len > 13 ? ' m' : '');
    node.querySelector('.pts').textContent = a.points ?? '';
    card.classList.toggle('rest', Boolean(a.rest));
    card.classList.toggle('owned', Boolean(color && a.pid)); if (color) card.style.setProperty('--pc', color); else card.style.removeProperty('--pc');
    card.classList.toggle('team0', a.team === 0); card.classList.toggle('team1', a.team === 1);
    card.classList.toggle('flipped', a.text !== null);
  }

  function ring(host) {
    host.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="44"/><circle class="fg" cx="50" cy="50" r="44" pathLength="100"/></svg><b></b>';
    const fg = host.querySelector('.fg'), n = host.querySelector('b');
    return (left, total, late) => {
      fg.style.strokeDashoffset = String(100 - (total ? Math.max(0, Math.min(1, left / total)) : 0) * 100);
      host.classList.toggle('late', Boolean(late));
      const text = left > 0 ? String(Math.ceil(left)) : '';
      if (n.textContent !== text) n.textContent = text;
    };
  }

  // Confetti on a full-screen canvas. Cheap: rectangles with rotation.
  function confetti(canvas) {
    const ctx = canvas.getContext('2d');
    let parts = [], running = false;
    const size = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
    size(); addEventListener('resize', size);
    const colors = ['#ffd166', '#ff5a76', '#34c8ff', '#fff', '#9bf06a', '#ff9ff3'];
    function frame() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of parts) {
        p.vy += .18; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vx *= .995;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      parts = parts.filter(p => p.y < canvas.height + 30);
      if (parts.length) requestAnimationFrame(frame); else { running = false; ctx.clearRect(0, 0, canvas.width, canvas.height); }
    }
    return {
      burst(n = 160, x = canvas.width / 2, y = canvas.height * .3, spread = 1) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, v = (3 + Math.random() * 11) * spread;
          parts.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5, r: Math.random() * 6, vr: (Math.random() - .5) * .4, w: 8 + Math.random() * 10, h: 5 + Math.random() * 7, c: colors[i % colors.length]});
        }
        if (!running) { running = true; requestAnimationFrame(frame); }
      },
      rain(n = 120) { for (let i = 0; i < n; i++) parts.push({x: Math.random() * canvas.width, y: -20 - Math.random() * 300, vx: (Math.random() - .5) * 2, vy: 1 + Math.random() * 3, r: Math.random() * 6, vr: (Math.random() - .5) * .3, w: 8 + Math.random() * 8, h: 5 + Math.random() * 6, c: colors[i % colors.length]}); if (!running) { running = true; requestAnimationFrame(frame); } },
      clear() { parts = []; },
    };
  }

  window.feudArt = {icon, marquee, tile, setTile, ring, confetti, NS};
})();

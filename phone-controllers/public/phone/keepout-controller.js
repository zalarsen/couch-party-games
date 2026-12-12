/* Keep Out!: the defender builds on a private map; runners get a small map and their secret trap intel. */
export function installKeepoutPhone({actions, send}) {
  const controls = document.getElementById('controls');
  const game = 'body[data-game="keepout"]', def = `${game}[data-keepout="defender"]`;
  const style = document.createElement('style');
  style.textContent = `
    ${game} { --base: #12141d; --panel: #262a3a; --edge: #646c8a; --accent: #f2c45a; }
    ${game} #controls { grid-template-columns: .8fr 1.5fr .9fr; }
    ${game} #actions { grid-area: 1 / 3; --face-size: clamp(46px, min(11cqw, calc(var(--play-height) / 2.7)), 96px); }
    ${def} #controls { grid-template-columns: minmax(0, 1fr); }
    ${def} :is(#movement, #actions) { display: none; }
    /* Raiders get big buttons; with the minimap off they get huge ones. */
    ${game}[data-keepout="runner"] #controls { grid-template-columns: .8fr 1.1fr 1.25fr; }
    ${game}[data-keepout="runner"] #actions { --face-size: clamp(64px, min(15cqw, calc(var(--play-height) / 1.9)), 124px); }
    ${game}[data-keepout="runner"][data-ko-map="off"] #controls { grid-template-columns: .9fr .6fr 1.7fr; }
    ${game}[data-keepout="runner"][data-ko-map="off"] #actions { --face-size: clamp(84px, min(24cqw, calc(var(--play-height) / 1.5)), 176px); }
    #keepout .ko-toggle { padding: 4px 12px; font-size: .75rem; border-radius: 99px; }
    #keepout { grid-area: 1 / 2; display: grid; justify-items: center; gap: 3px; width: 100%; min-width: 0; text-align: center; }
    ${def} #keepout { grid-area: 1 / 1; grid-template-columns: minmax(0, 1fr) clamp(210px, 36cqw, 330px); align-items: center; gap: 8px; }
    #keepout [hidden] { display: none !important; }
    .ko-map { position: relative; width: min(100%, calc((var(--play-height) - 56px) * 44 / 26)); aspect-ratio: 44 / 26; }
    ${def} .ko-map { width: min(100%, calc(var(--play-height) * 44 / 26)); }
    .ko-map canvas { display: block; width: 100%; height: 100%; border-radius: 8px; touch-action: none; }
    .ko-map.ko-armed { outline: 3px solid #ff7a45; }
    .ko-warn { position: absolute; width: 30px; height: 30px; margin: -15px; border: 3px solid #ff3d5a; border-radius: 50%;
      color: #fff; background: #ff3d5a99; font: 900 18px/24px system-ui; pointer-events: none; animation: ko-pulse .8s ease-in-out infinite alternate; }
    @keyframes ko-pulse { to { transform: scale(1.5); background: #ff3d5a33; } }
    @media (prefers-reduced-motion: reduce) { .ko-warn { animation: none; } }
    .ko-side { display: grid; gap: 4px; width: 100%; min-width: 0; align-content: start; align-self: start; }  /* cards must not move under a thumb */
    .ko-info { display: grid; gap: 2px; width: 100%; }
    #keepout strong { font-size: .9rem; } #keepout span { font-size: .74rem; line-height: 1.15; color: var(--muted); }
    .ko-bar { height: 7px; width: 100%; border-radius: 4px; background: #ffffff22; overflow: hidden; }
    .ko-bar i { display: block; height: 100%; background: #6fe6ff; }
    .ko-cards { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
    #keepout button { padding: 3px 4px; font-size: .78rem; line-height: 1.15; touch-action: none; }
    #keepout button:disabled { opacity: .4; }
    #keepout .ko-meteor[aria-pressed="true"] { color: #141b22; background: #ff9a62; border-color: #ff9a62; }
    .ko-message { align-self: center; display: grid; gap: 8px; }
    .ko-message b { font-size: 1.3rem; } .ko-message p { margin: 0; font-size: 1rem; } .ko-message .ko-on { color: var(--accent); }
  `;
  document.head.append(style);

  const el = (tag, className, parent) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    parent?.append(node);
    return node;
  };
  const root = el('div');
  root.id = 'keepout';
  let mapOn = localStorage.getItem('keepoutMap') !== 'off';
  const toggle = el('button', 'ko-toggle', root);
  toggle.type = 'button';
  toggle.addEventListener('click', () => { mapOn = !mapOn; localStorage.setItem('keepoutMap', mapOn ? 'on' : 'off'); render(); });
  const mapBox = el('div', 'ko-map', root), canvas = el('canvas', '', mapBox), warn = el('div', 'ko-warn', mapBox);
  const side = el('div', 'ko-side', root);
  const message = el('div', 'ko-message', root);
  const head = el('strong', '', side), sub = el('span', '', side), bar = el('div', 'ko-bar', side), fill = el('i', '', bar);
  const shopBox = el('div', 'ko-cards', side), manage = el('div', 'ko-cards', side);
  const tip = el('span', '', side);
  tip.setAttribute('aria-live', 'polite');
  warn.textContent = '!';
  canvas.width = 880;
  canvas.height = 520;
  canvas.setAttribute('role', 'img');
  controls.insertBefore(root, document.getElementById('actions'));
  const ctx = canvas.getContext('2d');

  let info = null, selected = null, armed = false, sentAt = -Infinity, shopKey = '';
  const cards = new Map();

  const order = value => {
    // Swallows the second half of a double tap, which would otherwise hit whatever button appears next.
    if (performance.now() - sentAt < 300) return;
    sentAt = performance.now();
    send({keepout: value});
  };
  function button(parent, run) {
    const node = el('button', '', parent);
    node.type = 'button';
    node.addEventListener('pointerdown', event => { if (event.button === 0 && !node.disabled) run(); });
    node.addEventListener('click', event => { if (event.detail === 0) run(); }); // keyboard
    return node;
  }
  const upgrade = button(manage, () => order({type: 'upgrade', pad: selected}));
  const sell = button(manage, () => order({type: 'sell', pad: selected}));
  const meteor = button(side, () => { armed = !armed; render(); });
  meteor.classList.add('ko-meteor');
  side.insertBefore(meteor, tip);

  canvas.addEventListener('pointerdown', event => {
    if (info?.role !== 'defender' || info.phase === 'over' || event.button !== 0) return;
    // offsetX/Y stay correct when the pad is rotated 90 degrees on an upright phone.
    const x = event.offsetX / canvas.clientWidth * 44 - 22, z = event.offsetY / canvas.clientHeight * 26 - 13;
    if (armed) {
      const under = [...info.solids, ...info.movers].filter(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
      order({type: 'meteor', x, z, ...(under.length && {y: Math.max(...under.map(s => s[4]))})});
      armed = false;
    } else {
      let best = null, near = 34 / (canvas.clientWidth / 44); // 34 css px
      for (const [id, , px, , pz] of info.pads) {
        const d = Math.hypot(px - x, pz - z);
        if (d < near) { near = d; best = id; }
      }
      selected = best;
    }
    render();
  });

  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const disc = (x, y, r, color) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); };
  const write = (value, x, y, size, color = '#fff') => {
    ctx.fillStyle = color; ctx.font = `800 ${size}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(value, x, y);
  };
  const point = (x, z) => [(x + 22) * 20, (z + 13) * 20];

  const SHORT = {cannon: 'CAN', fan: 'FAN', hammer: 'HAM', spikes: 'SPK', spring: 'SPR', ice: 'ICE', boulder: 'BLD', mine: 'MINE'};
  function pad([id, type, x, , z]) {
    const [px, py] = point(x, z), tower = info.towers.find(t => t[0] === id);
    if (id === selected) disc(px, py, 34, '#ffffffaa');
    ctx.beginPath();
    if (type === 'side') ctx.arc(px, py, 22, 0, Math.PI * 2);
    else if (type === 'mine') { for (let i = 0; i < 6; i++) ctx[i ? 'lineTo' : 'moveTo'](px + Math.cos(i * Math.PI / 3) * 25, py + Math.sin(i * Math.PI / 3) * 25); ctx.closePath(); }
    else if (type === 'drop') { ctx.moveTo(px, py - 27); ctx.lineTo(px + 27, py); ctx.lineTo(px, py + 27); ctx.lineTo(px - 27, py); ctx.closePath(); }
    else ctx.rect(px - 21, py - 21, 42, 42);
    ctx.fillStyle = tower ? '#f2c45a' : '#12141daa'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#f2c45a'; ctx.stroke();
    if (!tower) return write('+', px, py, 28, '#f2c45a');
    write(SHORT[tower[1]] ?? tower[1], px, py - 3, 17, '#141b22');
    write('•'.repeat(tower[2]), px, py + 13, 18, '#141b22');
  }

  function map() {
    ctx.fillStyle = '#0b0d14';
    ctx.fillRect(0, 0, 880, 520);
    const blocks = [...info.solids.map(s => [s, false]), ...info.movers.map(s => [s, true])].sort((a, b) => a[0][4] - b[0][4]);
    for (const [[x0, x1, z0, z1, y], moving] of blocks) {
      const [px, py] = point(x0, z0), w = (x1 - x0) * 20, h = (z1 - z0) * 20;
      ctx.fillStyle = moving ? '#7a5a3c' : `hsl(225 14% ${24 + y * 6}%)`;
      ctx.fillRect(px, py, w, h);
      ctx.lineWidth = 2; ctx.strokeStyle = moving ? '#d9a066' : '#ffffff33'; ctx.strokeRect(px + 1, py + 1, w - 2, h - 2);
    }
    const [cx, cy] = point(info.crystal[0], info.crystal[2]);
    ctx.beginPath(); ctx.moveTo(cx, cy - 26); ctx.lineTo(cx + 17, cy); ctx.lineTo(cx, cy + 26); ctx.lineTo(cx - 17, cy); ctx.closePath();
    ctx.fillStyle = '#6fe6ff'; ctx.fill();
    if (info.role === 'defender') info.pads.forEach(pad);
    for (const [x, , z, color] of info.runners) {
      const [px, py] = point(x, z);
      disc(px, py, 13, '#fff'); disc(px, py, 10, color);
    }
    if (info.role === 'runner' && info.me) {
      const [px, py] = point(info.me[0], info.me[2]);
      disc(px, py, 22, '#ffffff66'); disc(px, py, 15, '#fff'); disc(px, py, 11, info.color);
      write('YOU', px, py - 30, 20);
    }
  }

  function dim(number, on) {
    const action = actions.get(number);
    if (action) action.element.style.opacity = on ? '1' : '.35';
  }

  function menu(title, lines, on = -1) {
    const key = JSON.stringify([title, lines, on]);
    if (message.dataset.key === key) return;
    message.dataset.key = key;
    message.replaceChildren();
    el('b', '', message).textContent = title;
    lines.forEach((line, i) => { el('p', i === on ? 'ko-on' : '', message).textContent = line; });
  }

  function defender(playing) {
    const key = JSON.stringify(info.shop);
    if (key !== shopKey) {
      shopKey = key;
      shopBox.replaceChildren();
      cards.clear();
      for (const [kind, name, padType, cost, about] of info.shop) {
        const node = button(shopBox, () => order({type: 'build', pad: selected, kind}));
        node.textContent = `${name} ${cost}g`;
        node.title = about;
        cards.set(kind, {node, name, padType, cost, about});
      }
    }
    const spot = info.pads.find(p => p[0] === selected);
    const tower = spot && info.towers.find(t => t[0] === selected);
    const usable = info.phase === 'raid' && info.gold >= info.meteorCost && !(info.meteorWait > 0);
    if (!usable) armed = false;
    shopBox.hidden = !spot || Boolean(tower);
    for (const card of cards.values()) {
      card.node.hidden = card.padType !== spot?.[1];
      card.node.disabled = !playing || card.cost > info.gold;
    }
    manage.hidden = !tower;
    if (tower) {
      const [, , level, cost, value] = tower;
      text(upgrade, cost ? `Upgrade to L${level + 1} · ${cost}g` : 'Max level');
      text(sell, `Sell +${value}g`);
      upgrade.disabled = !cost || cost > info.gold || level >= 3;
    }
    meteor.disabled = !usable;
    meteor.setAttribute('aria-pressed', String(armed));
    text(meteor, armed ? 'TAP THE MAP to strike' : info.meteorWait > 0 ? `Meteor in ${Math.ceil(info.meteorWait)}s` : `Meteor ${info.meteorCost}g`);
    mapBox.classList.toggle('ko-armed', armed);

    text(head, `${info.gold}g · Wave ${info.wave}/${info.waves} · ${info.phase} ${Math.ceil(info.left)}s`);
    text(sub, `Crystal ${info.hp}/${info.maxHp} · +${info.income}g/s in raids · save for +${info.interest}g interest`);
    const card = tower && cards.get(tower[1]);
    text(tip, tower ? `${card.name} L${tower[2]}: ${tower[5]}.${tower[6] ? ` Upgrade → ${tower[6]}.` : ' Fully upgraded.'}`
      : spot ? 'Tap a card to build it here.'
        : info.note || 'Tap a pad to build. Hidden traps show only on this screen.');
    canvas.setAttribute('aria-label', 'Your fortress map');
  }

  function runner() {
    shopBox.hidden = manage.hidden = meteor.hidden = true;
    const health = Math.max(0, info.health);
    text(head, `${'♥'.repeat(health)}${'♡'.repeat(Math.max(0, 3 - health))}${info.shield ? ' · SHIELD' : ''} · Wave ${info.wave}/${info.waves} · ${Math.ceil(info.left)}s`);
    text(sub, `Crystal ${info.hp}/${info.maxHp}`);
    const trap = info.intel;
    text(tip, info.down ? 'Down! Back in a moment.'
      : trap ? `SECRET: ${trap[3]} on the ${trap[1] > 4 ? 'top' : trap[1] > 2 ? 'middle' : 'bottom'} floor. Only you know. Shout it!`
        : info.note || (info.phase === 'raid' ? 'Climb to the crystal!' : 'The defender is building…'));
    canvas.setAttribute('aria-label', `Map. ${tip.textContent}`);
  }

  function render() {
    if (!info) return;
    const playing = info.phase === 'intro' || info.phase === 'build' || info.phase === 'raid';
    const role = playing ? info.role : null;
    document.body.dataset.keepout = role ?? '';
    mapBox.hidden = !role || (role === 'runner' && !mapOn);
    side.hidden = !role;
    toggle.hidden = role !== 'runner';
    toggle.textContent = mapOn ? 'Hide map for bigger buttons' : 'Show map';
    toggle.setAttribute('aria-pressed', String(mapOn));
    document.body.dataset.koMap = mapOn ? 'on' : 'off';
    message.hidden = Boolean(role);

    const ready = actions.get(5);
    if (ready) ready.element.style.display = info.role === 'runner' ? 'none' : '';
    dim(5, role === 'defender' && info.phase === 'build');
    dim(0, role === 'runner' ? !info.down : info.phase !== 'watch');
    dim(2, role === 'runner' && !info.down);

    if (role !== 'defender') { selected = null; armed = false; mapBox.classList.remove('ko-armed'); }
    warn.hidden = !(role === 'runner' && info.intel);
    if (!warn.hidden) {
      warn.style.left = `${(info.intel[0] + 22) / 44 * 100}%`;
      warn.style.top = `${(info.intel[2] + 13) / 26 * 100}%`;
    }

    if (role) {
      meteor.hidden = false;
      fill.style.width = `${Math.max(0, Math.min(1, info.hp / info.maxHp)) * 100}%`;
      map();
      if (role === 'defender') defender(playing);
      else runner();
    } else if (info.phase === 'join') {
      menu(info.host ? 'You set up the siege' : 'Keep Out!',
        info.rows ? [...info.rows.map(([name, value], i) => `${name}: ${info.host && i === info.row ? `‹ ${value} ›` : value}`),
          info.host ? 'Stick to choose, Jump to play.' : 'Jump to play.'] : ['Watch here once the siege starts.'],
        info.host ? info.row : -1);
    } else if (info.phase === 'over') {
      menu(info.won ? 'You won!' : 'You lost', [info.headline, info.score === undefined ? '' : `${info.score} points`, info.detail].filter(Boolean).map(String));
    } else menu('The siege is on', ['You will join the next one.']);
    message.style.borderBottom = message.hidden ? '' : `4px solid ${info.color}`;
  }

  function update(next) {
    if (!next) return;
    if (next.role === 'runner' && info?.role === 'runner' && next.health < info.health) navigator.vibrate?.(next.health > 0 ? 80 : 200);
    info = next;
    render();
  }
  update({phase: 'join', color: '#f2c45a'});
  return {update};
}

/* Keep Out!: the defender builds on a private map; runners get a small map and their secret trap intel. */
export function installKeepoutPhone({actions, send}) {
  const controls = document.getElementById('controls');
  const game = 'body[data-game="keepout"]', def = `${game}[data-keepout="defender"]`, run = `${game}[data-keepout="runner"]`;
  const style = document.createElement('style');
  style.textContent = `
    ${game} { --base: #150f30; --panel: #2e2460; --edge: #7d6fc4; --accent: #ffd166; }
    #keepout .ko-side strong { padding: 4px 8px; border-radius: 10px; background: linear-gradient(#3a2c70, #221a4a); border: 1px solid #d9a44199; }
    #keepout .ko-level { font-size: .72rem; font-weight: 900; }
    .ko-level.l1 { color: #7dffb0 !important; } .ko-level.l2 { color: #ffd166 !important; } .ko-level.l3 { color: #ff9a4d !important; } .ko-level.l4 { color: #ff6b8a !important; }
    #keepout .ko-card { background: linear-gradient(#43357d, #251c50); border: 1px solid #d9a44188; border-radius: 12px; box-shadow: 0 3px 0 #0b0720, inset 0 1px 0 #ffffff26; }
    #keepout .ko-meteor { background: linear-gradient(#7a2f2a, #47141c); border: 1px solid #ff9a62aa; border-radius: 99px; box-shadow: 0 3px 0 #0b0720; }
    ${game} #controls { grid-template-columns: .8fr 1.5fr .9fr; }
    ${game} #actions { grid-area: 1 / 3; --face-size: clamp(46px, min(11cqw, calc(var(--play-height) / 2.7)), 96px); }
    ${def} #controls { grid-template-columns: minmax(0, 1fr); }
    ${def} :is(#movement, #actions) { display: none; }
    /* Raiders: two big round buttons side by side instead of the diamond, so nothing can spill out of its column. */
    ${run} #controls { grid-template-columns: .8fr 1.1fr 1.3fr; }
    ${run}[data-ko-map="off"] #controls { grid-template-columns: .9fr .8fr 1.5fr; }
    ${run} #actions { --face-size: min(18cqw, calc(var(--play-height) * .8)); }
    ${run}[data-ko-map="off"] #actions { --face-size: min(22cqw, calc(var(--play-height) * .9)); }
    ${run} #face-buttons { grid-template: var(--face-size) / repeat(2, var(--face-size)); gap: 8px; }
    ${run} #face-buttons::before { display: none; }
    ${run} #face-buttons [data-action="2"] { grid-area: 1 / 1; }
    ${run} #face-buttons [data-action="0"] { grid-area: 1 / 2; }
    ${run} #face-buttons .action { font-size: clamp(.9rem, calc(var(--face-size) * .2), 1.5rem); }
    #keepout .ko-toggle { min-height: 30px; padding: 2px 10px; font-size: .72rem; border-radius: 99px; }
    #keepout { grid-area: 1 / 2; display: grid; justify-items: center; gap: 3px; width: 100%; min-width: 0; text-align: center; }
    ${def} #keepout { grid-area: 1 / 1; grid-template-columns: minmax(0, 1fr) clamp(210px, 36cqw, 330px); align-items: center; gap: 8px; }
    #keepout [hidden] { display: none !important; }
    .ko-map { position: relative; width: min(100%, calc((var(--play-height) - 56px) * 44 / 26)); aspect-ratio: 44 / 26; }
    ${def} .ko-map { width: min(100%, calc(var(--play-height) * 44 / 26)); }
    .ko-map canvas { display: block; width: 100%; height: 100%; border-radius: 12px; touch-action: none; box-shadow: 0 0 0 2px #d9a441, 0 0 0 5px #0b0720, 0 8px 18px #000a; }
    .ko-map.ko-armed { outline: 3px solid #ff7a45; }
    .ko-warn { position: absolute; width: 30px; height: 30px; margin: -15px; border: 3px solid #ff3d5a; border-radius: 50%;
      color: #fff; background: #ff3d5a99; font: 900 18px/24px system-ui; pointer-events: none; animation: ko-pulse .8s ease-in-out infinite alternate; }
    @keyframes ko-pulse { to { transform: scale(1.5); background: #ff3d5a33; } }
    @media (prefers-reduced-motion: reduce) { .ko-warn { animation: none; } }
    .ko-side { display: grid; gap: 4px; width: 100%; min-width: 0; align-content: start; align-self: start; }  /* cards must not move under a thumb */
    .ko-info { display: grid; gap: 2px; width: 100%; }
    #keepout strong { font-size: .9rem; } #keepout span { font-size: .74rem; line-height: 1.15; color: var(--muted); }
    .ko-bar { height: 9px; width: 100%; border-radius: 9px; background: #0b0720; border: 1px solid #6ff3ff55; overflow: hidden; }
    .ko-bar i { display: block; height: 100%; background: linear-gradient(#c8fbff, #35c9ee); box-shadow: 0 0 8px #6fe6ff; }
    .ko-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(62px, 1fr)); gap: 4px; }
    .ko-card { display: grid; grid-template-rows: auto auto auto; justify-items: center; align-content: center; gap: 1px; min-height: 58px; }
    .ko-card i { font-style: normal; font-size: 1.35rem; line-height: 1.1; }
    .ko-card b { font-size: .64rem; line-height: 1.05; }
    .ko-card u { text-decoration: none; font-size: .8rem; font-weight: 800; color: #ffd45c; }
    .ko-card:disabled u { color: #ff8d8d; }
    .ko-legend { display: grid; gap: 3px; text-align: left; }
    .ko-legend p { margin: 0; font-size: .72rem; line-height: 1.2; }
    .ko-legend b { font-size: .95rem; margin-right: 4px; }
    .ko-where { font-size: .78rem; font-weight: 800; }
    #keepout button { padding: 3px 4px; font-size: .78rem; line-height: 1.15; touch-action: none; }
    ${def} .ko-side { max-height: var(--play-height); overflow-y: auto; }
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
  const head = el('strong', '', side), level = el('span', 'ko-level', side), sub = el('span', '', side), bar = el('div', 'ko-bar', side), fill = el('i', '', bar);
  const where = el('span', 'ko-where', side), legend = el('div', 'ko-legend', side);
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
  // An icon, a short name, and the price underneath.
  const card = (node, icon, name, price) => {
    node.classList.add('ko-card');
    node.replaceChildren();
    el('i', '', node).textContent = icon;
    el('b', '', node).textContent = name;
    el('u', '', node).textContent = price;
  };
  const upgrade = button(manage, () => order({type: 'upgrade', pad: selected}));
  const sell = button(manage, () => order({type: 'sell', pad: selected}));
  const meteor = button(side, () => { armed = !armed; render(); });
  meteor.classList.add('ko-meteor');
  side.insertBefore(tip, legend);   // what the picked tower does sits right under its name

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

  const ICON = {cannon: '💣', fan: '💨', hammer: '🔨', spikes: '🔱', spring: '🦘', ice: '🧊', boulder: '🪨', mine: '⛏️'};
  // Each kind of pad has its own shape and colour; the legend and the build cards use the same ones.
  const SPOT = {floor: ['■', 'Floor pad', '#f2c45a'], side: ['●', 'Wall perch', '#7dffb0'], drop: ['◆', 'Chute', '#ff9a62'], mine: ['⬢', 'Mine plot', '#ffd45c']};
  function pad([id, type, x, , z]) {
    const [px, py] = point(x, z), tower = info.towers.find(t => t[0] === id);
    if (id === selected) disc(px, py, 34, '#ffffffaa');
    ctx.beginPath();
    if (type === 'side') ctx.arc(px, py, 22, 0, Math.PI * 2);
    else if (type === 'mine') { for (let i = 0; i < 6; i++) ctx[i ? 'lineTo' : 'moveTo'](px + Math.cos(i * Math.PI / 3) * 25, py + Math.sin(i * Math.PI / 3) * 25); ctx.closePath(); }
    else if (type === 'drop') { ctx.moveTo(px, py - 27); ctx.lineTo(px + 27, py); ctx.lineTo(px, py + 27); ctx.lineTo(px - 27, py); ctx.closePath(); }
    else ctx.rect(px - 21, py - 21, 42, 42);
    const color = SPOT[type]?.[2] ?? '#f2c45a';
    ctx.fillStyle = tower ? color : '#12141daa'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.stroke();
    if (!tower) return write('+', px, py, 28, color);
    write(ICON[tower[1]] ?? '?', px, py - 3, 24);
    write('•'.repeat(tower[2]), px, py + 15, 16, '#141b22');
  }

  const block = (x0, x1, z0, z1, color, lip) => {
    const [px, py] = point(x0, z0), w = (x1 - x0) * 20, h = (z1 - z0) * 20;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(px, py, w, h, 7); ctx.fill();
    ctx.fillStyle = lip; ctx.fillRect(px + 3, py + h - 6, w - 6, 5);
  };
  function map() {
    const [back, ground, trim] = info.skin ?? ['#1b1646', '#8f88b8', '#ffd166'];
    const fade = ctx.createLinearGradient(0, 0, 0, 520);
    fade.addColorStop(0, back);
    fade.addColorStop(1, '#07060f');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 880, 520);
    const shade = y => `color-mix(in srgb, ${ground} ${Math.min(100, 55 + y * 7)}%, #000)`;
    const solids = info.solids.map((s, i) => [s, info.ice?.includes(i) ? '#cfefff' : shade(s[4]), trim]);
    const stones = (info.tiles ?? []).filter((t, i) => !info.gone?.includes(i)).map(([x0, x1, z0, z1, y]) => [[x0 + .15, x1 - .15, z0, z1, y], shade(y), '#0009']);
    const movers = info.movers.map(s => [s, '#a8744a', '#55e6ff']);
    for (const [[x0, x1, z0, z1], color, lip] of [...solids, ...stones, ...movers].sort((a, b) => a[0][4] - b[0][4])) block(x0, x1, z0, z1, color, lip);
    (info.hazards ?? []).forEach(hazard);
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

  // Quiet hazards are faint, warning ones flash a ring, live ones are solid.
  function hazard([type, a, b, c, d, dir], i) {
    const state = info.hz?.[i] ?? 0;
    if (type === 'gust') {
      const [px, py] = point(a, c), w = (b - a) * 20, h = (d - c) * 20;
      if (state) { ctx.fillStyle = state === 2 ? '#e8fbff55' : '#e8fbff25'; ctx.fillRect(px, py, w, h); }
      for (let x = px + 25; x < px + w; x += 45) write(dir > 0 ? '⇊' : '⇈', x, py + h / 2, 30, state ? '#fff' : '#ffffff66');
      return;
    }
    if (type === 'saw') {   // its state is where it is now
      const [px, py] = point(a, info.hz?.[i] ?? b);
      disc(px, py, c * 24, '#ff5a3d'); disc(px, py, c * 14, '#eef2ff');
      return;
    }
    const [px, py] = point(a, b), color = type === 'bolt' ? '#c9a2ff' : '#ff8a2a';
    ctx.beginPath(); ctx.arc(px, py, c * 20, 0, Math.PI * 2);
    ctx.lineWidth = state ? 6 : 3; ctx.strokeStyle = state ? color : color + '77'; ctx.stroke();
    if (state === 2) disc(px, py, c * 20, color);
    write(type === 'bolt' ? '⚡' : '🔥', px, py, state === 2 ? 30 : 20);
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
      for (const [kind, name, padType, price, about] of info.shop) {
        const node = button(shopBox, () => order({type: 'build', pad: selected, kind}));
        card(node, ICON[kind] ?? '?', name.replace(/ (Cannon|Chute)$/, ''), `${price}g`);
        node.title = about;
        cards.set(kind, {node, name, padType, price, about});
      }
      // What can go where, in the same shapes and colours as the map.
      legend.replaceChildren();
      for (const type of Object.keys(SPOT)) {
        const kinds = info.shop.filter(item => item[2] === type);
        if (!kinds.length) continue;
        const row = el('p', '', legend), mark = el('b', '', row);
        mark.textContent = SPOT[type][0];
        mark.style.color = SPOT[type][2];
        row.append(`${SPOT[type][1]}: ${kinds.map(item => ICON[item[0]]).join(' ')}`);
      }
    }
    const spot = info.pads.find(p => p[0] === selected);
    const tower = spot && info.towers.find(t => t[0] === selected);
    const usable = info.phase === 'raid' && info.gold >= info.meteorCost && !(info.meteorWait > 0);
    if (!usable) armed = false;
    shopBox.hidden = !spot || Boolean(tower);
    legend.hidden = Boolean(spot);
    where.hidden = !spot;
    for (const item of cards.values()) {
      item.node.hidden = item.padType !== spot?.[1];
      item.node.disabled = !playing || item.price > info.gold;
    }
    manage.hidden = !tower;
    if (spot) {
      const [mark, label, color] = SPOT[spot[1]] ?? ['■', 'Pad', '#f2c45a'];
      text(where, tower ? `${ICON[tower[1]]} ${cards.get(tower[1])?.name} on this ${label.toLowerCase()}` : `${mark} ${label}: pick what to build`);
      where.style.color = color;
    }
    if (tower) {
      const [, kind, level, price, value] = tower;
      card(upgrade, '⬆️', price ? `Upgrade to L${level + 1}` : 'Max level', price ? `${price}g` : '✔');
      card(sell, '💰', 'Sell', `+${value}g`);
      upgrade.disabled = !price || price > info.gold || level >= 3;
    }
    meteor.disabled = !usable;
    meteor.setAttribute('aria-pressed', String(armed));
    text(meteor, armed ? '☄️ TAP THE MAP to strike' : info.meteorWait > 0 ? `☄️ Meteor in ${Math.ceil(info.meteorWait)}s` : `☄️ Meteor · ${info.meteorCost}g`);
    mapBox.classList.toggle('ko-armed', armed);

    difficulty();
    text(head, `${info.gold}g · Wave ${info.wave}/${info.waves} · ${info.phase} ${Math.ceil(info.left)}s`);
    text(sub, `Crystal ${info.hp}/${info.maxHp} · +${info.income}g/s in raids · save for +${info.interest}g interest`);
    const kind = tower && cards.get(tower[1]);
    text(tip, tower ? `${kind.name} L${tower[2]}: ${info.fx[tower[1]]?.[tower[2] - 1] ?? ''}.${tower[2] < 3 ? ` Next: ${info.fx[tower[1]]?.[tower[2]] ?? ''}.` : ' Fully upgraded.'}`
      : spot ? '' : info.note || 'Tap a pad on the map. Hidden traps show only on this screen.');
    canvas.setAttribute('aria-label', 'Your fortress map');
  }

  function difficulty() {
    level.className = `ko-level l${info.level ?? 1}`;
    text(level, info.place ? `${info.place} · ${info.rating}` : '');
  }

  function runner() {
    shopBox.hidden = manage.hidden = meteor.hidden = legend.hidden = where.hidden = true;   // left over from a defending round
    difficulty();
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
    toggle.textContent = mapOn ? '🗺 Hide map' : '🗺 Show map';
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

  // The fixed parts of the map arrive once per round (info.map); every later update is only what changed.
  let fixed = null, asked = 0;
  function update(next) {
    if (!next) return;
    if (next.map) fixed = {m: next.m, ...next.map};
    if (next.m !== undefined) {
      if (fixed?.m === next.m) next = {...fixed, ...next};
      else if (performance.now() - asked > 1500) { asked = performance.now(); send({keepout: {need: 'map'}}); return; }
      else return;
    }
    if (next.role === 'runner' && info?.role === 'runner' && next.health < info.health) navigator.vibrate?.(next.health > 0 ? 80 : 200);
    info = next;
    render();
  }
  update({phase: 'join', color: '#f2c45a'});
  return {update};
}

/* Bolt Bucket Brawl on the phone: tap a card to draft it, see the part in your hand and choose which button
   fires it, and in the brawl every button wears the picture and name of what it sets off.
   Parts are drawn with the game's own art.js. Host -> phone: see lens() in Bolt Bucket Brawl/game.js.
   Phone -> host: {bots: {pick: slot} | {key: button}}. */
export async function installBotsPhone({actions, setActionLabel, send, buzz}) {
  const folder = '../Bolt%20Bucket%20Brawl/', version = new URL(import.meta.url).search;
  await Promise.all(['sim.js', 'art.js'].map(file => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = folder + file + version;
    script.onload = resolve;
    script.onerror = () => reject(new Error(file + ' did not load'));
    document.head.append(script);
  })));
  const {PIECES, TIERS} = window.brawl;
  const scratch = document.createElement('canvas');
  scratch.width = scratch.height = 320;
  const pen = scratch.getContext('2d', {willReadFrequently: true}), art = window.brawlArt(pen);
  const crop = document.createElement('canvas');
  crop.width = crop.height = 112;

  // Pictures of parts, painted once each, then trimmed so every part fills its square.
  const pictures = new Map();
  function picture(type) {
    if (!pictures.has(type)) {
      pen.clearRect(0, 0, 320, 320);
      art.part(type, 140, 160, 100, -1, 0, 0, {turns: PIECES[type].turns});
      const {data} = pen.getImageData(0, 0, 320, 320);
      let left = 320, top = 320, right = 0, bottom = 0;
      for (let y = 0; y < 320; y++) for (let x = 0; x < 320; x++) if (data[(y * 320 + x) * 4 + 3] > 40) {
        left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
      const size = Math.max(right - left, bottom - top) + 1, ctx = crop.getContext('2d');
      ctx.clearRect(0, 0, 112, 112);
      ctx.drawImage(scratch, (left + right - size) / 2, (top + bottom - size) / 2, size, size, 0, 0, 112, 112);
      pictures.set(type, crop.toDataURL());
    }
    return pictures.get(type);
  }

  const G = 'body[data-game="bots"]';
  const style = document.createElement('style');
  style.textContent = `
    ${G} { --accent: #ffc933; }
    ${G} #controls { grid-template-columns: .85fr 1.5fr 1.15fr; }
    ${G} #movement { grid-area: 1 / 1; }
    ${G} #actions { grid-area: 1 / 3; --face-size: clamp(60px, min(13.5cqw, calc(var(--play-height) / 2.65)), 124px); }
    ${G} #hint { display: none; }
    ${G} #bots { grid-area: 1 / 2; align-self: stretch; display: grid; align-content: start; justify-items: center; gap: 5px; min-width: 0; max-height: var(--play-height); overflow-y: auto; text-align: center; }
    ${G}[data-bots="draft"] #controls { grid-template-columns: minmax(0, 1fr); }
    ${G}[data-bots="draft"] :is(#movement, #actions) { display: none; }
    ${G}[data-bots="draft"] #bots { grid-area: 1 / 1; }
    #bots h2 { margin: 0; font-size: 1.05rem; line-height: 1.2; }
    #bots p { margin: 0; font-size: .76rem; line-height: 1.2; color: var(--muted); }
    #bots .row { display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; width: 100%; }
    #bots .card { display: grid; justify-items: center; gap: 0; width: 76px; min-height: 76px; padding: 2px; border: 3px solid var(--tier); border-radius: 12px; background: #241a3a; color: #fff6e0; font: 800 .6rem/1.1 system-ui; touch-action: manipulation; }
    #bots .card img { width: 48px; height: 48px; }
    #bots .card:disabled { opacity: 1; }
    #bots .card.gone { visibility: hidden; }
    #bots .card.aim { box-shadow: 0 0 0 3px #fff; }
    #bots .big img { width: min(64px, calc(var(--play-height) * .24)); height: auto; }
    #bots .big { display: grid; justify-items: center; border: 3px solid var(--tier); border-radius: 16px; padding: 2px 12px 4px; background: #241a3a; }
    #bots .keys button { width: 44px; height: 44px; border-radius: 50%; border: 3px solid #1a1220; color: #fff; font: 900 1.1rem system-ui; opacity: .45; text-shadow: 0 1px 2px #000; }
    #bots .keys button[aria-pressed="true"] { opacity: 1; box-shadow: 0 0 0 3px #fff; }
    #bots .mini { width: 34px; height: 34px; border: 2px solid var(--tier); border-radius: 8px; background: #241a3a; }
    /* Picture in the middle, letter pinned on top, name underneath. */
    ${G} #face-buttons .action.bots-loaded { display: grid; grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: center; gap: 0; padding: 8px 2px 4px; }
    ${G} #face-buttons .action.bots-loaded .face-letter { position: absolute; top: 3px; left: 50%; transform: translateX(-50%); }
    ${G} #face-buttons .action.bots-loaded .action-icon { display: none; }
    ${G} #face-buttons .action .bots-icon { width: calc(var(--face-size) * .5); height: calc(var(--face-size) * .5); pointer-events: none; }
    ${G} #face-buttons .action.bots-loaded .action-label { font-size: calc(var(--face-size) * .115); line-height: 1; opacity: 1; }
    ${G} #face-buttons .action.bots-cooling { filter: grayscale(.9) brightness(.55); }
  `;
  document.head.append(style);

  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  const root = el('div', {id: 'bots'});
  document.getElementById('controls').insertBefore(root, document.getElementById('actions'));

  const tiered = (node, tier) => { node.style.setProperty('--tier', art.TIER_COLORS[tier]); return node; };
  const image = type => el('img', {src: picture(type), alt: ''});
  const mini = ([type, tier]) => tiered(el('img', {src: picture(type), className: 'mini', alt: PIECES[type].name, title: PIECES[type].name}), tier);
  const title = text => el('h2', {textContent: text});
  const note = text => el('p', {textContent: text});

  // A button shows its letter, the part's picture and its name. An empty name hides the button.
  function face(number, label, type) {
    const action = actions.get(number);
    if (!action) return;
    setActionLabel(action, label);
    let icon = action.element.querySelector('.bots-icon');
    action.element.classList.toggle('bots-loaded', Boolean(type));
    if (!type) return icon?.remove();
    if (!icon) { icon = el('img', {className: 'bots-icon', alt: ''}); action.caption.before(icon); }
    if (icon.dataset.type !== type) { icon.dataset.type = type; icon.src = picture(type); }
  }
  function faces(list) {
    for (const number of [0, 1, 2, 3]) {
      const [label = '', type, cooling] = list[number] ?? [];
      face(number, label, type);
      actions.get(number)?.element.classList.toggle('bots-cooling', Boolean(cooling));
    }
  }

  function draft(info) {
    const cards = info.cards.map((card, slot) => {
      if (!card) return el('span', {className: 'card gone'});
      const [type, tier] = card;
      const node = el('button', {type: 'button', className: 'card' + (info.turn && slot === info.cursor ? ' aim' : ''), disabled: !info.turn},
        image(type), el('span', {textContent: PIECES[type].name}));
      node.setAttribute('aria-label', `${TIERS[tier].name} ${PIECES[type].name}: ${PIECES[type].text}`);
      node.addEventListener('click', () => { buzz(12); send({bots: {pick: slot}}); });
      return tiered(node, tier);
    });
    return [title(info.turn ? 'YOUR PICK! Tap a part' : `${info.who} is picking…`), el('div', {className: 'row'}, ...cards),
      el('div', {className: 'row'}, ...info.tray.map(mini))];
  }

  function place(info) {
    if (!info.held) return [title('All bolted on!'), note('Look at the TV.')];
    const [type, tier] = info.held, spec = PIECES[type];
    const nodes = [tiered(el('div', {className: 'big'}, image(type), el('h2', {textContent: spec.name}), note(TIERS[tier].name)), tier), note(spec.text)];
    if (spec.fire) {
      const keys = art.BUTTONS.map(([letter, color], key) => {
        const node = el('button', {type: 'button', textContent: letter});
        node.style.background = color;
        node.setAttribute('aria-pressed', key === info.key);
        node.setAttribute('aria-label', `Fire it with ${letter}`);
        node.addEventListener('click', () => send({bots: {key}}));
        return node;
      });
      nodes.push(note('Which button fires it?'), el('div', {className: 'row keys'}, ...keys));
    }
    if (info.queue.length) nodes.push(el('div', {className: 'row'}, ...info.queue.map(mini)));
    return nodes;
  }

  let shown = '', last = null, turn = false;
  function update(info) {
    if (!info) return;
    const key = JSON.stringify(info);
    if (key === shown) return;
    shown = key;
    last = info.phase;
    document.body.dataset.bots = info.phase;
    if (info.turn && !turn) buzz([60, 40, 100]);
    turn = Boolean(info.turn);
    if (info.phase === 'draft') root.replaceChildren(...draft(info));
    else if (info.phase === 'place') {
      root.replaceChildren(...place(info));
      const spec = info.held && PIECES[info.held[0]];
      faces(spec ? [['Bolt', info.held[0]], ['Toss'], [spec.turns ? 'Turn' : ''], [spec.fire ? 'Button' : '']] : []);
    } else if (info.phase === 'fight') {
      const loaded = info.buttons.map(list => {
        if (!list.length) return [''];
        const [type] = list[0];
        return [PIECES[type].name + (list.length > 1 ? ` +${list.length - 1}` : ''), type, list.every(([, , ready]) => !ready)];
      });
      faces(loaded);
      const gadgets = info.buttons.flat().length;
      root.replaceChildren(title(gadgets ? 'FIRE!' : 'No gadgets this time'), note(info.wheels ? `Your stick steers ${info.wheels} wheel${info.wheels > 1 ? 's' : ''}.` : 'Watch the TV and cheer.'),
        el('div', {className: 'row'}, ...info.buttons.flatMap(list => list.map(mini))));
    } else {
      faces(info.phase === 'menu' ? [['Start'], ['Lobby'], ['Change'], ['']] : info.phase === 'over' ? [['Again'], ['Menu']] : []);
      root.replaceChildren(title('BOLT BUCKET BRAWL'), note(info.phase === 'menu' ? 'Left and right pick your team.' : info.phase === 'over' ? 'What a mess.' : 'You are in next round.'));
    }
  }
  update({phase: 'menu'});
  return {update};
}

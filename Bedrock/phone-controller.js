// Bedrock Rivals on the phone: one stick, three buttons, your build in the middle, and big cards
// to tap when you level up.
export function installBedrockPhone({actions, send, neutral, setActionLabel}) {
  const controls = document.getElementById('controls');
  const style = document.createElement('style');
  style.textContent = `
    body[data-game="bedrock"] { --base: #151022; --panel: #2a1f40; --edge: #8d6bd1; --accent: #ffd45c; }
    body[data-game="bedrock"] #controls { grid-template-columns: .9fr 1.3fr .9fr; position: relative; }
    body[data-game="bedrock"] #actions { grid-area: 1 / 3; --face-size: clamp(52px, min(12.5cqw, calc(var(--play-height) / 2.5)), 110px); }
    #br { grid-area: 1 / 2; display: grid; align-content: center; gap: 5px; margin: 0; min-width: 0; text-align: center; }
    #br strong { font-size: 1rem; } #br small { color: var(--muted); font-size: .72rem; line-height: 1.2; }
    .br-bar { position: relative; height: 17px; border-radius: 9px; background: #ffffff1c; overflow: hidden; font-size: .68rem; font-weight: 800; line-height: 17px; }
    .br-bar i { position: absolute; inset: 0 auto 0 0; } .br-bar b { position: relative; text-shadow: 0 1px 3px #000; }
    .br-trees { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; font-size: .62rem; }
    .br-trees span { border: 2px solid var(--c); border-radius: 8px; padding: 2px 0; color: var(--c); }
    .br-cards { display: grid; gap: 5px; }
    #br .br-cards button { display: grid; gap: 1px; min-height: 0; padding: 5px 8px; text-align: left; border: 3px solid var(--c); border-radius: 12px; background: var(--panel); touch-action: manipulation; }
    #br .br-cards b { color: var(--c); font-size: .92rem; } #br .br-cards small { font-size: .7rem; color: #fff; }
  `;
  document.head.append(style);
  const root = document.createElement('section');
  root.id = 'br';
  root.setAttribute('aria-live', 'polite');
  controls.insertBefore(root, document.getElementById('actions'));

  let signature = '', cardKey = '', hp = null;
  const el = (tag, parent, text = '', className = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    parent.append(node);
    return node;
  };
  function bar(parent, share, color, label) {
    const node = el('div', parent, '', 'br-bar');
    const fill = el('i', node);
    fill.style.width = Math.max(0, Math.min(1, share)) * 100 + '%';
    fill.style.background = color;
    el('b', node, label);
  }
  const labels = map => { for (const [number, action] of actions) setActionLabel(action, map[number] ?? null); };

  function update(info) {
    if (!info || info.version !== 3) return;
    const next = JSON.stringify(info);
    if (next === signature) return;
    signature = next;
    document.getElementById('status').textContent = info.team;
    document.getElementById('status').style.color = info.color;
    const play = info.phase === 'play';
    labels(play ? {0: 'Strike', 1: 'Dash' + (info.dash ? ` ${info.dash}` : ''), 2: info.power[1] + (info.power[3] ? ` ${info.power[3]}` : ''), 7: 'Pause'}
      : info.phase === 'watch' ? {} : info.phase === 'paused' ? {0: 'Resume', 2: 'Quit'} : {0: info.phase === 'over' ? 'Rematch' : info.host ? 'Start' : null, 2: info.phase === 'over' ? 'Teams' : 'Switch team'});
    if (play) {
      actions.get(1).element.style.opacity = info.dash ? '.4' : '1';
      actions.get(2).element.style.opacity = info.power[3] ? '.4' : '1';
      if (hp !== null && info.hp < hp) navigator.vibrate?.(40);
      hp = info.hp;
    } else {
      hp = null;
      for (const action of actions.values()) action.element.style.opacity = '1';
    }
    // The cards are rebuilt only when they change, so a tap is never lost to a refresh.
    const key = play && info.offer ? JSON.stringify(info.offer) : '';
    if (key && key === cardKey) return;
    cardKey = key;
    root.replaceChildren();
    if (key) {
      neutral();
      el('strong', root, `Level ${info.level}! Pick a perk`);
      const cards = el('div', root, '', 'br-cards');
      info.offer.forEach(([id, name, text, tree, color, owned], pick) => {
        const card = el('button', cards);
        card.type = 'button';
        card.style.setProperty('--c', color);
        el('b', card, `${name} · ${tree} ${owned + 1}/3`);
        el('small', card, text);
        card.addEventListener('pointerdown', () => { send({bedrock: {pick, perk: id}}); navigator.vibrate?.(20); });
      });
    } else if (play) {
      el('strong', root, info.down ? `Respawning in ${info.down}…` : `Lv ${info.level} ${info.title}`);
      bar(root, info.hp / info.maxHp, '#ff4d6a', `Health ${Math.max(0, info.hp)}`);
      bar(root, info.bag / info.cap, '#c99312', info.bag >= info.cap ? 'BAG FULL, GO HOME' : `Bag ${info.bag}/${info.cap}`);
      bar(root, info.xp, '#6a4fc0', 'Next level');
      const trees = el('div', root, '', 'br-trees');
      for (const [name, color, count, power] of info.builds) {
        const node = el('span', trees, `${name} ${Math.min(count, 4)}`);
        node.style.setProperty('--c', color);
        node.title = `Three picks unlock ${power}`;
      }
      el('small', root, info.power[2]);
    } else if (info.phase === 'paused') {
      el('strong', root, 'Paused');
    } else if (info.phase === 'over') {
      el('strong', root, info.headline);
      el('small', root, info.detail);
    } else {
      el('strong', root, info.phase === 'watch' ? 'You join the next match' : `You are on ${info.team}`);
      el('small', root, 'Walk into rock to dig. Carry ore home to level up. Three picks in one path unlocks its power.');
    }
  }
  return {update, reset() { signature = cardKey = ''; }};
}

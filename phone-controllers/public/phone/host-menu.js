/* Player 1's tap menu, plus the "lost the TV" and loading covers. The TV reads whatever menu it is
   showing and sends it here, so every game gets the same clean settings list.
   TV -> phone: {couchMenu: null | {p1, leader, open, title, items: [{id, label, on}], extra: [...]}}
   Phone -> TV: {couchMenuPick: id | 'back', at?: choice}; an item with options and at is a setting. */
export function installHostMenu({send, neutral, buzz, lobby}) {
  const style = document.createElement('style');
  style.textContent = `
    .hm-open { justify-self: center; border: 2px solid #10131c; border-radius: 99px; background: #ffd166; color: #10131c; min-height: 44px; padding: 0 12px; font: 800 .85rem system-ui, sans-serif; white-space: nowrap; }
    .hm-chip { position: fixed; z-index: 40; left: 50%; translate: -50% 0; bottom: max(10px, env(safe-area-inset-bottom)); border-radius: 99px; white-space: nowrap; margin: 0; padding: 6px 14px; background: #10131ce6; color: #fff; font: 800 .85rem system-ui, sans-serif; pointer-events: none; }
    .hm-sheet { position: fixed; inset: 0; z-index: 50; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; background: #10131c; color: #fff; font-family: system-ui, sans-serif; }
    .hm-sheet header { display: block; padding: max(14px, env(safe-area-inset-top)) 16px 8px; }
    .hm-sheet header small { display: block; color: #ffd166; font-weight: 800; }
    .hm-sheet h2 { margin: 2px 0 0; font-size: 1.5rem; line-height: 1.15; }
    .hm-list { overflow-y: auto; overscroll-behavior: contain; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr)); align-content: start; gap: 10px; padding: 8px 16px 16px; }
    .hm-list button, .hm-foot button { font: 700 1.05rem system-ui, sans-serif; min-height: 56px; border-radius: 14px; border: 2px solid #454d63; background: #222839; color: #fff; padding: 10px 14px; touch-action: manipulation; }
    .hm-list button { display: flex; justify-content: space-between; align-items: center; gap: 12px; text-align: left; }
    .hm-list button b { color: #a9f0bf; text-align: right; }
    .hm-list button[aria-pressed="true"] { border-color: #a9f0bf; background: #1f3a37; }
    .hm-foot button.primary { flex: 1.5; background: #ffd166; border-color: #ffd166; color: #10131c; font-size: 1.2rem; }
    .hm-list button:active, .hm-foot button:active { transform: scale(.97); }
    .hm-setting { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .hm-sheet header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 12px; padding-top: max(8px, env(safe-area-inset-top)); }
    .hm-sheet header h2 { width: auto; max-width: none; margin: 0; font-size: 1.15rem; white-space: nowrap; }
    .hm-setting > span { flex: 0 0 4.5rem; color: #ffd166; font-weight: 800; }
    .hm-list .hm-setting button { justify-content: center; min-height: 40px; padding: 4px 10px; font-size: .85rem; }
    .hm-foot { display: flex; gap: 10px; padding: 10px 16px max(12px, env(safe-area-inset-bottom)); border-top: 1px solid #2c3350; }
    .hm-foot button { flex: 1; }
    .hm-cover { position: fixed; inset: 0; z-index: 60; display: grid; place-content: center; justify-items: center; gap: 14px; padding: 24px; text-align: center; background: #10131cf5; color: #fff; font: 800 1.2rem system-ui, sans-serif; }
    .hm-cover i { width: 46px; height: 46px; border-radius: 50%; border: 5px solid #ffffff30; border-top-color: #ffd166; animation: hm-spin .8s linear infinite; }
    .hm-cover button { font: inherit; min-height: 52px; padding: 0 24px; border-radius: 99px; border: 0; background: #ffd166; color: #10131c; }
    :is(.hm-open, .hm-chip, .hm-sheet, .hm-cover)[hidden], .hm-cover button[hidden] { display: none; }
    :is(.hm-open, .hm-sheet, .hm-cover) button:focus-visible, .hm-open:focus-visible { outline: 4px solid #fff; outline-offset: 2px; }
    @keyframes hm-spin { to { rotate: 1turn; } }
  `;
  document.head.append(style);
  const make = (tag, className, text) => Object.assign(document.createElement(tag), {className, textContent: text ?? ''});
  const tapButton = (text, onclick, className = '') => Object.assign(make('button', className, text), {type: 'button', onclick});

  const open = tapButton('', () => { hidden = false; render(); }, 'hm-open');
  const chip = make('p', 'hm-chip');
  const sheet = make('section', 'hm-sheet');
  sheet.setAttribute('aria-label', 'Player 1 menu');
  const head = make('header'), who = make('small'), title = make('h2');
  head.append(who, title);
  const list = make('div', 'hm-list'), foot = make('div', 'hm-foot');
  const hide = tapButton('', () => { hidden = true; render(); });
  const back = tapButton('Back to lobby', () => pick('back'));
  foot.append(hide, back);
  sheet.append(head, list, foot);
  const cover = make('div', 'hm-cover');
  cover.setAttribute('role', 'status');
  const coverText = make('span'), retry = tapButton('Reconnect', () => location.reload());
  cover.append(make('i'), coverText, retry);
  open.hidden = chip.hidden = sheet.hidden = cover.hidden = true;
  // The way back into the menu lives in the top bar, never floating over the controls.
  (document.querySelector('.utilities') ?? document.body).prepend(open);
  // Inside the pad's frame, so on a phone held upright they turn sideways with the controls.
  (document.querySelector('.controller-viewport') ?? document.body).append(chip, sheet, cover);

  let menu = null, hidden = lobby, drawn = '', wasOpen = false;

  function pick(id, at) {
    buzz([15]);
    send({couchMenuPick: id, ...(at !== undefined && {at})});
  }

  function render() {
    const mine = Boolean(menu?.p1);
    const showSheet = mine && !hidden;
    if (showSheet && sheet.hidden) neutral(); // let go of anything held before the menu covered it
    sheet.hidden = !showSheet;
    // In a match it only shows with the pause menu, unless this controller has no Pause button.
    open.hidden = !mine || showSheet || (!lobby && !menu.open && Boolean(document.querySelector('[data-action="9"]')));
    open.textContent = lobby ? '★ Pick a game' : '★ Menu';
    chip.hidden = mine || !menu?.open;
    chip.textContent = menu && !mine ? `${menu.leader} is choosing settings` : '';
    if (!showSheet) return;
    who.textContent = 'You are Player 1';
    title.textContent = menu.title;
    hide.textContent = lobby ? 'Back to the lobby game' : 'Use my controller';
    back.hidden = lobby;
    const key = JSON.stringify([menu.items, menu.extra]);
    if (key === drawn) return;
    drawn = key;
    const top = list.scrollTop;
    const nodes = [...menu.items, ...menu.extra].map(item => {
      if (item.options) {
        const row = make('div', 'hm-setting');
        row.setAttribute('role', 'group');
        row.setAttribute('aria-label', item.label);
        row.append(make('span', '', item.label), ...item.options.map((option, at) => {
          const choice = tapButton(option, () => pick(item.id, at));
          choice.setAttribute('aria-pressed', String(at === item.at));
          return choice;
        }));
        return row;
      }
      const node = tapButton('', () => pick(item.id), item.main ? 'primary' : '');
      const [name, value] = item.label.split(/:\s(.+)/);
      node.append(make('span', '', name));
      if (value) node.append(make('b', '', value));
      if (item.on !== undefined) node.setAttribute('aria-pressed', String(item.on));
      return node;
    });
    // The go button sits in the bottom bar, always in reach and never on top of a setting.
    const go = node => node.classList.contains('primary');
    list.replaceChildren(...nodes.filter(node => !go(node)));
    foot.replaceChildren(...nodes.filter(go), hide, back);
    if (!menu.items.length && !menu.extra.length) list.append(make('p', '', 'No settings on screen right now.'));
    list.scrollTop = top;
  }

  return {
    update(next) {
      menu = next;
      // A new menu on the TV opens the sheet; when the menu goes away, so does the sheet.
      const isOpen = Boolean(next?.open);
      if (isOpen !== wasOpen) { hidden = !isOpen; wasOpen = isOpen; }
      render();
    },
    cover(text, {button = false} = {}) {
      cover.hidden = !text;
      if (!text) return;
      coverText.textContent = text;
      retry.hidden = !button;
    },
  };
}

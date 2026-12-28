// Blitz Alpine phone: hold LEFT or RIGHT to carve, a center button the TV relabels, and a wide YODEL.
// Buttons drive the standard pad buttons: LEFT = 2, RIGHT = 1, CENTER = 0, YODEL = 3, extra = 5, START = 9.
export function installAlpinePhone({actions, setAction}) {
  const style = document.createElement('style');
  style.textContent = `
    body.alpine #controls, body.alpine .controller-footer, body.alpine #system-buttons { display: none !important; }
    body.alpine main { grid-template-rows: 48px minmax(0, 1fr); }
    /* The pad is always landscape: portrait phones show it turned a quarter-turn (pad.css),
       and fixed positioning inside the turned viewport stays inside it. */
    #ap { position: fixed; inset: calc(58px + var(--safe-top, 0px)) 0 0 0; display: grid; gap: 10px;
      grid-template-rows: auto minmax(0, 1fr) auto; padding: 0 max(12px, var(--safe-right, 0px)) max(12px, var(--safe-bottom, 0px)) max(12px, var(--safe-left, 0px));
      --c: #8fe3ff; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #ap[hidden], #ap [hidden] { display: none !important; }
    .ap-head { display: flex; align-items: baseline; gap: 12px; min-width: 0; }
    .ap-title { font: italic 900 clamp(1.3rem, 6vmin, 2.1rem)/1 system-ui, sans-serif; color: var(--c); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ap-place { margin-left: auto; font: italic 900 clamp(1.6rem, 9vmin, 3rem)/1 system-ui, sans-serif; }
    .ap-note { margin: 2px 0 0; color: var(--muted); font-size: clamp(.85rem, 3.4vmin, 1.1rem); min-height: 1.3em; }
    .ap-pad { display: grid; gap: 10px; grid-template: "left action right" 1fr / 1fr .9fr 1fr; min-height: 0; }
    #ap button { margin: 0; border-radius: 22px; font: 900 clamp(1.1rem, 6vmin, 2rem)/1 system-ui, sans-serif; letter-spacing: .02em;
      border: 3px solid var(--edge); background: var(--panel); color: var(--text); min-height: 0; touch-action: none; -webkit-tap-highlight-color: transparent; }
    #ap .ap-side { grid-area: left; display: grid; place-items: center; align-content: center; gap: 8px; }
    #ap .ap-side.right { grid-area: right; }
    #ap .ap-side svg { width: 38%; max-width: 78px; height: auto; fill: none; stroke: currentColor; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
    #ap .ap-side.right svg { transform: scaleX(-1); }
    #ap .ap-act { grid-area: action; }
    #ap .ap-act.hot { background: var(--c); color: #120d1f; border-color: var(--c); }
    #ap button.down { transform: scale(.97); background: color-mix(in srgb, var(--c) 45%, #120d1f); border-color: var(--c); }
    #ap button:disabled { opacity: .3; }
    #ap .ap-extra { display: flex; gap: 10px; }
    #ap .ap-extra button { flex: 1; font-size: clamp(.9rem, 3.8vmin, 1.2rem); padding: 12px 8px; border-radius: 14px; min-height: 52px; }
    #ap .ap-extra .ap-yodel { flex: 2.4; }
    #ap .ap-join { grid-area: 1 / 1 / -1 / -1; font-size: clamp(2rem, 12vmin, 4rem); background: var(--c); color: #120d1f; border-color: var(--c); }
    #ap.danger .ap-note { color: #ff8f84; font-weight: 800; }
    #ap.danger .ap-pad { outline: 4px solid #ff6b5e; outline-offset: 3px; border-radius: 24px; }
  `;
  document.head.append(style);
  document.body.classList.add('alpine');
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 3c-1 9-6 14-15 16m0 0 7-5m-7 5 7 3"/></svg>';
  const root = document.createElement('section');
  root.id = 'ap';
  root.hidden = true;
  root.setAttribute('aria-label', 'Blitz Alpine controls');
  root.innerHTML = `
    <div><div class="ap-head"><span class="ap-title"></span><span class="ap-place"></span></div><p class="ap-note" aria-live="polite"></p></div>
    <div class="ap-pad">
      <button type="button" class="ap-side left" data-n="2">${arrow}<span>LEFT</span></button>
      <button type="button" class="ap-act" data-n="0">TUCK</button>
      <button type="button" class="ap-side right" data-n="1">${arrow}<span>RIGHT</span></button>
      <button type="button" class="ap-join" data-n="0" hidden>JOIN</button>
    </div>
    <div class="ap-extra">
      <button type="button" class="ap-yodel" data-n="3">YODEL</button>
      <button type="button" class="ap-more" data-n="5" hidden></button>
      <button type="button" class="ap-start" data-n="9" hidden></button>
    </div>`;
  document.querySelector('main').after(root);
  const q = selector => root.querySelector(selector);
  const pointers = new Map();

  function release(id) {
    const button = pointers.get(id);
    if (!button) return;
    pointers.delete(id);
    if ([...pointers.values()].includes(button)) return;
    button.classList.remove('down');
    setAction(actions.get(Number(button.dataset.n)), false);
  }
  for (const button of root.querySelectorAll('button[data-n]')) {
    button.addEventListener('pointerdown', event => {
      if (button.disabled || button.hidden) return;
      event.preventDefault();
      try { button.setPointerCapture(event.pointerId); } catch {}
      pointers.set(event.pointerId, button);
      const action = actions.get(Number(button.dataset.n));
      if (action?.held) setAction(action, false); // A fast second tap is still a new press.
      setAction(action, true);
      button.classList.add('down');
      if (!document.hidden) navigator.vibrate?.(8);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, event => release(event.pointerId));
    button.addEventListener('contextmenu', event => event.preventDefault());
  }
  // A held button must never outlive the finger that pressed it.
  const clear = () => { for (const id of [...pointers.keys()]) release(id); };
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);

  function set(button, {text, shown = true, enabled = true}) {
    if (text !== undefined && button.textContent !== text) button.textContent = text;
    button.hidden = !shown;
    button.disabled = !enabled;
    if (!shown || !enabled) for (const [id, held] of [...pointers]) if (held === button) release(id);
  }

  function update(info) {
    root.hidden = !info;
    if (!info) { clear(); return; }
    root.style.setProperty('--c', info.color || '#8fe3ff');
    root.classList.toggle('danger', Boolean(info.danger));
    q('.ap-title').textContent = info.title || 'Blitz Alpine';
    q('.ap-place').textContent = info.place || '';
    q('.ap-note').textContent = info.note || '';
    const joining = info.screen === 'join';
    set(q('.ap-join'), {shown: joining && Boolean(info.join)});
    for (const side of root.querySelectorAll('.ap-side')) set(side, {shown: !joining, enabled: Boolean(info.steer)});
    set(q('.ap-act'), {text: info.action || '·', shown: !joining, enabled: Boolean(info.action)});
    q('.ap-act').classList.toggle('hot', Boolean(info.hot && info.action));
    set(q('.ap-yodel'), {shown: !joining, enabled: Boolean(info.yodel)});
    set(q('.ap-more'), {text: info.extra || '', shown: Boolean(info.extra)});
    set(q('.ap-start'), {text: info.start || '', shown: Boolean(info.start)});
  }
  return {update};
}

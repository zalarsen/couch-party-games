// Blitz Track phone: two big feet (LEFT / RIGHT) and one ACTION button that the TV relabels.
// Buttons drive the standard pad buttons: LEFT = 2, RIGHT = 1, ACTION = 0, HONK = 3, meet = 5, START = 9.
export function installTrackPhone({actions, setAction}) {
  const style = document.createElement('style');
  style.textContent = `
    body.track-v2 #controls, body.track-v2 .controller-footer, body.track-v2 #system-buttons { display: none !important; }
    body.track-v2 main { grid-template-rows: 48px minmax(0, 1fr); }
    /* The pad is always landscape: portrait phones show it turned a quarter-turn (pad.css),
       and fixed positioning inside the turned viewport stays inside it. */
    #tp { position: fixed; inset: calc(58px + var(--safe-top, 0px)) 0 0 0; display: grid; gap: 10px;
      grid-template-rows: auto minmax(0, 1fr) auto; padding: 0 max(12px, var(--safe-right, 0px)) max(12px, var(--safe-bottom, 0px)) max(12px, var(--safe-left, 0px));
      --c: #d4fa87; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
    #tp[hidden] { display: none; }
    .tp-head { display: flex; align-items: baseline; gap: 12px; min-width: 0; }
    .tp-title { font: 900 clamp(1.3rem, 6vmin, 2.1rem)/1 system-ui, sans-serif; font-style: italic; color: var(--c); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .tp-place { margin-left: auto; font: 900 clamp(1.6rem, 9vmin, 3rem)/1 system-ui, sans-serif; font-style: italic; }
    .tp-note { margin: 2px 0 0; color: var(--muted); font-size: clamp(.85rem, 3.4vmin, 1.1rem); min-height: 1.3em; }
    .tp-pad { display: grid; gap: 10px; grid-template: "left action right" 1fr / 1fr .9fr 1fr; min-height: 0; }
    #tp button { margin: 0; border-radius: 22px; font: 900 clamp(1.1rem, 6vmin, 2rem)/1 system-ui, sans-serif; letter-spacing: .02em;
      border: 3px solid var(--edge); background: var(--panel); color: var(--text); min-height: 0; touch-action: none; -webkit-tap-highlight-color: transparent; }
    #tp .tp-foot { grid-area: left; display: grid; place-items: center; align-content: center; gap: 6px; }
    #tp .tp-foot.right { grid-area: right; }
    #tp .tp-foot svg { width: 34%; max-width: 70px; height: auto; fill: currentColor; opacity: .85; }
    #tp .tp-foot.left svg { transform: scaleX(-1); }
    #tp .tp-act { grid-area: action; }
    #tp .tp-act.hot { background: var(--c); color: #120d1f; border-color: var(--c); animation: tp-pulse .5s ease-in-out infinite alternate; }
    #tp button.down { transform: scale(.96); filter: brightness(1.35); border-color: var(--c); }
    #tp button:disabled { opacity: .25; }
    #tp .tp-extra { display: flex; gap: 10px; }
    #tp .tp-extra button { flex: 1; font-size: clamp(.9rem, 3.8vmin, 1.2rem); padding: 12px 8px; border-radius: 14px; min-height: 52px; }
    #tp .tp-extra .tp-start { background: var(--c); color: #120d1f; border-color: var(--c); }
    #tp .tp-join { grid-area: 1 / 1 / -1 / -1; font-size: clamp(2rem, 12vmin, 4rem); background: var(--c); color: #120d1f; border-color: var(--c); }
    @keyframes tp-pulse { to { transform: scale(1.03); } }
    @media (prefers-reduced-motion: reduce) { #tp .tp-act.hot { animation: none; } }
  `;
  document.head.append(style);
  document.body.classList.add('track-v2');
  const foot = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2c2.5 0 4 2.6 4 6.2 0 2.4-.8 4.3-.8 6.3 0 1.3.8 2.1.8 3.7C12 20.6 10.3 22 8.4 22 6 22 4.6 20.2 4.6 17.6c0-2.9 1.2-5.2 1.2-8.4C5.8 5.6 5.6 2 8 2Zm9.5 4c1.4 0 2.5 1.6 2.5 4 0 2.1-.9 3.6-.9 5.4 0 1 .6 1.7.6 2.9 0 1.6-1.1 2.7-2.4 2.7-1.6 0-2.6-1.3-2.6-3.2 0-2 .8-3.6.8-5.9C15.5 9.4 15.8 6 17.5 6Z"/></svg>';
  const root = document.createElement('section');
  root.id = 'tp';
  root.hidden = true;
  root.setAttribute('aria-label', 'Blitz Track controls');
  root.innerHTML = `
    <div><div class="tp-head"><span class="tp-title"></span><span class="tp-place"></span></div><p class="tp-note" aria-live="polite"></p></div>
    <div class="tp-pad">
      <button type="button" class="tp-foot left" data-n="2">${foot}<span>LEFT</span></button>
      <button type="button" class="tp-act" data-n="0">ACTION</button>
      <button type="button" class="tp-foot right" data-n="1">${foot}<span>RIGHT</span></button>
      <button type="button" class="tp-join" data-n="0" hidden>JOIN</button>
    </div>
    <div class="tp-extra">
      <button type="button" class="tp-honk" data-n="3">HONK 📣</button>
      <button type="button" class="tp-toggle" data-n="5" hidden></button>
      <button type="button" class="tp-start" data-n="9" hidden></button>
    </div>`;
  document.querySelector('main').after(root);
  const q = selector => root.querySelector(selector);
  const pointers = new Map();
  for (const button of root.querySelectorAll('button[data-n]')) {
    const n = Number(button.dataset.n);
    const release = event => {
      if (pointers.get(event.pointerId) !== button) return;
      pointers.delete(event.pointerId);
      if (![...pointers.values()].some(other => other.dataset.n === button.dataset.n)) {
        setAction(actions.get(n), false);
        button.classList.remove('down');
      }
    };
    button.addEventListener('pointerdown', event => {
      if (button.disabled || button.hidden) return;
      event.preventDefault();
      try { button.setPointerCapture(event.pointerId); } catch {}
      pointers.set(event.pointerId, button);
      // A fresh press: release first so a fast second tap still counts as a new press.
      const action = actions.get(n);
      if (action?.held) setAction(action, false);
      setAction(action, true);
      button.classList.add('down');
      if (!document.hidden) navigator.vibrate?.(n === 1 || n === 2 ? 6 : 14);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, release);
    button.addEventListener('contextmenu', event => event.preventDefault());
  }
  function clear() {
    pointers.clear();
    for (const button of root.querySelectorAll('button.down')) button.classList.remove('down');
  }
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);

  let lastHot = false;
  function update(info) {
    root.hidden = !info;
    if (!info) { clear(); return; }
    root.style.setProperty('--c', info.color || '#d4fa87');
    q('.tp-title').textContent = info.title || 'Blitz Track';
    q('.tp-place').textContent = info.place || '';
    q('.tp-note').textContent = info.note || '';
    const joining = info.screen === 'join';
    q('.tp-join').hidden = !joining || !info.join;
    for (const el of root.querySelectorAll('.tp-foot, .tp-act')) el.hidden = joining;
    q('.tp-honk').hidden = joining;
    q('.tp-honk').textContent = info.honk || 'HONK 📣';
    for (const el of root.querySelectorAll('.tp-foot')) el.disabled = !info.feet;
    const label = info.footLabel;
    q('.tp-foot.left span').textContent = label ? label + ' L' : 'LEFT';
    q('.tp-foot.right span').textContent = label ? label + ' R' : 'RIGHT';
    const act = q('.tp-act');
    act.textContent = info.action || '·';
    act.disabled = !info.action;
    act.classList.toggle('hot', Boolean(info.hot && info.action));
    if (info.hot && info.action && !lastHot && !document.hidden) navigator.vibrate?.(20);
    lastHot = Boolean(info.hot && info.action);
    const toggle = q('.tp-toggle');
    toggle.hidden = !info.toggle;
    toggle.textContent = info.toggle || '';
    const start = q('.tp-start');
    start.hidden = !info.start;
    start.textContent = info.start || '';
  }
  return {update, reset() { clear(); update(null); }};
}

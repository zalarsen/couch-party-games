/* Shared text-answer phone UI for Feud Night ('feud') and Krillion ('krillion'). Protocol: ANSWER-PROTOCOL.md.
   TV -> phone (via couchJoinstick.describe): {answer: {mode: 'wait'|'type'|'buzz'|'vote'|'ready', ...}}.
   Phone -> TV: {answer: {type: 'submit'|'buzz'|'vote'|'pick'|'ready', seq, ...}}. */
const ACCENTS = {feud: '#ffb43d', krillion: '#c77dff'};
const THEMES = {
  feud: {bg: '#1d1206', bg2: '#4a2a06', panel: '#2d1c08', edge: '#8a5a14', ink: '#1d1206', glow: 'rgba(255,180,61,.28)'},
  krillion: {bg: '#0d0a24', bg2: '#2a1458', panel: '#1a1440', edge: '#5b3fa8', ink: '#12082a', glow: 'rgba(199,125,255,.3)'},
};
const COLOR = /^#[0-9a-f]{3,8}$/i;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';

export function installAnswerPhone({send, buzz}) {
  const key = document.body.dataset.game === 'krillion' ? 'krillion' : 'feud';
  const accent = ACCENTS[key], theme = THEMES[key];
  const G = `body[data-game="${key}"]`;
  const style = document.createElement('style');
  style.textContent = `
${G}{overflow:hidden!important;--accent:${accent};--base:${theme.bg};background:${theme.bg}}
${G} .controller-viewport{--pad-height:100dvh!important;position:static!important;top:auto!important;left:auto!important;width:100%!important;height:100dvh!important;min-height:0!important;transform:none!important;overflow:hidden!important;background:transparent!important}
${G} main{display:flex!important;flex-direction:column;gap:0!important;height:100dvh!important;min-height:0!important;max-width:none;padding:0!important}
${G} header{display:flex!important;min-height:0!important;height:18px;padding:0 8px;align-items:center;position:relative;z-index:3}
${G} header :is(h1,#system-buttons,.utilities,.identity>h1){display:none!important}
${G} #status{margin:0;font-size:10px;color:#fffa;line-height:18px}
${G} #controls{display:block!important;flex:0;width:0;height:0;overflow:visible;container-type:normal}
${G} #controls :is(#movement,#aim,#actions),${G} .controller-footer,${G} #hint{display:none!important}
${G} #controls[hidden]{display:none!important}
${G} .join-recovery{position:relative;z-index:3}
#ans{position:fixed;left:0;right:0;top:18px;z-index:2;display:flex;flex-direction:column;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;font-family:system-ui,-apple-system,sans-serif;color:#fff;-webkit-user-select:none;user-select:none;touch-action:manipulation;
  background:radial-gradient(120% 70% at 50% 0,${theme.bg2},transparent 70%),radial-gradient(60% 40% at 50% 100%,${theme.glow},transparent 70%),${theme.bg};
  padding:max(8px,env(safe-area-inset-top,0px)) max(14px,env(safe-area-inset-right,0px)) max(12px,env(safe-area-inset-bottom,0px)) max(14px,env(safe-area-inset-left,0px))}
#ans *{box-sizing:border-box}
.an-body{margin:auto 0;display:grid;gap:clamp(8px,2.4dvh,16px);justify-items:center;text-align:center;width:100%;max-width:560px;margin-inline:auto}
.an-team{display:inline-flex;align-items:center;gap:8px;padding:5px 14px 5px 8px;border-radius:99px;font-weight:900;font-size:1rem;background:#0007;border:3px solid var(--tc,${accent});max-width:100%}
.an-team b{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--tc,${accent});color:${theme.ink};font-size:1.1rem}
.an-team span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.an-emoji{font-size:clamp(4.5rem,24dvh,8rem);line-height:1;filter:drop-shadow(0 6px 0 #0006);animation:an-bob 1.6s ease-in-out infinite alternate}
.an-big{margin:0;font-size:clamp(1.7rem,8vw,2.6rem);font-weight:900;line-height:1.05;letter-spacing:-.02em;text-wrap:balance;text-shadow:0 3px 0 #0006}
.an-sub{margin:0;font-size:1.05rem;font-weight:700;color:#fffc;max-width:30ch;line-height:1.3}
.an-prompt{margin:0;font-size:clamp(1.3rem,6.4vw,2.1rem);font-weight:900;line-height:1.1;text-wrap:balance;max-width:20ch;text-shadow:0 3px 0 #0006}
.an-prompt.small{font-size:1.05rem;font-weight:800;color:#fffd;max-width:32ch}
.an-answer{margin:0;font-size:clamp(2rem,10vw,3.4rem);font-weight:900;line-height:1.05;word-break:break-word;max-width:100%;padding:12px 18px;border-radius:20px;background:${theme.panel};border:3px solid ${theme.edge};box-shadow:0 5px 0 #0007}
.an-hint{margin:0;font-size:.92rem;font-weight:700;color:#ffffffb8;max-width:34ch}
.an-form{display:grid;gap:10px;width:100%}
.an-input{width:100%;min-height:60px;font:900 1.5rem system-ui,sans-serif;padding:10px 16px;border-radius:18px;border:4px solid var(--accent);background:#fff;color:${theme.ink};text-align:center;-webkit-user-select:text;user-select:text;-webkit-appearance:none;appearance:none;box-shadow:0 5px 0 #0007}
.an-input::placeholder{color:#0006;font-weight:700}
.an-input:focus-visible{outline:4px solid #fff;outline-offset:2px}
.an-btn{font:inherit;font-weight:900;color:${theme.ink};background:var(--accent);border:4px solid #fff;border-radius:22px;width:100%;min-height:68px;padding:8px 16px;font-size:1.7rem;letter-spacing:.02em;text-transform:uppercase;cursor:pointer;box-shadow:0 7px 0 #0008;transition:transform .08s,box-shadow .08s,filter .15s}
.an-btn:active:not(:disabled){transform:translateY(5px);box-shadow:0 2px 0 #0008}
.an-btn:focus-visible,.an-chip:focus-visible{outline:4px solid #fff;outline-offset:3px}
.an-btn:disabled{filter:grayscale(.7) brightness(.7);cursor:default}
.an-btn.quiet{background:transparent;color:#fff;border-color:#fff7;min-height:52px;font-size:1.1rem;box-shadow:none}
.an-chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.an-chip{font:inherit;font-weight:800;font-size:1rem;min-height:44px;padding:6px 14px;border-radius:99px;border:2px solid ${theme.edge};background:${theme.panel};color:#fff;cursor:pointer}
.an-chip:active{background:${theme.edge}}
.an-msg{min-height:1.4em;margin:0;font-weight:800;font-size:.98rem;color:var(--accent)}
.an-msg.err{color:#ff9b8f}
.an-buzz{width:min(78vw,52dvh,340px);aspect-ratio:1;border-radius:50%;font:900 clamp(2.4rem,13vw,3.6rem)/1 system-ui,sans-serif;text-transform:uppercase;color:${theme.ink};border:8px solid #fff;cursor:pointer;background:radial-gradient(circle at 35% 28%,#fff9,transparent 36%),var(--accent);box-shadow:0 14px 0 #0009,0 0 60px ${theme.glow};transition:transform .07s,box-shadow .07s,filter .2s;padding:0}
.an-buzz:active:not(:disabled),.an-buzz.down{transform:translateY(10px);box-shadow:0 4px 0 #0009,0 0 60px ${theme.glow}}
.an-buzz:focus-visible{outline:5px solid #fff;outline-offset:5px}
.an-buzz:disabled{filter:grayscale(.85) brightness(.55);cursor:default}
.an-buzz.won:disabled{background:#3ddc84;filter:none;animation:an-pop .5s}
.an-buzz.lost:disabled{background:#ff6b5e;filter:brightness(.8)}
.an-votes{display:grid;grid-template-columns:1fr 1fr;gap:12px;width:100%}
.an-vote{font:inherit;font-weight:900;border-radius:24px;border:5px solid #fff;min-height:clamp(120px,26dvh,200px);font-size:1.3rem;display:grid;place-items:center;align-content:center;gap:2px;cursor:pointer;box-shadow:0 8px 0 #0008;color:#08210f;background:#3ddc84;transition:transform .08s,box-shadow .08s,filter .15s;padding:6px}
.an-vote i{font-style:normal;font-size:clamp(3rem,16vw,4.6rem);line-height:1}
.an-vote.no{background:#ff6b5e;color:#2a0a06}
.an-vote:active:not(:disabled){transform:translateY(6px);box-shadow:0 2px 0 #0008}
.an-vote:focus-visible{outline:4px solid #fff;outline-offset:3px}
.an-vote:disabled{cursor:default}
.an-vote.dim{filter:grayscale(.8) brightness(.5)}
.an-choices{display:grid;gap:10px;width:100%}
.an-choices .an-btn{font-size:1.25rem;text-transform:none;min-height:60px;background:${theme.panel};color:#fff;border-color:${theme.edge}}
.an-choices .an-btn.mine{background:var(--accent);color:${theme.ink};border-color:#fff}
.an-choices .an-btn.rich{display:grid;grid-template-columns:auto 1fr;align-items:center;column-gap:14px;text-align:left;text-transform:uppercase;min-height:104px;font-size:1.9rem;padding:10px 18px}
.an-choices .an-btn.rich i{font-style:normal;font-size:3rem;grid-row:span 2}
.an-choices .an-btn.rich small{font-size:.9rem;font-weight:700;text-transform:none;letter-spacing:0;opacity:.9;line-height:1.2}
.an-choices .an-btn.go{background:#3ddc84;color:#08210f;border-color:#fff}
.an-choices .an-btn.skip{background:#ffb43d;color:#2a1700;border-color:#fff}
.an-choices .an-btn.go:disabled:not(.mine),.an-choices .an-btn.skip:disabled:not(.mine){filter:grayscale(.8) brightness(.55)}
.an-emoji.huge{font-size:clamp(7rem,38dvh,13rem)}
.an-ring{position:relative;width:64px;height:64px;flex:none}
.an-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.an-ring circle{fill:none;stroke-width:7}
.an-ring .tr{stroke:#fff3}.an-ring .fg{stroke:var(--accent);stroke-linecap:round;transition:stroke-dashoffset .25s linear}
.an-ring span{position:absolute;inset:0;display:grid;place-items:center;font-weight:900;font-size:1.3rem;font-variant-numeric:tabular-nums}
.an-ring.low .fg{stroke:#ff6b5e}
.an-top{display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap}
.an-badge{display:grid;grid-template-columns:auto 1fr;align-items:center;column-gap:12px;width:100%;padding:8px 14px;border-radius:18px;text-align:left;color:#12082a;background:var(--bc,#ffd23f);border:3px solid #fff;box-shadow:0 5px 0 #0007}
.an-badge i{font-style:normal;font-size:2.2rem;line-height:1;grid-row:span 2}
.an-badge b{font-size:1.25rem;font-weight:900;letter-spacing:.06em;line-height:1.1}
.an-badge span{font-size:.95rem;font-weight:800;line-height:1.2}
.an-done{display:grid;gap:8px;justify-items:center;width:100%}
.an-check{font-size:3.4rem;line-height:1;animation:an-pop .45s}
@keyframes an-bob{to{transform:translateY(-10px) rotate(3deg)}}
@keyframes an-pop{0%{transform:scale(.7)}60%{transform:scale(1.12)}100%{transform:scale(1)}}
@keyframes an-shake{25%{transform:translateX(-8px)}75%{transform:translateX(8px)}}
.shake{animation:an-shake .3s}
@media (max-width:340px){.an-btn{font-size:1.4rem}.an-input{font-size:1.3rem}}
@media (orientation:landscape) and (max-height:480px){
  .an-body{grid-template-columns:1fr 1fr;align-items:center;column-gap:20px;max-width:none}
  .an-body>.an-wide{grid-column:1/-1}
  .an-emoji{font-size:5rem}
  .an-buzz{width:min(60dvh,300px)}
  .an-vote{min-height:100px}
  .an-body.single{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){#ans *{animation:none!important;transition:none!important}}
`;
  document.head.append(style);

  const el = (tag, cls, parent, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    parent?.append(n);
    return n;
  };
  const btn = (cls, text, parent, onclick) => {
    const b = el('button', cls, parent, text);
    b.type = 'button';
    if (onclick) b.addEventListener('click', onclick);
    return b;
  };

  const root = el('div'), live = el('div');
  root.id = 'ans';
  live.className = 'sr';
  live.setAttribute('aria-live', 'polite');
  live.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)';
  root.append(live);
  document.getElementById('controls').append(root);
  // The on-screen keyboard shrinks the visual viewport; keep the panel (and so the submit button) inside it.
  const vv = window.visualViewport;
  const fit = () => {
    if (!vv) return;
    root.style.height = Math.max(120, vv.height - 18) + 'px';
    root.style.transform = vv.offsetTop ? `translateY(${vv.offsetTop}px)` : '';
  };
  vv?.addEventListener('resize', fit);
  vv?.addEventListener('scroll', fit);
  fit();

  let info = {mode: 'wait', emoji: '📺', text: 'Watch the TV'};
  let sig = '', drawnSig = '', seq = Date.now(), offline = false, local = null, editing = false, draft = '', timerBase = null, ring = null, ringTotal = 0, sentTimer = 0, lastMode = null;
  const lastSent = {};
  let content = el('div', '', root);

  function emit(msg) {
    if (info.locked) return false;
    const now = performance.now();
    const k = msg.type + (msg.id ?? '');
    if (now - (lastSent[k] ?? -1e9) < 400) return false;   // double tap
    if (send({answer: {...msg, seq: seq + 1}}) === false) { offline = true; return false; }   // pad.send returns false while disconnected: do not pretend it was sent
    seq++; lastSent[k] = now; offline = false;
    buzz(18);
    return true;
  }
  // Optimistic: pending now, "sent" after 1.2 s, cleared as soon as the TV's describe changes.
  function mark(state) {
    local = {...state, sig, pending: true};
    clearTimeout(sentTimer);
    sentTimer = setTimeout(() => { if (local) { local.pending = false; render(); } }, 1200);
  }
  const say = text => { live.textContent = text; };

  function teamBand(parent) {
    const t = info.team;
    if (!t || typeof t !== 'object') return;
    const band = el('div', 'an-team', parent);
    band.style.setProperty('--tc', COLOR.test(t.color) ? t.color : accent);
    if (t.icon) el('b', '', band, str(t.icon, 4)).setAttribute('aria-hidden', 'true');
    el('span', '', band, str(t.name, 24) || 'Your team');
  }
  // Optional {badge: {icon, text, sub, color}}: a coloured strip that marks a special round (see ANSWER-PROTOCOL.md). Hosts that send none are unaffected.
  function badgeBand(parent) {
    const b = info.badge;
    if (!b || typeof b !== 'object' || !b.text) return;
    const band = el('div', 'an-badge an-wide', parent);
    band.style.setProperty('--bc', COLOR.test(b.color) ? b.color : accent);
    band.setAttribute('role', 'note');
    if (b.icon) el('i', '', band, str(b.icon, 8)).setAttribute('aria-hidden', 'true');
    el('b', '', band, str(b.text, 28));
    if (b.sub) el('span', '', band, str(b.sub, 70));
  }
  // Optional {persist: true}: the typed draft survives a reload (sessionStorage, per page + prompt id).
  const draftKey = () => 'ans-draft:' + location.pathname + location.search + '|' + (info.id ?? '') + '|' + (info.prompt ?? '');
  const store = (fn) => { try { fn(sessionStorage); } catch {} };
  function timerRing(parent) {
    ring = null;
    if (!timerBase) return;
    const box = el('div', 'an-ring', parent);
    box.setAttribute('role', 'timer');
    box.setAttribute('aria-label', 'Time left');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.innerHTML = '<circle class="tr" cx="32" cy="32" r="27"/><circle class="fg" cx="32" cy="32" r="27" stroke-dasharray="169.6" stroke-dashoffset="0"/>';
    box.append(svg);
    ring = {box, fg: svg.querySelector('.fg'), num: el('span', '', box)};
    tick();
  }
  function tick() {
    if (!ring || !timerBase) return;
    const left = Math.max(0, timerBase.left - (Date.now() - timerBase.at) / 1000);
    ring.num.textContent = Math.ceil(left);
    ring.fg.style.strokeDashoffset = 169.6 * (1 - Math.min(1, left / ringTotal));
    ring.box.classList.toggle('low', left <= 5);
  }
  setInterval(tick, 250);

  function render() {
    const hadFocus = content.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
    const next = el('div');
    const body = el('div', 'an-body', next);
    const m = info.mode;
    if (m === 'type') renderType(body);
    else if (m === 'buzz') renderBuzz(body);
    else if (m === 'vote') renderVote(body);
    else if (m === 'ready') renderReady(body);
    else renderWait(body);
    content.replaceWith(next);
    content = next;
    next.style.display = 'contents';
    root.scrollTop = 0;
    if (hadFocus) next.querySelector('input')?.focus();
  }

  function renderWait(body) {
    body.classList.add('single');
    teamBand(body);
    badgeBand(body);
    el('div', 'an-emoji' + (info.keep ? ' huge' : ''), body, str(info.emoji, 8) || '📺').setAttribute('aria-hidden', 'true');
    el('h1', 'an-big', body, str(info.text, 80) || 'Watch the TV');
    if (info.sub) el('p', 'an-sub', body, str(info.sub, 120));
    // optional button (e.g. "A CPU is playing for you" > Take over): sends {type: action.type} (only 'ready' is allowed)
    if (info.action && typeof info.action === 'object' && info.action.type === 'ready') {
      const sent = local?.type === 'ready';
      const b = btn('an-btn', sent ? 'Taking over…' : str(info.action.label, 24) || 'Take over', body, () => { if (!sent && emit({type: 'ready'})) { mark({type: 'ready'}); render(); } });
      b.disabled = sent || Boolean(info.locked);
    }
  }

  function renderType(body) {
    const maxLen = Math.max(1, Math.min(120, Math.floor(info.maxLen) || 40));
    const done = local?.type === 'submit' && !editing ? local : null;
    if (info.persist && !draft && !info.answered) store(ss => { draft = ss.getItem(draftKey()) || ''; });
    badgeBand(body);
    const answeredText = info.answered ? (typeof info.answered === 'string' ? str(info.answered, 120) : done?.text ?? draft) : done?.text;
    const head = el('div', 'an-top an-wide', body);
    teamBand(head);
    if (timerBase) timerRing(head);
    if (info.prompt) el('h1', 'an-prompt', body, str(info.prompt, 140));
    if (info.sub) el('p', 'an-sub', body, str(info.sub, 120));
    const form = el('form', 'an-form', body);
    if ((info.answered || done) && !editing) {
      form.className = 'an-done';
      el('div', 'an-check', form, done?.pending ? '⏳' : '✅').setAttribute('aria-hidden', 'true');
      el('p', 'an-answer', form, answeredText || '…');
      el('p', 'an-msg', form, done?.pending ? 'Sending…' : 'Answer locked in');
      if (info.canEdit && !info.locked) btn('an-btn quiet', 'Edit answer', form, () => { editing = true; draft = answeredText || draft; render(); });
      if (info.hint) el('p', 'an-hint', form, str(info.hint, 120));
      return;
    }
    const input = el('input', 'an-input', form);
    input.type = 'text';
    input.maxLength = maxLen;
    input.value = draft.slice(0, maxLen);
    input.placeholder = str(info.placeholder, 40) || 'Type your answer';
    // Set as real attributes: iOS ignores the autocorrect property, and the answer must reach the TV exactly as typed.
    for (const [name, value] of Object.entries({autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
      inputmode: 'text', name: 'a' + Math.random().toString(36).slice(2), 'data-gramm': 'false', 'data-lpignore': 'true', 'data-1p-ignore': ''})) input.setAttribute(name, value);
    input.enterKeyHint = 'send';
    input.setAttribute('aria-label', str(info.prompt, 140) || 'Your answer');
    input.disabled = Boolean(info.locked);
    const msg = el('p', 'an-msg', form);
    msg.setAttribute('role', 'status');
    // A bounce hint belongs to the text that was rejected: it hides the moment the box changes.
    let hintEl = null;
    input.addEventListener('input', () => {
      draft = input.value; msg.textContent = '';
      if (hintEl && typeof info.hintFor === 'string' && input.value.trim() !== info.hintFor) hintEl.hidden = true;
      if (info.persist) store(ss => ss.setItem(draftKey(), draft));
    });
    if (Array.isArray(info.chips) && info.chips.length) {
      const chips = el('div', 'an-chips', form);
      for (const c of info.chips.slice(0, 8)) {
        const text = str(c, maxLen);
        if (text) btn('an-chip', text, chips, () => { input.value = draft = text; buzz(8); input.focus(); });
      }
    }
    const go = btn('an-btn', info.locked ? 'Locked' : 'Submit', form);
    go.type = 'submit';
    go.disabled = Boolean(info.locked);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const text = input.value.trim().slice(0, maxLen);
      if (!text) {
        msg.textContent = 'Type something first';
        msg.className = 'an-msg err';
        input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
        buzz([30, 30, 30]);
        input.focus();
        return;
      }
      if (!emit({type: 'submit', text})) {
        if (offline) { msg.textContent = 'Offline: reconnecting, tap Submit again'; msg.className = 'an-msg err'; }
        return;
      }
      draft = text;
      editing = false;
      if (info.persist) store(ss => ss.removeItem(draftKey()));
      mark({type: 'submit', text});
      input.blur();
      say('Answer sent');
      render();
    });
    if (info.hint) {
      hintEl = el('p', 'an-hint', form, str(info.hint, 120));
      if (typeof info.hintFor === 'string' && input.value.trim() !== info.hintFor) hintEl.hidden = true;
    }
  }

  function renderBuzz(body) {
    body.classList.add('single');
    const head = el('div', 'an-top', body);
    teamBand(head);
    if (timerBase) timerRing(head);
    if (info.prompt) el('p', 'an-prompt small', body, str(info.prompt, 140));
    const result = info.result || (local?.type === 'buzz' ? 'pressed' : '');
    const b = btn('an-buzz', result === 'won' ? 'Got it!' : result === 'lost' ? 'Too slow' : result === 'pressed' ? 'Buzzed!' : str(info.label, 12) || 'BUZZ', body);
    if (result === 'won' || result === 'lost') b.classList.add(result);
    b.disabled = Boolean(info.locked) || result === 'won' || result === 'lost';
    b.setAttribute('aria-label', info.locked ? 'Buzzer locked' : 'Buzz');
    b.addEventListener('pointerdown', event => {
      if (b.disabled || event.button !== 0) return;
      b.classList.add('down');
      if (emit({type: 'buzz'})) { buzz([25, 20, 40]); mark({type: 'buzz'}); }
    });
    for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { b.classList.remove('down'); if (n === 'pointerup') setTimeout(render, 0); });
    b.addEventListener('keydown', event => {   // keyboard / switch users: click never fires after pointerdown handled, so cover Enter/Space
      if ((event.key === 'Enter' || event.key === ' ') && !event.repeat && !b.disabled) { event.preventDefault(); if (emit({type: 'buzz'})) mark({type: 'buzz'}); render(); }
    });
    el('p', 'an-msg', body, info.locked ? 'Locked' : result === 'pressed' ? 'Waiting for the TV…' : str(info.hint, 120));
  }

  function renderVote(body) {
    body.classList.add('single');
    if (timerBase) { const head = el('div', 'an-top', body); teamBand(head); timerRing(head); } else teamBand(body);
    badgeBand(body);
    if (info.prompt) el('p', 'an-prompt small', body, str(info.prompt, 140));
    const choices = Array.isArray(info.choices) ? info.choices.slice(0, 8).filter(c => c && c.id !== undefined) : null;
    const chosen = local?.id ?? (info.voted === true ? '_' : info.voted ?? null);
    if (choices?.length) {
      const box = el('div', 'an-choices', body);
      for (const c of choices) {
        const rich = c.emoji || c.desc;
        const b = btn('an-btn' + (rich ? ' rich' : '') + (c.tone === 'go' || c.tone === 'skip' ? ' ' + c.tone : ''), rich ? '' : str(c.label, 60) || String(c.id), box, () => {
          if (info.locked || chosen !== null && chosen !== undefined) return;
          if (emit({type: 'pick', id: c.id})) { mark({type: 'pick', id: c.id}); render(); }
        });
        if (rich) {
          if (c.emoji) el('i', '', b, str(c.emoji, 8)).setAttribute('aria-hidden', 'true');
          el('span', '', b, str(c.label, 60) || String(c.id));
          if (c.desc) el('small', '', b, str(c.desc, 60));
        }
        b.disabled = Boolean(info.locked) || (chosen !== null && chosen !== undefined);
        if (chosen === c.id) b.classList.add('mine');
      }
    } else {
      if (info.answer) el('p', 'an-answer', body, str(info.answer, 120));
      const row = el('div', 'an-votes', body);
      for (const ok of [true, false]) {
        const b = btn('an-vote' + (ok ? '' : ' no'), '', row, () => {
          if (info.locked || chosen !== null && chosen !== undefined) return;
          if (emit({type: 'vote', id: info.id ?? null, ok})) { mark({type: 'vote', id: ok}); render(); }
        });
        el('i', '', b, ok ? '👍' : '👎').setAttribute('aria-hidden', 'true');
        b.append(ok ? 'Legit' : 'Nope');
        b.disabled = Boolean(info.locked) || (chosen !== null && chosen !== undefined);
        if (chosen !== null && chosen !== undefined && chosen !== ok && chosen !== '_' && !(info.voted === (ok ? 'ok' : 'no'))) b.classList.add('dim');
      }
    }
    const done = chosen !== null && chosen !== undefined;
    el('p', 'an-msg', body, info.locked && !done ? 'Voting closed' : done ? (local?.pending ? 'Sending…' : 'Voted ✓') : str(info.hint, 120));
  }

  function renderReady(body) {
    body.classList.add('single');
    teamBand(body);
    if (info.prompt) el('h1', 'an-prompt', body, str(info.prompt, 140));
    const ready = info.ready === true || local?.type === 'ready';
    const b = btn('an-btn', ready ? 'Ready ✓' : 'Ready!', body, () => {
      if (ready || info.locked) return;
      if (emit({type: 'ready'})) { mark({type: 'ready'}); render(); }
    });
    b.style.minHeight = 'clamp(110px,28dvh,180px)';
    b.style.fontSize = '2.4rem';
    b.disabled = ready || Boolean(info.locked);
    el('p', 'an-msg', body, ready ? 'Waiting for others…' : str(info.hint, 120));
  }

  // The TV sends {answer: {...}} (or the bare object); anything unknown shows the wait screen.
  function update(raw) {
    heard = true;
    const next = raw && typeof raw === 'object' ? (raw.answer && typeof raw.answer === 'object' ? raw.answer : raw) : {};
    const timer = Number.isFinite(next.timer) ? Math.max(0, Math.min(999, next.timer)) : null;
    const nextSig = JSON.stringify(next, (k, v) => k === 'timer' || k === 'timerTotal' ? undefined : v);
    info = ['wait', 'type', 'buzz', 'vote', 'ready'].includes(next.mode) ? next : {...next, mode: 'wait'};
    if (next.keep === true) {   // an overlay card (the TV paused): show it, but leave the draft and the screen underneath untouched
      timerBase = null;
      if (nextSig !== drawnSig) { render(); drawnSig = nextSig; say(str(info.text, 140)); }
      return;
    }
    if (nextSig !== sig) {
      // New info from the TV means it handled whatever we sent; a new round also clears the draft.
      if (JSON.parse(sig || '{}').id !== next.id || JSON.parse(sig || '{}').prompt !== next.prompt || info.mode !== lastMode) { draft = ''; editing = false; }
      local = null;
      clearTimeout(sentTimer);
      sig = nextSig;
      ringTotal = 0;
    }
    timerBase = timer === null ? null : {left: timer, at: Date.now()};
    if (timer !== null) ringTotal = Math.max(ringTotal, Number.isFinite(next.timerTotal) ? next.timerTotal : timer, 1);
    if (info.mode !== lastMode && lastMode !== null && info.mode !== 'wait') buzz([40, 50, 40]);
    const redraw = nextSig !== drawnSig;
    lastMode = info.mode;
    if (redraw) {
      render();
      drawnSig = nextSig;
      say(str(info.text || info.prompt || info.answer, 140));
    } else tick();
    document.body.dataset.answerMode = info.mode;
  }
  render();
  // The TV can describe this phone before it has finished loading this page; asking again makes the host re-send.
  let heard = false;
  const nudge = setInterval(() => heard ? clearInterval(nudge) : send({ready: true, couchGame: key}), 2000);
  return {update, reset() {}};
}

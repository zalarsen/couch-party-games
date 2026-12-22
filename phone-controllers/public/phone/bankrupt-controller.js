/* Bankrupt Buddies: the private hand. One decision at a time, big icons, almost no text.
   Receives {screen: wait|lobby|rules|play|over, ...sim.lens()} and sends {t: ready|play|respond|end|back}.
   Upright and fixed to the screen (no page scroll); the hand swipes sideways along the bottom. */
export function installBankruptPhone({send}) {
  const G = 'body[data-game="bankrupt"]';
  const style = document.createElement('style');
  style.textContent = `
    ${G}{overflow:hidden!important}
    ${G} .controller-viewport{--pad-height:100dvh!important;--safe-top:env(safe-area-inset-top,0px)!important;--safe-right:env(safe-area-inset-right,0px)!important;--safe-bottom:env(safe-area-inset-bottom,0px)!important;--safe-left:env(safe-area-inset-left,0px)!important;position:static!important;top:auto!important;left:auto!important;width:100%!important;height:100dvh!important;min-height:0!important;transform:none!important;overflow:hidden!important}
    ${G} main{display:flex!important;flex-direction:column;gap:0!important;height:100dvh!important;min-height:0!important;max-width:760px;padding:max(4px,env(safe-area-inset-top,0px)) max(8px,env(safe-area-inset-right,0px)) max(8px,env(safe-area-inset-bottom,0px)) max(8px,env(safe-area-inset-left,0px));touch-action:manipulation;-webkit-user-select:none;user-select:none}
    ${G} header{display:flex!important;min-height:0!important;height:18px;padding:0 2px;align-items:center}
    ${G} header :is(h1,#system-buttons,.utilities,.identity>h1){display:none!important}
    ${G} #status{margin:0;font-size:10px;color:var(--muted);line-height:18px}
    ${G} #controls{flex:1;min-height:0;width:100%;display:block!important;overflow:hidden;container-type:normal}
    ${G} #controls :is(#movement,#aim,#actions){display:none!important}
    ${G} .controller-footer{display:none!important}
    .bb{height:100%;display:grid;gap:8px;font-family:system-ui,sans-serif;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto auto;grid-template-areas:"top" "banner" "stage" "rivals" "hand";color:#fff}
    .bb.solo{grid-template-rows:minmax(0,1fr);grid-template-areas:"stage"}
    .bb button{font:inherit;font-weight:800;border-radius:14px;border:2px solid var(--edge);background:var(--panel);color:#fff;cursor:pointer;touch-action:manipulation;min-height:48px;padding:6px 12px}
    .bb button:focus-visible,.bb [tabindex]:focus-visible{outline:3px solid #fff;outline-offset:2px}
    .bb button:disabled{opacity:.45}
    .bb .go{background:var(--accent);color:#14201a;border-color:#fff9}
    .bb .danger{background:#ff6b5e;color:#2a0a06;border-color:#fff9}
    .bb .quiet{background:transparent;border-color:#fff5;color:#e8e0d8;font-weight:700}
    .bb .huge{min-height:68px;font-size:1.35rem;border-radius:18px;width:100%}
    .bb-top{grid-area:top;display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:16px;background:var(--panel);border:2px solid var(--edge)}
    .bb-dot{width:22px;height:22px;border-radius:50%;border:3px solid #fff;flex:none}
    .bb-name{font-weight:900;font-size:1rem;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .bb-cashbox{margin-left:auto;display:flex;align-items:baseline;gap:8px}
    .bb-cash{font-size:2.1rem;font-weight:900;line-height:1;letter-spacing:-.03em;color:var(--accent);font-variant-numeric:tabular-nums}
    .bb-cash.neg{color:#ff9a8f}
    .bb-delta{font-weight:900;font-size:1.15rem;min-width:3.4em;text-align:right;transition:opacity .3s;font-variant-numeric:tabular-nums}
    .bb-delta.up{color:#7dffa0}.bb-delta.down{color:#ff8b7e}
    .bb-help{min-height:38px!important;width:38px;padding:0!important;border-radius:50%!important;font-size:1.1rem}
    .bb-status{grid-area:banner;display:flex;align-items:center;gap:8px;min-height:30px;flex-wrap:wrap}
    .bb-chip{font-size:.95rem;font-weight:800;border-radius:99px;padding:3px 10px;background:#0006;border:1px solid var(--edge)}
    .bb-chip.bad{background:#5b1f1a;border-color:#ff8b7e}
    .bb-stage{grid-area:stage;min-height:0;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;padding:6px;overflow:auto;touch-action:pan-y}
    .bb-stage>:first-child{margin-top:auto}.bb-stage>:last-child{margin-bottom:auto}
    .bb-stage h1{margin:0;font-size:clamp(2rem,9vw,2.8rem);line-height:1;letter-spacing:-.03em}
    .bb-stage .sub{margin:0;font-size:1.05rem;font-weight:700;color:#dfe8e2;max-width:28ch;line-height:1.25}
    .bb-stage .faint{color:#b9c7be;font-size:.95rem}
    .bb-turn{display:grid;gap:6px;justify-items:center}
    .bb-turn .bb-dot{width:46px;height:46px}
    .bb-mine h1{color:var(--accent)}
    .bb-pips{display:flex;gap:8px;font-size:1.6rem;color:var(--accent)}
    .bb-pips i{font-style:normal;opacity:.3}.bb-pips i.on{opacity:1}
    .bb-clock{font-weight:900;font-size:1.3rem;font-variant-numeric:tabular-nums}
    .bb-arrow{font-size:2rem;animation:bb-bob 1s ease-in-out infinite alternate}
    @keyframes bb-bob{to{transform:translateY(8px)}}
    .bb-prev{display:grid;gap:6px;justify-items:center;width:100%}
    .bb-prev .ico{font-size:4.6rem;line-height:1}
    .bb-prev .nm{font-size:1.35rem;font-weight:900;line-height:1.1}
    .bb-prev .badge{font-size:1.7rem;font-weight:900;color:var(--accent);line-height:1.05}
    .bb-prev .txt{font-size:.88rem;color:#d3dfd7;max-width:34ch;line-height:1.3}
    .bb-prev .fl{font-size:.82rem;font-style:italic;color:#aebdb3;max-width:34ch}
    .bb-prev .why{font-weight:800;color:#ffb4aa}
    .bb-acts{display:grid;gap:8px;width:100%}
    .bb-targets{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;width:100%}
    .bb-targets button{display:grid;gap:0;min-height:60px;border-left-width:12px;text-align:left}
    .bb-targets button b{font-size:1rem}.bb-targets button span{font-size:.85rem;font-weight:700;color:#dce6de}
    .bb-rivals{grid-area:rivals;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
    .bb-op{flex:1 0 auto;display:flex;align-items:center;gap:6px;padding:4px 10px;border-radius:99px;background:var(--panel);border:2px solid var(--edge);font-weight:800;font-size:.85rem;white-space:nowrap}
    .bb-op .bb-dot{width:14px;height:14px;border-width:2px}
    .bb-op.now{border-color:#fff;box-shadow:0 0 0 2px var(--accent)}
    .bb-op.out{opacity:.5;text-decoration:line-through}
    .bb-hand{grid-area:hand;display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x proximity;padding:8px 2px 4px;margin:0 -2px;scrollbar-width:none;touch-action:pan-x}
    .bb-hand::-webkit-scrollbar,.bb-rivals::-webkit-scrollbar{display:none}
    .bb-card{position:relative;flex:0 0 104px;height:138px;scroll-snap-align:start;display:grid!important;grid-template-rows:auto 1fr auto;justify-items:center;align-items:center;gap:2px;padding:20px 5px 6px!important;text-align:center;border-width:3px!important;border-style:solid;background:#10201a!important;overflow:hidden;border-radius:14px!important}
    .bb-card .ico{font-size:2.3rem;line-height:1}
    .bb-card .nm{font-size:.74rem;line-height:1.1;font-weight:900;max-height:2.2em;overflow:hidden}
    .bb-card .sh{font-size:.86rem;font-weight:900;color:var(--accent);line-height:1.05}
    .bb-card .cost{position:absolute;top:4px;right:5px;background:#000b;border:1px solid #fff6;border-radius:99px;padding:0 6px;font-size:.72rem;color:#fff}
    .bb-card .gl{position:absolute;top:2px;left:5px;font-size:.95rem}
    .bb-card[aria-pressed="true"]{transform:translateY(-8px);box-shadow:0 0 0 3px #fff,0 10px 18px #000a}
    .bb-card.dim{opacity:.55}
    .bb-card.ok{box-shadow:0 0 12px #ffffff40}
    .r-common{border-color:#8a998f!important}.r-uncommon{border-color:#5ec27a!important}.r-rare{border-color:#5aa9ff!important}.r-legendary{border-color:#ffc83d!important}
    .t-attack{background:linear-gradient(#3a1612,#10201a 40%)!important}.t-defense{background:linear-gradient(#12283d,#10201a 40%)!important}.t-asset{background:linear-gradient(#3a3010,#10201a 40%)!important}.t-utility{background:linear-gradient(#2c1b3f,#10201a 40%)!important}
    .bb-over{position:fixed;inset:0;z-index:20;background:#2a0907;display:grid;grid-template-rows:auto auto auto 1fr auto;gap:10px;padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));overflow:auto;touch-action:pan-y;color:#fff}
    .bb-over .hit{display:grid;justify-items:center;gap:2px;text-align:center}
    .bb-over .hit .who{font-weight:900;font-size:1.2rem;color:#ffd9d4}
    .bb-over .hit .ico{font-size:4.4rem;line-height:1}
    .bb-over .hit .badge{font-size:2.6rem;font-weight:900;color:#ff9a8f;line-height:1}
    .bb-over .hit .nm{font-weight:800;font-size:1.05rem}
    .bb-timer{height:16px;border-radius:9px;background:#0008;border:2px solid #fff;overflow:hidden}
    .bb-timer i{display:block;height:100%;background:#ff6b5e;width:100%}
    .bb-lead{font-weight:900;text-align:center;font-size:1.05rem}
    .bb-defs{display:grid;gap:8px;align-content:start}
    .bb-defs button{display:grid;grid-template-columns:auto 1fr auto;gap:2px 12px;align-items:center;text-align:left;min-height:72px;background:#173a5a;border-color:#7ec3ff}
    .bb-defs button .ico{grid-column:1;grid-row:1/3;font-size:2.2rem}
    .bb-defs button b{grid-column:2;grid-row:1;font-size:1.05rem}.bb-defs button small{grid-column:2;grid-row:2;font-weight:700;font-size:.85rem;color:#cfe3f6}
    .bb-defs button .cost{grid-column:3;grid-row:1/3;font-weight:900}
    .bb-center{text-align:center;display:grid;gap:12px;justify-items:center;align-content:center;padding:16px}
    .bb-center h1{margin:0;font-size:2.3rem;line-height:1.05}
    .bb-center .big{font-size:4.5rem;line-height:1}
    .bb-steps{display:grid;gap:10px;width:100%;max-width:420px}
    .bb-step{display:flex;gap:14px;align-items:center;text-align:left;padding:12px 14px;border-radius:16px;background:var(--panel);border:2px solid var(--edge);font-weight:800;font-size:1.1rem}
    .bb-step .ico{font-size:2.2rem}
    .bb-bank h1{color:#ff8b7e;border:5px solid #ff8b7e;padding:2px 14px;border-radius:8px;transform:rotate(-4deg)}
    .bb-peek{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
    .bb-peek span{background:#0006;border:1px solid var(--edge);border-radius:10px;padding:3px 8px;font-weight:700;font-size:.85rem}
    .bb-auto{background:#ffd166!important;color:#241a00!important;border-color:#fff!important}
    .bb-seats{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
    .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
    @media (orientation:landscape) and (max-height:520px){
      .bb{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);grid-template-rows:auto auto minmax(0,1fr) auto;grid-template-areas:"top hand" "banner hand" "stage hand" "rivals hand";column-gap:10px}
      .bb-hand{flex-wrap:wrap;overflow-x:hidden;overflow-y:auto;align-content:flex-start;touch-action:pan-y;padding-top:12px}
      .bb-card{flex:0 0 96px;height:128px}
      .bb-prev .ico{font-size:2.4rem}.bb-prev .txt,.bb-prev .fl,.bb-prev .faint{display:none}.bb-stage{gap:6px}.bb-stage h1{font-size:2rem}.bb-center .big{font-size:3rem}.bb-status{display:none}.bb-acts .quiet{display:none}.bb-top{padding:4px 10px}.bb-cash{font-size:1.7rem}
      .bb-over{grid-template-rows:auto auto 1fr auto}
    }
    @media (prefers-reduced-motion:reduce){.bb-arrow{animation:none}.bb-card[aria-pressed="true"]{transform:none}}
  `;
  document.head.append(style);

  const controls = document.getElementById('controls');
  const root = document.createElement('div');
  root.className = 'bb';
  const live = document.createElement('div');
  live.className = 'sr';
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  controls.append(root, live);

  const el = (tag, cls, text, attrs) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };
  const $$ = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const colorOf = c => (typeof c === 'string' && /^#[0-9a-f]{3,8}$|^[a-z]+$/i.test(c)) ? c : '#fff';
  const GLYPH = {attack: '⚔️', defense: '🛡️', asset: '🏠', utility: '✨', event: '📰'};
  const WORD = {attack: 'Attack', defense: 'Defense', asset: 'Asset', utility: 'Boost', event: 'News'};
  const VS = {finance: '💼 finance', life: '🏠 life', any: 'any attack'};

  let info = null, screen = 'wait', key = '', selected = null, localAnswered = '', redirecting = null, help = false;
  let announced = '', lastWin = '', winTotal = 9, turnDeadline = 0, winDeadline = 0, lastTurnSecs = -1, lastWinSecs = -1;
  let lastCash = null, delta = {n: 0, until: 0};
  const lastTap = new Map();

  // Ignore a second tap on the same control for 300 ms (same guard as Keep Out).
  function tap(id, fn) {
    return event => {
      const now = performance.now();
      if (now - (lastTap.get(id) ?? -1e9) < 300) return;
      lastTap.set(id, now);
      fn(event);
      navigator.vibrate?.(15);
    };
  }
  function btn(cls, content, id, fn, disabled) {
    const b = el('button', cls);
    b.type = 'button';
    if (typeof content === 'string') b.textContent = content; else b.append(...content);
    b.disabled = Boolean(disabled);
    b.addEventListener('click', tap(id, fn));
    return b;
  }
  const say = text => { if (text && text !== live.textContent) live.textContent = text; };

  function cmd(msg) { send({bankrupt: msg}); }
  function myTurn() { return Boolean(info?.turn?.mine && info.turn.phase === 'main' && !info.window && !info.over && !info.me.out); }
  function handCard(uid) { return info?.hand?.find(c => c.uid === uid); }
  function playable(c) { return myTurn() && c && c.type !== 'defense' && !c.why && info.turn.playsLeft > 0; }
  const winKey = w => w ? `${w.from}|${w.card.id}|${info.round}|${info.log.at(-1)}` : '';

  function play(uid, target) {
    const c = handCard(uid);
    if (!playable(c)) return;
    if (c.target === 'one' && !info.targets.some(t => t.id === target)) return;
    cmd(c.target === 'one' ? {t: 'play', uid, target} : {t: 'play', uid});
    selected = null; key = '';
  }
  function respond(uid, target) {
    const w = info?.window;
    if (!w?.you || w.answered || localAnswered) return;
    if (uid !== undefined) {
      const d = w.defenses.find(x => x.uid === uid);
      if (!d) return;
      if (d.redirect && !w.redirectTo.some(t => t.id === target)) return;
      cmd(d.redirect ? {t: 'respond', uid, target} : {t: 'respond', uid});
    } else cmd({t: 'respond'});
    localAnswered = winKey(w); redirecting = null; key = '';
    render();
  }

  // ----- small pieces -----
  function cardEl(c) {
    const ok = playable(c);
    const b = el('button', `bb-card t-${c.type} r-${c.rarity}${myTurn() && c.type !== 'defense' && !ok ? ' dim' : ''}${ok ? ' ok' : ''}`);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(selected === c.uid));
    b.setAttribute('aria-label', `${c.name}, ${WORD[c.type]}, ${c.short}, costs ${$$(c.cost)}${c.why ? '. ' + c.why : ''}`);
    b.append(el('span', 'gl', GLYPH[c.type]), el('span', 'cost', $$(c.cost)), el('span', 'ico', c.icon),
      el('b', 'nm', c.name), el('span', 'sh', c.short));
    b.addEventListener('click', tap('card' + c.uid, () => { selected = selected === c.uid ? null : c.uid; key = ''; render(); }));
    return b;
  }

  function topBar() {
    const me = info.me;
    const top = el('section', 'bb-top');
    const dot = el('span', 'bb-dot'); dot.style.background = colorOf(me.color);
    const cash = el('div', 'bb-cashbox');
    const d = el('span', 'bb-delta'); d.id = 'bb-delta';
    cash.append(d, el('div', 'bb-cash' + (me.cash <= 0 ? ' neg' : ''), $$(me.cash)));
    top.append(dot, el('span', 'bb-name', me.name), cash, btn('bb-help quiet', '?', 'help', () => { help = true; key = ''; render(); }));
    top.lastChild.setAttribute('aria-label', 'How to play');
    return top;
  }

  function statusRow() {
    const me = info.me, row = el('div', 'bb-status');
    for (const a of me.assets) row.append(el('span', 'bb-chip', `${a.icon} ${a.short}`, {'aria-label': a.name}));
    const owed = me.debts.reduce((n, x) => n + x.n * x.left, 0);
    if (me.debts.length) row.append(el('span', 'bb-chip bad', `💸 owe ${$$(owed)}`));
    if (me.frozen) row.append(el('span', 'bb-chip bad', '🧊 1 less play'));
    if (info.era >= 8) row.append(el('span', 'bb-chip bad', '⚠️ AUDIT'));
    else if (info.inflation > 1) row.append(el('span', 'bb-chip', `📈 ×${info.inflation}`));
    if (!row.children.length) row.hidden = true;
    return row;
  }

  function rivals() {
    const wrap = el('div', 'bb-rivals', undefined, {'aria-label': 'Other players'});
    for (const p of info.players) {
      if (p.id === info.id) continue;
      const o = el('div', 'bb-op' + (p.out ? ' out' : '') + (info.turn.id === p.id ? ' now' : ''));
      const dot = el('span', 'bb-dot'); dot.style.background = colorOf(p.color);
      o.append(dot, el('span', '', `${p.name} ${$$(p.cash)}`));
      wrap.append(o);
    }
    return wrap;
  }

  // ----- the stage: exactly one thing at a time -----
  function stage() {
    const s = el('section', 'bb-stage');
    const c = handCard(selected);
    if (c) return preview(s, c);
    const t = info.turn, w = info.window;
    if (info.over) return endStage(s);
    if (info.me.out) {
      s.className += ' bb-center bb-bank';
      s.append(el('div', 'big', '💀'), el('h1', '', 'BANKRUPT'), el('p', 'sub', 'You are out. Enjoy the show.'));
      return s;
    }
    if (info.me.auto) {
      s.append(el('div', 'big', '🤖'), btn('bb-auto huge', 'Autopilot on. Tap to play', 'wake', () => cmd({t: 'ready'})));
      return s;
    }
    if (w && !w.you) {
      s.append(el('div', 'big', w.card.icon), el('h1', '', w.card.short), el('p', 'sub', `${w.fromName} is attacking!`));
      return s;
    }
    if (w && w.you) { s.append(el('div', 'big', '🛡️'), el('p', 'sub', 'Defend!')); return s; }
    if (myTurn()) {
      s.className += ' bb-mine';
      s.append(el('h1', '', 'YOUR TURN'));
      const pips = el('div', 'bb-pips', undefined, {'aria-label': `${t.playsLeft} plays left`});
      for (let i = 0; i < Math.max(2, t.playsLeft); i++) pips.append(el('i', i < t.playsLeft ? 'on' : '', '●'));
      s.append(pips);
      const clk = el('div', 'bb-clock'); clk.id = 'bb-clock';
      s.append(clk, el('p', 'sub', t.playsLeft ? 'Tap a card below' : 'Out of plays'), el('div', 'bb-arrow', '👇', {'aria-hidden': 'true'}));
      s.append(btn('quiet', t.playsLeft ? 'Skip the rest' : 'End turn', 'end', () => { if (myTurn()) cmd({t: 'end'}); }));
      return s;
    }
    if (t.mine) { s.append(el('div', 'big', '💰'), el('p', 'sub', 'Payday!')); return s; }
    const who = info.players.find(p => p.id === t.id);
    const box = el('div', 'bb-turn');
    const dot = el('span', 'bb-dot'); dot.style.background = colorOf(who?.color);
    box.append(dot, el('h1', '', t.name ? `${t.name}'s turn` : 'Waiting…'));
    s.append(box);
    if (info.peek) {
      const p = el('div', 'bb-peek');
      p.append(el('p', 'sub', `👀 ${info.peek.name} holds:`));
      for (const x of info.peek.hand) p.append(el('span', '', `${x.icon} ${x.name}`));
      s.append(p);
    } else if (info.log.length) s.append(el('p', 'sub faint', info.log.at(-1)));
    return s;
  }

  function preview(s, c) {
    const p = el('div', 'bb-prev');
    p.append(el('div', 'ico', c.icon), el('div', 'nm', c.name), el('div', 'badge', c.short),
      el('div', 'faint', `${GLYPH[c.type]} ${WORD[c.type]} · costs ${$$(c.cost)}${c.type === 'defense' ? ' · vs ' + c.tags.map(x => VS[x] || x).join(', ') : ''}`),
      el('div', 'txt', c.text));
    if (c.flavor) p.append(el('div', 'fl', `“${c.flavor}”`));
    s.append(p);
    const acts = el('div', 'bb-acts');
    if (c.type === 'defense') acts.append(el('div', 'why', 'Play this when you are attacked'));
    else if (!playable(c)) acts.append(el('div', 'why', c.why || (myTurn() ? 'No plays left' : 'Wait for your turn')));
    else if (c.target === 'one') {
      acts.append(el('div', 'faint', 'Who gets it?'));
      const row = el('div', 'bb-targets');
      for (const t of info.targets) {
        const b = btn('', [el('b', '', t.name), el('span', '', $$(t.cash))], `pt${t.id}`, () => play(c.uid, t.id));
        b.style.borderLeftColor = colorOf(t.color);
        row.append(b);
      }
      acts.append(row);
    } else {
      const who = {all: 'Hits everyone else', richest: 'Hits the richest rival'}[c.target];
      if (who) acts.append(el('div', 'faint', who));
      acts.append(btn('go huge', 'PLAY', 'play' + c.uid, () => play(c.uid)));
    }
    acts.append(btn('quiet', 'Back', 'close', () => { selected = null; key = ''; render(); }));
    s.append(acts);
    return s;
  }

  function endStage(s) {
    s.className += ' bb-center';
    const won = info.won;
    s.append(el('div', 'big', won ? '🏆' : '😬'), el('h1', '', won ? 'YOU WON!' : 'Game over'),
      el('p', 'sub', won ? 'Last one solvent. Take a bow.' : info.me.out ? 'You went bankrupt.' : 'Someone else came out on top.'),
      btn('go huge', 'Back to lobby', 'back', () => cmd({t: 'back'})));
    return s;
  }

  // ----- the incoming-attack takeover -----
  function defenseOverlay() {
    const w = info.window;
    const o = el('div', 'bb-over', undefined, {role: 'alertdialog', 'aria-label': 'Incoming attack', 'aria-modal': 'true'});
    const hit = el('div', 'hit');
    hit.append(el('div', 'who', `🚨 ${w.fromName} attacks you!`), el('div', 'ico', w.card.icon), el('div', 'badge', w.card.short), el('div', 'nm', w.card.name));
    const bar = el('div', 'bb-timer'); bar.append(el('i')); bar.firstChild.id = 'bb-wbar';
    o.append(hit, bar);
    const defs = el('div', 'bb-defs');
    if (redirecting) {
      const d = w.defenses.find(x => x.uid === redirecting);
      o.append(el('div', 'bb-lead', `${d?.name || 'Pass it'}: send it to…`));
      for (const t of w.redirectTo) {
        const b = btn('', t.name, `rd${t.id}`, () => respond(redirecting, t.id));
        b.style.borderLeft = `12px solid ${colorOf(t.color)}`;
        defs.append(b);
      }
      defs.append(btn('quiet', 'Back', 'rdback', () => { redirecting = null; key = ''; render(); }));
      o.append(defs);
      return o;
    }
    o.append(el('div', 'bb-lead', w.defenses.length ? 'Block it with…' : 'No defense. Brace yourself!'));
    for (const d of w.defenses) {
      const noTarget = d.redirect && !w.redirectTo.length;
      defs.append(btn('', [el('span', 'ico', d.icon), el('b', '', d.name), el('span', 'cost', $$(d.cost)), el('small', '', d.short)], 'def' + d.uid,
        () => { if (d.redirect) { redirecting = d.uid; key = ''; render(); } else respond(d.uid); }, noTarget));
    }
    o.append(defs, btn('danger huge', 'Take the hit', 'take', () => respond()));
    return o;
  }

  function helpOverlay() {
    const o = el('div', 'bb-over', undefined, {role: 'dialog', 'aria-label': 'How to play', 'aria-modal': 'true'});
    o.style.background = '#0b1510';
    o.style.gridTemplateRows = '1fr auto';
    o.append(steps(), btn('go huge', 'Got it', 'helpclose', () => { help = false; key = ''; render(); }));
    return o;
  }
  function steps() {
    const box = el('div', 'bb-center');
    box.append(el('h1', '', 'How to win'));
    const list = el('div', 'bb-steps');
    for (const [i, t] of [['⚔️', 'Play cards to hit rivals'], ['🛡️', 'Block hits with defense cards'], ['💀', 'Last one with cash wins']]) {
      const row = el('div', 'bb-step'); row.append(el('span', 'ico', i), el('span', '', t)); list.append(row);
    }
    box.append(list);
    return box;
  }

  // ----- other screens -----
  function lobbyView() {
    const box = el('section', 'bb-stage bb-center');
    const dot = el('span', 'bb-dot'); dot.style.background = colorOf(info.color);
    const me = el('div', 'bb-turn'); me.append(dot, el('b', '', info.name || 'You'));
    box.append(el('div', 'big', '💸'), el('h1', '', 'Bankrupt Buddies'), me);
    const r = btn('huge ' + (info.ready ? 'quiet' : 'go'), info.ready ? 'Ready ✓' : 'READY', 'ready', () => cmd({t: 'ready'}));
    r.setAttribute('aria-pressed', String(Boolean(info.ready)));
    box.append(r);
    const seats = el('div', 'bb-seats', undefined, {'aria-label': 'Players joined'});
    for (const s of info.seats || []) {
      const o = el('div', 'bb-op'); const d = el('span', 'bb-dot'); d.style.background = colorOf(s.color);
      o.append(d, el('span', '', `${s.name}${s.human ? '' : ' 🤖'}`)); seats.append(o);
    }
    box.append(seats);
    return box;
  }

  function render() {
    root.replaceChildren();
    root.classList.remove('solo');
    if (screen === 'lobby' && info) { root.classList.add('solo'); root.append(lobbyView()); return; }
    if (screen === 'rules') { root.classList.add('solo'); const s = el('section', 'bb-stage'); s.append(steps()); root.append(s); return; }
    if (!info || !info.me) {
      root.classList.add('solo');
      const s = el('section', 'bb-stage bb-center'); s.append(el('div', 'big', '📺'), el('h1', '', 'Look at the TV'));
      root.append(s); return;
    }
    root.append(topBar(), statusRow(), stage(), rivals());
    const hand = el('div', 'bb-hand', undefined, {role: 'group', 'aria-label': 'Your hand'});
    if (!info.over && !info.me.out) for (const c of info.hand) hand.append(cardEl(c));
    if (hand.children.length) root.append(hand);
    if (help) root.append(helpOverlay());
    else if (info.window?.you && !info.window.answered && !localAnswered) root.append(defenseOverlay());
    else if (info.window?.you && (info.window.answered || localAnswered)) {
      const o = el('div', 'bb-over bb-center'); o.style.background = '#0b1510';
      o.append(el('div', 'big', '⏳'), el('h1', '', 'Waiting…')); root.append(o);
    }
    tick();
  }

  function tick() {
    if (!info?.turn) return;
    const clk = document.getElementById('bb-clock');
    if (clk) clk.textContent = '⏱ ' + clock(Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)));
    const bar = document.getElementById('bb-wbar');
    if (bar && info.window) bar.style.width = Math.max(0, Math.min(100, (winDeadline - Date.now()) / (winTotal * 10))) + '%';
    const d = document.getElementById('bb-delta');
    if (d) {
      const on = Date.now() < delta.until;
      d.textContent = on ? (delta.n > 0 ? '+' : '') + $$(delta.n) : '';
      d.className = 'bb-delta' + (on ? (delta.n > 0 ? ' up' : ' down') : '');
    }
  }
  setInterval(tick, 200);

  // Any tap while on autopilot wakes the seat (the engine clears auto on any human command).
  document.addEventListener('pointerdown', () => {
    if (info?.me?.auto && !info.over) tap('wake', () => cmd({t: 'ready'}))();
  }, true);

  function update(next) {
    if (!next || typeof next !== 'object') return;
    screen = next.screen || (next.me ? (next.phase === 'over' ? 'over' : 'play') : 'wait');
    if (screen === 'play' || screen === 'over') {
      info = next;
      if (lastCash !== null && next.me.cash !== lastCash) {
        delta = {n: next.me.cash - lastCash, until: Date.now() + 2500};
        if (delta.n < 0) navigator.vibrate?.(70);
      }
      lastCash = next.me.cash;
      if (next.turn.secs !== lastTurnSecs) { lastTurnSecs = next.turn.secs; turnDeadline = Date.now() + next.turn.secs * 1000; }
      const w = next.window;
      const wk = w?.you ? winKey(w) : '';
      if (wk !== lastWin) {
        lastWin = wk; lastWinSecs = -1; redirecting = null;
        if (!wk) localAnswered = '';
        else {
          winTotal = Math.max(1, w.secs);
          help = false;
          navigator.vibrate?.([200, 80, 200]);
          say(`${w.fromName} attacks you with ${w.card.name}, ${w.card.short}`);
        }
      }
      if (w && w.secs !== lastWinSecs) { lastWinSecs = w.secs; winDeadline = Date.now() + w.secs * 1000; }
      if (!w?.you || w.answered) localAnswered = w?.answered ? localAnswered : '';
      if (!handCard(selected)) selected = null;
      const mark = next.over ? (next.won ? 'You won' : 'Game over') : next.me.out ? 'You are bankrupt' : next.turn.mine && next.turn.phase === 'main' ? 'Your turn' : '';
      if (mark && mark !== announced) { say(mark); if (mark === 'Your turn') navigator.vibrate?.(120); }
      announced = mark;
    } else info = next;
    const sig = JSON.stringify([screen, next, 0], (k, v) => (k === 'secs' ? undefined : v));
    if (sig === key) { tick(); return; }
    key = sig;
    const handScroll = root.querySelector('.bb-hand')?.scrollLeft || 0;
    render();
    const h = root.querySelector('.bb-hand');
    if (h) h.scrollLeft = handScroll;
  }

  render();
  return {update};
}

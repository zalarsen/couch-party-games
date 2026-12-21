/* Bankrupt Buddies: the private hand. Upright and scrolling, like Control Room and Live on Air.
   Receives {screen: wait|lobby|rules|play|over, ...sim.lens()} and sends {t: ready|play|respond|end|back}. */
export function installBankruptPhone({send}) {
  const G = 'body[data-game="bankrupt"]';
  const style = document.createElement('style');
  style.textContent = `
    ${G}{overflow:auto!important}
    ${G} .controller-viewport{--pad-height:100dvh!important;--safe-top:env(safe-area-inset-top,0px)!important;--safe-right:env(safe-area-inset-right,0px)!important;--safe-bottom:env(safe-area-inset-bottom,0px)!important;--safe-left:env(safe-area-inset-left,0px)!important;position:static!important;top:auto!important;left:auto!important;width:100%!important;height:auto!important;min-height:100dvh!important;transform:none!important;overflow:visible!important}
    ${G} main{display:flex!important;flex-direction:column;justify-content:flex-start;align-content:initial;gap:8px!important;min-height:100dvh!important;height:auto!important;max-width:760px;padding:max(8px,env(safe-area-inset-top,0px)) max(10px,env(safe-area-inset-right,0px)) max(10px,env(safe-area-inset-bottom,0px)) max(10px,env(safe-area-inset-left,0px));touch-action:pan-y;-webkit-user-select:none;user-select:none}
    ${G} header{display:flex!important;flex-wrap:wrap;align-items:center}
    ${G} header h1{font-size:18px}
    ${G} #controls{width:100%;display:block!important;min-height:0;overflow:visible;flex:1;touch-action:pan-y;container-type:normal}
    ${G} #controls :is(#movement,#aim,#actions){display:none!important}
    ${G} .controller-footer{display:none!important}
    ${G} main :is(.action,.stick){touch-action:pan-y}
    .bb{display:grid;gap:10px;align-content:start;font-family:system-ui,sans-serif;padding-bottom:12px}
    .bb.sheeted{padding-bottom:var(--sheet-h,230px)}
    .bb button{font:inherit;font-weight:800;min-height:48px;border-radius:12px;border:2px solid var(--edge);background:var(--panel);color:#fff;padding:8px 12px;cursor:pointer;touch-action:manipulation}
    .bb button:focus-visible,.bb [tabindex]:focus-visible{outline:3px solid #fff;outline-offset:2px}
    .bb button:disabled{opacity:.45}
    .bb .big{min-height:60px;font-size:1.15rem}
    .bb .go{background:var(--accent);color:#14201a;border-color:#fff8}
    .bb .danger{background:#ff6b5e;color:#2a0a06;border-color:#fff8}
    .bb-head{display:grid;gap:6px;padding:10px;border:2px solid var(--edge);border-radius:14px;background:var(--panel);position:sticky;top:0;z-index:5;box-shadow:0 6px 14px #0008}
    .bb-row{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}
    .bb-who{display:flex;gap:8px;align-items:center;font-weight:900;min-width:0}
    .bb-dot{width:18px;height:18px;border-radius:50%;border:2px solid #fff;flex:none}
    .bb-cash{font-size:2.4rem;font-weight:900;line-height:1;letter-spacing:-.03em;color:var(--accent);font-variant-numeric:tabular-nums}
    .bb-cash.neg{color:#ff9a8f}
    .bb-sub{color:var(--muted);font-size:.85rem;font-weight:700}
    .bb-badge{font-size:.78rem;font-weight:900;border-radius:99px;padding:3px 9px;background:#0007;border:1px solid var(--edge);color:#fff}
    .bb-turn{font-weight:900;font-size:1rem;padding:8px 10px;border-radius:10px;background:#0006;border:2px solid var(--edge)}
    .bb-turn.mine{background:var(--accent);color:#14201a;border-color:#fff}
    .bb-chips{display:flex;gap:6px;flex-wrap:wrap}
    .bb-chip{font-size:.8rem;font-weight:800;border-radius:8px;padding:3px 8px;background:#0006;border:1px solid var(--edge)}
    .bb-chip.debt{background:#5b1f1a;border-color:#ff8b7e;color:#ffd9d4}
    .bb-others{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px}
    .bb-op{border:2px solid var(--edge);border-radius:10px;padding:6px 8px;background:var(--panel);display:grid;gap:1px;font-size:.8rem;font-weight:800;border-left-width:8px}
    .bb-op b{font-size:1.05rem;font-variant-numeric:tabular-nums}
    .bb-op.out{opacity:.55;text-decoration:line-through}
    .bb-hand{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
    .bb-card{position:relative;display:grid!important;grid-template-rows:auto auto 1fr auto;gap:3px;justify-items:center;text-align:center;min-height:178px!important;padding:8px 8px 8px!important;border-width:3px!important;border-style:solid;background:#10201a!important;overflow:hidden}
    .bb-card[aria-pressed="true"]{transform:translateY(-4px);box-shadow:0 0 0 3px #fff,0 10px 18px #000a}
    .bb-card.dim{opacity:.72;background:#141a17!important}
    .bb-card .ico{font-size:2.6rem;line-height:1.1}
    .bb-card .nm{font-size:.95rem;line-height:1.1}
    .bb-card .tx{font-size:.74rem;font-weight:600;color:#dce8e0;line-height:1.2}
    .bb-card .why{font-size:.72rem;font-weight:800;color:#ffb4aa}
    .bb-card .cost{position:absolute;top:6px;right:6px;background:#000b;border:1px solid #fff6;border-radius:99px;padding:1px 7px;font-size:.78rem;color:#fff}
    .bb-card .rib{align-self:end;width:calc(100% + 16px);margin:0 -8px -8px;padding:3px 0;font-size:.72rem;font-weight:900;letter-spacing:.12em;color:#111}
    .r-common{border-color:#8a998f!important}.r-uncommon{border-color:#5ec27a!important}.r-rare{border-color:#5aa9ff!important}.r-legendary{border-color:#ffc83d!important;box-shadow:0 0 14px #ffc83d66}
    .t-attack .rib{background:#ff8b7e}.t-defense .rib{background:#7ec3ff}.t-asset .rib{background:#ffd166}.t-utility .rib{background:#c9a6ff}
    .bb-sheet{position:fixed;left:0;right:0;bottom:0;z-index:8;max-height:60dvh;overflow:auto;padding:10px max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));background:#0b1510;border-top:3px solid var(--accent);display:grid;gap:8px;touch-action:pan-y}
    .bb-sheet h2{margin:0;font-size:1.2rem}
    .bb-sheet p{margin:0;font-size:.9rem;line-height:1.3}
    .bb-sheet .fl{font-style:italic;color:#c9d6cd}
    .bb-targets{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
    .bb-targets button{display:grid;gap:0;border-left-width:10px;text-align:left;min-height:56px}
    .bb-peek,.bb-msg,.bb-log{border:2px dashed var(--edge);border-radius:12px;padding:10px;font-size:.88rem;font-weight:700}
    .bb-peek ul{margin:4px 0 0;padding-left:20px;font-weight:600}
    .bb-log{border-style:solid;color:var(--muted)}
    .bb-center{text-align:center;display:grid;gap:10px;justify-items:center;padding:22px 12px;border:3px solid var(--edge);border-radius:18px;background:var(--panel)}
    .bb-center h2{margin:0;font-size:2.2rem;letter-spacing:-.03em}
    .bb-bank{border-color:#ff6b5e;background:#2e0f0c;transform:rotate(-1.5deg)}
    .bb-bank h2{color:#ff8b7e;font-size:2.6rem;border:5px solid #ff8b7e;padding:2px 14px;border-radius:8px;transform:rotate(-4deg)}
    .bb-win{border-color:var(--accent)}
    .bb-conf{display:flex;gap:6px;font-size:2rem;animation:bb-bob 1.2s ease-in-out infinite alternate}
    @keyframes bb-bob{to{transform:translateY(-8px)}}
    .bb-auto{background:#ffd166!important;color:#241a00!important;border-color:#fff!important;min-height:56px!important}
    .bb-over{position:fixed;inset:0;z-index:20;background:#2a0907;display:grid;grid-template-rows:auto auto auto 1fr auto;gap:10px;padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));overflow:auto;touch-action:pan-y}
    .bb-over h2{margin:0;font-size:1.7rem;color:#ffd9d4;line-height:1.1}
    .bb-over .est{font-weight:900;color:#ffb4aa;font-size:1.1rem}
    .bb-timer{height:18px;border-radius:9px;background:#0008;border:2px solid #fff;overflow:hidden}
    .bb-timer i{display:block;height:100%;background:#ff6b5e;width:100%}
    .bb-defs{display:grid;gap:8px;align-content:start}
    .bb-defs button{display:grid;gap:2px;text-align:left;min-height:68px;background:#173a5a;border-color:#7ec3ff}
    .bb-defs button small{font-weight:600;font-size:.82rem;color:#dbe9f6}
    .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
    @media (orientation:landscape) and (max-height:520px){
      .bb-head{position:static}
      .bb-hand{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}
      .bb.sheeted{padding-bottom:12px;padding-right:calc(42vw + 6px)}
      .bb-sheet{left:auto;top:0;width:42vw;max-height:none;border-top:0;border-left:3px solid var(--accent)}
      .bb-over{grid-template-columns:1fr 1fr;grid-template-rows:auto auto 1fr}
      .bb-over>.bb-defs{grid-row:1/4;grid-column:2}
    }
    @media (prefers-reduced-motion:reduce){.bb-conf{animation:none}.bb-card[aria-pressed="true"]{transform:none}}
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
  const $$ = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const colorOf = c => (typeof c === 'string' && /^#[0-9a-f]{3,8}$|^[a-z]+$/i.test(c)) ? c : '#fff';
  const TYPE = {attack: 'ATTACK', defense: 'DEFENSE', asset: 'ASSET', utility: 'UTILITY', event: 'EVENT'};

  let info = null, screen = 'wait', key = '', selected = null, localAnswered = '', redirecting = null;
  let announced = '', lastWin = '', winTotal = 9, turnDeadline = 0, winDeadline = 0, lastTurnSecs = -1, lastWinSecs = -1;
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
  const winKey = w => w ? `${w.from}|${w.card.id}|${info.round}|${info.log.at(-1)}` : '';

  function cardEl(c, forSheet) {
    const b = el('button', `bb-card t-${c.type} r-${c.rarity}${c.why && c.type !== 'defense' ? ' dim' : ''}`);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(selected === c.uid));
    b.setAttribute('aria-label', `${c.name}, ${TYPE[c.type]}, ${c.rarity}, costs ${$$(c.cost)}. ${c.text}${c.why ? ' ' + c.why : ''}`);
    b.append(el('span', 'cost', $$(c.cost)), el('span', 'ico', c.icon), el('b', 'nm', c.name));
    const body = el('span', 'tx', c.text);
    const why = c.type === 'defense' ? 'Play in response' : c.why;
    if (why) body.append(el('div', 'why', why));
    b.append(body, el('span', 'rib', TYPE[c.type] + ' · ' + c.rarity.toUpperCase()));
    b.addEventListener('click', tap('card' + c.uid, () => { selected = selected === c.uid ? null : c.uid; key = ''; render(); }));
    return b;
  }

  function header() {
    const me = info.me, t = info.turn;
    const h = el('section', 'bb-head');
    const top = el('div', 'bb-row');
    const who = el('div', 'bb-who');
    const dot = el('span', 'bb-dot'); dot.style.background = colorOf(me.color);
    who.append(dot, el('span', '', me.name));
    const era = el('span', 'bb-badge', `${info.era >= 8 ? 'SUDDEN DEATH' : 'Era ' + info.era}${info.inflation > 1 ? ' · Inflation ×' + info.inflation : ''}`);
    top.append(who, era);
    const cashRow = el('div', 'bb-row');
    cashRow.append(el('div', 'bb-cash' + (me.cash <= 0 ? ' neg' : ''), $$(me.cash)), el('div', 'bb-sub', `Income ${$$(me.income)}/turn`));
    const chips = el('div', 'bb-chips');
    for (const d of me.debts) chips.append(el('span', 'bb-chip debt', `DEBT ${d.name || ''} −${$$(d.n)} × ${d.left}`));
    if (me.frozen) chips.append(el('span', 'bb-chip debt', 'FROZEN: 1 fewer play'));
    for (const a of me.assets) chips.append(el('span', 'bb-chip', `${a.icon} ${a.name}`, {title: a.text}));
    if (!me.assets.length) chips.append(el('span', 'bb-chip', `No assets (0/${me.assetSlots})`));
    const turn = el('div', 'bb-turn' + (myTurn() ? ' mine' : ''));
    turn.id = 'bb-turn';
    h.append(top, cashRow, chips, turn);
    return h;
  }

  function turnText() {
    const t = info.turn;
    if (info.over) return 'Game over';
    if (info.me.out) return 'You are bankrupt. Watching.';
    if (info.window?.you && (info.window.answered || localAnswered)) return 'Answered, waiting...';
    if (info.window) return info.window.you ? 'Incoming attack!' : `${info.window.fromName} attacks...`;
    if (t.mine && t.phase === 'main') return `YOUR TURN · ${t.playsLeft} play${t.playsLeft === 1 ? '' : 's'} left · ${clock(Math.max(0, Math.ceil((turnDeadline - Date.now()) / 1000)))}`;
    if (t.mine) return 'YOUR TURN · payday...';
    return t.name ? `${t.name} is playing...` : 'Waiting...';
  }

  function others() {
    const wrap = el('div', 'bb-others', undefined, {'aria-label': 'Other players'});
    for (const p of info.players) {
      if (p.id === info.id) continue;
      const o = el('div', 'bb-op' + (p.out ? ' out' : ''));
      o.style.borderLeftColor = colorOf(p.color);
      o.append(el('span', '', p.name + (p.out ? ' (OUT)' : '')), el('b', '', $$(p.cash)),
        el('span', '', `${p.hand} cards · ${p.assets} assets${p.debts ? ' · ' + p.debts + ' debt' : ''}`));
      wrap.append(o);
    }
    return wrap;
  }

  function sheet() {
    const c = handCard(selected);
    if (!c) return null;
    const s = el('section', 'bb-sheet', undefined, {'aria-label': 'Selected card'});
    s.append(el('h2', '', `${c.icon} ${c.name} · ${$$(c.cost)}`), el('p', '', c.text));
    if (c.flavor) s.append(el('p', 'fl', c.flavor));
    if (c.type === 'defense') s.append(el('p', 'bb-sub', 'Play in response when someone attacks you.'));
    else if (!playable(c)) s.append(el('p', 'bb-sub', c.why || (myTurn() ? 'No plays left.' : 'Not your turn')));
    else if (c.target === 'one') {
      s.append(el('p', 'bb-sub', 'Choose a target:'));
      const row = el('div', 'bb-targets');
      for (const t of info.targets) {
        const b = btn('', [el('span', '', t.name), el('small', '', $$(t.cash))], `pt${t.id}`, () => play(c.uid, t.id));
        b.style.borderLeftColor = colorOf(t.color);
        row.append(b);
      }
      s.append(row);
    } else {
      const who = {all: 'Hits everyone else. ', richest: 'Hits the richest player. '}[c.target] || '';
      if (who) s.append(el('p', 'bb-sub', who));
      s.append(btn('big go', `PLAY ${c.name.toUpperCase()}`, 'play' + c.uid, () => play(c.uid)));
    }
    s.append(btn('', 'Close', 'close', () => { selected = null; key = ''; render(); }));
    return s;
  }

  function defenseOverlay() {
    const w = info.window;
    const o = el('div', 'bb-over', undefined, {role: 'alertdialog', 'aria-label': 'Incoming attack', 'aria-modal': 'true'});
    o.append(el('h2', '', `INCOMING: ${w.card.icon} ${w.card.name} from ${w.fromName}`),
      el('div', 'est', w.est ? `About ${$$(w.est)}` : 'Effect unknown'));
    const bar = el('div', 'bb-timer'); bar.append(el('i')); bar.firstChild.id = 'bb-wbar';
    o.append(bar);
    const defs = el('div', 'bb-defs');
    if (localAnswered) defs.append(el('div', 'bb-msg', 'Answered, waiting...'));
    else {
      if (redirecting) {
        const d = w.defenses.find(x => x.uid === redirecting);
        defs.append(el('p', '', `${d?.name || 'Redirect'}: pass it to...`));
        for (const t of w.redirectTo) {
          const b = btn('', t.name, `rd${t.id}`, () => respond(redirecting, t.id));
          b.style.borderLeft = `10px solid ${colorOf(t.color)}`;
          defs.append(b);
        }
        defs.append(btn('', 'Back', 'rdback', () => { redirecting = null; key = ''; render(); }));
      } else {
        if (!w.defenses.length) defs.append(el('div', 'bb-msg', 'You have no defense for this one.'));
        for (const d of w.defenses) {
          const noTarget = d.redirect && !w.redirectTo.length;
          defs.append(btn('', [el('span', '', `${d.icon} ${d.name} · ${$$(d.cost)}`), el('small', '', d.text)], 'def' + d.uid,
            () => { if (d.redirect) { redirecting = d.uid; key = ''; render(); } else respond(d.uid); }, noTarget));
        }
      }
    }
    o.append(defs);
    if (!localAnswered && !redirecting) o.append(btn('big danger', 'TAKE IT', 'take', () => respond()));
    return o;
  }

  function lobbyView() {
    const box = el('section', 'bb-center');
    const chip = el('div', 'bb-who');
    const dot = el('span', 'bb-dot'); dot.style.background = colorOf(info.color);
    chip.append(dot, el('span', '', info.name || 'You'));
    box.append(el('h2', '', 'Bankrupt Buddies'), chip, el('p', 'bb-sub', 'Ruin your friends. Stay solvent.'));
    const r = btn('big ' + (info.ready ? '' : 'go'), info.ready ? 'READY ✓ (tap to undo)' : 'READY', 'ready', () => cmd({t: 'ready'}));
    r.setAttribute('aria-pressed', String(Boolean(info.ready)));
    r.style.width = '100%';
    box.append(r);
    const seats = el('div', 'bb-others', undefined, {'aria-label': 'Players joined'});
    for (const s of info.seats || []) {
      const o = el('div', 'bb-op');
      o.style.borderLeftColor = colorOf(s.color);
      o.append(el('span', '', s.name), el('span', '', s.human ? 'On a phone' : 'CPU'));
      seats.append(o);
    }
    box.append(seats);
    return box;
  }

  function message(title, text) {
    const b = el('section', 'bb-center');
    b.append(el('h2', '', title), el('p', 'bb-sub', text));
    return b;
  }

  function endView() {
    const won = info.won;
    const b = el('section', 'bb-center ' + (won ? 'bb-win' : ''));
    if (won) b.append(el('div', 'bb-conf', '🎉💸🪙🎉', {'aria-hidden': 'true'}));
    b.append(el('h2', '', won ? 'YOU WON!' : 'Better luck next time'),
      el('p', 'bb-sub', won ? 'Last one solvent. Check the TV.' : info.me.out ? 'You went bankrupt.' : 'Someone else came out on top.'));
    b.append(btn('big go', 'BACK TO LOBBY', 'back', () => cmd({t: 'back'})));
    return b;
  }

  function render() {
    clearOverlays();
    root.replaceChildren();
    root.classList.remove('sheeted');
    if (screen === 'lobby' && info) { root.append(lobbyView()); return; }
    if (screen === 'rules') { root.append(message('Rules are on the TV', 'Watch the TV...')); return; }
    if (!info || !info.me) { root.append(message('Waiting', 'Watch the shared screen...')); return; }
    const scroll = window.scrollY;
    root.append(header());
    if (info.me.auto && !info.over) root.append(btn('bb-auto big', 'AUTOPILOT: tap anywhere to take over', 'wake', () => cmd({t: 'ready'})));
    if (info.over) root.append(endView());
    else if (info.me.out) {
      const b = el('section', 'bb-center bb-bank');
      b.append(el('h2', '', 'BANKRUPT'), el('p', 'bb-sub', 'You are out. Watch the others fight over the scraps.'));
      root.append(b);
    }
    root.append(others());
    if (info.peek) {
      const p = el('section', 'bb-peek');
      p.append(el('div', '', `You peeked at ${info.peek.name}'s hand`));
      const ul = el('ul');
      for (const c of info.peek.hand) ul.append(el('li', '', `${c.icon} ${c.name} (${TYPE[c.type]}, ${$$(c.cost)})`));
      p.append(ul);
      root.append(p);
    }
    if (!info.over && !info.me.out) {
      root.append(el('h2', 'sr', 'Your hand'));
      const hand = el('div', 'bb-hand', undefined, {role: 'group', 'aria-label': 'Your hand'});
      for (const c of info.hand) hand.append(cardEl(c));
      if (!info.hand.length) hand.append(el('div', 'bb-msg', 'Your hand is empty.'));
      root.append(hand);
      if (myTurn()) root.append(btn('big danger', 'END TURN', 'end', () => { if (myTurn()) cmd({t: 'end'}); }));
    }
    if (info.log.length) root.append(el('div', 'bb-log', info.log.at(-1)));
    const sh = !info.over && !info.me.out && sheet();
    if (sh) {
      root.classList.add('sheeted');
      root.append(sh);
      root.dataset.sheet = '1';
    }
    if (info.window?.you && !info.window.answered) root.append(defenseOverlay());
    window.scrollTo(0, scroll);
    tick();
  }

  function clearOverlays() { document.querySelectorAll('body > .bb-sheet, body > .bb-over').forEach(n => n.remove()); }

  function tick() {
    const t = document.getElementById('bb-turn');
    if (t && info) t.textContent = turnText();
    const bar = document.getElementById('bb-wbar');
    if (bar && info?.window) bar.style.width = Math.max(0, Math.min(100, (winDeadline - Date.now()) / (winTotal * 10))) + '%';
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
      if (next.turn.secs !== lastTurnSecs) { lastTurnSecs = next.turn.secs; turnDeadline = Date.now() + next.turn.secs * 1000; }
      const w = next.window;
      const wk = w?.you ? winKey(w) : '';
      if (wk !== lastWin) {
        lastWin = wk; lastWinSecs = -1; redirecting = null;
        if (!wk) localAnswered = '';
        else {
          winTotal = Math.max(1, w.secs);
          navigator.vibrate?.([200, 80, 200]);
          say(`Incoming ${w.card.name} from ${w.fromName}${w.est ? ', about ' + $$(w.est) : ''}`);
        }
      }
      if (w && w.secs !== lastWinSecs) { lastWinSecs = w.secs; winDeadline = Date.now() + w.secs * 1000; }
      if (!w?.you || w.answered) localAnswered = w?.answered ? localAnswered : '';
      if (!handCard(selected)) selected = null;
      const mark = next.over ? (next.won ? 'You won' : 'Game over') : next.me.out ? 'You are bankrupt' : next.turn.mine && next.turn.phase === 'main' ? 'Your turn' : '';
      if (mark && mark !== announced) say(mark);
      announced = mark;
    } else info = next;
    const sig = JSON.stringify([screen, next, 0], (k, v) => (k === 'secs' ? undefined : v));
    if (sig === key) { tick(); return; }
    key = sig;
    clearOverlays();
    render();
  }

  render();
  return {update};
}

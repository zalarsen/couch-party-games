/* Inside Job: your private envelope. Receives {screen: wait|lobby|tutorial|bid|choose|watch|count|over, ...sim.lens()}
   and sends {inside: {t: ready|bid|choose|back}}. Only this phone's own bid ever arrives here, and results
   arrive only once the TV has shown them. Portraits, icons and colours are the TV's own (Inside Job/art.js). */
export function installInsidePhone({send}) {
  const G = 'body[data-game="inside"]';
  const RES = ['Muscle', 'Dirt', 'Cash'], KINDS = ['muscle', 'dirt', 'cash'];
  // id, name, [rep, muscle, dirt, cash], extra, refuses. tests/sim.test.js checks these against sim.js.
  const FIXERS = [
    ['bouncer', 'Bouncer', [2, 1, 0, 0], 'Casino', [1, 0, 0]],
    ['dockmaster', 'Dockmaster', [2, 0, 0, 3], 'Docks', [0, 0, 0]],
    ['cop', 'Crooked Cop', [1, 0, 1, 0], 'Precinct', [0, 1, 0]],
    ['council', 'Councilwoman', [4, 0, 0, 0], 'City Hall', [1, 0, 0]],
    ['fence', 'Fence', [2, 0, 0, 4], 'Night Market', [0, 0, 0]],
    ['conductor', 'Conductor', [3, 0, 0, 2], 'Rail Yard', [0, 0, 0]],
    ['reporter', 'Reporter', [8, 0, 0, 0], '', [0, 0, 0]],
    ['shark', 'Loan Shark', [2, 0, 2, 0], '', [1, 1, 0]],
    ['burglar', 'Cat Burglar', [0, 0, 0, 0], 'Take a piece', [0, 1, 0]],
    ['driver', 'Getaway Driver', [0, 0, 0, 0], 'Swap pieces', [1, 0, 0]],
    ['enforcer', 'Enforcer', [2, 1, 0, 0], '', [1, 1, 0]],
  ];
  const DISTRICTS = {precinct: 'Precinct', hall: 'City Hall', docks: 'Docks', casino: 'Casino', rail: 'Rail Yard', market: 'Night Market'};

  const style = document.createElement('style');
  style.textContent = `
    ${G}{overflow:hidden!important}
    ${G} .controller-viewport{--pad-height:100dvh!important;position:static!important;width:100%!important;height:100dvh!important;min-height:0!important;transform:none!important;overflow:hidden!important}
    ${G} main{display:flex!important;flex-direction:column;gap:4px!important;height:100dvh!important;min-height:0!important;max-width:620px;margin:0 auto;padding:max(4px,env(safe-area-inset-top,0px)) 8px max(8px,env(safe-area-inset-bottom,0px));touch-action:manipulation;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
    ${G} header{display:flex!important;flex:none;min-height:46px!important;align-items:center;justify-content:space-between;gap:8px}
    ${G} header :is(h1,#system-buttons,.utilities>:not(.hm-open),.identity>h1){display:none!important}
    ${G} .utilities{display:flex!important;margin:0}
    ${G} #status{margin:0;font-size:11px;color:var(--muted);line-height:18px}
    ${G} .hm-chip{top:max(12px,env(safe-area-inset-top,0px));bottom:auto;font-size:11px;max-width:44vw;overflow:hidden;text-overflow:ellipsis}
    ${G} #controls{flex:1;min-height:0;width:100%;display:flex!important;flex-direction:column;overflow:hidden;container-type:normal}
    ${G} #controls :is(#movement,#aim,#actions),${G} .controller-footer{display:none!important}
    .ij{flex:1;min-height:0;display:flex;flex-direction:column;gap:7px;color:var(--paper);font:700 15px/1.25 var(--body);--c:#ffd166}
    .ij *{box-sizing:border-box}
    .ij h1,.ij h2,.ij p{margin:0}
    .ij h1,.ij h2{font-family:var(--head);font-weight:400;letter-spacing:.04em}
    .ij h1{font-size:30px;line-height:1.05;color:var(--neon)}
    .ij button{font:inherit;color:inherit;background:var(--panel);border:2px solid var(--edge);border-radius:12px;min-height:46px;padding:6px 10px;touch-action:manipulation}
    .ij button:focus-visible{outline:3px solid #fff}
    .ij button:disabled{opacity:.4}
    .ij button.go{background:var(--neon);color:var(--ink);border-color:var(--paper);font-size:20px;font-weight:900;min-height:56px}
    .ij svg{display:block;overflow:visible}
    .ij .res{width:1.2em;height:1.2em}
    .ij .marker{width:18px;height:18px;flex:none}
    .ij .token{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--ink);border:3px solid;flex:none}
    .ij .token .res{width:66%;height:66%}
    .ij .token-muscle{border-color:var(--muscle)}.ij .token-dirt{border-color:var(--dirt)}.ij .token-cash{border-color:var(--cash)}
    .ij-chip{display:inline-flex;align-items:center;gap:2px;white-space:nowrap}
    .ij-chip.rep{color:var(--neon)}
    .ij-x{position:relative;display:inline-flex}
    .ij-x::after{content:"";position:absolute;left:-10%;top:calc(50% - 1px);width:120%;height:2px;background:#ff2f4f;rotate:-45deg}
    .ij-top{flex:none;display:flex;align-items:center;gap:8px;background:var(--panel);border:2px solid var(--c);border-radius:14px;padding:3px 10px 3px 4px}
    .ij-top .avatar{width:38px;height:38px}
    .ij-top .name{display:flex;align-items:center;gap:4px;min-width:0;white-space:nowrap}
    .ij-top .name span{overflow:hidden;text-overflow:ellipsis}
    .ij-top .hold{margin-left:auto;display:flex;gap:8px;font-size:15px}
    .ij-top .rep{color:var(--neon);font-size:18px;white-space:nowrap}
    /* bidding: eleven portraits in a grid, a tray of tokens under the thumb */
    .ij-grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:minmax(0,1fr);gap:5px}
    .ij-card{position:relative;min-height:0;display:flex;flex-direction:column;background:var(--panel);border:2px solid var(--edge);border-radius:12px;overflow:hidden}
    .ij-card.on{border-color:var(--neon);background:var(--panel-2)}
    .ij-card.over{border-color:#fff;scale:1.06;z-index:2}
    .ij-card.no>button{opacity:.38}
    .ij .ij-card>button{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;gap:1px;padding:2px;border:0;background:none;line-height:1.1}
    .ij-card .fixer{flex:1;min-height:0;width:100%}
    .ij-card .fixer *{animation:none!important}
    .ij-card .nm{font-size:12px;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
    .ij-card .gain{display:flex;justify-content:center;gap:4px;font-size:11px;white-space:nowrap;color:var(--dim)}
    .ij-card .ban{position:absolute;right:3px;top:3px;display:flex;flex-direction:column;gap:2px;font-size:11px}
    .ij-placed{position:absolute;left:2px;top:2px;display:flex;flex-direction:column;gap:2px}
    .ij .ij-placed button{min-height:30px;min-width:38px;display:flex;align-items:center;justify-content:center;gap:1px;padding:0 5px;border-radius:99px;background:var(--ink);font-size:14px;animation:ij-land .3s cubic-bezier(.3,1.7,.5,1)}
    .ij .ij-placed .fresh{animation:ij-land .3s cubic-bezier(.3,1.7,.5,1)}
    .ij-placed button:not(.fresh){animation:none!important}
    .ij-tray{flex:none;display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
    .ij .ij-tray button{display:flex;align-items:center;justify-content:center;gap:6px;padding:4px;touch-action:none;min-height:56px}
    .ij .ij-tray button[aria-pressed="true"]{border-color:#fff;background:var(--panel-2);box-shadow:0 0 0 2px var(--neon)}
    .ij-tray b{font-size:22px;font-variant-numeric:tabular-nums}
    .ij-tray small{display:block;font-size:10px;color:var(--dim);line-height:1}
    .ij-status{flex:none;text-align:center;font-size:13px}
    .ij-row{flex:none;display:grid;grid-template-columns:1fr 2fr;gap:8px}
    .ij-ghost{position:fixed;z-index:60;pointer-events:none;translate:-50% -80%;scale:1.5}
    .ij-locked{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;z-index:3}
    .ij-locked span{font:400 40px var(--head);letter-spacing:.1em;color:var(--neon);background:#140f1fee;border:4px solid var(--neon);border-radius:10px;padding:4px 20px;rotate:-9deg;animation:ij-stamp .4s cubic-bezier(.3,1.6,.6,1)}
    .ij-board{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
    /* everything that is not the bid */
    .ij-scroll{flex:1;min-height:0;overflow:auto;touch-action:pan-y;display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:10px;text-align:center}
    .ij-scroll>*{flex:none}
    .ij-hero{width:120px;height:120px}
    .ij-duo{display:flex;align-items:flex-end;justify-content:center;gap:10px}
    .ij-duo .fixer{width:108px;height:130px}
    .ij-duo .avatar{width:110px;height:110px}
    .ij-news{width:100%;border-radius:16px;padding:10px;background:var(--panel);border:3px solid var(--edge);animation:ij-land .35s cubic-bezier(.3,1.5,.5,1)}
    .ij-news.won{border-color:var(--neon);background:#3a2d63}
    .ij-news.tied,.ij-news.outbid{border-color:var(--hot)}
    .ij-bid{display:flex;justify-content:center;gap:10px;font-size:18px}
    .ij-cards{width:100%;display:grid;grid-template-columns:1fr 1fr;gap:6px}
    .ij-d{display:grid;grid-template-columns:34px 1fr auto;align-items:center;gap:0 6px;text-align:left;background:var(--panel);border:2px solid var(--lead,var(--edge));border-radius:10px;padding:4px 6px;font-size:12px}
    .ij-d>svg{grid-row:1/3;width:34px;height:28px}
    .ij-d b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ij-d .pts{color:var(--neon)}
    .ij-d .dots{grid-column:2/4;display:flex;align-items:center;gap:2px;min-height:14px}
    .ij-d .dots .marker{width:13px;height:13px}
    .ij-d .dots i{width:9px;height:9px;margin:2px;border-radius:50%;border:1px dashed var(--dim)}
    .ij-art{display:flex;align-items:center;justify-content:center;gap:8px;min-height:170px;width:100%;flex-wrap:wrap}
    .ij-art>.avatar{width:72px;height:72px}
    .ij-art>.piece{width:46px;height:62px}
    .ij-art>.token{width:56px;height:56px}
    .ij-art>em{font:400 24px var(--head);font-style:normal;color:var(--hot)}
    .ij-art .stack{display:flex;flex-wrap:wrap;justify-content:center;gap:4px;max-width:150px}
    .ij-art .mini{display:block;width:96px;height:116px}
    .ij-art .mini .fixer{width:100%;height:100%}
    .ij-dots{color:var(--neon);letter-spacing:.3em}
    .ij-pick{width:100%;display:flex;flex-direction:column;gap:6px}
    .ij .ij-pick button{display:grid;grid-template-columns:44px 26px 1fr;align-items:center;gap:8px;text-align:left}
    .ij-pick svg{width:44px;height:36px}
    .ij-pick .piece{width:26px;height:34px}
    @keyframes ij-land{from{scale:1.9;opacity:0}}
    @keyframes ij-stamp{from{scale:3;opacity:0}}
    @media (max-height:700px){.ij-card .gain{font-size:10px}.ij-card .nm{font-size:11px}.ij-hero{width:90px;height:90px}.ij-duo .fixer{width:86px;height:104px}.ij-duo .avatar{width:84px;height:84px}}
    @media (orientation:landscape) and (max-height:520px){.ij-grid{grid-template-columns:repeat(6,minmax(0,1fr))}.ij-top .avatar{width:28px;height:28px}.ij .ij-tray button{min-height:40px}.ij button.go{min-height:44px}}
    @media (prefers-reduced-motion:reduce){.ij *{animation:none!important;transition:none!important}}
  `;
  document.head.append(style);

  const root = document.createElement('div');
  root.className = 'ij';
  document.getElementById('controls').append(root);

  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  // Markup from art.js only: never player text.
  const draw = (tag, cls, html) => { const node = el(tag, cls); node.innerHTML = html; return node; };
  const buzz = pattern => navigator.vibrate?.(pattern);
  const btn = (cls, text, fn, disabled) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.disabled = Boolean(disabled);
    b.addEventListener('click', () => { buzz(12); fn(); });
    return b;
  };
  const cmd = msg => send({inside: msg});

  let art = null, info = {screen: 'wait'}, draft = {}, armed = 0, round = 0, seen = '', picks = [], fresh = null;
  // The phone is ahead of the TV for a moment after each tap, so it ignores older echoes.
  let sentAt = 0, locked = false, stamped = false;

  const crew = i => art.CREWS[i];
  const crewOf = id => crew(Number(id.slice(1)));
  const person = id => info.players.find(p => p.id === id);
  const used = i => Object.values(draft).reduce((t, v) => t + v[i], 0);
  const left = i => info.me.res[i] - used(i);
  const push = lock => { sentAt = Date.now(); locked = lock; cmd({t: 'bid', bid: draft, lock}); };
  const frozen = () => locked || info.paused;
  // Why a token cannot go on this fixer, or '' if it can.
  function refusal(fid, i) {
    const f = FIXERS.find(row => row[0] === fid);
    if (f[4][i]) return `${f[1]} refuses ${RES[i]}`;
    if (left(i) <= 0) return `No ${RES[i]} left`;
    if (!draft[fid] && Object.keys(draft).length >= 5) return 'Five fixers at most';
    return '';
  }

  function step(fid, i, d) {
    if (frozen()) return;
    if (d > 0) {
      const why = refusal(fid, i);
      if (why) { buzz([60, 40, 60]); say(why); return; }
    }
    const v = draft[fid]?.slice() ?? [0, 0, 0];
    v[i] = Math.max(0, v[i] + d);
    if (v.some(Boolean)) draft[fid] = v; else delete draft[fid];
    buzz(d > 0 ? [18] : [8]);
    fresh = d > 0 ? fid + i : null;
    // Move on to the next resource once this one is all placed.
    if (left(armed) <= 0) armed = [0, 1, 2].find(k => left(k) > 0) ?? armed;
    push(false);
    render();
  }
  function say(text) { const node = root.querySelector('.ij-status'); if (node) node.textContent = text; }

  // Put what is left on fixers already chosen, or the Reporter.
  function autofill() {
    info.me.res.forEach((_, i) => {
      const n = left(i);
      if (n <= 0) return;
      const fits = f => f && !f[4][i] && (draft[f[0]] || Object.keys(draft).length < 5);
      const target = [...Object.keys(draft).map(k => FIXERS.find(f => f[0] === k)), FIXERS[6]].find(fits);
      if (target) (draft[target[0]] ??= [0, 0, 0])[i] += n;
    });
    buzz([18, 30, 18]);
    fresh = null;
    push(false);
    render();
  }

  // Drag a token from the tray onto a portrait; a tap that never moved just selects it.
  function drag(event, i) {
    if (frozen() || left(i) <= 0) return;
    const from = {x: event.clientX, y: event.clientY}, id = event.pointerId;
    let ghost = null, over = null;
    const card = (x, y) => document.elementFromPoint(x, y)?.closest('.ij-card');
    const move = e => {
      if (e.pointerId !== id) return;
      if (!ghost && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 10) return;
      if (!ghost) { ghost = draw('div', 'ij ij-ghost', art.token(KINDS[i])); ghost.style.cssText = art.TOKENS; document.body.append(ghost); armed = i; buzz(8); }
      ghost.style.left = e.clientX + 'px';
      ghost.style.top = e.clientY + 'px';
      over?.classList.remove('over');
      over = card(e.clientX, e.clientY);
      over?.classList.add('over');
    };
    const end = e => {
      if (e.pointerId !== id) return;
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (!ghost) return;
      ghost.remove();
      const target = e.type === 'pointerup' && card(e.clientX, e.clientY);
      if (target) step(target.dataset.fixer, i, 1); else render();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  }

  function topBar() {
    const top = el('div', 'ij-top'), me = person(info.id), name = el('span', 'name'), hold = el('span', 'hold');
    name.append(draw('span', '', art.marker(crew(info.crew))), el('span', '', me.name));
    info.me.res.forEach((n, i) => {
      const s = draw('span', 'ij-chip', art.icon(KINDS[i]));
      s.append(el('b', '', info.screen === 'bid' ? Math.max(0, left(i)) : n));
      s.setAttribute('aria-label', `${RES[i]} ${n}`);
      hold.append(s);
    });
    top.append(draw('span', '', art.avatar(crew(info.crew))), name, hold, el('span', 'rep', `★${info.me.rep}`));
    return top;
  }

  const chips = (rep, res) => (rep ? `<span class="ij-chip rep">★${rep}</span>` : '') + res.map((n, i) => n ? `<span class="ij-chip">${art.icon(KINDS[i])}${n}</span>` : '').join('');
  const refuses = ban => ban.map((b, i) => b ? `<span class="ij-x" aria-label="refuses ${RES[i]}">${art.icon(KINDS[i])}</span>` : '').join('');

  const statusText = remaining => locked ? 'Locked in. Watch the big screen.'
    : `${info.paused ? 'Paused · ' : ''}${info.secs}s · ${Object.keys(draft).length}/5 fixers · ${remaining ? `${remaining} still to place` : 'all placed'}`;
  const remainingNow = () => info.me.res.reduce((t, _, i) => t + left(i), 0);

  function bidScreen() {
    const grid = el('div', 'ij-grid');
    for (const [id, name, [rep, ...gain], extra, ban] of FIXERS) {
      const v = draft[id];
      const card = el('div', 'ij-card' + (v ? ' on' : '') + (ban[armed] && left(armed) > 0 ? ' no' : ''));
      card.dataset.fixer = id;
      const main = btn('', undefined, () => step(id, armed, 1), frozen());
      main.innerHTML = `${art.fixer(id, v ? 'bribed' : 'idle')}<span class="nm">${name}</span><span class="gain">${chips(rep, gain) || extra}</span>`;
      main.setAttribute('aria-label', `${name}: put 1 ${RES[armed]}. Pays ${rep} Rep ${extra}`);
      card.append(main, draw('span', 'ban', refuses(ban)));
      const placed = el('span', 'ij-placed');
      v?.forEach((n, i) => {
        if (!n) return;
        const back = btn(fresh === id + i ? 'fresh' : '', undefined, () => step(id, i, -1), frozen());
        back.innerHTML = `${art.icon(KINDS[i])}<b>${n}</b>`;
        back.setAttribute('aria-label', `Take 1 ${RES[i]} back from ${name}`);
        placed.append(back);
      });
      card.append(placed);
      grid.append(card);
    }
    const board = el('div', 'ij-board');
    board.append(grid);
    if (locked) { board.append(draw('div', 'ij-locked', '<span>LOCKED IN</span>')); if (stamped) board.querySelector('.ij-locked span').style.animation = 'none'; stamped = true; }
    else stamped = false;

    const tray = el('div', 'ij-tray');
    RES.forEach((name, i) => {
      const b = btn('', undefined, () => { armed = i; render(); }, frozen() || left(i) <= 0);
      b.innerHTML = `${art.token(KINDS[i])}<span><b>×${Math.max(0, left(i))}</b><small>${name} left</small></span>`;
      b.setAttribute('aria-pressed', String(armed === i));
      b.addEventListener('pointerdown', e => drag(e, i));
      tray.append(b);
    });
    const remaining = remainingNow();
    const status = el('div', 'ij-status', statusText(remaining));
    status.setAttribute('role', 'status');
    const row = el('div', 'ij-row');
    if (locked) row.append(el('span'), btn('', 'Change my bid', () => { push(false); render(); }, info.paused));
    else row.append(btn('', remaining ? 'Place the rest' : 'Clear all', () => { if (remaining) return autofill(); draft = {}; armed = 0; push(false); render(); }, info.paused),
      btn('go', 'LOCK IN', () => { buzz([30, 40, 90]); push(true); render(); }, remaining > 0 || info.paused));
    return [topBar(), board, tray, status, row];
  }

  function districtCards() {
    const grid = el('div', 'ij-cards');
    for (const [id, d] of Object.entries(info.board)) {
      const count = {};
      for (const o of d.owners) count[o] = (count[o] ?? 0) + 1;
      const best = Math.max(0, ...Object.values(count));
      const lead = Object.keys(count).filter(k => count[k] === best);
      const card = el('div', 'ij-d');
      if (lead.length === 1) card.style.setProperty('--lead', crewOf(lead[0]).color);
      const mine = count[info.id] ?? 0;
      const dots = draw('span', 'dots', d.owners.map(o => art.marker(crewOf(o))).join('') + '<i></i>'.repeat(Math.max(0, d.spaces - d.owners.length)));
      dots.setAttribute('aria-label', `${d.owners.length} of ${d.spaces} taken, ${mine} yours`);
      card.append(draw('span', '', art.landmark(id)).firstChild, el('b', '', DISTRICTS[id]), el('span', 'pts', `+${d.bonus}`), dots);
      grid.append(card);
    }
    return grid;
  }

  function chooseScreen() {
    const steal = info.choice.type === 'steal';
    const list = el('div', 'ij-pick');
    // A swap takes two taps: the first piece, then one in another district with another owner.
    const first = picks[0];
    for (const m of info.markers) {
      const [district, owner] = m;
      if (first && (district === first[0] || owner === first[1])) continue;
      const b = btn('', undefined, () => {
        if (!steal && !first) { picks = [m]; render(); return; }
        cmd({t: 'choose', pick: steal ? [m] : [first, m]});
      }, info.paused);
      b.innerHTML = art.landmark(district) + art.piece(crewOf(owner));
      b.append(el('span', '', `${person(owner).name} in ${DISTRICTS[district]}`));
      list.append(b);
    }
    const scroll = el('div', 'ij-scroll');
    scroll.append(list);
    const row = el('div', 'ij-row');
    row.append(picks.length ? btn('', 'Back', () => { picks = []; render(); }) : el('span'), btn('', 'Pass', () => cmd({t: 'choose', pick: null})));
    return [topBar(), el('div', 'ij-status', `${info.secs}s · ${steal ? 'Take which rival piece?' : picks.length ? 'Swap it with…' : 'Pick the first piece to swap'}`), scroll, row];
  }

  const HEAD = {won: 'You got it!', outbid: 'Outbid!', tied: 'Tied. Nobody wins.'};
  function watchScreen() {
    const scroll = el('div', 'ij-scroll');
    const news = info.news, fid = news?.fixer ?? info.stage;
    const f = FIXERS.find(row => row[0] === fid);
    const mine = fid && info.bid[fid];
    const box = el('div', 'ij-news' + (news ? ' ' + news.kind : ''));
    if (news) {
      const mood = news.kind === 'tied' ? 'smug' : news.kind === 'outbid' ? 'idle' : mine?.[0] ? 'threatened' : mine?.[1] ? 'blackmailed' : 'bribed';
      box.append(draw('div', 'ij-duo', art.avatar(crew(info.crew), news.kind === 'won' ? 'happy' : news.kind === 'tied' ? 'shock' : 'sad') + art.fixer(fid, mood)),
        el('h1', '', HEAD[news.kind]), el('p', '', news.kind === 'won' ? `The ${f[1]} is yours.` : `The ${f[1]} slipped away.`));
    } else if (f) {
      box.append(draw('div', 'ij-duo', art.avatar(crew(info.crew)) + art.fixer(fid)), el('h2', '', f[1]),
        el('p', '', mine ? 'Your bid is on the table. Eyes up!' : 'You stayed out of this one.'));
      if (mine) box.append(draw('div', 'ij-bid', chips(0, mine)));
    } else box.append(draw('div', 'ij-duo', art.avatar(crew(info.crew))), el('h1', '', 'Eyes on the TV'), el('p', '', 'The envelopes are opening.'));
    scroll.append(box, districtCards());
    return [topBar(), scroll];
  }

  function center(...nodes) {
    const box = el('div', 'ij-scroll');
    box.append(...nodes.filter(Boolean));
    return box;
  }
  const hero = (mood = 'idle') => draw('div', '', art.avatar(crew(info.crew), mood).replace('class="avatar', 'class="ij-hero avatar'));

  function render() {
    if (!art) { root.replaceChildren(el('div', 'ij-scroll', 'Loading the city…')); return; }
    const scroll = root.querySelector('.ij-scroll')?.scrollTop || 0;
    root.replaceChildren();
    if (info.crew !== undefined) root.style.setProperty('--c', crew(info.crew).color);
    const s = info.screen;
    if (s === 'lobby') root.append(center(hero('happy'), el('h1', '', info.name), el('p', '', 'Your crew and your piece.'), draw('div', 'ij-art', art.piece(crew(info.crew)))),
      btn('go', info.ready ? 'Ready ✓' : "I'M READY", () => cmd({t: 'ready'})));
    else if (s === 'tutorial') {
      const slide = art.slides[info.slide];
      root.append(center(draw('div', 'ij-art', slide.art()), el('h1', '', slide.title), el('p', '', slide.text),
        el('div', 'ij-dots', art.slides.map((_, k) => k === info.slide ? '●' : '○').join(' '))));
    } else if (s === 'bid') root.append(...bidScreen());
    else if (s === 'choose') root.append(...chooseScreen());
    else if (s === 'watch') root.append(...watchScreen());
    else if (s === 'count') root.append(topBar(), center(hero(), el('h1', '', 'Counting up'), el('p', '', 'District by district on the TV.'), districtCards()));
    else if (s === 'over') {
      const won = info.final.won;
      root.append(center(hero(won ? 'happy' : 'sad'), el('h1', '', won ? 'You run this town!' : `You placed #${info.final.rank}`), el('h2', '', `★ ${info.final.total} Rep`),
        ...info.final.awards.map(a => el('p', '', `Award: ${a}`))), btn('go', 'Play again', () => cmd({t: 'back'})));
    } else root.append(center(el('h1', '', 'Look at the TV'), el('p', '', 'You join the next game.')));
    const list = root.querySelector('.ij-scroll');
    if (list) list.scrollTop = scroll;
  }

  function update(next) {
    if (!next || typeof next.screen !== 'string') return;
    if (next.screen === 'bid') {
      // A new round, or a phone that just woke or reloaded, takes the TV's copy of its own draft.
      const isNew = info.screen !== 'bid' || next.round !== round;
      if (isNew || Date.now() - sentAt > 1500) { draft = next.bid ?? {}; locked = next.locked; }
      if (isNew) { armed = next.me.res.findIndex(n => n > 0); armed = Math.max(0, armed); round = next.round; fresh = null; stamped = locked; buzz([60, 60, 60]); }
    }
    if (next.screen !== 'choose') picks = [];
    const previous = info;
    info = next;
    if (next.screen === 'watch' && next.news && previous.news?.fixer !== next.news.fixer) buzz(next.news.kind === 'won' ? [80, 40, 120] : [40, 60, 40]);
    // The clock alone never rebuilds the screen, so a drag or a scroll survives it.
    const signature = JSON.stringify({...next, secs: 0});
    if (signature === seen) {
      const node = art && root.querySelector('.ij-status');
      if (node && next.screen === 'bid') node.textContent = statusText(remainingNow());
      else if (node) node.textContent = node.textContent.replace(/^\d+s/, next.secs + 's');
      return;
    }
    seen = signature;
    render();
  }

  render();
  import('../Inside%20Job/art.js' + new URL(import.meta.url).search).then(() => {
    art = window.insideArt;
    style.textContent += `.ij{${art.TOKENS}}`;
    render();
  }).catch(() => { root.replaceChildren(el('div', 'ij-scroll', 'Could not load. Reload this page.')); });
  return {update};
}

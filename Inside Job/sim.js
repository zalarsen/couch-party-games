// Inside Job rules engine. No DOM: the TV drives it, node tests and bots run it.
// A bid is {fixerId: [muscle, dirt, cash]}. Only lens() output may reach a phone.
(() => {
  const RES = ['muscle', 'dirt', 'cash'];
  const LEFTOVER = [4, 2, 1];
  const MAX_FIXERS = 5;
  const TOP_UP = 5;
  const ROUND_CAP = 30;   // a stalled city still ends

  // ban: which of [muscle, dirt, cash] may NOT be bid. gain: [muscle, dirt, cash].
  const FIXERS = [
    {id: 'bouncer', name: 'Bouncer', rep: 2, gain: [1, 0, 0], district: 'casino', ban: [1, 0, 0]},
    {id: 'dockmaster', name: 'Dockmaster', rep: 2, gain: [0, 0, 3], district: 'docks', ban: [0, 0, 0]},
    {id: 'cop', name: 'Crooked Cop', rep: 1, gain: [0, 1, 0], district: 'precinct', ban: [0, 1, 0]},
    {id: 'council', name: 'Councilwoman', rep: 4, gain: [0, 0, 0], district: 'hall', ban: [1, 0, 0]},
    {id: 'fence', name: 'Fence', rep: 2, gain: [0, 0, 4], district: 'market', ban: [0, 0, 0]},
    {id: 'conductor', name: 'Conductor', rep: 3, gain: [0, 0, 2], district: 'rail', ban: [0, 0, 0]},
    {id: 'reporter', name: 'Reporter', rep: 8, gain: [0, 0, 0], ban: [0, 0, 0]},
    {id: 'shark', name: 'Loan Shark', rep: 2, gain: [0, 2, 0], ban: [1, 1, 0]},
    {id: 'burglar', name: 'Cat Burglar', rep: 0, gain: [0, 0, 0], special: 'steal', ban: [0, 1, 0]},
    {id: 'driver', name: 'Getaway Driver', rep: 0, gain: [0, 0, 0], special: 'swap', ban: [1, 0, 0]},
    {id: 'enforcer', name: 'Enforcer', rep: 2, gain: [1, 0, 0], ban: [1, 1, 0]},
  ];
  // short: fewer spaces, and bonuses cut to match the fewer rounds of Rep.
  const DISTRICTS = [
    {id: 'precinct', name: 'Precinct', spaces: 7, bonus: 45, short: 5, shortBonus: 30},
    {id: 'hall', name: 'City Hall', spaces: 6, bonus: 40, short: 4, shortBonus: 26},
    {id: 'docks', name: 'Docks', spaces: 6, bonus: 35, short: 4, shortBonus: 23},
    {id: 'casino', name: 'Casino', spaces: 5, bonus: 30, short: 4, shortBonus: 20},
    {id: 'rail', name: 'Rail Yard', spaces: 5, bonus: 25, short: 3, shortBonus: 17},
    {id: 'market', name: 'Night Market', spaces: 4, bonus: 20, short: 3, shortBonus: 14},
  ];
  const FIXER = Object.fromEntries(FIXERS.map(f => [f.id, f]));
  const DISTRICT = Object.fromEntries(DISTRICTS.map(d => [d.id, d]));

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function create(players, {length = 'full', seed = Date.now()} = {}) {
    return {
      length, round: 1, phase: 'bid', step: 0, pending: null, random: rng(seed), result: null,
      players: players.map(p => ({id: p.id, name: p.name, color: p.color, cpu: !!p.cpu, res: [1, 1, 3], rep: 0})),
      board: Object.fromEntries(DISTRICTS.map(d => [d.id, []])),
      bids: {}, locked: {},
      stats: Object.fromEntries(players.map(p => [p.id, {wins: 0, muscle: 0, spent: 0, ties: 0, cheap: 0, upsets: 0}])),
    };
  }

  const player = (s, id) => s.players.find(p => p.id === id);
  const spaces = (s, id) => s.length === 'short' ? DISTRICT[id].short : DISTRICT[id].spaces;
  const bonusOf = (s, id) => s.length === 'short' ? DISTRICT[id].shortBonus : DISTRICT[id].bonus;
  const full = (s, id) => s.board[id].length >= spaces(s, id);
  const allFull = s => DISTRICTS.every(d => full(s, d.id));
  const sum = a => a[0] + a[1] + a[2];
  const beats = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

  // Returns a cleaned copy of a bid, or null if it breaks a rule. `complete` also demands every resource is placed.
  function checkBid(s, id, bid, complete) {
    const me = player(s, id);
    if (!me || !bid || typeof bid !== 'object') return null;
    const clean = {}, used = [0, 0, 0];
    for (const [fid, v] of Object.entries(bid)) {
      const f = Object.hasOwn(FIXER, fid) && FIXER[fid];
      if (!f || !Array.isArray(v) || v.length !== 3) return null;
      if (!v.every(n => Number.isInteger(n) && n >= 0) || v.some((n, i) => n && f.ban[i])) return null;
      if (!sum(v)) continue;
      clean[fid] = v.slice();
      v.forEach((n, i) => { used[i] += n; });
    }
    if (Object.keys(clean).length > MAX_FIXERS) return null;
    if (used.some((n, i) => n > me.res[i] || (complete && n !== me.res[i]))) return null;
    return clean;
  }

  // Keeps the draft while the round is open. lock = the player is done.
  function setBid(s, id, bid, lock = false) {
    if (s.phase !== 'bid') return false;
    const clean = checkBid(s, id, bid, lock);
    if (!clean) return false;
    s.bids[id] = clean;
    s.locked[id] = lock;
    return true;
  }

  // Places whatever a draft left over: on its own fixers where allowed, otherwise on the Reporter.
  function fill(s, id) {
    const me = player(s, id), bid = checkBid(s, id, s.bids[id] ?? {}, false) ?? {};
    const left = me.res.map((n, i) => n - Object.values(bid).reduce((t, v) => t + v[i], 0));
    left.forEach((n, i) => {
      if (!n) return;
      let fid = Object.keys(bid).find(k => !FIXER[k].ban[i]);
      if (!fid) {
        if (Object.keys(bid).length >= MAX_FIXERS) {
          // Five fixers that all refuse this resource: move the smallest one to the Reporter.
          const drop = Object.keys(bid).sort((a, b) => beats(bid[a], bid[b]))[0];
          const moved = bid[drop];
          delete bid[drop];
          const rep = bid.reporter ??= [0, 0, 0];
          moved.forEach((m, k) => { rep[k] += m; });
        }
        fid = 'reporter';
      }
      (bid[fid] ??= [0, 0, 0])[i] += n;
    });
    s.bids[id] = bid;
    s.locked[id] = true;
  }

  const ready = s => s.players.every(p => s.locked[p.id]);

  function reveal(s) {
    if (s.phase !== 'bid') return false;
    for (const p of s.players) if (!s.locked[p.id]) fill(s, p.id);
    s.phase = 'reveal';
    s.step = 0;
    for (const p of s.players) {
      s.stats[p.id].spent += p.res.reduce((t, n) => t + n, 0);
      p.res = [0, 0, 0];
    }
    return true;
  }

  function choices(s, id, type) {
    const markers = DISTRICTS.flatMap(d => [...new Set(s.board[d.id])].map(owner => ({district: d.id, owner})));
    if (type === 'steal') return markers.filter(m => m.owner !== id).map(m => [m]);
    const pairs = [];
    markers.forEach((a, i) => markers.slice(i + 1).forEach(b => {
      if (a.district !== b.district && a.owner !== b.owner) pairs.push([a, b]);
    }));
    return pairs;
  }

  function applyChoice(s, id, type, choice) {
    const move = (district, from, to) => { s.board[district][s.board[district].indexOf(from)] = to; };
    if (type === 'steal') move(choice[0].district, choice[0].owner, id);
    else {
      const [a, b] = choice;
      move(a.district, a.owner, b.owner);
      move(b.district, b.owner, a.owner);
    }
  }

  // Resolves one fixer. Returns an event for the TV, or null when the round has moved on.
  function next(s) {
    if (s.phase !== 'reveal' || s.pending) return null;
    if (s.step >= FIXERS.length) { endRound(s); return null; }
    const f = FIXERS[s.step++];
    const bids = s.players.filter(p => s.bids[p.id]?.[f.id]).map(p => ({id: p.id, v: s.bids[p.id][f.id]}))
      .sort((a, b) => beats(a.v, b.v));
    const event = {fixer: f.id, bids, winner: null, tie: [], marker: null};
    if (!bids.length) return event;
    const top = bids.filter(b => !beats(b.v, bids.at(-1).v));
    event.drama = drama(bids, top.length > 1);
    if (top.length > 1) {
      event.tie = top.map(b => b.id);
      for (const id of event.tie) s.stats[id].ties++;
      return event;
    }
    const st = s.stats[top[0].id], paid = sum(top[0].v);
    st.wins++;
    if (top[0].v[0]) st.muscle++;
    if (event.drama.upset) st.upsets++;
    if (bids.length > 1 && (!st.cheap || paid < st.cheap)) st.cheap = paid;
    const me = player(s, top[0].id);
    event.winner = me.id;
    me.rep += f.rep;
    f.gain.forEach((n, i) => { me.res[i] += n; });
    if (f.district) {
      event.marker = full(s, f.district) ? 'full' : 'placed';
      if (event.marker === 'placed') s.board[f.district].push(me.id);
    }
    if (f.special) {
      const options = choices(s, me.id, f.special);
      if (options.length) s.pending = {id: me.id, type: f.special, options};
    }
    return event;
  }

  // Which option is made of these [district, owner] markers, in either order.
  function optionIndex(s, markers) {
    if (!s.pending || !Array.isArray(markers)) return null;
    const key = list => list.map(String).sort().join('|');
    const want = key(markers);
    const i = s.pending.options.findIndex(o => key(o.map(m => [m.district, m.owner])) === want);
    return i < 0 ? null : i;
  }

  // How big a show a bid deserves: none, solo, duel or war. A tie and an upset are flags on top.
  function drama(bids, tied = false) {
    const pile = bids.reduce((t, b) => t + sum(b.v), 0);
    const tier = !bids.length ? 'none' : bids.length === 1 ? 'solo' : bids.length > 2 || pile >= 7 ? 'war' : 'duel';
    const top = bids.at(-1);
    // A lone muscle or two flattening a fat stack of cash.
    const upset = !tied && tier !== 'solo' && !!top && top.v[0] > 0 && sum(top.v) <= 2
      && bids.slice(0, -1).some(b => !b.v[0] && b.v[2] >= 3);
    return {tier, tie: tied, upset, pile};
  }

  // Who is ahead in each district of a board: {id} when one crew leads, {tied} when level, {} when empty.
  function leaders(board) {
    return Object.fromEntries(Object.entries(board).map(([district, owners]) => {
      const count = {};
      for (const o of owners) count[o] = (count[o] ?? 0) + 1;
      const best = Math.max(0, ...Object.values(count));
      const top = Object.keys(count).filter(k => count[k] === best);
      return [district, !best ? {} : top.length > 1 ? {tied: top, count: best} : {id: top[0], count: best}];
    }));
  }

  const snapshot = s => ({board: Object.fromEntries(Object.entries(s.board).map(([k, v]) => [k, v.slice()])),
    rep: Object.fromEntries(s.players.map(p => [p.id, p.rep]))});

  // The round's headline: the richest district whose leader changed, otherwise the biggest Rep haul.
  function swing(s, before) {
    const was = leaders(before.board), now = leaders(s.board);
    const flip = DISTRICTS.filter(d => now[d.id].id && now[d.id].id !== was[d.id].id)
      .sort((a, b) => bonusOf(s, b.id) - bonusOf(s, a.id))[0];
    if (flip) return {type: 'lead', district: flip.id, id: now[flip.id].id, from: was[flip.id].id ?? null, n: bonusOf(s, flip.id)};
    const best = s.players.map(p => ({id: p.id, n: p.rep - before.rep[p.id]})).sort((a, b) => b.n - a.n)[0];
    return best.n > 0 ? {type: 'rep', ...best} : null;
  }

  function awards(s) {
    const give = (title, key, text, low = false) => {
      const rows = s.players.map(p => ({id: p.id, n: s.stats[p.id][key]})).filter(r => r.n > 0);
      if (!rows.length) return null;
      rows.sort((a, b) => low ? a.n - b.n : b.n - a.n);
      return {title, id: rows[0].id, detail: text(rows[0].n)};
    };
    return [
      give('Most Wanted', 'wins', n => `${n} fixers won`),
      give('Big Spender', 'spent', n => `${n} resources spent`),
      give('Leg Breaker', 'muscle', n => `${n} wins with muscle`),
      give('Giant Slayer', 'upsets', n => `${n} upset${n > 1 ? 's' : ''}`),
      give('Bargain Hunter', 'cheap', n => `won a contest with ${n}`, true),
      give('Bad Luck', 'ties', n => `${n} tie${n > 1 ? 's' : ''}`),
    ].filter(Boolean).slice(0, 4);
  }

  // index -1 passes.
  function choose(s, id, index) {
    const p = s.pending;
    if (!p || p.id !== id || !Number.isInteger(index) || index < -1 || index >= p.options.length) return null;
    const choice = index < 0 ? null : p.options[index];
    if (choice) applyChoice(s, id, p.type, choice);
    s.pending = null;
    return {type: p.type, id, choice};
  }

  function standings(s, id) {
    return DISTRICTS.map(d => {
      const count = {};
      for (const owner of s.board[d.id]) count[owner] = (count[owner] ?? 0) + 1;
      const best = Math.max(0, ...Object.values(count));
      const leaders = Object.keys(count).filter(k => count[k] === best);
      return {district: d.id, bonus: bonusOf(s, d.id), count, winner: best && leaders.length === 1 ? leaders[0] : null};
    });
  }

  function score(s) {
    const districts = standings(s);
    const rows = s.players.map(p => {
      const bonus = districts.filter(d => d.winner === p.id).reduce((t, d) => t + d.bonus, 0);
      const leftover = p.res.reduce((t, n, i) => t + n * LEFTOVER[i], 0);
      return {id: p.id, rep: p.rep, bonus, leftover, total: p.rep + bonus + leftover};
    }).sort((a, b) => b.total - a.total);
    return {districts, rows, winners: rows.filter(r => r.total === rows[0].total).map(r => r.id)};
  }

  function endRound(s) {
    s.bids = {};
    s.locked = {};
    if (allFull(s) || s.round >= ROUND_CAP) {
      s.phase = 'over';
      s.result = score(s);
      return;
    }
    for (const p of s.players) p.res[2] += Math.max(0, TOP_UP - sum(p.res));
    s.round++;
    s.phase = 'bid';
  }

  // What one phone may know: public table state plus that player's own draft and choice.
  function lens(s, id) {
    const me = player(s, id);
    if (!me) return null;
    return {
      id, round: s.round, phase: s.phase, length: s.length,
      me: {res: me.res, rep: me.rep},
      players: s.players.map(p => ({id: p.id, name: p.name, color: p.color, res: p.res, rep: p.rep, locked: !!s.locked[p.id]})),
      board: Object.fromEntries(DISTRICTS.map(d => [d.id, {owners: s.board[d.id], spaces: spaces(s, d.id), bonus: bonusOf(s, d.id)}])),
      bid: s.bids[id] ?? {}, locked: !!s.locked[id],
      choice: s.pending?.id === id ? {type: s.pending.type} : null,
    };
  }

  // ---------- bots ----------
  // Best Cat Burglar or Getaway Driver option for a player right now: {index, gain}.
  function bestChoice(s, id, type) {
    const value = () => standings(s).reduce((t, d) => {
      const mine = d.count[id] ?? 0;
      const rival = Math.max(0, ...Object.entries(d.count).filter(([k]) => k !== id).map(([, n]) => n));
      return t + d.bonus * (mine > rival ? 1 : mine === rival && mine ? .35 : 0) + d.bonus * mine * .08;
    }, 0);
    const start = value();
    let index = -1, gain = 0;
    choices(s, id, type).forEach((choice, i) => {
      const saved = Object.fromEntries(Object.entries(s.board).map(([k, v]) => [k, v.slice()]));
      applyChoice(s, id, type, choice);
      const v = value() - start + s.random() * .01;
      s.board = saved;
      if (v > gain) { index = i; gain = v; }
    });
    return {index, gain};
  }

  // What a fixer is worth to a bot. style.map favours districts, style.rep favours points.
  function worth(s, id, f, style) {
    let value = (f.rep + f.gain[0] * 5 + f.gain[1] * 2.5 + f.gain[2] * 1) * style.rep;
    if (f.district && !full(s, f.district)) {
      const owners = s.board[f.district], mine = owners.filter(o => o === id).length;
      const rival = Math.max(0, ...s.players.filter(p => p.id !== id).map(p => owners.filter(o => o === p.id).length));
      const open = spaces(s, f.district) - owners.length;
      // A marker matters most when the district is still winnable and close.
      const swing = mine + open > rival ? (Math.abs(rival - mine) <= 1 ? 2 : 1) : .3;
      value += (bonusOf(s, f.district) / spaces(s, f.district) * swing + 2) * style.map;
    }
    if (f.special) value += bestChoice(s, id, f.special).gain * .6 * style.map;
    return value;
  }

  function botBid(s, id, style = {map: 1, rep: 1}) {
    const me = player(s, id), r = s.random;
    const ranked = FIXERS.map(f => ({f, w: worth(s, id, f, style) * (.25 + r() * 1.5)})).filter(x => x.w > 0).sort((a, b) => b.w - a.w);
    const picks = ranked.slice(0, 2 + Math.floor(r() * 4));
    const bid = {};
    for (let i = 0; i < 3; i++) {
      const takers = picks.filter(x => !x.f.ban[i]);
      const total = takers.reduce((t, x) => t + x.w, 0);
      for (let n = 0; n < me.res[i] && total; n++) {
        let at = r() * total;
        const x = takers.find(t => (at -= t.w) <= 0) ?? takers[0];
        (bid[x.f.id] ??= [0, 0, 0])[i]++;
      }
    }
    s.bids[id] = checkBid(s, id, bid, false) ?? {};
    fill(s, id);
    return s.bids[id];
  }

  const botChoice = s => s.pending ? bestChoice(s, s.pending.id, s.pending.type).index : -1;

  const api = {RES, FIXERS, DISTRICTS, FIXER, DISTRICT, MAX_FIXERS, TOP_UP, LEFTOVER, create, player, spaces, full, allFull,
    bonusOf, checkBid, setBid, fill, ready, reveal, next, choose, choices, optionIndex, drama, leaders, snapshot, swing, awards, standings, score, lens, botBid, botChoice};
  if (typeof module !== 'undefined') module.exports = api; else window.insideJob = api;
})();

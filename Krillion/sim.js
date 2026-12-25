'use strict';

// Krillion rules, pure and deterministic: no DOM, no clock. The TV calls step(state, dt) and command(state, cmd).
// Answers are matched by normalize/same (typos, plurals, aliases), grouped into clusters, and scored by rarity.
(() => {
  const cards = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./cards.js') : window.krillionCards;

  // ---------- tuning ----------
  const T = {intro: 3, answer: 25, speed: 10, grace: 1.4, lock: 1.6, stack: 1.5, perChip: .75, hold: 2.6, vote: 8, voteGrace: .6, verdict: 2.5, scores: 7, empty: 3.4, over: 0};
  const SHARE = [0, 100, 60, 35, 15, 5, 0, 0, 0];   // points by how many players gave the answer (alone, 2, 3, ...)
  const KRILLION = 100;
  // A match with the common list is capped by how deep in the list it sits: the head is worth almost nothing, the long tail is nearly a krillion.
  // rank 1-5: 5 | 6-20: 10 to 20 | 21-60: 20 to 40 | 61-100: 40 to 60 | 101+: 60
  const basicCap = rank => rank <= 5 ? 5 : rank <= 20 ? Math.round(10 + (rank - 6) * 10 / 14) : rank <= 60 ? Math.round(20 + (rank - 21) * 20 / 39) : rank <= 100 ? Math.round(40 + (rank - 61) * 20 / 39) : 60;
  const KINDS = {
    normal: {name: 'Rarest answer wins', mult: 1},
    double: {name: 'Double Weird', mult: 2},
    crowd: {name: 'Crowd Pleaser', mult: 1},
    speed: {name: 'Speed Round', mult: 1},
  };
  const TIERS = ['common', 'rare', 'unique', 'krillion'];
  // Phone banner for the special rounds (ANSWER-PROTOCOL `badge`): a coloured strip with an icon, a title and a one-line rule. Normal rounds have none.
  const BADGES = {
    crowd: {icon: '👯', text: 'CROWD PLEASER', sub: 'Match the crowd! Most popular answer wins', color: '#ff7ac8'},
    speed: {icon: '⚡', text: 'SPEED ROUND', sub: 'Fast! Only 10 seconds', color: '#ffd23f'},
    double: {icon: '✌️', text: 'DOUBLE WEIRD', sub: 'Weird answers score 2×', color: '#42d9ff'},
  };
  const NOBODY = ['Crickets. Beautiful, loud crickets.', 'The prompt is feeling shy now.', 'Everyone blinked at the same time.', 'Bold strategy: nobody wins this one.', 'Not one answer. We will allow it.', 'A moment of silence for the empty cards.'];

  // ---------- text matching (see match.js) ----------
  const M = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./match.js') : window.krillionMatch;
  const {form, same, distance, normalize, matchCommon, compare} = M;
  // words that count as "real" for the typo guard (lemon and melon are both real, so never typo-merged): every word in every answer list, built once on first need
  M.onVocab(() => {
    const words = new Set();
    for (const p of cards.PROMPTS) {
      const raw = (p.list ?? p.common.map(c => [c.a, ...c.aliases].join('=')).join(',')).toLowerCase().replace(/[^a-z0-9 ,=]+/g, '');
      for (const name of raw.split(/[,=]/)) { words.add(name); for (const w of name.split(' ')) if (w) words.add(w); }
    }
    return words;
  });

  // Too short, mashed keys or no vowels: bounce it back so the player can try again before the timer ends.
  const MASH = ['qwert', 'werty', 'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl', 'zxcv', 'xcvb', 'cvbn', 'vbnm', 'uiop', 'qazwsx'];
  const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
  function validate(text, prompt) {
    if (typeof text !== 'string') return {ok: false, hint: 'Type a real answer'};
    if (text.length > 400) return {ok: false, hint: 'Shorter, please'};
    // invisible and direction-forcing characters (zero-width, RTL override) never reach the TV; tabs and newlines become spaces
    const t = text.replace(/\p{Cf}/gu, '').replace(/[\p{Cc}\s]+/gu, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim();   // and stacked combining marks (zalgo) are cut to two
    const letters = t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (!letters) return {ok: false, hint: t ? 'Add a word, emoji alone cannot match' : 'Type a real answer'};
    if ([...t].length < 2 && !/\d/.test(t) && !CJK.test(t)) return {ok: false, hint: 'A little longer?'};
    const max = prompt?.max ?? 32;
    if ([...t].length > max + 8) return {ok: false, hint: 'Shorter, please'};
    if (prompt && form(t).flat && form(t).flat === form(prompt.text).flat) return {ok: false, hint: 'That is the question! Answer it'};
    // only obvious junk bounces: a character five or more times in a row, a letter-soup with almost no variety, keyboard mashing, a run of 6+ consonants. "zzzz", "brrr", "shh", acronyms and foreign words pass.
    if (/(.)\1{4,}/i.test(letters) || (letters.length >= 5 && new Set(letters).size <= 1)) return {ok: false, hint: 'Hmm, try a real word'};
    if (letters.length >= 6 && !/\s/.test(t) && new Set(letters).size / letters.length < .3) return {ok: false, hint: 'Hmm, try a real word'};   // "pizza pizza pizza" is fine, "hahahaha" is not
    if (t.toLowerCase().split(/\s+/).some(w => /[bcdfghjklmnpqrstvwxz]{6,}/.test(w))) return {ok: false, hint: 'Add a few vowels'};   // "html", "lgbtq" and "strengths" (5) pass
    if (MASH.some(k => letters.includes(k)) && !/\s/.test(t)) return {ok: false, hint: 'Keyboard smash! Try again'};
    return {ok: true, text: [...t].slice(0, max).join('').trim()};
  }

  // ---------- scoring ----------
  const shareScore = n => SHARE[Math.min(n, SHARE.length - 1)];
  function tierOf(base, basic) { return basic ? 'common' : base >= KRILLION ? 'krillion' : base >= 55 ? 'unique' : base >= 25 ? 'rare' : 'common'; }
  // Crowd Pleaser: the biggest crowd wins. Common-list rank helps when nobody else matched (2-player games).
  function crowdScore(n, players, rank) {
    const share = n >= 2 && players > 1 ? Math.round(KRILLION * (n - 1) / (players - 1)) : 0;
    const known = rank ? Math.round(Math.max(20, KRILLION - 6 * (rank - 1)) * .4) : 0;   // rank 1 gives 40, rank 14 and deeper give 8
    return Math.min(KRILLION, share + known);
  }

  // ---------- random ----------
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const shuffle = (list, random) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // A shuffled pick that avoids repeating a category inside one match (letters, brands, ...) while categories last.
  function pickPrompts(pool, n, random) {
    const mixed = shuffle(pool, random), out = [], cats = new Set();
    for (const p of mixed) if (out.length < n && !cats.has(p.category)) { out.push(p); cats.add(p.category); }
    for (const p of mixed) if (out.length < n && !out.includes(p)) out.push(p);
    return out;
  }

  // ---------- game ----------
  const plan = rounds => rounds <= 5 ? ['normal', 'speed', 'crowd', 'normal', 'double'] : ['normal', 'normal', 'speed', 'normal', 'crowd', 'normal', 'double', 'double'].slice(0, rounds);

  function create(list, opts = {}) {
    const random = opts.random || rng(opts.seed ?? 1);
    const rounds = opts.rounds ?? 8;
    const pool = (opts.prompts || cards.PROMPTS).filter(p => !(opts.exclude || []).includes(p.id));
    const prompts = pickPrompts(pool.length >= rounds ? pool : cards.PROMPTS, rounds, random);
    const players = list.map((p, i) => ({
      id: p.id, name: p.name, color: p.color, cpu: Boolean(p.cpu), order: i, away: false, score: 0, rank: 1, prevRank: 1, gain: 0, missed: 0,
      stats: {krillions: 0, basics: 0, banned: 0, snoozed: 0, shared: 0}, best: null, log: [], voteMiss: 0,
    }));
    const s = {
      random, players, kinds: opts.kinds || plan(rounds), prompts, total: rounds, roundNo: 0, round: null, phase: 'intro', sub: '', t: 0, clock: 0, left: 0, timerTotal: 0,
      answers: {}, queue: [], maybes: [], cur: -1, votes: {}, voteLeft: 0, allAt: null, snoozed: [], over: false, awards: null, champions: [], seq: 0, nonce: 0,
    };
    startRound(s, []);
    return s;
  }

  function startRound(s, ev) {
    const kind = s.kinds[s.roundNo], prompt = s.prompts[s.roundNo];
    s.round = {n: s.roundNo + 1, kind, prompt, mult: KINDS[kind].mult, timer: kind === 'speed' ? T.speed : T.answer};
    // everything per-round goes back to blank here (votes, voters, vote timers, hints, a pending skip) so nothing from the last verdict leaks into the next intro
    s.answers = {}; s.queue = []; s.maybes = []; s.cur = -1; s.votes = {}; s.eligible = []; s.voteLeft = 0; s.allVoted = undefined; s.allAt = null; s.snoozed = []; s.hints = {}; s.hintTexts = {}; s.skip = false; s.pending = null;
    M.warm(prompt);   // the matcher's one-time setup happens here, behind the intro, not during the first reveal
    s.phase = 'intro'; s.sub = ''; s.t = 0; s.left = s.timerTotal = s.round.timer;
    for (const p of s.players) p.gain = 0;
    ev.push({t: 'round', n: s.round.n, kind});
  }
  const go = (s, phase, ev, sub = '') => { s.phase = phase; s.sub = sub; s.t = 0; s.nonce++; ev.push({t: 'phase', phase, sub}); };
  const active = s => s.players.filter(p => !p.away);
  const answerOf = (s, id) => s.answers[id];

  function command(s, cmd) {
    if (!cmd || typeof cmd !== 'object') return {ok: false};
    const p = s.players.find(x => x.id === cmd.id);
    switch (cmd.type) {
      case 'submit': {
        if (!p || s.phase !== 'answer') return {ok: false, hint: 'Too late'};
        const v = validate(cmd.text, s.round.prompt);
        if (!v.ok) return v;
        s.answers[p.id] = {id: p.id, text: v.text, at: s.t, pts: 0, verdict: null};
        return {ok: true, text: v.text};
      }
      case 'vote': {
        if (!p || s.phase !== 'vote') return {ok: false};
        const c = s.queue[s.cur];
        if (!c || c.ids.includes(p.id) || p.away || !s.eligible.includes(p.id) || p.id in s.votes) return {ok: false};
        s.votes[p.id] = Boolean(cmd.ok);
        return {ok: true};
      }
      case 'away': if (p) p.away = Boolean(cmd.away); return {ok: Boolean(p)};
      case 'skip': s.skip = true; return {ok: true};
      case 'host': return hostEdit(s, cmd.op);
    }
    return {ok: false};
  }

  // ---------- clustering ----------
  function buildClusters(s) {
    const {prompt, kind} = s.round;
    const list = Object.values(s.answers);
    for (const a of list) { a.form = form(a.text); a.common = matchCommon(prompt, a.form); }
    const cands = M.candidates(prompt, list.map(a => a.form));
    const parent = list.map((_, i) => i);
    const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
    const maybes = [];   // pairs the matcher is unsure about: scored as different, offered to the host
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      if (list[i].common && list[i].common === list[j].common) { parent[find(i)] = find(j); continue; }
      if (list[i].common && list[j].common) continue;   // two different list entries are two answers, however alike they look
      const r = compare(list[i].form, list[j].form, cands);
      if (r.level === 'same') parent[find(i)] = find(j);
      else if (r.level === 'maybe') maybes.push({a: list[i].id, b: list[j].id, score: r.score, why: r.why});
    }
    const groups = new Map();
    list.forEach((a, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(a); });
    const clusters = [...groups.values()].map((members, id) => makeCluster(s, members, id));
    sortQueue(clusters, kind === 'crowd');
    s.queue = clusters; s.cur = -1;
    s.maybes = maybes.filter(m => clusters.find(c => c.ids.includes(m.a)) !== clusters.find(c => c.ids.includes(m.b)));
    s.snoozed = s.players.filter(p => !s.answers[p.id]).map(p => p.id);
    for (const p of s.players) if (s.answers[p.id]) p.missed = 0; else { p.missed++; p.stats.snoozed++; }
  }
  // The earlier, already revealed cluster the matcher is unsure about for cluster c (best score), or null. Used for the host's one-key "merge?" hint.
  function maybeFor(s, c) {
    if (!c || c.host || !s.maybes?.length) return null;
    let best = null;
    for (const m of s.maybes) {
      const other = c.ids.includes(m.a) ? m.b : c.ids.includes(m.b) ? m.a : null;
      const at = other ? s.queue.findIndex(x => x.ids.includes(other)) : -1;
      if (at >= 0 && at < s.cur && !s.queue[at].host && (!best || m.score > best.score)) best = {at, id: s.queue[at].id, text: s.queue[at].text, score: m.score, why: m.why};
    }
    return best;
  }
  function makeCluster(s, members, id) {
    const commons = members.map(a => a.common).filter(Boolean).sort((a, b) => a.rank - b.rank);
    const common = commons[0] || null;
    const first = members.slice().sort((a, b) => a.at - b.at)[0];
    return {
      id: s.nonce * 100 + id, ids: members.map(a => a.id), texts: members.map(a => a.text), text: first.text,   // as typed (trimmed): "tv" stays "tv", "NASA" stays "NASA"
     
      common: common ? {rank: common.rank, a: common.a} : null, status: 'queued', verdict: null, pts: 0, base: 0, tier: 'common', yes: 0, no: 0, host: false,
    };
  }
  const tidy = t => { const x = t === t.toUpperCase() && t.length > 3 ? t.toLowerCase() : t; return x.charAt(0).toUpperCase() + x.slice(1); };
  function sortQueue(clusters, ascending) {
    // fewest answers last (most last for Crowd Pleaser); basic answers come before lone unique ones
    clusters.sort((a, b) => (ascending ? a.ids.length - b.ids.length : b.ids.length - a.ids.length) || (a.common ? 0 : 1) - (b.common ? 0 : 1) || a.id - b.id);
  }
  // Many groups make a long reveal: past four groups every beat gets shorter (down to 60%), so 8 players x 8 rounds stays near ten minutes.
  const pace = s => s.queue.length <= 4 ? 1 : Math.max(.6, 4 / s.queue.length + .15);
  const needsVote = (s, c) => s.round.kind !== 'crowd' && !c.common && c.ids.length === 1;

  // Score a cluster that needs no vote (or whose vote passed).
  function finalize(s, c, passed = true) {
    const n = c.ids.length, {kind, mult} = s.round, count = active(s).length || s.players.length;
    let base;
    if (kind === 'crowd') base = crowdScore(n, Math.max(count, s.players.length), c.common?.rank);
    else if (c.common) base = Math.min(shareScore(n), basicCap(c.common.rank));
    else if (n === 1) base = passed ? KRILLION : 0;
    else base = shareScore(n);
    c.base = base;
    c.pts = Math.round(base * (kind === 'crowd' ? 1 : mult));
    const krill = kind !== 'crowd' && !c.common && n === 1 && passed;
    c.verdict = kind === 'crowd' ? (n >= 2 ? 'crowd' : c.common ? 'basic' : 'solo')
      : c.common ? 'basic' : n === 1 ? (passed ? 'krillion' : 'banned') : 'shared';
    c.tier = kind === 'crowd' ? TIERS[c.pts >= 90 ? 3 : c.pts >= 55 ? 2 : c.pts >= 25 ? 1 : 0] : tierOf(base, Boolean(c.common) || c.verdict === 'banned');
    if (c.verdict === 'banned') c.tier = 'banned';
    c.status = 'done';
    for (const id of c.ids) { const a = s.answers[id]; a.pts = c.pts; a.verdict = c.verdict; a.cluster = c.id; }
    return krill;
  }
  const roundPts = (s, id) => s.answers[id]?.pts ?? 0;

  function showCluster(s, ev) {
    const c = s.queue[s.cur];
    c.status = 'shown';
    s.sub = 'stack'; s.t = 0; s.nonce++;
    ev.push({t: 'reveal', cluster: c.id, n: c.ids.length, common: Boolean(c.common), vote: needsVote(s, c), index: s.cur});
  }
  function nextCluster(s, ev) {
    s.cur++;
    if (s.cur >= s.queue.length) return endRound(s, ev);
    s.phase = 'reveal';
    showCluster(s, ev);
  }
  function resolveVote(s, ev) {
    const c = s.queue[s.cur];
    c.yes = Object.values(s.votes).filter(Boolean).length;
    c.no = Object.values(s.votes).filter(v => !v).length;
    for (const id of s.eligible) { const p = s.players.find(x => x.id === id); if (p) p.voteMiss = id in s.votes ? 0 : p.away ? p.voteMiss : p.voteMiss + 1; }   // two missed votes in a row: stop waiting for them
    const passed = c.no <= c.yes;   // a tie passes
    finalize(s, c, passed);
    s.phase = 'reveal'; s.sub = 'hold'; s.t = 0; s.nonce++;
    ev.push({t: 'verdict', cluster: c.id, verdict: c.verdict, pts: c.pts, yes: c.yes, no: c.no});
  }
  function endRound(s, ev) {
    for (const p of s.players) {
      const a = s.answers[p.id], gain = roundPts(s, p.id);
      p.gain = gain; p.prevRank = p.rank; p.score += gain;
      if (a) {
        const c = s.queue.find(x => x.ids.includes(p.id));
        p.log.push({round: s.round.n, text: a.text, pts: a.pts, verdict: a.verdict, yes: c?.yes ?? 0});
        if (a.verdict === 'krillion') p.stats.krillions++;
        else if (a.verdict === 'basic') p.stats.basics++;
        else if (a.verdict === 'banned') p.stats.banned++;
        else p.stats.shared++;
        const better = !p.best || a.pts > p.best.pts || (a.pts === p.best.pts && a.verdict === 'krillion' && p.best.verdict !== 'krillion');
        if (better && a.verdict !== 'banned') p.best = {text: a.text, pts: a.pts, verdict: a.verdict, round: s.round.n, prompt: s.round.prompt.text};
      }
    }
    rank(s);
    go(s, 'scores', ev);
    ev.push({t: 'scores', round: s.round.n});
  }
  // Pure layout of a ranked list: every row gets its own slot (pos) even when scores tie; tied rows share a rank and are ordered by seat.
  function layout(rows, scoreOf = r => r.score) {
    const sorted = rows.slice().sort((a, b) => scoreOf(b) - scoreOf(a) || a.order - b.order), out = [];
    sorted.forEach((row, i) => {
      const tiedPrev = i > 0 && scoreOf(row) === scoreOf(sorted[i - 1]);
      out.push({row, pos: i, rank: tiedPrev ? out[i - 1].rank : i + 1, tied: false});
    });
    for (const x of out) x.tied = out.filter(y => y.rank === x.rank).length > 1;
    return out;
  }
  const rankLabel = (rank, tied) => (tied ? 'T-' : '') + rank;
  function rank(s) { for (const x of layout(s.players)) x.row.rank = x.rank; }

  // The host can merge the last-revealed cluster into its neighbour, or split it into single answers.
  function hostEdit(s, op) {
    const c = s.queue[s.cur];
    if (s.phase !== 'reveal' || s.sub !== 'hold' || !c) return {ok: false};
    const ev = s.pending || (s.pending = []);
    if (op === 'split') {
      if (c.ids.length < 2) return {ok: false};
      const singles = c.ids.map((id, i) => makeCluster(s, [s.answers[id]], s.nonce * 100 + 50 + i));
      for (const id of c.ids) Object.assign(s.answers[id], {pts: 0, verdict: null});
      for (const x of singles) x.host = true;
      s.queue.splice(s.cur, 1, ...singles);
      s.cur--; s.sub = 'next'; s.t = 0;   // 'next': advance on the following step; no more host edits meanwhile
      ev.push({t: 'split', cluster: c.id});
      return {ok: true};
    }
    if (op === 'merge') {
      // the matcher's "maybe" partner if there is one, else the previous group (or the next one when this is the first)
      const hint = maybeFor(s, c), pi = hint ? hint.at : s.cur > 0 ? s.cur - 1 : s.cur + 1, other = s.queue[pi];
      if (!other) return {ok: false};
      const members = [...c.ids, ...other.ids].map(id => s.answers[id]);
      for (const a of members) Object.assign(a, {pts: 0, verdict: null});
      const m = makeCluster(s, members, s.nonce * 100 + 90);
      m.host = true; m.status = 'shown';
      s.queue.splice(pi, 1);
      if (pi < s.cur) s.cur--;
      s.queue[s.cur] = m;
      finalize(s, m, true);
      s.t = 0; s.nonce++;
      ev.push({t: 'merge', cluster: m.id, pts: m.pts});
      return {ok: true};
    }
    return {ok: false};
  }

  // ---------- the clock ----------
  function step(s, dt) {
    const ev = s.pending || [];
    s.pending = null;
    if (s.over) return ev;
    dt = Number.isFinite(dt) && dt > 0 ? dt : 0;   // NaN, negative or infinite time must never freeze a timer
    s.clock += dt; s.t += dt;
    const skip = s.skip; s.skip = false;
    switch (s.phase) {
      case 'intro': if (s.t >= T.intro || skip) go(s, 'answer', ev); break;
      case 'answer': {
        s.left = Math.max(0, s.left - dt);
        const who = active(s), done = who.every(p => s.answers[p.id]);   // nobody connected counts as done: no point waiting out the clock
        if (done && s.allAt === null) s.allAt = s.t;
        if (!done) s.allAt = null;
        if (s.left <= 0 || (s.allAt !== null && s.t - s.allAt >= T.grace) || skip && done) { s.left = 0; go(s, 'lock', ev); }
        break;
      }
      case 'lock':
        if (s.t >= T.lock || skip) {
          buildClusters(s);
          if (!s.queue.length) { s.phase = 'reveal'; s.sub = 'empty'; s.t = 0; s.nonce++; s.emptyLine = NOBODY[(s.round.n + s.seq++) % NOBODY.length]; ev.push({t: 'empty'}); } else nextCluster(s, ev);
        }
        break;
      case 'reveal': {
        if (s.sub === 'empty') { if (s.t >= T.empty || skip) endRound(s, ev); break; }
        const c = s.queue[s.cur], f = pace(s);
        if (!c) { nextCluster(s, ev); break; }
        if (s.sub === 'stack' && (s.t >= (T.stack + T.perChip * c.ids.length) * f || skip)) {
          if (needsVote(s, c)) {
            s.eligible = s.players.filter(p => !p.away && !c.ids.includes(p.id)).map(p => p.id);
            s.votes = {}; s.voteLeft = T.vote;
            go(s, 'vote', ev);
            ev.push({t: 'vote', cluster: c.id, voters: s.eligible.length});
          } else {
            finalize(s, c);
            s.sub = 'hold'; s.t = 0; s.nonce++;
            ev.push({t: 'verdict', cluster: c.id, verdict: c.verdict, pts: c.pts});
          }
        } else if (s.sub === 'next') nextCluster(s, ev);
        else if (s.sub === 'hold' && (s.t >= (c.verdict === 'krillion' || c.verdict === 'banned' ? T.verdict : T.hold) * f + (maybeFor(s, c) ? 1.6 : 0) || skip)) nextCluster(s, ev);
        break;
      }
      case 'vote': {
        s.voteLeft = Math.max(0, s.voteLeft - dt);
        // judges who dropped out mid-vote, or who let the last two votes time out (AFK), are not waited for (they abstain); nobody left to ask means the answer passes
        const live = s.eligible.filter(id => id in s.votes || (p => p && !p.away && p.voteMiss < 2)(s.players.find(p => p.id === id))), all = live.every(id => id in s.votes);
        if (!live.length || s.voteLeft <= 0 || (all && s.t >= T.voteGrace && (s.allVoted ??= s.t) !== undefined && s.t - s.allVoted >= T.voteGrace) || skip) { s.allVoted = undefined; resolveVote(s, ev); }
        break;
      }
      case 'scores':
        if (s.t >= T.scores || skip) {
          s.roundNo++;
          if (s.roundNo >= s.total) finish(s, ev); else startRound(s, ev);
        }
        break;
    }
    return ev;
  }

  function finish(s, ev) {
    s.over = true; s.phase = 'over'; s.t = 0;
    const top = Math.max(...s.players.map(p => p.score));
    s.champions = s.players.filter(p => p.score === top).map(p => p.id);
    const most = (key, title, icon, min = 1) => {
      const best = Math.max(...s.players.map(p => p.stats[key]));
      if (best < min) return null;
      const winners = s.players.filter(p => p.stats[key] === best);
      return {key, title, icon, ids: winners.map(p => p.id), value: best};
    };
    let pick = null;
    for (const p of s.players) for (const l of p.log) if (l.verdict === 'krillion' && l.yes > 0 && (!pick || l.yes > pick.yes)) pick = {id: p.id, text: l.text, yes: l.yes, round: l.round};
    s.awards = [most('krillions', 'Most Krillions', '✨'), most('basics', 'Most Basic', '🥔'), most('banned', 'Most Banned', '🚫'),
      pick && {key: 'judge', title: "Judge's Pick", icon: '⚖️', ids: [pick.id], value: pick.yes, text: pick.text}].filter(Boolean);
    ev.push({t: 'over'});
  }

  // ---------- what the screens read ----------
  function standings(s) {
    const before = new Map(layout(s.players, p => p.score - p.gain).map(x => [x.row.id, x]));
    return layout(s.players).map(({row: p, pos, rank, tied}) => {
      const prev = before.get(p.id);
      return {id: p.id, name: p.name, color: p.color, score: p.score, rank, tied, label: rankLabel(rank, tied), pos, prevRank: prev.rank, prevPos: prev.pos, prevLabel: rankLabel(prev.rank, prev.tied), gain: p.gain, away: p.away};
    });
  }
  const submitted = s => Object.keys(s.answers).length;
  function view(s) {
    return {phase: s.phase, sub: s.sub, round: s.round, roundNo: s.roundNo + 1, total: s.total, left: s.left, timerTotal: s.timerTotal, submitted: submitted(s),
      standings: standings(s), cluster: s.queue[s.cur] || null, clusters: s.queue.slice(0, Math.max(0, s.cur + 1)), voteLeft: s.voteLeft, votes: Object.keys(s.votes).length,
      over: s.over, champions: s.champions, awards: s.awards, snoozed: s.snoozed, mergeHint: s.phase === 'reveal' && s.sub === 'hold' ? maybeFor(s, s.queue[s.cur]) : null, empty: s.phase === 'reveal' && s.sub === 'empty' ? s.emptyLine : null};
  }
  const emoji = {intro: '🎲', lock: '⏱', scores: '📊'};
  // The phone screen for one player (the shared answer-controller protocol).
  function lens(s, id) {
    const p = s.players.find(x => x.id === id);
    if (!p) return {answer: {mode: 'wait', emoji: '📺', text: 'Watch the TV'}};
    const team = {name: p.name, color: p.color};
    const badge = BADGES[s.round.kind];
    const base = {team, id: 'r' + s.round.n + s.phase + (s.phase === 'vote' ? s.cur : ''), ...(badge && s.phase !== 'scores' && !s.over ? {badge} : {})};
    const a = s.answers[id], prompt = s.round.prompt.text;
    switch (s.phase) {
      case 'intro': return {answer: {...base, mode: 'wait', emoji: s.round.kind === 'crowd' ? '👯' : s.round.kind === 'speed' ? '⚡' : s.round.kind === 'double' ? '✌️' : '🎲', text: 'Round ' + s.round.n, sub: KINDS[s.round.kind].name}};
      case 'answer': {
        const out = {...base, mode: 'type', prompt, maxLen: s.round.prompt.max, canEdit: true, persist: true, timer: Math.ceil(s.left), timerTotal: s.timerTotal};
        if (a) out.answered = a.text;
        if (s.hints?.[id]) { out.hint = s.hints[id]; out.bounce = s.bounces?.[id]; if (s.hintTexts?.[id] !== undefined) out.hintFor = s.hintTexts[id]; }   // the hint belongs to the rejected text; the phone hides it once the box changes
        else if (!a) out.hint = s.round.kind === 'crowd' ? 'Match the crowd!' : 'Be one in a krillion';
        return {answer: out};
      }
      case 'lock': return {answer: {...base, mode: 'wait', emoji: '⏱', text: a ? 'Locked in' : 'Time is up', sub: a ? a.text : 'Snoozed this round'}};
      case 'vote': {
        const c = s.queue[s.cur];
        if (!c || c.ids.includes(id) || !s.eligible?.includes(id)) return {answer: {...base, mode: 'wait', emoji: '⚖️', text: c?.ids.includes(id) ? 'Judges are voting on yours' : 'Hang tight', sub: c?.text}};
        const voted = id in s.votes;
        return {answer: {...base, mode: 'vote', id: 'v' + c.id, prompt: 'Does it count?', answer: c.text, hint: prompt, ...(voted ? {voted: s.votes[id] ? 'ok' : 'no'} : {})}};
      }
      case 'reveal': {
        if (s.sub === 'empty') return {answer: {...base, id: 'r' + s.round.n + 'empty', mode: 'wait', emoji: '🦗', text: 'Nobody answered!', sub: s.emptyLine}};
        const mine = a && s.queue.find(c => c.ids.includes(id));
        const done = mine && mine.status === 'done';
        return {answer: {...base, id: 'r' + s.round.n + 'rev', mode: 'wait', emoji: done ? ({krillion: '✨', banned: '🚫', basic: '🥔'}[mine.verdict] || '🎯') : '👀',
          text: done ? (mine.verdict === 'krillion' ? 'KRILLION! +' + mine.pts : mine.verdict === 'banned' ? 'BANNED' : '+' + mine.pts) : 'Watch the TV', sub: done ? mine.text : ''}};
      }
      case 'scores': return {answer: {...base, mode: 'wait', emoji: '📊', text: '+' + p.gain + ' points', sub: 'Rank ' + standings(s).find(x => x.id === id).label + ' · ' + p.score}};
      default: return {answer: {...base, mode: 'wait', emoji: s.champions.includes(id) ? '🏆' : '🎉', text: s.champions.includes(id) ? 'You won!' : 'Thanks for playing', sub: p.score + ' points'}};
    }
  }
  // bounce counts rejections: it makes the phone's description change even when the same hint repeats, so the phone never claims a rejected answer was locked in
  const setHint = (s, id, hint, text) => { (s.hints ||= {})[id] = hint; (s.hintTexts ||= {})[id] = typeof text === 'string' ? text.trim() : undefined; (s.bounces ||= {})[id] = (s.bounces[id] || 0) + 1; };

  // ---------- bots (used by the ?demo mode and the tests) ----------
  const ODD = ['glitter', 'a sentient toaster', 'grandmas sock', 'nebula soup', 'tuesday', 'my left elbow', 'space cheese', 'a pirate', 'moonbeam', 'wizard hat', 'confetti', 'banana phone', 'dragon', 'mystery', 'unicorn', 'sock puppet', 'jellyfish', 'a loud pigeon', 'rubber duck', 'velociraptor'];
  const MESS = ['asdfgh', 'xxxx', 'k', 'qwerty', 'zzzzz', '???', 'lol'];
  function botAnswer(prompt, random, quirk = {}) {
    const r = random();
    if (r < (quirk.mess ?? .05)) return MESS[Math.floor(random() * MESS.length)];
    if (r < (quirk.mess ?? .05) + (quirk.odd ?? .25)) {
      const other = cards.PROMPTS[Math.floor(random() * cards.PROMPTS.length)];
      return random() < .5 ? ODD[Math.floor(random() * ODD.length)] : other.common[Math.floor(random() * other.common.length)].a;
    }
    // common answers: a long tail like people give (rank k is picked about 1/k as often as rank 1), sometimes typed sloppily
    const list = prompt.common, i = Math.min(list.length - 1, Math.floor(Math.pow(list.length, random())) - 1);
    return mangle(list[i].a, random, quirk.sloppy ?? .12);
  }
  // typos and habits people really have: a missing, doubled or swapped letter, a neighbouring key, an article, a hedge, shouting, a plural
  function mangle(text, random, chance) {
    if (random() >= chance) return text;
    const pick = Math.floor(random() * 8), k = 1 + Math.floor(random() * Math.max(1, text.length - 2));
    switch (pick) {
      case 0: return text.length > 5 ? text.slice(0, k) + text.slice(k + 1) : text;
      case 1: return text.length > 4 ? text.slice(0, k) + text[k] + text.slice(k) : text;
      case 2: return text.length > 4 ? text.slice(0, k) + text[k + 1] + text[k] + text.slice(k + 2) : text;
      case 3: return ['a ', 'the ', 'my ', 'some '][Math.floor(random() * 4)] + text;
      case 4: return ['i think ', "i'd say ", 'maybe ', 'probably '][Math.floor(random() * 4)] + text;
      case 5: return text.toUpperCase() + (random() < .5 ? '!!' : '');
      case 6: return /s$/.test(text) ? text : text + 's';
      default: return text.length > 5 ? text.slice(0, k) + 'e' + text.slice(k + 1) : text;
    }
  }
  const botDelay = (random, left) => Math.min(left - .4, 5 + random() * 16);

  const api = {layout, rankLabel, T, KINDS, SHARE, KRILLION, TIERS, create, step, command, view, lens, setHint, standings, normalize, form, same, distance, matchCommon, compare, candidates: M.candidates, lookup: M.lookup, validate, shareScore, basicCap, crowdScore, tierOf, botAnswer, mangle, botDelay, rng, shuffle, tidy, buildClusters, mergeHint: (s) => s.phase === 'reveal' && s.sub === 'hold' ? maybeFor(s, s.queue[s.cur]) : null, prep: M.prep, pickPrompts, cards};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.krillion = api;
})();

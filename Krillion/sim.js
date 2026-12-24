'use strict';

// Krillion rules, pure and deterministic: no DOM, no clock. The TV calls step(state, dt) and command(state, cmd).
// Answers are matched by normalize/same (typos, plurals, aliases), grouped into clusters, and scored by rarity.
(() => {
  const cards = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('./cards.js') : window.krillionCards;

  // ---------- tuning ----------
  const T = {intro: 3, answer: 25, speed: 10, grace: 1.4, lock: 1.6, stack: 1.5, perChip: .75, hold: 2.6, vote: 8, voteGrace: .6, verdict: 3.4, scores: 8, over: 0};
  const SHARE = [0, 100, 60, 35, 15, 5, 0, 0, 0];   // points by how many players gave the answer (alone, 2, 3, ...)
  const KRILLION = 100;
  const basicCap = rank => rank <= 3 ? 5 : rank <= 8 ? 10 : 20;
  const KINDS = {
    normal: {name: 'Rarest answer wins', mult: 1},
    double: {name: 'Double Weird', mult: 2},
    crowd: {name: 'Crowd Pleaser', mult: 1},
    speed: {name: 'Speed Round', mult: 1},
  };
  const TIERS = ['common', 'rare', 'unique', 'krillion'];

  // ---------- text matching ----------
  const MOD = new Set('big little small tiny huge giant red green blue yellow black white pink orange purple brown fresh hot cold sweet plain regular real good best favorite favourite old new extra super very really just some my your a an the'.split(' '));
  const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/\+/g, ' plus ').replace(/#/g, ' sharp ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  function stem(word) {
    let w = word;
    if (w.length <= 3) return w;
    if (/ies$/.test(w) && w.length > 4) w = w.slice(0, -3) + 'y';
    else if (/(ss|us|is)$/.test(w)) { /* glass, bus, this */ }
    else if (/(ch|sh|x|z|ss)es$/.test(w)) w = w.slice(0, -2);
    else if (/s$/.test(w)) w = w.slice(0, -1);
    if (w.length > 5 && /ing$/.test(w) && /[aeiouy]/.test(w.slice(0, -3))) {
      w = w.slice(0, -3);
      if (/([^aeiou])\1$/.test(w)) w = w.slice(0, -1);
    }
    if (w.length > 3 && /e$/.test(w)) w = w.slice(0, -1);
    return w;
  }
  function form(text) {
    let words = fold(text).split(' ').filter(Boolean);
    const bare = words.filter(w => !/^(a|an|the)$/.test(w));
    if (bare.length) words = bare;
    const toks = words.map(stem);
    const coreToks = toks.filter((t, i) => !MOD.has(words[i]));
    const core = (coreToks.length ? coreToks : toks).join('');
    return {toks, flat: toks.join(''), core, sorted: toks.slice().sort().join(''), len: toks.join('').length};
  }
  const normalize = text => form(text).toks.join(' ');
  // optimal-string-alignment distance (Damerau-Levenshtein with adjacent swaps) and plain Levenshtein
  function distance(a, b, swaps = true) {
    const n = a.length, m = b.length, d = Array.from({length: n + 1}, (_, i) => [i, ...Array(m).fill(0)]);
    for (let j = 1; j <= m; j++) d[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (swaps && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[n][m];
  }
  // Do two answers mean the same thing? Exact stem, modifier-free core, word order, or a length-scaled typo.
  function same(a, b) {
    if (!a.flat || !b.flat) return false;
    if (a.flat === b.flat || a.core === b.core || a.sorted === b.sorted) return true;
    if (/\d/.test(a.flat + b.flat)) return false;
    const L = Math.max(a.len, b.len), limit = L < 5 ? 0 : L < 8 ? 1 : L < 13 ? 2 : 3;
    if (limit && a.flat[0] === b.flat[0] && Math.abs(a.len - b.len) <= limit) {
      const dl = distance(a.flat, b.flat);
      if (dl <= limit) {
        // short words only forgive a swap, a missing letter or an extra one, never a changed letter (bacon is not baton)
        if (L > 6 || dl < distance(a.flat, b.flat, false) || a.len !== b.len) return true;
      }
    }
    // "big red apple" is "red apple": one extra word on a two-word answer
    const [s, l] = a.toks.length <= b.toks.length ? [a, b] : [b, a];
    return s.toks.length >= 2 && l.toks.length - s.toks.length === 1 && s.toks.every(t => l.toks.includes(t));
  }

  const prepared = new WeakMap();
  function prep(prompt) {
    if (!prepared.has(prompt)) prepared.set(prompt, prompt.common.map((c, i) => ({rank: i + 1, a: c.a, forms: [c.a, ...c.aliases].map(form)})));
    return prepared.get(prompt);
  }
  // The best common answer this text matches (exact stem beats a fuzzy hit), or null.
  function matchCommon(prompt, f) {
    let best = null, bestScore = 0;
    for (const entry of prep(prompt)) for (const g of entry.forms) {
      if (!same(f, g)) continue;
      const score = f.flat === g.flat ? 3 : f.core === g.core ? 2 : 1;
      if (score > bestScore) { best = entry; bestScore = score; }
    }
    return best;
  }

  // Too short, mashed keys or no vowels: bounce it back so the player can try again before the timer ends.
  const MASH = ['qwert', 'werty', 'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl', 'zxcv', 'xcvb', 'cvbn', 'vbnm', 'uiop', 'jkl;', 'qaz', 'wsx'];
  function validate(text, prompt) {
    const t = String(text ?? '').trim().replace(/\s+/g, ' ');
    const letters = t.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!letters) return {ok: false, hint: 'Type a real answer'};
    if (t.length < 2 && !/\d/.test(t)) return {ok: false, hint: 'A little longer?'};
    const max = prompt?.max ?? 32;
    if (t.length > max + 8) return {ok: false, hint: 'Shorter, please'};
    if (/(.)\1{3,}/i.test(letters) || (letters.length > 1 && new Set(letters).size <= 1)) return {ok: false, hint: 'Hmm, try a real word'};
    if (letters.length >= 4 && new Set(letters).size / letters.length < .3) return {ok: false, hint: 'Hmm, try a real word'};
    if (letters.length >= 4 && !/[aeiouy0-9]/.test(letters)) return {ok: false, hint: 'Add a few vowels'};
    if (MASH.some(k => letters.includes(k)) && !/\s/.test(t)) return {ok: false, hint: 'Keyboard smash! Try again'};
    return {ok: true, text: t.slice(0, max)};
  }

  // ---------- scoring ----------
  const shareScore = n => SHARE[Math.min(n, SHARE.length - 1)];
  function tierOf(base, basic) { return basic ? 'common' : base >= KRILLION ? 'krillion' : base >= 55 ? 'unique' : base >= 25 ? 'rare' : 'common'; }
  // Crowd Pleaser: the biggest crowd wins. Common-list rank helps when nobody else matched (2-player games).
  function crowdScore(n, players, rank) {
    const share = n >= 2 && players > 1 ? Math.round(KRILLION * (n - 1) / (players - 1)) : 0;
    const known = rank ? Math.round(Math.max(20, KRILLION - 6 * (rank - 1)) * .4) : 0;
    return Math.min(KRILLION, share + known);
  }

  // ---------- random ----------
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const shuffle = (list, random) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- game ----------
  const plan = rounds => rounds <= 5 ? ['normal', 'speed', 'crowd', 'normal', 'double'] : ['normal', 'normal', 'speed', 'normal', 'crowd', 'normal', 'double', 'double'].slice(0, rounds);

  function create(list, opts = {}) {
    const random = opts.random || rng(opts.seed ?? 1);
    const rounds = opts.rounds ?? 8;
    const pool = (opts.prompts || cards.PROMPTS).filter(p => !(opts.exclude || []).includes(p.id));
    const prompts = shuffle(pool.length >= rounds ? pool : cards.PROMPTS, random).slice(0, rounds);
    const players = list.map((p, i) => ({
      id: p.id, name: p.name, color: p.color, cpu: Boolean(p.cpu), order: i, away: false, score: 0, rank: 1, prevRank: 1, gain: 0, missed: 0,
      stats: {krillions: 0, basics: 0, banned: 0, snoozed: 0, shared: 0}, best: null, log: [],
    }));
    const s = {
      random, players, kinds: opts.kinds || plan(rounds), prompts, total: rounds, roundNo: 0, round: null, phase: 'intro', sub: '', t: 0, clock: 0, left: 0, timerTotal: 0,
      answers: {}, queue: [], cur: -1, votes: {}, voteLeft: 0, allAt: null, snoozed: [], over: false, awards: null, champions: [], seq: 0, nonce: 0,
    };
    startRound(s, []);
    return s;
  }

  function startRound(s, ev) {
    const kind = s.kinds[s.roundNo], prompt = s.prompts[s.roundNo];
    s.round = {n: s.roundNo + 1, kind, prompt, mult: KINDS[kind].mult, timer: kind === 'speed' ? T.speed : T.answer};
    s.answers = {}; s.queue = []; s.cur = -1; s.votes = {}; s.allAt = null; s.snoozed = [];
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
    const parent = list.map((_, i) => i);
    const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      if ((list[i].common && list[i].common === list[j].common) || same(list[i].form, list[j].form)) parent[find(i)] = find(j);
    }
    const groups = new Map();
    list.forEach((a, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(a); });
    const clusters = [...groups.values()].map((members, id) => makeCluster(s, members, id));
    sortQueue(clusters, kind === 'crowd');
    s.queue = clusters; s.cur = -1;
    s.snoozed = s.players.filter(p => !s.answers[p.id]).map(p => p.id);
    for (const p of s.players) if (s.answers[p.id]) p.missed = 0; else { p.missed++; p.stats.snoozed++; }
  }
  function makeCluster(s, members, id) {
    const commons = members.map(a => a.common).filter(Boolean).sort((a, b) => a.rank - b.rank);
    const common = commons[0] || null;
    const first = members.slice().sort((a, b) => a.at - b.at)[0];
    return {
      id: s.nonce * 100 + id, ids: members.map(a => a.id), texts: members.map(a => a.text), text: common ? common.a : tidy(first.text),
      common: common ? {rank: common.rank, a: common.a} : null, status: 'queued', verdict: null, pts: 0, base: 0, tier: 'common', yes: 0, no: 0, host: false,
    };
  }
  const tidy = t => { const x = t === t.toUpperCase() && t.length > 3 ? t.toLowerCase() : t; return x.charAt(0).toUpperCase() + x.slice(1); };
  function sortQueue(clusters, ascending) {
    // fewest answers last (most last for Crowd Pleaser); basic answers come before lone unique ones
    clusters.sort((a, b) => (ascending ? a.ids.length - b.ids.length : b.ids.length - a.ids.length) || (a.common ? 0 : 1) - (b.common ? 0 : 1) || a.id - b.id);
  }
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
  function rank(s) {
    const sorted = s.players.slice().sort((a, b) => b.score - a.score || a.order - b.order);
    sorted.forEach((p, i) => { p.rank = i && p.score === sorted[i - 1].score ? sorted[i - 1].rank : i + 1; });
  }

  // The host can merge the last-revealed cluster into its neighbour, or split it into single answers.
  function hostEdit(s, op) {
    if (s.phase !== 'reveal' || s.sub !== 'hold') return {ok: false};
    const c = s.queue[s.cur];
    const ev = s.pending || (s.pending = []);
    if (op === 'split') {
      if (c.ids.length < 2) return {ok: false};
      const singles = c.ids.map((id, i) => makeCluster(s, [s.answers[id]], s.nonce * 100 + 50 + i));
      for (const id of c.ids) Object.assign(s.answers[id], {pts: 0, verdict: null});
      for (const x of singles) x.host = true;
      s.queue.splice(s.cur, 1, ...singles);
      s.cur--; s.t = T.hold;
      ev.push({t: 'split', cluster: c.id});
      return {ok: true};
    }
    if (op === 'merge') {
      const at = s.cur > 0 ? s.cur - 1 : s.cur, other = s.queue[at === s.cur ? s.cur + 1 : at];
      if (!other) return {ok: false};
      const members = [...c.ids, ...other.ids].map(id => s.answers[id]);
      for (const a of members) Object.assign(a, {pts: 0, verdict: null});
      const m = makeCluster(s, members, s.nonce * 100 + 90);
      m.host = true; m.status = 'shown';
      s.queue.splice(at, 2, m);
      s.cur = at;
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
    s.clock += dt; s.t += dt;
    const skip = s.skip; s.skip = false;
    switch (s.phase) {
      case 'intro': if (s.t >= T.intro || skip) go(s, 'answer', ev); break;
      case 'answer': {
        s.left = Math.max(0, s.left - dt);
        const who = active(s), done = who.length && who.every(p => s.answers[p.id]);
        if (done && s.allAt === null) s.allAt = s.t;
        if (!done) s.allAt = null;
        if (s.left <= 0 || (s.allAt !== null && s.t - s.allAt >= T.grace) || skip && done) { s.left = 0; go(s, 'lock', ev); }
        break;
      }
      case 'lock':
        if (s.t >= T.lock || skip) {
          buildClusters(s);
          if (!s.queue.length) endRound(s, ev); else nextCluster(s, ev);
        }
        break;
      case 'reveal': {
        const c = s.queue[s.cur];
        if (!c) { nextCluster(s, ev); break; }
        if (s.sub === 'stack' && (s.t >= T.stack + T.perChip * c.ids.length || skip)) {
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
        } else if (s.sub === 'hold' && (s.t >= (c.verdict === 'krillion' || c.verdict === 'banned' ? T.verdict : T.hold) || skip)) nextCluster(s, ev);
        break;
      }
      case 'vote': {
        s.voteLeft = Math.max(0, s.voteLeft - dt);
        const all = s.eligible.every(id => id in s.votes);
        if (!s.eligible.length || s.voteLeft <= 0 || (all && s.t >= T.voteGrace && (s.allVoted ??= s.t) !== undefined && s.t - s.allVoted >= T.voteGrace) || skip) { s.allVoted = undefined; resolveVote(s, ev); }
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
    return s.players.slice().sort((a, b) => a.rank - b.rank || a.order - b.order).map(p => ({id: p.id, name: p.name, color: p.color, score: p.score, rank: p.rank, prevRank: p.prevRank, gain: p.gain, away: p.away}));
  }
  const submitted = s => Object.keys(s.answers).length;
  function view(s) {
    return {phase: s.phase, sub: s.sub, round: s.round, roundNo: s.roundNo + 1, total: s.total, left: s.left, timerTotal: s.timerTotal, submitted: submitted(s),
      standings: standings(s), cluster: s.queue[s.cur] || null, clusters: s.queue.slice(0, Math.max(0, s.cur + 1)), voteLeft: s.voteLeft, votes: Object.keys(s.votes).length,
      over: s.over, champions: s.champions, awards: s.awards, snoozed: s.snoozed};
  }
  const emoji = {intro: '🎲', lock: '⏱', scores: '📊'};
  // The phone screen for one player (the shared answer-controller protocol).
  function lens(s, id) {
    const p = s.players.find(x => x.id === id);
    if (!p) return {answer: {mode: 'wait', emoji: '📺', text: 'Watch the TV'}};
    const team = {name: p.name, color: p.color};
    const base = {team, id: 'r' + s.round.n + s.phase + (s.phase === 'vote' ? s.cur : '')};
    const a = s.answers[id], prompt = s.round.prompt.text;
    switch (s.phase) {
      case 'intro': return {answer: {...base, mode: 'wait', emoji: s.round.kind === 'crowd' ? '👯' : s.round.kind === 'speed' ? '⚡' : s.round.kind === 'double' ? '✌️' : '🎲', text: 'Round ' + s.round.n, sub: KINDS[s.round.kind].name}};
      case 'answer': {
        const out = {...base, mode: 'type', prompt, maxLen: s.round.prompt.max, canEdit: true, timer: Math.ceil(s.left), timerTotal: s.timerTotal};
        if (a) out.answered = a.text;
        else if (s.hints?.[id]) out.hint = s.hints[id];
        else out.hint = s.round.kind === 'crowd' ? 'Match the crowd!' : 'Be one in a krillion';
        return {answer: out};
      }
      case 'lock': return {answer: {...base, mode: 'wait', emoji: '⏱', text: a ? 'Locked in' : 'Time is up', sub: a ? a.text : 'Snoozed this round'}};
      case 'vote': {
        const c = s.queue[s.cur];
        if (!c || c.ids.includes(id) || !s.eligible?.includes(id)) return {answer: {...base, mode: 'wait', emoji: '⚖️', text: c?.ids.includes(id) ? 'Judges are voting on yours' : 'Hang tight', sub: c?.text}};
        const voted = id in s.votes;
        return {answer: {...base, mode: 'vote', id: 'v' + c.id, prompt, answer: c.text, ...(voted ? {voted: s.votes[id] ? 'ok' : 'no'} : {})}};
      }
      case 'reveal': {
        const mine = a && s.queue.find(c => c.ids.includes(id));
        const done = mine && mine.status === 'done';
        return {answer: {...base, id: 'r' + s.round.n + 'rev', mode: 'wait', emoji: done ? ({krillion: '✨', banned: '🚫', basic: '🥔'}[mine.verdict] || '🎯') : '👀',
          text: done ? (mine.verdict === 'krillion' ? 'KRILLION! +' + mine.pts : mine.verdict === 'banned' ? 'BANNED' : '+' + mine.pts) : 'Watch the TV', sub: done ? mine.text : ''}};
      }
      case 'scores': return {answer: {...base, mode: 'wait', emoji: '📊', text: '+' + p.gain + ' points', sub: 'Rank ' + p.rank + ' · ' + p.score}};
      default: return {answer: {...base, mode: 'wait', emoji: s.champions.includes(id) ? '🏆' : '🎉', text: s.champions.includes(id) ? 'You won!' : 'Thanks for playing', sub: p.score + ' points'}};
    }
  }
  const setHint = (s, id, hint) => { (s.hints ||= {})[id] = hint; };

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
    // common answers, biased toward the top of the list
    const list = prompt.common, i = Math.min(list.length - 1, Math.floor(Math.pow(random(), 1.8) * list.length));
    let text = list[i].a;
    if (random() < .08 && text.length > 5) text = text.slice(0, 2) + text.slice(3);   // typo
    return text;
  }
  const botDelay = (random, left) => Math.min(left - .4, 5 + random() * 16);

  const api = {T, KINDS, SHARE, KRILLION, TIERS, create, step, command, view, lens, setHint, standings, normalize, form, same, distance, matchCommon, validate, shareScore, basicCap, crowdScore, tierOf, botAnswer, botDelay, rng, shuffle, tidy, prep, cards};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.krillion = api;
})();

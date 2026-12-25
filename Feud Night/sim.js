'use strict';
// Feud Night engine: pure and deterministic. create/step/command/view/lens. No DOM, no clocks; randomness comes from a seeded rng.
// Phases: intro > buzz > face > (choice) > play > (stealpick > steal) > bank, then fmintro > fma > fmswap > fmb > fmreveal, then over.
(() => {
  const cardsApi = typeof module !== 'undefined' ? require('./cards.js') : window.feudCards;
  const QUESTIONS = cardsApi.QUESTIONS;
  const T = {intro: 4.5, buzz: 9, face: 14, choice: 8, play: 25, stealPick: 8, steal: 20, verdict: 1.4, hit: 1.5, strike: 1.8, bank: 8, fmIntro: 6, fmA: 20, fmB: 25, fmSwap: 4, fmGap: 1.5, fmPre: 2.5, rest: .55, win: 2};
  const GOAL = 200, MAX_STRIKES = 3, MULT = [1, 1, 1, 2, 3];
  const TEAM_LOOKS = [['The Couch Potatoes', '🥔'], ['The Snack Attackers', '🍿'], ['The Pajama Party', '🧸'], ['The Sleepy Llamas', '🦙'], ['The Spicy Noodles', '🍜'], ['The Leftover Pizzas', '🍕'], ['The Fuzzy Slippers', '🥿'], ['The Turbo Sloths', '🦥'], ['The Cosmic Pickles', '🥒'], ['The Wild Guessers', '🎯'], ['The Quiz Whizzes', '🧠'], ['The Midnight Snackers', '🌙']];
  const TEAM_COLORS = ['#ff5a76', '#34c8ff'];
  const WILD = ['banana', 'my cousin', 'a spoon', 'sandwich', 'penguin', 'the moon', 'jazz', 'a llama', 'soup', 'tuesday', 'wizard', 'spaghetti', 'a goose', 'cheese', 'pants'];

  // ---------- matcher ----------
  // All matching lives in match.js (documented there). `match(q, text, revealed)` -> {id, kind, score, already} | {ambiguous} | null
  const matcher = typeof module !== 'undefined' ? require('./match.js') : window.feudMatch;
  const match = matcher.match, norm = matcher.norm;
  // Anything typed by a player: no control/format characters (newlines, zero-width, bidi overrides), collapsed spaces, capped by characters.
  const cleanText = (value, max) => [...String(value ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();

  // ---------- helpers ----------
  function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const pick = (s, list) => list[Math.floor(s.rng() * list.length)];
  const shuffle = (s, list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(s.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const P = (s, id) => s.players.find(p => p.id === id);
  const teamOf = (s, id) => P(s, id)?.team;
  const other = t => 1 - t;
  const emit = (s, type, data = {}) => s.events.push({type, ...data});
  const later = (s, secs, name, arg) => { s.then = {t: secs, name, arg}; };
  const members = (s, t) => s.teams[t].members;
  const captain = (s, t) => members(s, t)[(s.round - 1) % members(s, t).length];
  const mult = s => s.sudden ? 1 : MULT[Math.min(s.round - 1, 4)] ?? 1;

  function create(roster, opts = {}) {
    const rng = opts.random || mulberry(opts.seed ?? 1);
    roster = [...roster];
    while (roster.length < 2) roster.push({id: 'cpu' + roster.length, name: 'CPU', cpu: true});   // both teams always need someone
    const s = {rng, clock: 0, phase: 'intro', t: 0, then: null, events: [], round: 0, quick: Boolean(opts.quick), rounds: opts.quick ? 3 : 5,
      players: roster.map((r, i) => ({id: String(r.id), name: cleanText(r.name, 14) || 'PLAYER ' + (i + 1), cpu: Boolean(r.cpu), auto: false, afk: false, afkStreak: 0, team: r.team ?? i % 2,
        skill: .45 + rng() * .3, stats: {points: 0, tops: 0, strikes: 0, wrong: [], steals: 0, guesses: 0}})),
      teams: [], used: new Set(), sched: {}, sig: '', last: {}, seq: 0, winner: null, sudden: false, fm: null};
    // keep both teams non-empty
    if (!s.players.some(p => p.team === 0)) s.players[0].team = 0;
    if (!s.players.some(p => p.team === 1)) s.players[s.players.length - 1].team = 1;
    const looks = shuffle(s, TEAM_LOOKS);
    s.teams = [0, 1].map(t => ({name: looks[t][0], icon: looks[t][1], color: TEAM_COLORS[t], score: 0, members: s.players.filter(p => p.team === t).map(p => p.id)}));
    nextRound(s);
    return s;
  }

  function chooseQuestion(s, sudden) {
    const want = sudden ? ['medium', 'easy'] : [['easy'], ['easy'], ['medium', 'easy'], ['medium'], ['medium', 'hard']][Math.min(s.round - 1, 4)];
    let pool = QUESTIONS.filter(q => !s.used.has(q.id) && want.includes(q.level) && q.answers.length >= (s.round >= 4 ? 6 : 5));
    if (!pool.length) pool = QUESTIONS.filter(q => !s.used.has(q.id));
    const q = pick(s, pool);
    s.used.add(q.id);
    return q;
  }
  function nextRound(s) {
    s.round++;
    s.q = chooseQuestion(s, false);
    resetRound(s);
    enter(s, 'intro', T.intro);
    emit(s, 'round', {n: s.round, mult: mult(s)});
  }
  function resetRound(s) {
    s.rev = {}; s.revOrder = []; s.pot = 0; s.strikes = 0; s.control = null; s.face = null; s.play = null; s.steal = null; s.pending = null; s.tries = 0; s.wrongShown = null; s.freeUsed = ''; s.retries = 0; s.notice = null;
    // everything below is per round too: answer ids repeat across questions, so a stale entry would show the NEW answer's text
    s.restShown = {}; s.restQueue = []; s.bank = null; s.choice = null; s.buzzers = null; s.last = {}; s.then = null; s.sched = {}; s.sig = '';
  }
  function enter(s, phase, t = 0) { s.phase = phase; s.t = t; s.then = null; s.pending = null; }

  // ---------- reveal / banking ----------
  function reveal(s, answerId, team, pid) {
    const a = s.q.answers.find(x => x.id === answerId);
    s.rev[a.id] = {team, pid, order: s.revOrder.length};
    s.revOrder.push(a.id);
    s.pot += a.points;
    const p = pid && P(s, pid);
    if (p) { p.stats.points += a.points; if (a === s.q.answers[0]) p.stats.tops++; }
    emit(s, 'flip', {id: a.id, rank: s.q.answers.indexOf(a) + 1, points: a.points, team, pid});
    return a;
  }
  const allRevealed = s => s.revOrder.length >= s.q.answers.length;

  function endRound(s, team) {
    // team banks the pot; remaining answers flip face-up for fun, then the bank banner.
    const gain = s.pot * mult(s);
    s.bank = {team, gain, pot: s.pot, mult: mult(s)};
    s.teams[team].score += gain;
    emit(s, 'bank', {team, gain});
    s.restQueue = s.q.answers.filter(a => !s.rev[a.id]).map(a => a.id);
    s.phase = 'rest'; s.t = 0;
    later(s, T.win, 'rest');
  }
  const THEN = {
    rest(s) {
      if (s.restQueue.length) { const id = s.restQueue.shift(); s.restShown = (s.restShown || {}); s.restShown[id] = true; emit(s, 'restflip', {id}); later(s, T.rest, 'rest'); }
      else { enter(s, 'bank', T.bank); }
    },
    miss(s, arg) { applyMiss(s, arg); },
    hit(s, arg) { afterHit(s, arg); },
    next(s) { advanceTurn(s); },
    toSteal(s) { startStealPick(s); },
    sudden(s) { startSudden(s); },
    fmNext(s) { fmRevealNext(s); },
    fmStart(s) { enter(s, 'fma', T.fmA); },
    fmAfterSwap(s) { startFmPass(s, 1); },
  };

  // ---------- face-off ----------
  function startBuzz(s) {
    enter(s, 'buzz', T.buzz);
    s.face = {first: null, steps: [], actor: null};
    s.buzzers = [captain(s, 0), captain(s, 1)];
  }
  function startFaceTurn(s, team) {
    const f = s.face;
    f.order = [team, other(team)];
    f.step = 0; f.actor = captain(s, team);
    enter(s, 'face', T.face);
  }
  function faceNext(s) {
    const f = s.face;
    if (f.step === 0) {
      const first = f.steps[0];
      if (first && first.rank === 0) return gainControl(s, f.order[0]);
      f.step = 1; f.actor = captain(s, f.order[1]);
      return enter(s, 'face', T.face);
    }
    const [a, b] = f.steps;
    if (a?.hit && b?.hit) return gainControl(s, a.rank <= b.rank ? f.order[0] : f.order[1]);
    if (a?.hit) return gainControl(s, f.order[0]);
    if (b?.hit) return gainControl(s, f.order[1]);
    // both whiffed: one more buzz-off, then the coin decides
    s.tries++;
    if (s.tries >= 2) return gainControl(s, s.rng() < .5 ? 0 : 1);
    emit(s, 'rebuzz');
    startBuzz(s);
  }
  function gainControl(s, team) {
    s.control = team;
    emit(s, 'control', {team});
    if (s.sudden) { s.winner = team; return later(s, 2.5, 'suddenEnd'); }
    if (allRevealed(s)) return endRound(s, team);
    s.choice = {team, voter: captain(s, team)};
    enter(s, 'choice', T.choice);
  }
  THEN.suddenEnd = s => (s.quick ? finish(s) : startFm(s));
  function startPlay(s, team) {
    s.play = {team, turn: 0, actor: null};
    s.strikes = 0;
    s.play.actor = members(s, team)[0];
    // the captain who won the face-off starts if they are on the team
    enter(s, 'play', T.play);
  }
  function advanceTurn(s) {
    const pl = s.play, list = members(s, pl.team);
    pl.turn++; pl.actor = list[pl.turn % list.length];
    enter(s, 'play', T.play);
  }
  function startStealPick(s) {
    const t = other(s.play.team), list = members(s, t);
    s.steal = {team: t, pid: null, voter: captain(s, t)};
    if (list.length === 1) { s.steal.pid = list[0]; return enter(s, 'steal', T.steal); }
    enter(s, 'stealpick', T.stealPick);
  }

  // ---------- answers ----------
  function actor(s) {
    return s.phase === 'face' ? s.face.actor : s.phase === 'play' ? s.play.actor : s.phase === 'steal' ? s.steal.pid : null;
  }
  function submit(s, pid, text) {
    if (s.then || s.pending) return false;
    if (s.phase === 'fma' || s.phase === 'fmb') return fmSubmit(s, pid, text);
    if (actor(s) !== pid) return false;
    text = cleanText(text, 60);
    if (!text) return false;
    const p = P(s, pid);
    const r = match(s.q, text, s.rev);
    s.seq++;
    // An answer that is already on the board is not a strike the first time in a turn: the player gets one free retry.
    if (r && !r.ambiguous && r.already && s.freeUsed !== turnKey(s)) {
      s.freeUsed = turnKey(s); s.retries++;
      s.notice = {pid, key: turnKey(s), text: 'Already up there! No strike, try another'};
      s.pending = {pid, text, already: true, retry: true};
      s.last[pid] = {text, ok: false, already: true, retry: true, seq: s.seq};
      emit(s, 'dup', {pid, text});
      later(s, T.verdict, 'retry', s.pending);
      return true;
    }
    p.stats.guesses++; p.afkStreak = 0;
    if (r && !r.ambiguous && !r.already) { hit(s, pid, r.id, text); return true; }
    s.pending = {pid, text, already: Boolean(r?.already), ambiguous: Boolean(r?.ambiguous)};
    emit(s, 'reject', {pid, text, already: s.pending.already});
    later(s, T.verdict, 'miss', s.pending);
    return true;
  }
  const strikesLeft = s => { const n = MAX_STRIKES - s.strikes; return n > 0 ? `${n} strike${n === 1 ? '' : 's'} left` : 'Strike three!'; };
  const turnKey = s => `${s.phase}|${s.round}|${s.face?.step}|${s.tries}|${s.play?.turn}`;
  THEN.retry = (s, arg) => { if (s.pending === arg) { s.pending = null; s.t = Math.max(s.t, 7); } };
  function hit(s, pid, id, text) {
    const team = teamOf(s, pid), rank = s.q.answers.findIndex(a => a.id === id);
    reveal(s, id, team, pid);
    s.last[pid] = {text, ok: true, id, seq: s.seq};
    const phase = s.phase;
    if (phase === 'face') { s.face.steps[s.face.step] = {hit: true, rank, team, id}; return later(s, T.hit, 'hit', {phase, pid}); }
    later(s, T.hit, 'hit', {phase, pid});
  }
  function afterHit(s, {phase, pid}) {
    if (phase === 'face') return faceNext(s);
    if (phase === 'steal') { P(s, pid).stats.steals++; return endRound(s, s.steal.team); }
    if (allRevealed(s)) return endRound(s, s.play.team);
    advanceTurn(s);
  }
  function applyMiss(s, arg) {
    const pid = arg.pid;
    if (!s.pending) return;
    const p = P(s, pid);
    s.pending = null;
    if (arg.text && !arg.already) p.stats.wrong.push(arg.text);
    s.last[pid] = {text: arg.text, ok: false, seq: s.seq, already: arg.already};
    if (s.phase === 'face') { s.face.steps[s.face.step] = {hit: false, team: teamOf(s, pid)}; emit(s, 'miss', {pid}); return faceNext(s); }
    p.stats.strikes++;
    if (s.phase === 'steal') { emit(s, 'strike', {n: 1, steal: true}); return later(s, T.strike, 'bankAfterSteal'); }
    s.strikes++;
    emit(s, 'strike', {n: s.strikes});
    if (s.strikes >= MAX_STRIKES) return later(s, T.strike + .4, 'toSteal');
    later(s, T.strike, 'next');
  }
  THEN.bankAfterSteal = s => endRound(s, s.play.team);
  function timeout(s) {
    const pid = actor(s);
    switch (s.phase) {
      case 'intro': return startBuzz(s);
      case 'buzz': {
        // nobody pressed: a coin flip picks who answers first
        const t = s.rng() < .5 ? 0 : 1; emit(s, 'buzz', {team: t, pid: captain(s, t), auto: true});
        return startFaceTurn(s, t);
      }
      case 'face': case 'play': case 'steal': {
        if (s.pending || s.then) return;
        const p = P(s, pid); p.stats.guesses++;
        if (!p.cpu && !p.auto && ++p.afkStreak >= 2 && !p.afk) { p.afk = true; emit(s, 'afk', {pid}); }   // two silent turns: the CPU covers until they answer again
        s.pending = {pid, text: '', already: false, afk: true};
        emit(s, 'reject', {pid, text: '', afk: true});
        return later(s, 1.2, 'miss', s.pending);
      }
      case 'choice': return startPlay(s, s.choice.team);
      case 'stealpick': s.steal.pid = pick(s, members(s, s.steal.team)); return enter(s, 'steal', T.steal);
      case 'bank': return s.round >= s.rounds || s.sudden ? afterRounds(s) : nextRound(s);
      case 'fmintro': return startFmPass(s, 0);
      case 'fma': return endFmPass(s, 0);
      case 'fmb': return endFmPass(s, 1);
      case 'fmswap': return THEN.fmAfterSwap(s);
    }
  }

  // ---------- end of rounds, sudden death ----------
  function afterRounds(s) {
    const [a, b] = s.teams;
    if (a.score === b.score) return startSudden(s);
    s.winner = a.score > b.score ? 0 : 1;
    if (s.quick) return finish(s);
    startFm(s);
  }
  function startSudden(s) {
    s.sudden = true; s.round++;
    s.q = chooseQuestion(s, true);
    resetRound(s);
    emit(s, 'sudden');
    enter(s, 'intro', T.intro);
  }

  // ---------- fast money ----------
  function topTwo(s, team) {
    const list = members(s, team).map(id => P(s, id)).sort((x, y) => (y.stats.points + y.stats.tops * 5) - (x.stats.points + x.stats.tops * 5));
    return [list[0].id, (list[1] || list[0]).id];
  }
  function startFm(s) {
    const pool = QUESTIONS.filter(q => q.fm && !s.used.has(q.id));
    const strong = shuffle(s, pool.filter(q => q.answers[0].points >= 30)), rest = shuffle(s, pool.filter(q => q.answers[0].points < 30));
    const qs = [...strong, ...rest].slice(0, 5);
    s.fm = {team: s.winner, who: topTwo(s, s.winner), qs, answers: [[], []], pass: 0, qi: 0, total: 0, shown: 0, step: 0, goal: GOAL, done: false, won: false};
    emit(s, 'fm');
    enter(s, 'fmintro', T.fmIntro);
  }
  function startFmPass(s, pass) { s.fm.pass = pass; s.fm.qi = 0; enter(s, pass ? 'fmb' : 'fma', pass ? T.fmB : T.fmA); emit(s, 'fmpass', {pass}); }
  function fmSubmit(s, pid, text) {
    const f = s.fm, pass = s.phase === 'fma' ? 0 : 1;
    if (f.who[pass] !== pid || f.qi >= 5) return false;
    text = cleanText(text, 40);
    if (!text) return false;
    const q = f.qs[f.qi], r = match(q, text, {});
    const hitId = r && !r.ambiguous ? r.id : null;
    s.seq++;
    if (pass === 1 && hitId && f.answers[0][f.qi]?.id === hitId) { s.last[pid] = {text, ok: false, dup: true, seq: s.seq}; return true; }
    f.answers[pass][f.qi] = {text, id: hitId, points: hitId ? q.answers.find(a => a.id === hitId).points : 0};
    P(s, pid).stats.guesses++;
    f.qi++;
    s.last[pid] = {text, ok: Boolean(hitId), seq: s.seq};
    if (f.qi >= 5) endFmPass(s, pass);
    return true;
  }
  function endFmPass(s, pass) {
    const f = s.fm;
    for (let i = 0; i < 5; i++) f.answers[pass][i] ??= {text: '', id: null, points: 0};
    if (pass === 0) { enter(s, 'fmswap', T.fmSwap); emit(s, 'fmswap'); }
    else { f.step = 0; enter(s, 'fmreveal', 0); later(s, T.fmPre, 'fmNext'); }
  }
  function fmRevealNext(s) {
    const f = s.fm;
    if (f.step >= 10) {
      f.done = true; f.won = f.total >= f.goal;
      emit(s, 'fmdone', {total: f.total, won: f.won});
      return later(s, 3.2, 'finish');
    }
    const qi = f.step >> 1, pass = f.step & 1, a = f.answers[pass][qi];
    f.total += a.points; f.step++; f.shown = f.step;
    emit(s, 'fmflip', {qi, pass, points: a.points, text: a.text, hit: Boolean(a.id)});
    later(s, a.points ? T.fmGap : T.fmGap * .7, 'fmNext');
  }
  THEN.finish = s => finish(s);
  function finish(s) {
    s.phase = 'over'; s.t = 0; s.then = null;
    if (s.winner == null) s.winner = s.teams[0].score >= s.teams[1].score ? 0 : 1;
    s.awards = awards(s);
    emit(s, 'over', {winner: s.winner});
  }
  function awards(s) {
    const picks = [
      ['Top Answer Hero', '🏆', p => p.stats.tops * 10 + p.stats.points / 10, p => p.stats.tops ? `${p.stats.tops} number-one answer${p.stats.tops > 1 ? 's' : ''}` : ''],
      ['Strike Magnet', '❌', p => p.stats.strikes, p => `${p.stats.strikes} strike${p.stats.strikes > 1 ? 's' : ''}`],
      ['Wildest Guess', '🤪', p => p.stats.wrong.reduce((m, w) => Math.max(m, w.length), 0) + p.stats.wrong.length, p => p.stats.wrong.length ? `"${[...p.stats.wrong].sort((a, b) => b.length - a.length)[0]}"` : ''],
      ['Points Machine', '💰', p => p.stats.points, p => `${p.stats.points} points on the board`],
      ['Steal Artist', '🦝', p => p.stats.steals * 100, p => p.stats.steals ? 'stole a round' : ''],
      ['Cool Customer', '😎', p => p.stats.guesses - p.stats.strikes * 2, p => 'never rattled'],
    ];
    const out = {}, taken = new Set();
    for (const [name, icon, score, note] of picks) {
      const best = s.players.filter(p => !taken.has(p.id)).sort((a, b) => score(b) - score(a))[0];
      if (!best || (score(best) <= 0 && name !== 'Cool Customer')) continue;
      out[best.id] = {name, icon, note: note(best)}; taken.add(best.id);
    }
    for (const p of s.players) out[p.id] ??= {name: 'Good Sport', icon: '🎉', note: 'showed up and guessed'};
    return out;
  }

  // ---------- commands ----------
  function command(s, c) {
    if (s.phase === 'over' || !c || typeof c !== 'object') return false;
    if (c.type === 'skip') { // host skips waits: bank banner, intro, verdict
      if (['intro', 'bank'].includes(s.phase)) { s.t = 1e-6; return true; }   // not 0: step() only runs the timeout of a phase whose clock is still positive
      if (s.then) { s.then.t = 0; return true; }
      return false;
    }
    const who = P(s, c.pid);
    if (!who) return false;
    if (!c.auto && (who.afk || who.afkStreak)) { who.afk = false; who.afkStreak = 0; }   // any message from the phone means they are back
    switch (c.type) {
      case 'resume': return true;   // the phone's "take over" button: any message already cleared the away flag above
      case 'buzz': {
        if (s.phase !== 'buzz' || s.then || !s.buzzers.includes(c.pid)) return false;
        const t = teamOf(s, c.pid);
        emit(s, 'buzz', {team: t, pid: c.pid});
        s.face.buzzed = c.pid;
        startFaceTurn(s, t);
        return true;
      }
      case 'answer': return submit(s, c.pid, c.text);
      case 'vote': {
        if (s.phase === 'choice' && c.pid === s.choice.voter) {
          if (c.id !== 'pass' && c.id !== 'play') return false;
          if (c.id === 'pass') { s.control = other(s.choice.team); emit(s, 'pass', {team: s.choice.team}); startPlay(s, s.control); } else startPlay(s, s.choice.team);
          return true;
        }
        if (s.phase === 'stealpick' && c.pid === s.steal.voter && members(s, s.steal.team).includes(c.id)) { s.steal.pid = c.id; enter(s, 'steal', T.steal); return true; }
        return false;
      }
    }
    return false;
  }
  function setAuto(s, pid, on) { const p = P(s, pid); if (p) p.auto = on; }

  // ---------- CPU players ----------
  function skillOf(s, pid) { return P(s, pid).skill; }
  function typo(s, text) {
    if (text.length < 5 || s.rng() > .16) return text;
    const i = 1 + Math.floor(s.rng() * (text.length - 2));
    return text.slice(0, i) + text[i + 1] + text[i] + text.slice(i + 2);
  }
  function cpuGuess(s, pid, q = s.q, revealed = s.rev, fm = false) {
    const skill = skillOf(s, pid), open = q.answers.filter(a => !revealed[a.id]);
    if (!open.length || s.rng() > (fm ? skill * .92 : skill) + .1) return pick(s, WILD);
    // popular answers come to mind first
    let r = s.rng() * open.reduce((t, a) => t + a.points ** (fm ? 1 : 1.5), 0), a = open[0];
    for (const o of open) { r -= o.points ** (fm ? 1 : 1.5); if (r <= 0) { a = o; break; } }
    return typo(s, pick(s, [a.text, a.text, ...a.aliases.slice(0, 3)]));
  }
  function delayFor(s, pid, kind) {
    const slow = 1.25 - skillOf(s, pid) * .5;
    if (kind === 'buzz') return .35 + s.rng() * 2.2;
    if (kind === 'fm') return (2.2 + s.rng() * 3) * slow;
    return (5 + s.rng() * 9) * slow;
  }
  function cpuActs(s) {
    if (s.then || s.pending) return [];
    const list = [];
    const isCpu = id => P(s, id).cpu || P(s, id).auto || P(s, id).afk;
    switch (s.phase) {
      case 'buzz': for (const id of s.buzzers) if (isCpu(id)) list.push([id, 'buzz']); break;
      case 'face': case 'play': case 'steal': { const a = actor(s); if (a && isCpu(a)) list.push([a, 'answer']); break; }
      case 'choice': if (isCpu(s.choice.voter)) list.push([s.choice.voter, 'choice']); break;
      case 'stealpick': if (isCpu(s.steal.voter)) list.push([s.steal.voter, 'pick']); break;
      case 'fma': case 'fmb': { const a = s.fm.who[s.phase === 'fma' ? 0 : 1]; if (isCpu(a)) list.push([a, 'fm']); break; }
    }
    return list;
  }
  function runCpus(s) {
    const sig = `${s.phase}|${s.round}|${s.face?.step}|${s.play?.turn}|${s.strikes}|${s.fm?.qi}|${s.revOrder?.length}|${s.tries}`;
    if (sig !== s.sig) { s.sig = sig; s.sched = {}; }
    for (const [pid, kind] of cpuActs(s)) {
      if (s.sched[pid] === undefined) s.sched[pid] = s.clock + delayFor(s, pid, kind === 'answer' && s.phase !== 'steal' ? 'answer' : kind);
      if (s.clock < s.sched[pid]) continue;
      s.sched[pid] = Infinity;
      if (kind === 'buzz') command(s, {type: 'buzz', pid, auto: true});
      else if (kind === 'answer') command(s, {type: 'answer', pid, auto: true, text: cpuGuess(s, pid)});
      else if (kind === 'choice') command(s, {type: 'vote', pid, auto: true, id: s.rng() < .9 ? 'play' : 'pass'});
      else if (kind === 'pick') command(s, {type: 'vote', pid, auto: true, id: pick(s, members(s, s.steal.team))});
      else if (kind === 'fm') {
        const f = s.fm, pass = s.phase === 'fma' ? 0 : 1, q = f.qs[f.qi];
        let text = cpuGuess(s, pid, q, {}, true);
        if (pass === 1) for (let k = 0; k < 4 && match(q, text, {})?.id === f.answers[0][f.qi]?.id && f.answers[0][f.qi]?.id; k++) text = cpuGuess(s, pid, q, {});
        command(s, {type: 'answer', pid, auto: true, text});
        s.sched[pid] = undefined; // next question after a fresh think
      }
    }
  }

  // ---------- main step ----------
  function step(s, dt) {
    if (s.phase === 'over') return;
    s.clock += dt;
    if (s.then) {
      s.then.t -= dt;
      if (s.then.t <= 0) { const {name, arg} = s.then; s.then = null; THEN[name](s, arg); }
    } else if (s.t > 0 || s.phase === 'play' || s.phase === 'face') {
      s.t -= dt;
      if (s.t <= 0) { s.t = 0; timeout(s); }
    } else if (s.phase === 'intro') timeout(s);
    if (s.phase !== 'over') runCpus(s);
  }
  function drain(s) { const e = s.events; s.events = []; return e; }

  // ---------- views ----------
  function view(s) {
    const q = s.q;
    const total = {intro: T.intro, buzz: T.buzz, face: T.face, choice: T.choice, play: T.play, stealpick: T.stealPick, steal: T.steal, bank: T.bank, fmintro: T.fmIntro, fma: T.fmA, fmb: T.fmB, fmswap: T.fmSwap}[s.phase] || 0;
    const v = {
      phase: s.phase, round: s.round, rounds: s.rounds, sudden: s.sudden, quick: s.quick, mult: mult(s), t: s.then ? 0 : s.t, total, hold: Boolean(s.then),
      teams: s.teams.map((t, i) => ({...t, index: i})), players: s.players.map(p => ({id: p.id, name: p.name, team: p.team, cpu: p.cpu || p.auto || p.afk, stats: p.stats})),
      question: q.text, level: q.level, strikes: s.strikes, pot: s.pot, control: s.control, bank: s.bank, winner: s.winner,
      actor: s.phase === 'fma' || s.phase === 'fmb' ? s.fm.who[s.phase === 'fma' ? 0 : 1] : actor(s), buzzers: s.phase === 'buzz' ? s.buzzers : null,
      answers: q.answers.map((a, i) => {
        const r = s.rev[a.id], shown = r || s.restShown?.[a.id];
        return {rank: i + 1, id: a.id, text: shown ? a.text : null, points: shown ? a.points : null, revealed: Boolean(r), team: r ? r.team : null, rest: Boolean(!r && shown), pid: r ? r.pid : null};
      }),
      pending: s.pending && {text: s.pending.text, pid: s.pending.pid, already: s.pending.already, afk: s.pending.afk},
      choice: s.phase === 'choice' ? s.choice : null, steal: s.steal, face: s.face && {step: s.face.step, order: s.face.order, steps: s.face.steps},
      awards: s.awards, last: s.last,
    };
    if (s.fm) {
      const f = s.fm;
      v.fm = {team: f.team, who: f.who, pass: f.pass, qi: f.qi, total: f.total, goal: f.goal, step: f.step, done: f.done, won: f.won,
        qs: f.qs.map(x => x.text), answers: f.answers.map((pass, k) => pass.map((a, i) => (s.phase === 'fmreveal' || s.phase === 'over') && f.step > i * 2 + k ? a : null)),
        known: f.qi};
    }
    return v;
  }

  // What each phone should show. Keyed by player id; `_default` for anyone unlisted.
  function lens(s) {
    const out = {}, q = s.q;
    const teamInfo = p => ({name: s.teams[p.team].name, color: s.teams[p.team].color, icon: s.teams[p.team].icon});
    const wait = (p, text, emoji, sub) => ({mode: 'wait', text, emoji, sub, team: teamInfo(p)});
    const secs = Math.max(0, Math.ceil(s.t));
    const note = id => s.notice && s.notice.pid === id && s.notice.key === turnKey(s) ? s.notice.text : '';
    for (const p of s.players) {
      const id = p.id, mine = s.teams[p.team], last = s.last[id];
      let a;
      // The player who just answered sees what happened instead of an empty box.
      // A silent player is covered by the CPU: tell them, with a button that gives the seat back.
      if (p.afk && !p.cpu && s.phase !== 'over') { out[id] = {answer: {...wait(p, 'A CPU is playing for you', '🤖', 'Tap to take over'), action: {label: 'Take over', type: 'ready'}}}; continue; }
      const live = ['face', 'play', 'steal'].includes(s.phase) && actor(s) === id;
      if (live && s.pending) { out[id] = {answer: s.pending.retry ? wait(p, 'Already up there!', '🔁', 'No strike. Try another answer') : wait(p, s.pending.afk ? 'Out of time' : s.pending.ambiguous ? 'Too vague' : 'Checking...', '🤔', s.pending.text ? `"${s.pending.text}"` : '')}; continue; }
      if (live && s.then && last && last.seq === s.seq) {
        out[id] = {answer: last.ok ? wait(p, 'Survey says!', '✅', `"${last.text}" is on the board`) : wait(p, 'Strike!', '❌', last.already ? 'Already up there' : 'Not on the board')};
        continue;
      }
      switch (s.phase) {
        case 'intro': a = wait(p, s.sudden ? 'Sudden death!' : `Round ${s.round}${mult(s) > 1 ? ` · x${mult(s)}` : ''}`, '🎬', 'Look at the TV'); break;
        case 'buzz':
          a = s.buzzers.includes(id) ? {mode: 'buzz', prompt: 'Captain: be first!', timer: secs, team: teamInfo(p)} : wait(p, 'Captains are buzzing', '🔔', 'Cheer them on'); break;
        case 'face':
          a = s.face.actor === id ? {mode: 'type', prompt: q.text, maxLen: 40, timer: secs, id: `f${s.round}${s.face.step}${s.tries}${s.retries}`, team: teamInfo(p), hint: note(id) || 'Most popular answer wins', ...(s.pending || s.then ? {locked: true} : {})}
            : wait(p, s.face.actor && P(s, s.face.actor).team === p.team ? 'Your captain is answering' : 'Other captain is up', '🎙️', 'Shhh'); break;
        case 'choice':
          a = s.choice.voter === id ? {mode: 'vote', prompt: 'You won the face-off', choices: [{id: 'play', label: 'PLAY', emoji: '▶️', tone: 'go', desc: 'Your team answers the board'}, {id: 'pass', label: 'PASS', emoji: '⏭️', tone: 'skip', desc: 'Hand the board to the other team'}], timer: secs, timerTotal: T.choice, id: `c${s.round}`, team: teamInfo(p)} : wait(p, p.team === s.choice.team ? 'Captain is choosing' : 'Winners are choosing', '🤔'); break;
        case 'play':
          a = s.play.actor === id ? {mode: 'type', prompt: q.text, maxLen: 40, timer: secs, id: `p${s.round}${s.play.turn}${s.retries}`, team: teamInfo(p), hint: note(id) || strikesLeft(s), ...(s.pending || s.then ? {locked: true} : {})}
            : p.team === s.play.team ? wait(p, 'Your team is up', '✋', `${P(s, s.play.actor).name} is answering`) : wait(p, 'Stay quiet', '🤫', 'Maybe they will strike out'); break;
        case 'stealpick':
          a = s.steal.voter === id ? {mode: 'vote', prompt: 'Who steals?', choices: members(s, s.steal.team).map(m => ({id: m, label: P(s, m).name})), timer: secs, timerTotal: T.stealPick, id: `s${s.round}`, team: teamInfo(p)}
            : wait(p, p.team === s.steal.team ? 'Captain picks the stealer' : 'Steal chance coming', '🦝'); break;
        case 'steal':
          a = s.steal.pid === id ? {mode: 'type', prompt: q.text, maxLen: 40, timer: secs, id: `t${s.round}${s.retries}`, team: teamInfo(p), hint: note(id) || 'ONE answer. Make it count.', ...(s.pending || s.then ? {locked: true} : {})}
            : p.team === s.steal.team ? wait(p, 'Your steal chance', '🦝', `${P(s, s.steal.pid).name} is answering`) : wait(p, 'Hold your breath', '😬'); break;
        case 'fma': case 'fmb': {
          const who = s.fm.who[s.phase === 'fma' ? 0 : 1];
          if (who === id) {
            const dup = last?.dup && last.seq === s.seq;
            a = {mode: 'type', prompt: s.fm.qs[Math.min(s.fm.qi, 4)].text, maxLen: 30, timer: secs, id: `m${s.phase}${s.fm.qi}`, team: teamInfo(p), sub: `Question ${Math.min(s.fm.qi + 1, 5)} of 5`, hint: dup ? 'Someone already said that!' : 'Quick: first thing that comes to mind', ...(s.fm.qi >= 5 ? {locked: true} : {})};
          } else a = s.fm.who.includes(id) ? wait(p, 'Ears covered!', '🙉', 'No peeking at the TV') : wait(p, 'Fast Money', '💸', 'Shhh, no hints'); break;
        }
        case 'fmswap': a = wait(p, s.fm.who.includes(id) ? 'Ears covered!' : 'Fast Money', '🙉', 'Next player up'); break;
        case 'over': a = wait(p, s.winner === p.team ? 'You won!' : 'Good game', s.winner === p.team ? '🏆' : '👏'); break;
        default: a = wait(p, 'Watch the TV', '📺', mine.name);
      }
      out[id] = {answer: a};
    }
    out._default = {answer: {mode: 'wait', emoji: '📺', text: 'Game in progress', sub: "You're in the next game"}};
    return out;
  }

  const api = {cleanText, create, step, command, view, lens, drain, setAuto, match, norm, cpuGuess, T, GOAL, MULT, QUESTIONS, mulberry, WILD};
  if (typeof module !== 'undefined') module.exports = api; else window.feud = api;
})();

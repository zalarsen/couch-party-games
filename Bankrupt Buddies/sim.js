'use strict';
// Bankrupt Buddies rules engine. No drawing, no DOM: the TV drives it with step(), phones send command(),
// and node tests simulate whole games with CPU seats. See DESIGN.md for the contract.
(() => {
  const data = typeof module !== 'undefined' ? require('./cards.js') : window.bankruptCards;
  const CARDS = data.CARDS, EVENTS = data.EVENTS;
  const DEFS = new Map([...CARDS, ...EVENTS].map(c => [c.id, c]));

  // Escalation is tied to the clock, not to rounds, so a 2-player and a 4-player game both end in about ten minutes.
  const CONFIG = {
    startCash: {2: 1000, 3: 1100, 4: 1200}, startHand: 5, handLimit: 7, scraps: 40, baseIncome: 120, draw: 2, plays: 2,
    mainTime: [40, 30], windowTime: 9, maxAssets: 3,
    copies: {common: 3, uncommon: 2, rare: 1, legendary: 1},
    eraSecs: 60, duelEraSecs: 52, // one "era" of the market; a two-player duel escalates faster
    inflationFrom: 2, inflationStep: 0.14, inflationCap: 2.6,   // era 2 on: attacks hit harder
    livingFrom: 4, livingStep: 10,                              // era 4 on: base income shrinks
    eventFrom: 2,                                               // a public event each new round from era 2
    auditFrom: 8, auditStep: 120,                               // era 8 on: sudden death, paid every payday
    beat: {deal: 1.6, payday: 1.5, resolve: 2.3, bankrupt: 3.2, endturn: 0.5, windowMin: 1.2},
    cpuThink: [1.1, 2.4], cpuRespond: [1.0, 2.6],
  };

  // ---------- helpers ----------
  const r5 = n => Math.round(n / 5) * 5;
  const alive = s => s.players.filter(p => !p.out);
  const player = (s, id) => s.players.find(p => p.id === id);
  const defOf = inst => DEFS.get(inst.id);
  const pick = (s, list) => list[Math.floor(s.random() * list.length)];
  const between = (s, [a, b]) => a + s.random() * (b - a);
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const era = s => 1 + Math.floor(s.clock / (s.eraSecs || CONFIG.eraSecs));
  const inflation = s => Math.min(CONFIG.inflationCap, 1 + CONFIG.inflationStep * Math.max(0, era(s) - CONFIG.inflationFrom + 1) + (s.inflationBonus || 0));
  const living = s => CONFIG.livingStep * Math.max(0, era(s) - CONFIG.livingFrom + 1);
  const audit = s => (era(s) >= CONFIG.auditFrom ? CONFIG.auditStep * (era(s) - CONFIG.auditFrom + 1) : 0);
  const income = (s, p) => Math.max(0, CONFIG.baseIncome - living(s)) + p.assets.reduce((n, a) => n + (defOf(a).income || 0), 0);
  const perk = (p, name) => p.assets.filter(a => defOf(a).perk === name).length;

  function shuffle(s, list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(s.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function emit(s, e, line) {
    if (line) { e.line = line; s.log.push(line); if (s.log.length > 80) s.log.shift(); }
    s.events.push(e);
    return e;
  }
  const fill = (text, vars) => String(text || '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

  // ---------- rules text, generated from fx so it never lies ----------
  function opText(op, target) {
    const who = target === 'all' ? 'each of them' : 'them';
    switch (op.op) {
      case 'dmg': return `${who === 'them' ? 'They lose' : 'Each loses'} ${money(op.n)}`;
      case 'pct': return `${who === 'them' ? 'They lose' : 'Each loses'} ${op.pct}% of their cash (max ${money(op.max)})`;
      case 'steal': return `Steal ${money(op.n)}`;
      case 'stealPct': return `Steal ${op.pct}% of their cash (max ${money(op.max)})`;
      case 'dot': return `${who === 'them' ? 'They' : 'Each'} lose${who === 'them' ? '' : 's'} ${money(op.n)} each payday for ${op.turns} paydays`;
      case 'wreck': return `Wreck ${op.n === 1 ? 'an asset' : op.n + ' assets'}`;
      case 'seize': return 'Seize their best asset';
      case 'discard': return `Discard ${op.n} random card${op.n === 1 ? '' : 's'}`;
      case 'freeze': return 'One fewer play next turn';
      case 'gamble': return `${Math.round(op.chance * 100)}% it backfires: you lose ${money(op.n)} instead`;
      case 'recoil': return `You lose ${money(op.n)}`;
      case 'gainSelf': return `You gain ${money(op.n)}`;
      case 'drawSelf': return `Draw ${op.n}`;
      case 'block': return 'Block it';
      case 'reduce': return `Take ${op.pct}% less`;
      case 'reflect': return op.pct >= 100 ? 'Bounce it back at the attacker' : `Bounce ${op.pct}% of it back`;
      case 'redirect': return 'Pass it to another player';
      case 'counter': return `Block it and steal ${money(op.n)}`;
      case 'dodge': return `${Math.round(op.chance * 100)}% chance to block it`;
      case 'cleanse': return 'Clear your debts and freeze';
      case 'plays': return `${op.n} extra play${op.n === 1 ? '' : 's'} this turn`;
      case 'peek': return "Secretly see their hand";
      case 'loan': return `Get ${money(op.n)} now, then pay ${money(op.repay)} each payday for ${op.turns} paydays`;
      case 'give': return `Give them ${money(op.n)}`;
      case 'transfer': return `The richest pays the poorest ${money(op.n)}`;
      case 'inflate': return `Inflation +${Math.round(op.n * 100)}%`;
      default: return '';
    }
  }
  const PERKS = {draw1: 'Draw 1 extra card each payday', thorns20: 'Attackers pay $20 to target you', armor15: 'Take 15% less money damage', play1: '+1 play each turn'};
  function rulesText(card) {
    const c = typeof card === 'string' ? DEFS.get(card) : card;
    if (c.type === 'asset') return [`Earns ${money(c.income)} each payday`, PERKS[c.perk]].filter(Boolean).join('. ') + '.';
    const lead = c.type === 'attack' && c.target === 'all' ? 'Everyone else: ' : c.type === 'attack' && c.target === 'richest' ? 'Hits the richest rival: ' : c.type === 'event' && c.scope ? (c.scope === 'richest' ? 'Richest player: ' : 'Poorest player: ') : '';
    const body = c.fx.map(op => opText(op, c.target)).filter(Boolean).join('. ');
    const answers = c.type === 'defense' ? ` Answers ${c.answers.includes('any') ? 'any attack' : c.answers.join(' or ') + ' attacks'}.` : '';
    return lead + body + '.' + answers;
  }

  // A few words for badges and small cards. Full wording stays in rulesText.
  const PERK_SHORT = {draw1: '+1 draw', thorns20: 'thorns', armor15: '−15% hits', play1: '+1 play'};
  function opBrief(op, type) {
    switch (op.op) {
      case 'dmg': return '−' + money(op.n);
      case 'pct': return '−' + op.pct + '%';
      case 'steal': return 'Steal ' + money(op.n);
      case 'stealPct': return 'Steal ' + op.pct + '%';
      case 'dot': return '−' + money(op.n) + ' ×' + op.turns;
      case 'wreck': return 'Wreck asset';
      case 'seize': return 'Take asset';
      case 'discard': return 'Discard ' + op.n;
      case 'freeze': return 'Freeze';
      case 'gamble': return 'Risky';
      case 'block': return 'Block';
      case 'reduce': return '−' + op.pct + '% hit';
      case 'reflect': return 'Reflect';
      case 'redirect': return 'Pass it on';
      case 'counter': return 'Block + steal';
      case 'dodge': return Math.round(op.chance * 100) + '% dodge';
      case 'gainSelf': return type === 'attack' ? '' : '+' + money(op.n);
      case 'drawSelf': return type === 'attack' ? '' : 'Draw ' + op.n;
      case 'cleanse': return 'Clear debts';
      case 'plays': return '+' + op.n + ' play';
      case 'peek': return 'Peek hand';
      case 'loan': return 'Loan ' + money(op.n);
      case 'give': return 'Gift ' + money(op.n);
      case 'transfer': return 'Robin Hood';
      case 'inflate': return 'Inflation';
      default: return '';
    }
  }
  function brief(card) {
    const c = typeof card === 'string' ? DEFS.get(card) : card;
    if (c.type === 'asset') return '+' + money(c.income) + '/turn' + (c.perk ? ' · ' + PERK_SHORT[c.perk] : '');
    const bits = c.fx.map(op => opBrief(op, c.type)).filter(Boolean).slice(0, 2);
    const pre = c.type === 'attack' && c.target === 'all' ? 'ALL ' : c.type === 'attack' && c.target === 'richest' ? 'TOP ' : '';
    return pre + bits.join(' · ');
  }

  // ---------- state ----------
  function buildDeck(s) {
    const deck = [];
    for (const c of CARDS) for (let i = 0; i < (c.copies ?? CONFIG.copies[c.rarity] ?? 1); i++) deck.push({uid: ++s.uid, id: c.id});
    return shuffle(s, deck);
  }

  function create(seats, options = {}) {
    const random = options.random || Math.random;
    const n = Math.max(2, Math.min(4, seats.length));
    const s = {
      random, eraSecs: n === 2 ? CONFIG.duelEraSecs : CONFIG.eraSecs, uid: 0, clock: 0, round: 0, turn: -1, phase: 'deal', t: CONFIG.beat.deal, mainLeft: 0, current: null, over: false, winners: [],
      inflationBonus: 0, log: [], events: [], window: null, deck: [], discard: [], eventDeck: [], eventDiscard: [], event: null, options,
      profiles: ['balanced', 'aggro', 'turtle', 'greedy'], era: 1,
      players: seats.slice(0, n).map((seat, i) => ({
        id: seat.id, name: seat.name || 'P' + (i + 1), color: seat.color, cpu: Boolean(seat.cpu), auto: false, human: !seat.cpu,
        profile: seat.profile || ['balanced', 'aggro', 'turtle', 'greedy'][i % 4], think: seat.think, respond: seat.respond, timed: seat.timed ?? !seat.cpu,
        cash: options.startCash ?? CONFIG.startCash[n], hand: [], assets: [], debts: [], frozen: false, out: false, missed: 0, playsLeft: 0, plays: 0, thinkAt: 0,
        peek: null, autoTurn: false, stats: {dealt: 0, taken: 0, stolen: 0, defended: 0, plays: 0, cardsPlayed: {}},
      })),
    };
    s.deck = options.deck ? options.deck(s) : buildDeck(s);
    s.eventDeck = shuffle(s, EVENTS.map(c => ({uid: ++s.uid, id: c.id})));
    s.order = shuffle(s, s.players.map(p => p.id));
    for (const p of s.players) deal(s, p, CONFIG.startHand, true);
    emit(s, {t: 'deal'}, `Everybody starts with ${money(s.players[0].cash)} and a dream. Only one dream survives.`);
    return s;
  }

  function takeCard(s, type) {
    let i = s.deck.findIndex(c => defOf(c).type === type);
    if (i < 0) { reshuffle(s); i = s.deck.findIndex(c => defOf(c).type === type); }
    return i < 0 ? null : s.deck.splice(i, 1)[0];
  }
  function deal(s, p, n) {
    for (let i = 0; i < n; i++) { const c = drawOne(s); if (c) p.hand.push(c); }
    // A fair opening hand always has something to throw and something to hide behind.
    for (const type of ['attack', 'defense']) {
      if (p.hand.some(c => defOf(c).type === type)) continue;
      const c = takeCard(s, type), swap = p.hand.findIndex(h => !['attack', 'defense'].includes(defOf(h).type)) >= 0
        ? p.hand.findIndex(h => !['attack', 'defense'].includes(defOf(h).type)) : p.hand.length - 1;
      if (c) { s.discard.push(p.hand[swap]); p.hand[swap] = c; }
    }
  }
  function reshuffle(s) {
    if (!s.deck.length && s.discard.length) { s.deck = shuffle(s, s.discard); s.discard = []; }
  }
  function drawOne(s) {
    if (!s.deck.length) reshuffle(s);
    return s.deck.pop() || null;
  }
  function draw(s, p, n) {
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      const c = drawOne(s);
      if (!c) { p.cash += 50; emit(s, {t: 'scraps', id: p.id, n: 50}, `${p.name} dumpster-dives for ${money(50)}. The deck is bare.`); continue; }
      if (p.hand.length >= CONFIG.handLimit) {
        s.discard.push(c);
        p.cash += CONFIG.scraps;
        emit(s, {t: 'scraps', id: p.id, n: CONFIG.scraps}, `${p.name}'s hand is full, so a card goes to the pawn shop for ${money(CONFIG.scraps)}.`);
      } else { p.hand.push(c); drawn++; }
    }
    return drawn;
  }

  // ---------- money and statuses ----------
  function lose(s, p, n, from, def, kind = 'hit') {
    if (n <= 0) return 0;
    p.cash -= n;
    p.stats.taken += n;
    if (from && from !== p) from.stats.dealt += n;
    return n;
  }

  function checkBankrupt(s) {
    const down = s.players.filter(p => !p.out && p.cash <= 0);
    for (const p of down) {
      p.out = true;
      p.bankruptAt = s.clock;
      p.debts = [];
      s.discard.push(...p.hand, ...p.assets);
      p.hand = []; p.assets = [];
      emit(s, {t: 'bankrupt', id: p.id}, `${p.name} is BANKRUPT. Please step away from the economy.`);
    }
    if (down.length) s.pendingBankrupt = true;
    const left = alive(s);
    if (left.length <= 1) {
      s.over = true;
      let winners = left;
      if (!left.length) {
        const best = Math.max(...down.map(p => p.cash));
        winners = down.filter(p => p.cash === best);
        for (const p of winners) p.out = false;
      }
      s.winners = winners.map(p => p.id);
      emit(s, {t: 'over', winners: s.winners}, winners.length > 1 ? `${winners.map(p => p.name).join(' and ')} are exactly as broke as each other. Everybody wins!` : `${winners[0].name} is the last one solvent. Lunch is on ${winners[0].name}.`);
    }
    return down.length > 0;
  }

  // ---------- attack effects ----------
  // Applies one attack's fx to `t` on behalf of `a`. mult scales money (reduce, reflect). Returns notes for the log.
  function applyFx(s, a, t, def, fxList, mult, reflected = false) {
    const inf = inflation(s), vars = {a: a.name, t: t.name};
    const armor = Math.pow(0.85, perk(t, 'armor15'));
    let main = 0, backfire = false;
    const money_ = n => r5(n * inf * mult * armor);
    for (const op of fxList) {
      if (backfire) break;
      switch (op.op) {
        case 'dmg': case 'steal': case 'pct': case 'stealPct': {
          const base = op.op === 'dmg' || op.op === 'steal' ? money_(op.n) : Math.min(r5(Math.max(0, t.cash) * op.pct / 100 * mult * armor), money_(op.max));
          const take = op.op === 'steal' || op.op === 'stealPct' ? Math.min(base, Math.max(0, t.cash)) : base;
          const got = lose(s, t, take, a);
          if (op.op === 'steal' || op.op === 'stealPct') { a.cash += got; a.stats.stolen += got; emit(s, {t: 'steal', id: t.id, from: a.id, n: got, card: def.id}); }
          else emit(s, {t: 'hit', id: t.id, from: a.id, n: got, card: def.id});
          main = Math.max(main, got);
          break;
        }
        case 'dot': {
          const n = money_(op.n);
          t.debts.push({n, left: op.turns, name: def.name, from: a.id});
          emit(s, {t: 'status', id: t.id, kind: 'debt', n, turns: op.turns, card: def.id});
          main = Math.max(main, n);
          break;
        }
        case 'wreck': {
          for (let i = 0; i < op.n && t.assets.length; i++) {
            const gone = t.assets.splice(Math.floor(s.random() * t.assets.length), 1)[0];
            s.discard.push(gone);
            emit(s, {t: 'wreck', id: t.id, asset: gone.id, from: a.id}, `${t.name} loses ${defOf(gone).name}. It was a good one, too.`);
          }
          break;
        }
        case 'seize': {
          if (!t.assets.length) break;
          t.assets.sort((x, y) => (defOf(y).income || 0) - (defOf(x).income || 0));
          const prize = t.assets.shift();
          if (a.assets.length < CONFIG.maxAssets && !a.out) { a.assets.push(prize); emit(s, {t: 'wreck', id: t.id, asset: prize.id, from: a.id, seized: true}, `${a.name} walks off with ${t.name}'s ${defOf(prize).name}.`); }
          else { s.discard.push(prize); emit(s, {t: 'wreck', id: t.id, asset: prize.id, from: a.id}, `${t.name}'s ${defOf(prize).name} gets shredded by ${a.name}.`); }
          break;
        }
        case 'discard': {
          for (let i = 0; i < op.n && t.hand.length; i++) s.discard.push(t.hand.splice(Math.floor(s.random() * t.hand.length), 1)[0]);
          emit(s, {t: 'status', id: t.id, kind: 'discard', n: op.n});
          break;
        }
        case 'freeze': t.frozen = true; emit(s, {t: 'status', id: t.id, kind: 'freeze'}); break;
        case 'gamble': {
          if (s.random() < op.chance) {
            const got = lose(s, a, op.n, null);
            emit(s, {t: 'hit', id: a.id, from: a.id, n: got, card: def.id, backfire: true}, `It BACKFIRES! ${a.name} loses ${money(got)} instead.`);
            backfire = true;
          }
          break;
        }
        case 'recoil': { const got = lose(s, a, op.n, null); emit(s, {t: 'hit', id: a.id, from: a.id, n: got, card: def.id, recoil: true}); break; }
        case 'gainSelf': if (!reflected) { a.cash += op.n; emit(s, {t: 'gain', id: a.id, n: op.n}); } break;
        case 'drawSelf': if (!reflected) draw(s, a, op.n); break;
      }
    }
    return {main, backfire};
  }

  function describeTarget(def, a, t, main) {
    return fill(def.quip || '{t} is not having a good time.', {a: a.name, t: t.name, n: money(main)});
  }

  // ---------- turn flow ----------
  function nextPlayer(s) {
    for (let i = 1; i <= s.order.length; i++) {
      const idx = (s.turn + i) % s.order.length;
      const p = player(s, s.order[idx]);
      if (!p.out) { if (idx <= s.turn || s.turn < 0) startRound(s); s.turn = idx; return p; }
    }
  }

  function startRound(s) {
    s.round++;
    emit(s, {t: 'round', n: s.round}, `Round ${s.round}.`);
    s.era = era(s);
    if (s.era >= CONFIG.eventFrom) revealEvent(s);
  }

  function revealEvent(s) {
    if (!s.eventDeck.length) s.eventDeck = shuffle(s, s.eventDiscard.splice(0));
    const inst = s.eventDeck.pop(), def = defOf(inst);
    s.eventDiscard.push(inst);
    s.event = {id: def.id, round: s.round};
    const living_ = alive(s);
    let targets = living_;
    if (def.scope === 'richest') { const top = Math.max(...living_.map(p => p.cash)); targets = living_.filter(p => p.cash === top).slice(0, 1); }
    if (def.scope === 'poorest') { const low = Math.min(...living_.map(p => p.cash)); targets = living_.filter(p => p.cash === low).slice(0, 1); }
    emit(s, {t: 'event', card: def.id}, `MARKET NEWS: ${def.name}. ${fill(def.quip, {a: 'The market', t: 'everyone', n: ''})}`);
    for (const op of def.fx) {
      for (const p of targets) {
        if (op.op === 'dmg') emit(s, {t: 'hit', id: p.id, n: lose(s, p, op.n, null), card: def.id, event: true});
        else if (op.op === 'pct') emit(s, {t: 'hit', id: p.id, n: lose(s, p, Math.min(r5(Math.max(0, p.cash) * op.pct / 100), op.max), null), card: def.id, event: true});
        else if (op.op === 'gainSelf') { p.cash += op.n; emit(s, {t: 'gain', id: p.id, n: op.n, event: true}); }
        else if (op.op === 'discard') for (let i = 0; i < op.n && p.hand.length; i++) s.discard.push(p.hand.splice(Math.floor(s.random() * p.hand.length), 1)[0]);
      }
      if (op.op === 'transfer') {
        const rich = living_.reduce((x, y) => (y.cash > x.cash ? y : x)), poor = living_.reduce((x, y) => (y.cash < x.cash ? y : x));
        if (rich !== poor) { const n = Math.min(op.n, Math.max(0, rich.cash - 1)); rich.cash -= n; poor.cash += n; emit(s, {t: 'steal', id: rich.id, from: poor.id, n, event: true}); }
      }
      if (op.op === 'inflate') { s.inflationBonus += op.n; emit(s, {t: 'inflation', value: inflation(s)}); }
    }
    checkBankrupt(s);
  }

  function startTurn(s) {
    const p = nextPlayer(s);
    if (!p) return;
    s.current = p.id;
    if (s.over || p.out) { s.phase = 'resolve'; s.t = CONFIG.beat.bankrupt; s.after = 'turnover'; return; } // a market event ended it
    p.thinkAt = s.clock + between(s, CONFIG.cpuThink) * 0.6;
    const e = era(s);
    if (e !== s.era) {
      s.era = e;
      if (e >= CONFIG.inflationFrom) emit(s, {t: 'inflation', value: inflation(s), era: e}, `Era ${e}: inflation is now ${inflation(s).toFixed(2)}x. Everything costs more, especially pain.`);
      if (e === CONFIG.auditFrom) emit(s, {t: 'audit', n: audit(s)}, 'THE GREAT AUDIT begins. Everybody pays up, every payday, forever.');
    }
    payday(s, p);
    s.phase = 'payday';
    s.t = CONFIG.beat.payday;
    emit(s, {t: 'turn', id: p.id, round: s.round}, `${p.name}'s turn.`);
  }

  function payday(s, p) {
    const gain = income(s, p);
    p.cash += gain;
    emit(s, {t: 'payday', id: p.id, n: gain});
    for (const d of p.debts) {
      lose(s, p, d.n, null);
      d.left--;
      emit(s, {t: 'hit', id: p.id, n: d.n, debt: true, card: d.name}, `${p.name} pays ${money(d.n)} on "${d.name}".`);
    }
    p.debts = p.debts.filter(d => d.left > 0);
    const owed = audit(s);
    if (owed) { lose(s, p, owed, null); emit(s, {t: 'hit', id: p.id, n: owed, audit: true}, `The auditors take ${money(owed)} from ${p.name}.`); }
    const poorest = alive(s).length > 2 && alive(s).every(q => q === p || q.cash > p.cash);
    const more = CONFIG.draw + perk(p, 'draw1') + (poorest && s.round > 2 ? 1 : 0);
    draw(s, p, more);
    emit(s, {t: 'draw', id: p.id, n: more});
    p.plays = CONFIG.plays + perk(p, 'play1') - (p.frozen ? 1 : 0);
    p.playsLeft = Math.max(1, p.plays);
    p.frozen = false;
    p.peek = null;
    p.autoTurn = p.auto;
    s.mainLeft = (s.round <= 2 ? CONFIG.mainTime[0] : CONFIG.mainTime[1]);
  }

  // ---------- commands ----------
  const err = error => ({ok: false, error});

  function validTargets(s, p, def) {
    return alive(s).filter(q => q !== p);
  }

  function affordable(p, cost) { return p.cash - cost >= 1; }

  function canPlay(s, p, inst) {
    const def = defOf(inst);
    if (!['attack', 'asset', 'utility'].includes(def.type)) return 'Only on defense';
    if (!affordable(p, def.cost)) return def.cost ? 'Costs ' + money(def.cost) : 'Too broke';
    if (def.type === 'asset' && p.assets.length >= CONFIG.maxAssets) return 'Asset slots full';
    if (def.type === 'utility' && def.fx.some(f => f.op === 'cleanse') && !p.debts.length && !p.frozen && def.fx.length === 1) return 'Nothing to clear';
    return '';
  }

  function needsTarget(def) {
    return (def.type === 'attack' && def.target === 'one') || (def.type === 'utility' && def.target === 'one');
  }

  function command(s, id, cmd) {
    const p = player(s, id);
    if (!p || !cmd || s.over) return err('not playing');
    if (p.human || p.auto) { p.missed = 0; p.auto = false; p.autoTurn = false; }
    if (cmd.t === 'end') {
      if (s.phase !== 'main' || s.current !== id) return err('not your turn');
      p.playsLeft = 0;
      endMain(s);
      return {ok: true};
    }
    if (cmd.t === 'play') {
      if (s.phase !== 'main' || s.current !== id) return err('not your turn');
      if (p.playsLeft <= 0) return err('no plays left');
      const idx = p.hand.findIndex(c => c.uid === cmd.uid);
      if (idx < 0) return err('no such card');
      const why = canPlay(s, p, p.hand[idx]);
      if (why) return err(why);
      const def = defOf(p.hand[idx]);
      let target = cmd.target ? player(s, cmd.target) : null;
      if (needsTarget(def) && (!target || target.out || target === p)) return err('pick a target');
      playCard(s, p, idx, target);
      return {ok: true};
    }
    if (cmd.t === 'respond') {
      const w = s.window;
      if (s.phase !== 'window' || !w) return err('nothing to answer');
      const slot = w.targets.find(t => t.id === id);
      if (!slot || slot.done) return err('not your window');
      if (cmd.uid !== undefined && cmd.uid !== null) {
        const inst = p.hand.find(c => c.uid === cmd.uid);
        if (!inst) return err('no such card');
        const why = defenseProblem(s, p, inst, w);
        if (why) return err(why);
        const def = defOf(inst);
        let target = null;
        if (def.fx.some(f => f.op === 'redirect')) {
          target = cmd.target ? player(s, cmd.target) : null;
          if (!target || target.out || target === p || target.id === w.attacker) return err('pick who gets it');
        }
        slot.choice = {uid: inst.uid, target: target?.id};
      }
      slot.done = true;
      return {ok: true};
    }
    return err('unknown command');
  }

  function defenseProblem(s, p, inst, w) {
    const def = defOf(inst), att = w.def;
    if (def.type !== 'defense') return 'Not a defense';
    if (!affordable(p, def.cost)) return 'Too broke';
    const tags = att.tags || [];
    if (!def.answers.includes('any') && !def.answers.some(a => tags.includes(a))) return 'Wrong kind of attack';
    if (def.fx.some(f => f.op === 'redirect') && !alive(s).some(q => q !== p && q.id !== w.attacker)) return 'No one to pass it to';
    return '';
  }

  function playCard(s, p, idx, target) {
    const inst = p.hand.splice(idx, 1)[0], def = defOf(inst);
    p.cash -= def.cost;
    p.playsLeft--;
    p.stats.plays++;
    p.stats.cardsPlayed[def.id] = (p.stats.cardsPlayed[def.id] || 0) + 1;
    s.discard.push(inst);
    if (def.type === 'asset') {
      s.discard.pop();
      p.assets.push(inst);
      emit(s, {t: 'asset', id: p.id, card: def.id, cost: def.cost}, `${p.name} buys ${def.name}. Capitalism!`);
      return afterPlay(s, p);
    }
    if (def.type === 'utility') return playUtility(s, p, def, target);
    // attack
    let targets;
    if (def.target === 'all') targets = alive(s).filter(q => q !== p);
    else if (def.target === 'richest') {
      const others = alive(s).filter(q => q !== p), top = Math.max(...others.map(q => q.cash));
      targets = [pick(s, others.filter(q => q.cash === top))];
    } else targets = [target];
    emit(s, {t: 'play', id: p.id, card: def.id, targets: targets.map(q => q.id), cost: def.cost}, `${p.name} plays ${def.name} on ${targets.length > 1 ? 'everybody' : targets[0].name}!`);
    s.phase = 'window';
    s.window = {attacker: p.id, def, targets: targets.map(q => ({id: q.id, done: false, choice: null, at: s.clock + between(s, q.respond || CONFIG.cpuRespond)})), t: CONFIG.windowTime, spent: 0};
    for (const slot of s.window.targets) {
      const q = player(s, slot.id);
      if (!q.hand.some(c => !defenseProblem(s, q, c, s.window))) slot.done = true;
    }
    s.t = CONFIG.windowTime;
  }

  function playUtility(s, p, def, target) {
    emit(s, {t: 'play', id: p.id, card: def.id, targets: target ? [target.id] : [p.id], cost: def.cost}, `${p.name} plays ${def.name}.`);
    for (const op of def.fx) {
      switch (op.op) {
        case 'gainSelf': p.cash += op.n; emit(s, {t: 'gain', id: p.id, n: op.n}, fill(def.quip, {a: p.name, t: p.name, n: money(op.n)})); break;
        case 'drawSelf': draw(s, p, op.n); emit(s, {t: 'draw', id: p.id, n: op.n}); break;
        case 'cleanse': p.debts = []; p.frozen = false; emit(s, {t: 'status', id: p.id, kind: 'cleanse'}, fill(def.quip, {a: p.name, t: p.name})); break;
        case 'plays': p.playsLeft += op.n; break;
        case 'peek': if (target) { p.peek = {of: target.id, hand: target.hand.map(c => c.id)}; emit(s, {t: 'status', id: p.id, kind: 'peek', of: target.id}, `${p.name} peeks at ${target.name}'s hand. Rude, but legal.`); } break;
        case 'loan': p.cash += op.n; p.debts.push({n: op.repay, left: op.turns, name: def.name, from: p.id}); emit(s, {t: 'gain', id: p.id, n: op.n}, fill(def.quip, {a: p.name, t: p.name, n: money(op.n)})); break;
        case 'give': if (target) { const n = Math.min(op.n, Math.max(0, p.cash - 1)); p.cash -= n; target.cash += n; emit(s, {t: 'steal', id: p.id, from: target.id, n, gift: true}, fill(def.quip, {a: p.name, t: target.name, n: money(n)})); } break;
        default: {
          // A mild attack with no response window.
          const targets = def.target === 'all' ? alive(s).filter(q => q !== p) : target ? [target] : [];
          for (const t of targets) { const res = applyFx(s, p, t, def, [op], 1); if (def.quip && res.main) emit(s, {t: 'quip'}, fill(def.quip, {a: p.name, t: t.name, n: money(res.main)})); }
        }
      }
    }
    afterPlay(s, p);
  }

  function afterPlay(s, p) {
    const over = checkBankrupt(s);
    s.phase = 'resolve';
    s.t = over ? CONFIG.beat.bankrupt : 0.9;
    s.pendingBankrupt = false;
    s.after = 'main';
  }

  function closeWindow(s) {
    const w = s.window, a = player(s, w.attacker), def = w.def;
    s.window = null;
    for (const slot of w.targets) {
      const t = player(s, slot.id);
      if (t.out || a.out) continue;
      resolveOne(s, a, t, def, slot.choice);
    }
    afterPlay(s, a);
    s.t = s.over || s.players.some(q => q.out && q.bankruptAt === s.clock) ? CONFIG.beat.bankrupt : CONFIG.beat.resolve;
  }

  function resolveOne(s, a, t, def, choice) {
    let mult = 1, victim = t, fx = def.fx, reflected = false;
    const thorn = perk(t, 'thorns20');
    // An earlier slot of an area attack may have discarded this card or drained the cash for it.
    const at = choice ? t.hand.findIndex(c => c.uid === choice.uid) : -1;
    if (at >= 0 && t.cash - defOf(t.hand[at]).cost < 1) choice = null;
    else if (at < 0) choice = null;
    if (choice) {
      const inst = t.hand.splice(at, 1)[0], d = defOf(inst);
      s.discard.push(inst);
      t.cash -= d.cost;
      t.stats.defended++;
      t.stats.cardsPlayed[d.id] = (t.stats.cardsPlayed[d.id] || 0) + 1;
      emit(s, {t: 'defend', id: t.id, card: d.id, vs: a.id, cost: d.cost}, `${t.name} answers with ${d.name}!`);
      for (const op of d.fx) {
        if (op.op === 'gainSelf') { t.cash += op.n; emit(s, {t: 'gain', id: t.id, n: op.n}); }
        else if (op.op === 'drawSelf') draw(s, t, op.n);
      }
      const prim = d.fx.find(f => ['block', 'reduce', 'reflect', 'redirect', 'counter', 'dodge'].includes(f.op));
      const blocked = (why, extra) => emit(s, {t: 'block', id: t.id, from: a.id, card: d.id, kind: why, ...extra}, fill(d.quip, {a: a.name, t: t.name, n: ''}));
      if (prim?.op === 'block') { blocked('block'); return; }
      if (prim?.op === 'dodge') {
        if (s.random() < prim.chance) { blocked('dodge'); return; }
        emit(s, {t: 'status', id: t.id, kind: 'dodgeFail'}, `${t.name} tries to dodge and trips over their own shoelaces.`);
      }
      if (prim?.op === 'counter') {
        blocked('counter');
        const got = Math.min(prim.n, Math.max(0, a.cash));
        a.cash -= got; t.cash += got; a.stats.taken += got; t.stats.stolen += got;
        emit(s, {t: 'steal', id: a.id, from: t.id, n: got, counter: true});
        return;
      }
      if (prim?.op === 'reduce') { mult = 1 - prim.pct / 100; emit(s, {t: 'block', id: t.id, from: a.id, card: d.id, kind: 'reduce', pct: prim.pct}, fill(d.quip, {a: a.name, t: t.name, n: ''})); }
      if (prim?.op === 'reflect') {
        emit(s, {t: 'reflect', id: t.id, from: a.id, card: d.id}, fill(d.quip, {a: a.name, t: t.name, n: ''}));
        const res = applyFx(s, t, a, def, def.fx, prim.pct / 100, true);
        if (res.main) emit(s, {t: 'quip'}, describeTarget(def, t, a, res.main));
        return;
      }
      if (prim?.op === 'redirect') {
        const next = player(s, choice.target);
        if (next && !next.out) {
          emit(s, {t: 'redirect', id: t.id, from: a.id, to: next.id, card: d.id}, `${t.name} flings it at ${next.name} instead!`);
          const res = applyFx(s, a, next, def, def.fx, 1);
          if (res.main) emit(s, {t: 'quip'}, describeTarget(def, a, next, res.main));
          return;
        }
      }
    }
    if (thorn) { const got = lose(s, a, 20 * thorn, null); emit(s, {t: 'hit', id: a.id, from: t.id, n: got, thorns: true}, `${a.name} pays ${money(got)} in thorns for picking on ${t.name}.`); }
    const res = applyFx(s, a, victim, def, fx, mult);
    if (res.main && !res.backfire) emit(s, {t: 'quip'}, describeTarget(def, a, victim, res.main));
  }

  function endMain(s) {
    s.phase = 'endturn';
    s.t = CONFIG.beat.endturn;
  }

  // ---------- step ----------
  function step(s, dt) {
    s.events = [];
    if (s.over && s.phase === 'over') return s.events;
    s.clock += dt;
    s.t -= dt;
    const cur = s.current ? player(s, s.current) : null;
    switch (s.phase) {
      case 'deal': if (s.t <= 0) startTurn(s); break;
      case 'payday':
        if (s.t <= 0) { if (checkBankrupt(s)) { s.phase = 'resolve'; s.t = CONFIG.beat.bankrupt; s.after = 'turnover'; } else s.phase = 'main'; }
        break;
      case 'main': mainStep(s, cur, dt); break;
      case 'window': windowStep(s, dt); break;
      case 'resolve':
        if (s.t <= 0) {
          if (s.over) { s.phase = 'over'; break; }
          if (s.after === 'turnover' || cur.out) { s.after = null; endMain(s); }
          else if (cur.playsLeft <= 0) endMain(s);
          else s.phase = 'main';
        }
        break;
      case 'endturn': if (s.t <= 0) startTurn(s); break;
    }
    return s.events;
  }

  function mainStep(s, p, dt) {
    s.mainLeft -= dt;
    const bot = p.cpu || p.auto || p.autoTurn;
    if (!bot && p.timed && s.mainLeft <= 0) {
      p.missed++;
      p.autoTurn = true;
      if (p.missed >= 2) p.auto = true;
      emit(s, {t: 'status', id: p.id, kind: 'afk'}, `${p.name} is staring into the void. A CPU takes over.`);
    }
    if (bot && s.clock >= p.thinkAt) {
      const move = chooseMain(s, p);
      p.thinkAt = s.clock + between(s, p.think || CONFIG.cpuThink);
      if (!move) { p.playsLeft = 0; endMain(s); }
      else playCard(s, p, p.hand.findIndex(c => c.uid === move.uid), move.target ? player(s, move.target) : null);
    }
  }

  function windowStep(s, dt) {
    const w = s.window;
    w.spent += dt;
    for (const slot of w.targets) {
      if (slot.done) continue;
      const q = player(s, slot.id);
      const bot = q.cpu || q.auto;
      if (bot && s.clock >= slot.at) {
        const pickIt = chooseDefense(s, q, w);
        slot.choice = pickIt;
        slot.done = true;
      } else if (!bot && q.timed && s.t <= 0) {
        q.missed++;
        if (q.missed >= 2) q.auto = true;
        slot.done = true;
      } else if (!bot && !q.timed && s.clock >= slot.at) {
        slot.choice = chooseDefense(s, q, w);
        slot.done = true;
      }
    }
    if (w.targets.every(t => t.done) && w.spent >= CONFIG.beat.windowMin || s.t <= 0) {
      w.targets.forEach(t => { t.done = true; });
      closeWindow(s);
    }
  }

  // ---------- CPU brain ----------
  function estimate(s, a, t, def) {
    // How many dollars of pain this attack is worth against t (rough, for bots).
    const inf = inflation(s);
    let v = 0;
    for (const op of def.fx) {
      switch (op.op) {
        case 'dmg': v += op.n * inf; break;
        case 'pct': v += Math.min(t.cash * op.pct / 100, op.max * inf); break;
        case 'steal': v += op.n * inf * 1.8; break;
        case 'stealPct': v += Math.min(t.cash * op.pct / 100, op.max * inf) * 1.8; break;
        case 'dot': v += op.n * inf * op.turns * 0.7; break;
        case 'wreck': v += t.assets.length ? 160 * Math.min(op.n, t.assets.length) : 0; break;
        case 'seize': v += t.assets.length && a.assets.length < CONFIG.maxAssets ? 320 : t.assets.length ? 160 : 0; break;
        case 'discard': v += 35 * Math.min(op.n, t.hand.length); break;
        case 'freeze': v += 70; break;
        case 'gamble': v -= op.chance * (op.n + 150); break;
        case 'recoil': v -= op.n; break;
        case 'gainSelf': v += op.n; break;
        case 'drawSelf': v += 40 * op.n; break;
      }
    }
    return v;
  }

  const PROFILE = {
    balanced: {kill: 1, greed: 1, defend: 1, build: 1, bias: 'leader'},
    aggro: {kill: 1.6, greed: 1.1, defend: 0.7, build: 0.6, bias: 'weak'},
    turtle: {kill: 0.7, greed: 0.8, defend: 1.5, build: 1.6, bias: 'leader'},
    greedy: {kill: 0.9, greed: 1.5, defend: 1, build: 1.1, bias: 'rich'},
    random: {kill: 0, greed: 0, defend: 0.5, build: 0.3, bias: 'random'},
  };

  function chooseMain(s, p) {
    const prof = PROFILE[p.profile] || PROFILE.balanced;
    const others = alive(s).filter(q => q !== p);
    const options = [];
    const reserve = 220 + (p.debts.length ? 100 : 0);
    for (const inst of p.hand) {
      const def = defOf(inst);
      if (canPlay(s, p, inst) || def.type === 'defense') continue;
      const left = p.cash - def.cost;
      if (def.type === 'attack') {
        const choices = def.target === 'one' ? others : [others[0]];
        for (const t of choices) {
          let value = estimate(s, p, t, def) * prof.greed - def.cost * 0.9;
          if (def.target === 'all') value = others.reduce((n, q) => n + estimate(s, p, q, def), 0) * prof.greed - def.cost * 0.9;
          if (def.target === 'richest') value = estimate(s, p, others.reduce((x, y) => (y.cash > x.cash ? y : x)), def) * prof.greed - def.cost * 0.9;
          const killing = t && value > 0 && t.cash <= estimate(s, p, t, def);
          if (killing) value += 400 * prof.kill;
          if (prof.bias === 'leader' && t) value += (t.cash - p.cash) * 0.08;
          if (prof.bias === 'weak' && t) value += (1000 - t.cash) * 0.12;
          if (prof.bias === 'rich' && t) value += t.cash * 0.1;
          if (prof.bias === 'random') value = 50 + s.random() * 100;
          if (left < reserve && !killing) value -= (reserve - left) * 1.5;
          if (def.target === 'one' ? true : false) { /* single-target choice recorded below */ }
          options.push({uid: inst.uid, target: def.target === 'one' ? t.id : undefined, value});
        }
      } else if (def.type === 'asset') {
        const turnsLeft = Math.max(3, 9 - era(s)) * 0.9;
        let value = ((def.income || 0) * turnsLeft + (def.perk ? 140 : 0)) * prof.build - def.cost;
        if (left < reserve) value -= (reserve - left);
        options.push({uid: inst.uid, value: value * 0.9});
      } else if (def.type === 'utility') {
        let value = 0;
        for (const op of def.fx) {
          if (op.op === 'gainSelf') value += op.n;
          else if (op.op === 'drawSelf') value += 45 * op.n;
          else if (op.op === 'cleanse') value += p.debts.reduce((n, d) => n + d.n * d.left, 0) + (p.frozen ? 40 : 0);
          else if (op.op === 'plays') value += p.hand.filter(h => !canPlay(s, p, h) && defOf(h).type === 'attack').length > 1 ? 120 : 0;
          else if (op.op === 'loan') value += p.cash < 450 ? op.n - op.repay * op.turns * 0.9 + 140 : -80;
          else if (op.op === 'peek') value += 30;
          else if (op.op === 'give') value += -op.n + 20;
          else value += others.reduce((n, q) => n + estimate(s, p, q, {fx: [op]}), 0) * 0.5;
        }
        value -= def.cost;
        const t = def.target === 'one' ? pick(s, others) : undefined;
        options.push({uid: inst.uid, target: t?.id, value});
      }
    }
    options.sort((x, y) => y.value - x.value);
    const best = options[0];
    if (p.profile === 'random' && options.length) return pick(s, options);
    return best && best.value > 15 ? best : null;
  }

  function chooseDefense(s, q, w) {
    const prof = PROFILE[q.profile] || PROFILE.balanced;
    const att = player(s, w.attacker), est = estimate(s, att, q, w.def) * (w.def.target === 'all' ? 0.9 : 1);
    let best = null;
    for (const inst of q.hand) {
      const d = defOf(inst);
      if (defenseProblem(s, q, inst, w)) continue;
      const prim = d.fx.find(f => ['block', 'reduce', 'reflect', 'redirect', 'counter', 'dodge'].includes(f.op));
      let value = 0, target;
      switch (prim.op) {
        case 'block': value = est; break;
        case 'dodge': value = est * prim.chance; break;
        case 'reduce': value = est * prim.pct / 100; break;
        case 'counter': value = est + Math.min(prim.n, att.cash); break;
        case 'reflect': value = est + est * prim.pct / 100 * 0.8; break;
        case 'redirect': {
          const choices = alive(s).filter(o => o !== q && o.id !== att.id);
          target = choices.reduce((x, y) => (y.cash > x.cash ? y : x), choices[0]);
          value = est * 0.9; break;
        }
      }
      for (const op of d.fx) if (op.op === 'gainSelf') value += op.n; else if (op.op === 'drawSelf') value += 40 * op.n;
      value = value * prof.defend - d.cost;
      // Save the premium cards for premium attacks, and never go bust paying for a defense.
      if (est < 60 && d.rarity !== 'common') value -= 100;
      if (!best || value > best.value) best = {uid: inst.uid, target: target?.id, value};
    }
    return best && best.value > 25 ? {uid: best.uid, target: best.target} : null;
  }

  function setAuto(s, id, on) {
    const p = player(s, id);
    if (p) { p.auto = Boolean(on); if (!on) { p.missed = 0; p.autoTurn = false; } }
  }

  // ---------- views ----------
  function cardView(inst) {
    const d = defOf(inst);
    return {uid: inst.uid, id: d.id, name: d.name, type: d.type, rarity: d.rarity, cost: d.cost, icon: d.icon, flavor: d.flavor, text: rulesText(d), short: brief(d),
      tags: d.tags || d.answers || [], target: d.target || null};
  }
  const secs = x => Math.max(0, Math.ceil(x));

  function publicPlayer(p) {
    return {id: p.id, name: p.name, color: p.color, cash: p.cash, hand: p.hand.length, out: p.out, auto: p.auto || p.autoTurn, cpu: p.cpu,
      assets: p.assets.map(a => ({id: a.id, uid: a.uid, name: defOf(a).name, icon: defOf(a).icon, income: defOf(a).income, perk: defOf(a).perk || null})),
      debts: p.debts.map(d => ({n: d.n, left: d.left, name: d.name})), frozen: p.frozen, income: income({clock: 0, ...{}}, p) && 0};
  }

  function view(s) {
    const w = s.window;
    return {
      phase: s.phase, round: s.round, era: era(s), clock: Math.round(s.clock), current: s.current, over: s.over, winners: s.winners,
      inflation: Math.round(inflation(s) * 100) / 100, living: living(s), audit: audit(s), event: s.event ? cardView({uid: 0, id: s.event.id}) : null,
      secs: s.phase === 'main' ? secs(s.mainLeft) : s.phase === 'window' ? secs(s.t) : 0,
      players: s.players.map(p => ({...publicPlayer(p), income: income(s, p), playsLeft: p.id === s.current ? p.playsLeft : 0})),
      window: w ? {attacker: w.attacker, card: cardView({uid: 0, id: w.def.id}), targets: w.targets.map(t => ({id: t.id, done: t.done}))} : null,
      deck: s.deck.length, log: s.log.slice(-40),
    };
  }

  function lens(s, id) {
    const p = player(s, id), cur = s.current ? player(s, s.current) : null, w = s.window;
    if (!p) return null;
    const mine = s.current === id;
    const out = {
      phase: s.over ? 'over' : 'play', id, round: s.round, era: era(s), inflation: Math.round(inflation(s) * 100) / 100, over: s.over, won: s.winners.includes(id),
      me: {id, name: p.name, color: p.color, cash: p.cash, out: p.out, auto: p.auto || p.autoTurn, debts: p.debts.map(d => ({n: d.n, left: d.left, name: d.name})), frozen: p.frozen,
        assets: p.assets.map(a => ({...cardView(a)})), income: income(s, p), assetSlots: CONFIG.maxAssets},
      hand: p.hand.map(inst => ({...cardView(inst), why: s.phase === 'main' && mine ? canPlay(s, p, inst) : (defOf(inst).type === 'defense' ? '' : 'Not your turn')})),
      turn: {id: s.current, name: cur?.name, mine, phase: s.phase, secs: s.phase === 'main' ? secs(s.mainLeft) : 0, playsLeft: mine ? p.playsLeft : 0},
      players: s.players.map(q => ({id: q.id, name: q.name, color: q.color, cash: q.cash, hand: q.hand.length, out: q.out, assets: q.assets.length, debts: q.debts.length, frozen: q.frozen})),
      peek: p.peek ? {of: p.peek.of, name: player(s, p.peek.of)?.name, hand: p.peek.hand.map(cid => cardView({uid: 0, id: cid}))} : null,
      window: null, log: s.log.slice(-4), event: s.event ? s.event.id : null,
    };
    out.targets = alive(s).filter(q => q !== p).map(q => ({id: q.id, name: q.name, color: q.color, cash: q.cash}));
    if (s.phase === 'window' && w) {
      const slot = w.targets.find(t => t.id === id);
      const defenses = slot && !slot.done ? p.hand.filter(c => !defenseProblem(s, p, c, w)).map(c => ({...cardView(c), redirect: defOf(c).fx.some(f => f.op === 'redirect')})) : [];
      out.window = {from: w.attacker, fromName: player(s, w.attacker).name, card: cardView({uid: 0, id: w.def.id}), you: Boolean(slot), answered: Boolean(slot?.done), secs: secs(s.t), defenses,
        redirectTo: alive(s).filter(q => q !== p && q.id !== w.attacker).map(q => ({id: q.id, name: q.name, color: q.color})), est: slot ? Math.round(estimate(s, player(s, w.attacker), p, w.def) / 5) * 5 : 0};
    }
    return out;
  }

  const api = {CONFIG, CARDS, EVENTS, DEFS, create, step, command, setAuto, lens, view, rulesText, brief, estimate, inflation, era, income, living, audit, canPlay, alive, PROFILE};
  if (typeof module !== 'undefined') module.exports = api; else window.bankrupt = api;
})();

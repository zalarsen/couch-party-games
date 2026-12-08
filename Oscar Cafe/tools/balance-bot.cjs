'use strict';
// Plays the whole Oscar's Cat Cafe campaign with a scripted two-player crew and prints
// stars, earnings and missed orders per shift, to check difficulty after a balance change.
// Usage: node "Oscar Cafe/tools/balance-bot.cjs" "Oscar Cafe/simulation.js" <newcomer|casual|average|skilled> [seeds]
// Set AH=1 to also play the six After Hours shifts. Set PACE=relaxed|standard|expert (standard by default).
// Set PACING=1 to only print what share of upgrades, decor and recipes is open by chapter (and fail if it is not spread out). The bot knows every answer; profiles add
// slower actions and mistakes, so treat results as a relative guide, not real player data.
const {readFileSync} = require('node:fs');
const {runInThisContext} = require('node:vm');
runInThisContext(readFileSync(process.argv[2], 'utf8'));
const {createCafe, menu, shiftFor, shopItems, workFor, medals, orbitPeriod, trailMaps, chapterFor} = globalThis.oscarCafe;

const profiles = {
  // seconds per action, error chance per action, reaction delay before a new decision
  newcomer: {speed: 2.0, err: 0.22, react: 1.5, careDelay: 2.2},
  casual: {speed: 1.45, err: 0.16, react: 1.0, careDelay: 1.6},
  average: {speed: 1.15, err: 0.10, react: .7, careDelay: 1.2},
  skilled: {speed: .85, err: 0.05, react: .45, careDelay: .9},
};
const profile = profiles[process.argv[3] ?? 'average'];
if (process.env.PACING) {
  const {availability} = globalThis.oscarCafe;
  const checks = [[1, .2], [3, .45], [6, .75], [9, .92], [12, 1]];
  let ok = true;
  console.log('Open by the end of chapter:  upgrades  decor  recipes  renovations');
  for (const [chapter, ceiling] of checks) {
    const open = availability(chapter * 4 - 1);
    const line = [open.upgrades, open.decor, open.recipes, open.renovations].map(x => (x * 100).toFixed(0).padStart(5) + '%').join('  ');
    console.log(('Chapter ' + chapter).padEnd(28), line);
    if (chapter < 12 && Math.max(open.upgrades, open.decor, open.recipes) > ceiling) ok = false;
    if (chapter === 12 && Math.min(open.upgrades, open.decor, open.recipes) < 1) ok = false;
  }
  console.log(ok ? 'Pacing OK: unlocks are spread across the campaign.' : 'Pacing FAILED: too much opens too early.');
  process.exit(ok ? 0 : 1);
}
const seeds = Number(process.argv[4] ?? 4);
const shopOrder = [4, 0, 1, 2, 13, 5, 3, 8, 9, 6, 7, 10, 11, 12];

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const baseCost = {ingredient: 1.1, pack: 1.2, pour: 2.2, fizz: 1.6, brew: 1.8, measure: 2.4, whisk: 3.2,
  decorate: 4.5, orbit: 1.9, balance: 3.2, trail: 5.5, signal: 2.4, sync: 1.6, bake: .8, serve: .6, claim: .9, knead: 3.4, stack: 1.9};
const balancePairs = {3: [1, 2], 5: [2, 3], 7: [2, 5], 9: [1, 8], 10: [2, 8], 11: [3, 8], 13: [5, 8]};

function correctValue(order, kind) {
  const p = order.pattern;
  const s = order.step;
  switch (kind) {
    case 'pour': return {elapsed: 945};
    case 'fizz': return {elapsed: [530, 930, 1240][s]};
    case 'brew': return {elapsed: p[s]};
    case 'measure': return {amount: p[s]};
    case 'whisk': return {trace: p.slice(s)};
    case 'decorate': return {cells: [...p]};
    case 'orbit': return {elapsed: Math.floor((p[s] + .5) / 8 * orbitPeriod)};
    case 'balance': return {weights: balancePairs[p[s]]};
    case 'trail': return {cells: [...trailMaps[order.id % trailMaps.length].path]};
    case 'signal': return {choice: p[s]};
    case 'sync': return {};
    case 'knead': return {taps: p[s], ms: 3200};
    case 'stack': return {elapsed: 375};
    default: return {choice: p[s]};
  }
}
function wrongValue(order, kind) {
  const v = correctValue(order, kind);
  if (kind === 'whisk') return null; // whisk errors just cost time
  if (kind === 'stack') return {elapsed: 20};
  if (kind === 'knead') return {taps: v.taps - 3, ms: 4000};
  if ('elapsed' in v) return {elapsed: Math.min(1799, v.elapsed + 600)};
  if ('amount' in v) return {amount: Math.min(100, v.amount + 15)};
  if ('cells' in v) return {cells: v.cells.slice(0, -1)};
  if ('weights' in v) return {weights: v.weights[0] === 1 ? [3, 5] : [1, 2]};
  if ('choice' in v) return {choice: (v.choice + 1) % 4};
  return null;
}
const actionFor = kind => ['recipe', 'memory'].includes(kind) ? 'ingredient' : kind;

function playShift(cafe, random) {
  const st = cafe.state;
  const busy = [0, 0];
  const dt = .1;
  const helping = [null, null];
  const go = (p, station) => {
    if (st.crew[p].station === station) return true;
    if (st.crew[p].destination !== station) cafe.task(p, {action: 'travel', target: station});
    return false;
  };
  const cost = (kind, p) => (baseCost[kind] ?? 1.5) * profile.speed * (.8 + random() * .4);
  while (st.phase === 'active') {
    for (const p of [0, 1]) {
      if (st.time < busy[p]) continue;
      const other = 1 - p;
      const held = st.hands[p];
      // Help a teammate whose held order needs a partner.
      const partnerOrder = st.hands[other];
      const pw = partnerOrder && partnerOrder.status === 'prep' ? workFor(partnerOrder) : null;
      if (pw?.partner && cafe.chargeRemaining(partnerOrder) === 0 && st.crew[other].station === pw.station) {
        if (go(p, pw.partner)) {
          cafe.task(p, {action: 'assist', target: partnerOrder.id, value: {attempt: partnerOrder.attempt}});
          busy[p] = st.time + cost('sync', p);
        }
        continue;
      }
      // Cat care: player 1 handles needy cats when not holding an order.
      if (!held) {
        const care = st.cats.find(c => cafe.canAdopt(c)) ? 'adopt'
          : st.cats.find(c => ((c.food < 55 || c.trust < 3) && cafe.canCare(c, 'feed', st.time)) || ((c.joy < 55 || c.trust < 3) && cafe.canCare(c, 'play', st.time))) ? 'care' : null;
        const tender = p === 1 || st.orders.every(o => o.status !== 'new');
        if (care && tender) {
          if (!go(p, 'fosters')) continue;
          const adopt = st.cats.find(c => cafe.canAdopt(c));
          if (adopt) cafe.task(p, {action: 'adopt', target: adopt.id});
          else {
            const options = st.cats.flatMap(c => ['feed', 'play'].filter(a => cafe.canCare(c, a, st.time)).map(a => [c, a]));
            options.sort(([a, x], [b, y]) => (x === 'feed' ? a.food : a.joy) - (y === 'feed' ? b.food : b.joy));
            if (options.length) cafe.task(p, {action: options[0][1], target: options[0][0].id});
          }
          busy[p] = st.time + profile.careDelay;
          continue;
        }
        const ovenReady = st.orders.find(o => o.status === 'oven' && st.time >= o.bakeAt);
        if (ovenReady) {
          if (go(p, 'kitchen')) { cafe.task(p, {action: 'collect', target: ovenReady.id}); busy[p] = st.time + profile.react; }
          continue;
        }
        const open = st.orders.filter(o => o.status === 'new').sort((a, b) => a.expires - b.expires);
        if (open.length) {
          if (go(p, 'tickets')) { cafe.task(p, {action: 'claim', target: open[0].id}); busy[p] = st.time + cost('claim', p); }
          continue;
        }
        if (st.dishes > 0) { if (go(p, 'dining')) { cafe.task(p, {action: 'clear'}); busy[p] = st.time + .7 * profile.speed; } continue; }
        busy[p] = st.time + .3;
        continue;
      }
      // Holding an order.
      if (held.status === 'ready') {
        if (go(p, 'service')) { cafe.task(p, {action: 'serve', target: held.id}); busy[p] = st.time + cost('serve', p); }
        continue;
      }
      const work = workFor(held);
      if (!go(p, work.station)) continue;
      if (work.kind === 'bake') {
        if (cafe.task(p, {action: 'bake', target: held.id})) busy[p] = st.time + cost('bake', p);
        else busy[p] = st.time + .5;
        continue;
      }
      if (work.partner && cafe.chargeRemaining(held) === 0) { busy[p] = st.time + .2; continue; }
      const kind = work.kind;
      const miss = random() < profile.err * (kind === 'memory' ? 1.6 : 1);
      const val = miss ? wrongValue(held, kind) : correctValue(held, kind);
      if (val) cafe.task(p, {action: actionFor(kind), target: held.id, value: {...val, attempt: held.attempt}});
      busy[p] = st.time + cost(kind, p) + (miss ? profile.react : 0);
    }
    cafe.tick(dt, []);
  }
}

function buy(cafe) {
  let bought = true;
  while (bought) {
    bought = false;
    const items = shopItems(cafe.state.day, cafe.state.upgrades);
    for (const id of shopOrder) {
      const item = items[id];
      if (!item.locked && item.cost !== undefined && cafe.state.cash >= item.cost &&
          cafe.task(0, {action: 'buy', target: cafe.state.day, value: {id, level: item.level}})) { bought = true; break; }
    }
    // Decor is a late money sink: only once the useful upgrades are bought.
    if (!bought && process.env.DECOR !== '0') {
      for (const piece of globalThis.oscarCafe.decor) {
        if (cafe.state.cash < piece.cost + 150) continue;
        if (cafe.task(0, {action: 'decor', target: cafe.state.day, value: {id: piece.id}})) { bought = true; break; }
      }
    }
  }
}

const totalDays = globalThis.oscarCafe.shifts.length + (process.env.AH ? 6 : 0);
const perDay = Array.from({length: totalDays}, () => ({stars: 0, earned: 0, target: 0, served: 0, orders: 0, missed: 0, arrivals: 0, third: 0, revStar: 0, ordStar: 0}));
for (let seed = 1; seed <= seeds; seed++) {
  const random = rng(seed * 7919);
  const cafe = createCafe({pace: process.env.PACE ?? 'standard'}, random);
  cafe.start();
  for (let day = 0; day < totalDays; day++) {
    playShift(cafe, random);
    const stats = cafe.state.stats;
    const m = medals(day, stats, cafe.state.pace);
    const row = perDay[day];
    row.stars += m.filter(x => x.done).length / seeds;
    row.revStar += m[0].done / seeds; row.ordStar += m[1].done / seeds; row.third += m[2].done / seeds;
    row.earned += stats.earned / seeds; row.served += stats.served / seeds; row.missed += stats.missed / seeds;
    row.arrivals += stats.arrivals / seeds;
    const [tk, tc] = Object.entries(shiftFor(day)[4].third)[0];
    const statKey = {homes: 'adoptions', flawless: 'flawless', cleaned: 'cleaned', specials: 'specials', duets: 'duets'}[tk];
    row.thirdLabel = tk + ' ' + tc; row.thirdVal = (row.thirdVal ?? 0) + stats[statKey] / seeds;
    row.target = shiftFor(day)[3]; row.orders = shiftFor(day)[4].orders;
    row.cash = (row.cash ?? 0) + cafe.state.cash / seeds;
    if (cafe.state.phase === 'final') { if (!process.env.AH) break; cafe.task(0, {action: 'endless'}); continue; }
    buy(cafe);
    row.upgrades = (row.upgrades ?? 0) + cafe.state.upgrades.length / seeds;
    row.decor = (row.decor ?? 0) + cafe.state.decor.length / seeds;
    cafe.task(0, {action: 'next', target: day});
  }
}
const f = n => n.toFixed(1);
console.log('day  stars  earned/target  served/goal  missed/arrivals  rev ord 3rd  upgrades');
let total = 0;
perDay.forEach((r, d) => {
  total += r.stars;
  console.log(String(d + 1).padStart(3), f(r.stars).padStart(5), (f(r.earned) + '/' + r.target).padStart(14),
    (f(r.served) + '/' + r.orders).padStart(12), (f(r.missed) + '/' + f(r.arrivals)).padStart(15),
    [r.revStar, r.ordStar, r.third].map(x => x.toFixed(2)).join(' '), f(r.upgrades ?? 0).padStart(6), '  ' + r.thirdLabel + ' got ' + f(r.thirdVal));
});
console.log('Total stars', f(total), 'of', totalDays * 3, '· avg per shift', (total / totalDays).toFixed(2));
const chapterAvg = {};
perDay.forEach((r, d) => { const c = chapterFor(d).index; (chapterAvg[c] ??= []).push(r.stars); });
console.log('Owned upgrade tiers (of 40) / decor (of 12) at the end of chapters 1, 3, 6, 9 and before the finale:',
  [3, 11, 23, 35, 46].filter(d => perDay[d]).map(d => f(perDay[d].upgrades ?? 0) + '/' + f(perDay[d].decor ?? 0)).join('  '));
console.log('Per chapter:', Object.values(chapterAvg).map(a => (a.reduce((x, y) => x + y) / a.length).toFixed(2)).join(' '));

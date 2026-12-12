const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');

runInThisContext(readFileSync(join(__dirname, '../simulation.js'), 'utf8'));
const {createCafe, readCheckpoint, shifts, medals} = globalThis.oscarCafe;
const play = (cafe, player, action, target, value) => cafe.task(player, {action, target, value});
function walk(cafe, player, station) {
  assert.equal(play(cafe, player, 'travel', station), true);
  assert.equal(cafe.state.crew[player].station, null);
  cafe.tick(4);
  assert.equal(cafe.state.crew[player].station, station);
}

test('teammates claim different tickets, and the owner prepares and serves each order once', () => {
  const cafe = createCafe();
  cafe.start();
  const first = cafe.state.orders[0].id;
  assert.equal(play(cafe, 0, 'claim', first), true);
  assert.equal(play(cafe, 1, 'claim', first), false);
  assert.equal(play(cafe, 0, 'pour', first, {elapsed: 900, attempt: 0}), false);
  walk(cafe, 0, 'espresso');
  assert.equal(play(cafe, 1, 'pour', first, {elapsed: 900, attempt: 0}), false);
  assert.equal(play(cafe, 0, 'serve', first), false);
  assert.equal(play(cafe, 0, 'pour', first, {elapsed: 100, attempt: 0}), true);
  assert.equal(play(cafe, 0, 'pour', first, {elapsed: 900, attempt: 0}), false);
  assert.equal(play(cafe, 0, 'pour', first, {elapsed: 900, attempt: 1}), true);
  cafe.tick(6);
  const second = cafe.state.orders[1].id;
  assert.equal(play(cafe, 1, 'claim', second), true);
  assert.equal(play(cafe, 0, 'serve', first), false);
  walk(cafe, 0, 'service');
  assert.equal(play(cafe, 0, 'serve', first), true);
  assert.equal(play(cafe, 0, 'serve', first), false);
  assert.equal(cafe.state.cash, 7);
  assert.equal(cafe.state.hands[1].id, second);
  cafe.tick(35);
  assert.equal(cafe.state.hands[1], null);
});

test('cooperative care earns adoption funds once and opens a spot for another foster', () => {
  const cafe = createCafe();
  cafe.start();
  const id = cafe.state.cats[0].id;
  assert.equal(play(cafe, 0, 'adopt', id), false);
  assert.equal(play(cafe, 0, 'feed', id), false);
  assert.equal(play(cafe, 0, 'travel', 'fosters'), true);
  walk(cafe, 1, 'fosters');
  assert.equal(play(cafe, 0, 'feed', id), true);
  assert.equal(play(cafe, 1, 'play', id), true);
  assert.equal(play(cafe, 1, 'play', id), false);
  cafe.tick(11);
  assert.equal(play(cafe, 1, 'play', id), true);
  assert.equal(play(cafe, 0, 'adopt', id), true);
  assert.equal(play(cafe, 1, 'adopt', id), false);
  assert.equal(cafe.state.cash, 18);
  assert.equal(cafe.state.cats.length, 2);
  assert.equal(cafe.state.adopted[0], 'Miso');
});

test('shift progression unlocks recipes, charges upgrades once, and restores campaign checkpoints', () => {
  let cafe = createCafe({cash: 138}, () => .6);
  cafe.start();
  for (let day = 0; day < shifts.length; day++) {
    if (day === 1 || day === 2) {
      if (cafe.state.crew[0].station !== 'tickets') walk(cafe, 0, 'tickets');
      const {id} = cafe.state.orders[0];
      assert.equal(play(cafe, 0, 'claim', id), true);
      const order = cafe.state.hands[0];
      assert.equal(order.recipe, day);
      walk(cafe, 0, day === 1 ? 'espresso' : 'kitchen');
      assert.equal(play(cafe, 0, 'ingredient', id, {choice: 3, attempt: 0}), true);
      assert.equal(order.step, 0);
      for (const choice of order.pattern) {
        assert.equal(play(cafe, 0, 'ingredient', id, {choice, attempt: order.attempt}), true);
      }
      walk(cafe, 0, 'service');
      assert.equal(play(cafe, 0, 'serve', id), true);
    }
    cafe.tick(shifts[day][1]);
    if (day === shifts.length - 1) break;
    if (day === 0) {
      assert.equal(play(cafe, 0, 'buy', day, 0), true);
      assert.equal(play(cafe, 1, 'buy', day, 0), false);
      cafe = createCafe(readCheckpoint(JSON.parse(JSON.stringify(cafe.snapshot()))), () => .6);
      assert.equal(cafe.state.cash, 18);
      assert.equal(cafe.state.day, 0);
      assert.deepEqual(cafe.state.upgrades, [0]);
      cafe.start();
      assert.equal(cafe.state.phase, 'shop');
      assert.equal(play(cafe, 0, 'next', day), true);
    } else assert.equal(play(cafe, 0, 'next', day), true);
  }
  assert.equal(cafe.state.phase, 'final');
  assert.equal(cafe.snapshot().completed, true);
  assert.equal(cafe.state.served, 2);
});

test('opening a new shift clears the previous shift’s cat care cooldown', () => {
  const cafe = createCafe();
  cafe.start();
  walk(cafe, 0, 'fosters');
  cafe.tick(52);
  const id = cafe.state.cats[0].id;
  assert.equal(play(cafe, 0, 'feed', id), true);
  assert.equal(play(cafe, 0, 'play', id), true);
  cafe.tick(8);
  assert.equal(play(cafe, 0, 'next', 0), true);
  assert.equal(play(cafe, 0, 'feed', id), true);
  assert.equal(play(cafe, 0, 'play', id), true);
  assert.equal(play(cafe, 0, 'adopt', id), true);
});

test('the other barista can finish a handoff and clearing tables makes room for a waiting guest', () => {
  const cafe = createCafe({day: 2, dishes: 0}, () => 0);
  cafe.start();
  const toast = cafe.state.orders[0];
  assert.equal(play(cafe, 0, 'claim', toast.id), true);
  assert.equal(play(cafe, 0, 'handoff', toast.id), true);
  assert.equal(play(cafe, 0, 'release', toast.id), false);
  walk(cafe, 1, 'kitchen');
  for (const choice of toast.pattern) {
    assert.equal(play(cafe, 1, 'ingredient', toast.id, {choice, attempt: toast.attempt}), true);
  }
  walk(cafe, 1, 'service');
  assert.equal(play(cafe, 1, 'serve', toast.id), true);
  assert.equal(cafe.state.dishes, 1);
  assert.equal(cafe.state.stats.flawless, 1);
  assert.equal(play(cafe, 0, 'clear'), false);
  walk(cafe, 0, 'dining');
  assert.equal(play(cafe, 0, 'clear'), true);
  assert.equal(play(cafe, 0, 'clear'), false);
  assert.equal(cafe.state.dishes, 0);
  assert.equal(cafe.state.stats.cleaned, 1);
});

test('an active checkpoint preserves payouts, movement, and unfinished orders without replaying served orders', () => {
  const cafe = createCafe();
  cafe.start();
  const {id} = cafe.state.orders[0];
  play(cafe, 0, 'claim', id);
  walk(cafe, 0, 'espresso');
  play(cafe, 0, 'pour', id, {elapsed: 900, attempt: 0});
  walk(cafe, 0, 'service');
  play(cafe, 0, 'serve', id);
  const next = cafe.state.orders[0].id;
  play(cafe, 1, 'claim', next);
  play(cafe, 1, 'travel', 'espresso');
  cafe.tick(.25);
  const restored = createCafe(readCheckpoint(JSON.parse(JSON.stringify(cafe.snapshot()))));
  assert.equal(restored.state.phase, 'lobby');
  restored.start();
  assert.equal(restored.state.time, cafe.state.time);
  assert.equal(restored.state.cash, 9);
  assert.equal(restored.state.stats.served, 1);
  assert.equal(restored.state.stats.flawless, 1);
  assert.equal(restored.state.hands[0], null);
  assert.equal(restored.state.hands[1].id, next);
  assert.equal(restored.state.crew[1].destination, 'espresso');
  assert.equal(restored.state.crew[1].x, cafe.state.crew[1].x);
  assert.equal(restored.state.orders.some(order => order.id === id), false);
  assert.equal(medals(0, restored.state.stats).filter(goal => goal.done).length, 1);
  assert.deepEqual(readCheckpoint({day: 8, cash: 0}), {});
});

test('training uses a wider pour window, waits indefinitely, and ends after service and care', () => {
  const cafe = createCafe({}, () => 0, true);
  cafe.start();
  const {id} = cafe.state.orders[0];
  const cat = cafe.state.cats[0];
  cafe.tick(90);
  assert.equal(cafe.state.phase, 'active');
  assert.equal(cat.food, 62);
  play(cafe, 0, 'claim', id);
  walk(cafe, 0, 'espresso');
  assert.equal(play(cafe, 0, 'pour', id, {elapsed: 500, attempt: 0}), true);
  walk(cafe, 0, 'service');
  assert.equal(play(cafe, 0, 'serve', id), true);
  walk(cafe, 1, 'fosters');
  play(cafe, 1, 'feed', cat.id);
  play(cafe, 1, 'play', cat.id);
  cafe.tick(10);
  assert.equal(play(cafe, 1, 'adopt', cat.id), true);
  assert.equal(cafe.state.phase, 'trained');
});

test('new intake keeps later adoption goals achievable after an exceptional opening shift', () => {
  const cafe = createCafe({day: 3, catIndex: 9, adopted: Array(9).fill('Adopted')});
  cafe.start();
  assert.equal(cafe.state.cats.length, 0);
  cafe.tick(shifts[3][1]);
  assert.equal(play(cafe, 0, 'next', 3), true);
  assert.deepEqual(cafe.state.cats.map(cat => cat.name), ['Mochi', 'Clementine']);
});

test('tier purchases charge once, unlock recipes in order, and affect the next shift', () => {
  const {shopItems, recipeIds} = globalThis.oscarCafe;
  const cafe = createCafe({day: 3, cash: 900}, () => 0);
  cafe.start();
  cafe.tick(shifts[3][1]);
  assert.equal(play(cafe, 0, 'buy', 3, {id: 4, level: 0}), true);
  assert.equal(play(cafe, 1, 'buy', 3, {id: 4, level: 0}), false);
  assert.equal(play(cafe, 1, 'buy', 3, {id: 4, level: 1}), false, 'the second recipe opens with chapter 3');
  assert.equal(play(cafe, 0, 'buy', 3, {id: 3, level: 0}), true);
  assert.equal(play(cafe, 0, 'buy', 3, {id: 3, level: 1}), false, 'faster aprons open later');
  assert.equal(cafe.state.cash, 900 - 300 - 280);
  assert.equal(shopItems(3, cafe.state.upgrades)[3].level, 1);
  assert.deepEqual(recipeIds(4, cafe.state.upgrades), [0, 1, 2, 4, 3]);
  play(cafe, 0, 'next', 3);
  cafe.tick(6);
  assert.equal(cafe.state.orders[1].recipe, 3);
  const worker = cafe.state.crew[0];
  const plain = createCafe({}, () => 0);
  plain.start();
  cafe.tick(.3, [[1, 0]]);
  plain.tick(.3, [[1, 0]]);
  assert.ok(worker.x > plain.state.crew[0].x + 1.5);
});

test('stick motion eases in, docks at a nearby station on release, and never wanders off', () => {
  const {stations} = globalThis.oscarCafe;
  const cafe = createCafe();
  cafe.start();
  const worker = cafe.state.crew[0];
  cafe.tick(1 / 30, [[1, 0]]);
  const firstStep = worker.x - stations.tickets.x;
  assert.ok(firstStep > 0 && firstStep < 29 / 30, 'the cat accelerates instead of jumping to full speed');
  cafe.tick(.8, [[1, 0]]);
  assert.equal(worker.station, 'espresso');
  assert.equal(worker.destination, null);
  cafe.tick(1, [[.03, 0]]);
  assert.equal(worker.x, stations.espresso.x);
  assert.equal(worker.y, stations.espresso.y);
  assert.equal(worker.station, 'espresso');
  assert.equal(worker.moving, false);
  cafe.tick(2);
  assert.equal(worker.x, stations.espresso.x);
  assert.equal(play(cafe, 0, 'claim', cafe.state.orders[0].id), false);
  // Ticks of different sizes land on the same spot.
  const a = createCafe();
  const b = createCafe();
  a.start();
  b.start();
  a.tick(.5, [[.7, .4]]);
  for (let i = 0; i < 10; i++) b.tick(.05, [[.7, .4]]);
  assert.ok(Math.abs(a.state.crew[0].x - b.state.crew[0].x) < 1e-9);
});

test('the croissant oven frees the first barista and lets the other finish it', () => {
  const cafe = createCafe({day: 2, upgrades: [4, 4]}, () => 0);
  cafe.start();
  cafe.tick(6);
  const croissant = cafe.state.orders.find(order => order.recipe === 5);
  assert.ok(croissant);
  assert.equal(play(cafe, 0, 'claim', croissant.id), true);
  walk(cafe, 0, 'kitchen');
  assert.equal(play(cafe, 0, 'bake', croissant.id), true);
  assert.equal(cafe.state.hands[0], null);
  const restored = createCafe(readCheckpoint(JSON.parse(JSON.stringify(cafe.snapshot()))));
  restored.start();
  walk(restored, 1, 'kitchen');
  assert.equal(play(restored, 1, 'collect', croissant.id), false);
  restored.tick(4);
  assert.equal(play(restored, 1, 'collect', croissant.id), true);
  assert.equal(restored.state.hands[1].stage, 1);
  walk(restored, 1, 'espresso');
  const held = restored.state.hands[1];
  for (const choice of held.pattern) play(restored, 1, 'ingredient', held.id, {choice, attempt: held.attempt});
  walk(restored, 1, 'service');
  assert.equal(play(restored, 1, 'serve', held.id), true);
  assert.equal(restored.state.cash, 25);
});

test('whisk and fizz orders each require a distinct second station before service', () => {
  for (const [rank, recipe] of [[1, 3], [3, 6]]) {
    const cafe = createCafe({day: 3, upgrades: Array(rank).fill(4)}, () => 0);
    cafe.start();
    cafe.tick(6);
    const item = cafe.state.orders.find(order => order.recipe === recipe);
    play(cafe, 0, 'claim', item.id);
    walk(cafe, 0, recipe === 3 ? 'kitchen' : 'espresso');
    if (recipe === 3) {
      assert.equal(play(cafe, 0, 'whisk', item.id, {trace: [2, 1], attempt: item.attempt}), false);
      assert.equal(play(cafe, 0, 'whisk', item.id, {trace: item.pattern, attempt: item.attempt}), true);
    } else {
      for (const elapsed of [530, 930, 1240]) {
        assert.equal(play(cafe, 0, 'fizz', item.id, {elapsed, attempt: item.attempt}), true);
      }
    }
    assert.equal(item.stage, 1);
    assert.equal(item.status, 'prep');
    walk(cafe, 0, recipe === 3 ? 'espresso' : 'kitchen');
    if (recipe === 3) play(cafe, 0, 'pour', item.id, {elapsed: 945, attempt: item.attempt});
    else for (const choice of item.pattern) play(cafe, 0, 'ingredient', item.id, {choice, attempt: item.attempt});
    walk(cafe, 0, 'service');
    assert.equal(play(cafe, 0, 'serve', item.id), true);
  }
});

test('previous tier saves migrate and the Iced Mocha still uses measured pours', () => {
  const legacy = createCafe({day: 4}).snapshot();
  delete legacy.upgrades;
  legacy.upgradeLevels = [2, 1, 0, 3];
  const cafe = createCafe(readCheckpoint(legacy), () => 0);
  assert.deepEqual(cafe.state.upgrades, [0, 0, 1, 3, 3, 3]);
  cafe.start();
  const mocha = cafe.state.orders[0];
  assert.equal(mocha.recipe, 4);
  assert.equal(play(cafe, 0, 'claim', mocha.id), true);
  walk(cafe, 0, 'espresso');
  assert.equal(play(cafe, 0, 'measure', mocha.id, {amount: 100, attempt: mocha.attempt}), true);
  assert.equal(mocha.step, 0);
  for (const amount of mocha.pattern) {
    assert.equal(play(cafe, 0, 'measure', mocha.id, {amount, attempt: mocha.attempt}), true);
  }
  assert.equal(mocha.status, 'ready');
});

test('completed legacy saves advance into the second chapter without losing progress', () => {
  const old = createCafe({day: 4, cash: 108, adopted: ['Miso'], served: 19, upgrades: [4, 0]}).snapshot();
  delete old.version;
  old.completed = true;
  old.history = [{day: 4, stars: 3}];
  const saved = readCheckpoint(old);
  assert.equal(saved.day, 5);
  assert.equal(saved.completed, false);
  assert.equal(saved.cash, 108);
  assert.equal(saved.served, 19);
  assert.deepEqual(saved.adopted, ['Miso']);
  assert.deepEqual(saved.upgrades, [4, 0]);
  assert.equal(globalThis.oscarCafe.chapterFor(saved.day).name, 'Neighborhood Favorite');
});

test('signature recipes open across chapters and new minigames reject stale or incorrect submissions', () => {
  const {workFor} = globalThis.oscarCafe;
  const cafe = createCafe({day: 12, upgrades: Array(4).fill(4)}, () => 0);
  cafe.start();
  const order = cafe.state.orders[0];
  assert.equal(order.recipe, 7);
  assert.equal(play(cafe, 0, 'claim', order.id), true);
  walk(cafe, 0, 'espresso');
  assert.equal(workFor(order).kind, 'brew');
  assert.equal(play(cafe, 0, 'brew', order.id, {elapsed: 0, attempt: order.attempt}), true);
  assert.equal(order.lastMiss, true);
  for (const elapsed of order.pattern) {
    assert.equal(play(cafe, 0, 'brew', order.id, {elapsed, attempt: order.attempt}), true);
  }
  assert.equal(workFor(order).kind, 'decorate');
  walk(cafe, 0, 'kitchen');
  assert.equal(play(cafe, 0, 'decorate', order.id, {cells: [0, 1], attempt: order.attempt}), true);
  assert.equal(order.lastMiss, true);
  assert.equal(play(cafe, 0, 'decorate', order.id, {cells: order.pattern, attempt: order.attempt - 1}), false);
  assert.equal(play(cafe, 0, 'decorate', order.id, {cells: order.pattern, attempt: order.attempt}), true);
  walk(cafe, 0, 'service');
  assert.equal(play(cafe, 0, 'serve', order.id), true);
  assert.equal(cafe.state.stats.specials, 1);
});

test('After Hours rotates events and keeps six records plus a bounded recent history', () => {
  const {shiftFor, chapterFor, tableLimit} = globalThis.oscarCafe;
  const cafe = createCafe({day: shifts.length - 1});
  cafe.start();
  cafe.tick(shifts.at(-1)[1]);
  assert.equal(play(cafe, 0, 'endless'), true);
  assert.equal(cafe.state.day, shifts.length);
  assert.equal(chapterFor(cafe.state.day).name, 'After Hours');
  assert.equal(shiftFor(cafe.state.day)[4].renewal, true);
  assert.equal(tableLimit(cafe.state.day, [6, 6]), 5);
  for (let index = 0; index < 14; index++) {
    const {day} = cafe.state;
    cafe.tick(shiftFor(day)[1]);
    assert.equal(play(cafe, 0, 'next', day), true);
  }
  const saved = readCheckpoint(JSON.parse(JSON.stringify(cafe.snapshot())));
  assert.equal(saved.day, shifts.length + 14);
  assert.ok(saved.history.length <= 13);
  assert.equal(Object.keys(saved.endlessRecords).length, 6);
  assert.notEqual(shiftFor(saved.day)[0], shiftFor(saved.day + 1)[0]);
});

test('a broken saved ticket is ignored without discarding campaign progress', () => {
  const cafe = createCafe({cash: 40, day: 1});
  cafe.start();
  const ticket = cafe.state.orders[0].id;
  assert.equal(play(cafe, 0, 'claim', ticket), true);
  const snapshot = cafe.snapshot();
  snapshot.resume.orders[0].pattern = [];
  const restored = createCafe(readCheckpoint(snapshot));
  restored.start();
  assert.equal(restored.state.cash, 40);
  assert.equal(restored.state.phase, 'active');
  assert.equal(restored.state.hands[0], null);
  restored.tick(6);
  assert.equal(restored.state.orders.length, 1);
});

test('the expanded route has over three hours of service and a signature debut in every new chapter', () => {
  const {baseCampaignSeconds, recipeIds, chapterFor, shopItems} = globalThis.oscarCafe;
  assert.equal(shifts.length, 48);
  assert.ok(baseCampaignSeconds >= 3 * 60 * 60);
  for (let chapter = 6; chapter < 12; chapter++) {
    const day = chapter * 4;
    const signature = chapter + 4;
    assert.equal(shifts[day][4].featured, signature);
    assert.equal(chapterFor(day).index, chapter);
    assert.equal(recipeIds(day - 1, []).includes(signature), false);
    assert.equal(recipeIds(day, []).includes(signature), true);
  }
  // The shop after a shift sells what the next shift's chapter opens.
  assert.equal(shopItems(22, [])[10].locked, true);
  assert.equal(shopItems(23, [])[10].locked, false);
});

test('both baristas can finish every expedition recipe and each puzzle survives a reload', () => {
  const {balanceWeights, workFor, orbitPeriod, shiftFor} = globalThis.oscarCafe;
  const go = (cafe, player, station) => {
    if (cafe.state.crew[player].station !== station) walk(cafe, player, station);
  };
  const visited = new Set();
  for (let day = 24; day < 48; day++) {
    let cafe = createCafe({day, upgrades: [5, 5, 12]}, () => .5);
    cafe.start();
    let order = cafe.state.orders[0];
    assert.equal(order.recipe, shiftFor(day)[4].featured);
    assert.equal(play(cafe, 0, 'claim', order.id), true);
    let player = 0;
    while (order.status !== 'ready') {
      const work = workFor(order);
      visited.add(work.kind);
      go(cafe, player, work.station);
      if (work.kind === 'bake') {
        assert.equal(play(cafe, player, 'bake', order.id), true);
        player = 1 - player;
        go(cafe, player, 'kitchen');
        cafe.tick(4);
        assert.equal(play(cafe, player, 'collect', order.id), true);
        continue;
      }
      if (work.partner) {
        const partner = 1 - player;
        assert.equal(play(cafe, partner, 'assist', order.id, {attempt: order.attempt}), false);
        go(cafe, partner, work.partner);
        assert.equal(play(cafe, partner, 'assist', order.id, {attempt: order.attempt}), true);
        assert.equal(play(cafe, partner, work.kind, order.id, {choice: order.pattern[0], attempt: order.attempt}), false);
        assert.ok(cafe.chargeRemaining(order) > 0);
      }
      cafe = createCafe(readCheckpoint(JSON.parse(JSON.stringify(cafe.snapshot()))), () => .5);
      cafe.start();
      order = cafe.state.hands[player];
      assert.ok(order, 'active ticket was restored');
      const firstStage = order.stage;
      for (const choice of order.pattern.slice(order.step)) {
        const answer = {
          orbit: {elapsed: (choice + .5) * orbitPeriod / 8},
          trail: {cells: order.pattern},
          balance: {weights: balanceWeights.filter(weight => balanceWeights.includes(choice - weight) && weight * 2 !== choice).slice(0, 2)},
          signal: {choice},
          sync: {},
          decorate: {cells: order.pattern},
        }[work.kind];
        if (['trail', 'decorate'].includes(work.kind) && order.stage !== firstStage) break;
        if (order.status === 'ready') break;
        assert.equal(play(cafe, player, work.kind, order.id, {attempt: order.attempt, ...answer}), true);
      }
      assert.ok(order.stage !== firstStage || order.status === 'ready', work.kind + ' advanced');
    }
    go(cafe, player, 'service');
    assert.equal(play(cafe, player, 'serve', order.id), true);
    assert.equal(cafe.state.stats.flawless, 1);
    assert.equal(cafe.state.stats.duets, [1, 0, 1, 1, 1, 2][order.recipe - 10]);
  }
  assert.deepEqual([...visited].sort(), ['bake', 'balance', 'decorate', 'orbit', 'signal', 'sync', 'trail']);
});

test('expired team charges, invalid trail jumps, and stale attempts cannot advance an order', () => {
  let cafe = createCafe({day: 28}, () => .5);
  cafe.start();
  let order = cafe.state.orders[0];
  play(cafe, 0, 'claim', order.id);
  walk(cafe, 0, 'kitchen');
  assert.equal(play(cafe, 0, 'trail', order.id, {attempt: order.attempt, cells: [order.pattern[0], order.pattern.at(-1)]}), true);
  assert.equal(order.stage, 0);
  assert.equal(order.lastMiss, true);

  cafe = createCafe({day: 36}, () => .5);
  cafe.start();
  order = cafe.state.orders[0];
  play(cafe, 0, 'claim', order.id);
  walk(cafe, 0, 'espresso');
  walk(cafe, 1, 'kitchen');
  assert.equal(play(cafe, 0, 'sync', order.id, {attempt: order.attempt}), false);
  assert.equal(play(cafe, 1, 'assist', order.id, {attempt: order.attempt}), true);
  assert.equal(play(cafe, 0, 'sync', order.id, {attempt: order.attempt - 1}), false);
  cafe.tick(10);
  assert.equal(play(cafe, 0, 'sync', order.id, {attempt: order.attempt}), false);
  assert.equal(play(cafe, 1, 'assist', order.id, {attempt: order.attempt}), true);
  assert.equal(play(cafe, 0, 'sync', order.id, {attempt: order.attempt}), true);
  assert.equal(play(cafe, 0, 'sync', order.id, {attempt: order.attempt}), false);
  assert.equal(cafe.state.stats.duets, 1);
  assert.equal(cafe.state.cash, 4);
});

test('old finale and After Hours saves open the new campaign with their best results intact', () => {
  const {chapterFor} = globalThis.oscarCafe;
  const base = createCafe({day: 23, cash: 908, adopted: ['Miso'], upgrades: [4, 0]}).snapshot();
  const cleared = {version: 2, completed: true, history: [{day: 23, stars: 2}]};
  const original = readCheckpoint({...base, ...cleared});
  assert.equal(original.day, 24);
  assert.equal(original.completed, false);
  assert.equal(chapterFor(original.day).name, 'The Observatory');
  assert.deepEqual(original.history, cleared.history);
  const awards = {'Rain on the Windows': {day: 30, stars: 3, earned: 222, served: 10}};
  const migrated = readCheckpoint({...base, ...cleared, day: 31, completed: false, endlessRecords: awards});
  assert.equal(migrated.day, 24);
  assert.equal(migrated.cash, 908);
  assert.deepEqual(migrated.adopted, ['Miso']);
  assert.deepEqual(migrated.upgrades, [4, 0]);
  assert.equal(readCheckpoint(createCafe(migrated).snapshot()).endlessRecords['Rain on the Windows'].earned, 222);
});

test('a mistake costs the guest a few seconds of patience, but never below a short grace period', () => {
  const cafe = createCafe({day: 1, pace: 'standard'}, () => .6);
  cafe.start();
  const {id} = cafe.state.orders[0];
  assert.equal(play(cafe, 0, 'claim', id), true);
  const order = cafe.state.hands[0];
  walk(cafe, 0, 'espresso');
  const before = order.expires;
  const wrong = (order.pattern[0] + 1) % 4;
  assert.equal(play(cafe, 0, 'ingredient', id, {choice: wrong, attempt: order.attempt}), true);
  assert.equal(order.errors, 1);
  assert.equal(order.expires, before - 3);
  assert.match(cafe.state.note, /3 seconds of patience/);
  order.expires = cafe.state.time + 6;
  assert.equal(play(cafe, 0, 'ingredient', id, {choice: wrong, attempt: order.attempt}), true);
  assert.equal(order.expires, cafe.state.time + 5);
});

test('training mistakes do not cost patience', () => {
  const cafe = createCafe({}, () => .6, true);
  cafe.start();
  const {id} = cafe.state.orders[0];
  assert.equal(play(cafe, 0, 'claim', id), true);
  const order = cafe.state.hands[0];
  walk(cafe, 0, 'espresso');
  assert.equal(play(cafe, 0, 'pour', id, {elapsed: 0, attempt: order.attempt}), true);
  assert.equal(order.errors, 1);
  assert.equal(order.expires, Infinity);
});

test('late campaign foster intake leaves room for four adoptions in one shift', () => {
  const homesFour = shifts.map(([, , , , {third}], day) => [day, third.homes]).filter(([, homes]) => homes === 4);
  assert.ok(homesFour.length > 0);
  for (const [day] of homesFour) {
    // A crew that found three homes in every earlier shift has used up this many fosters.
    const used = 2 + 3 * day;
    const cafe = createCafe({day, catIndex: used}, () => .5);
    cafe.start();
    walk(cafe, 1, 'fosters');
    for (let i = 0; i < 400 && cafe.state.stats.adoptions < 4; i++) {
      for (const cat of [...cafe.state.cats]) {
        if (cafe.canAdopt(cat)) play(cafe, 1, 'adopt', cat.id);
        else for (const action of ['feed', 'play']) play(cafe, 1, action, cat.id);
      }
      cafe.tick(.5);
    }
    assert.equal(cafe.state.stats.adoptions, 4, 'shift ' + (day + 1));
  }
});

test('star goals grow through each part of the campaign and stay above the old giveaway levels', () => {
  const main = shifts.slice(0, 24).map(shift => shift[3]);
  const expansion = shifts.slice(24).map(shift => shift[3]);
  assert.ok(main.at(-1) > main[3] * 3);
  assert.ok(expansion.at(-1) > expansion[0]);
  assert.ok(shifts.every(([, , , revenue, {orders}]) => revenue >= 50 && orders >= 2));
});

test('a party shift seats four baristas, hands off to any free teammate, and ends on unsaved results', () => {
  const {partyGoals, partyDay} = globalThis.oscarCafe;
  const cafe = createCafe({}, () => 0, false, {crewSize: 4, party: true});
  cafe.start();
  assert.equal(cafe.state.day, partyDay);
  assert.equal(cafe.state.crew.length, 4);
  assert.equal(cafe.state.hands.length, 4);
  assert.equal(play(cafe, 4, 'travel', 'espresso'), false);
  const ticket = cafe.state.orders[0].id;
  assert.equal(play(cafe, 3, 'claim', ticket), true);
  walk(cafe, 2, 'service');
  walk(cafe, 3, 'service');
  assert.equal(play(cafe, 3, 'handoff', ticket), true);
  assert.equal(cafe.state.hands[2].id, ticket);
  assert.equal(cafe.state.hands[3], null);
  cafe.tick(400);
  assert.equal(cafe.state.phase, 'results');
  assert.equal(cafe.state.stats.stars, partyGoals(4, cafe.state.stats).filter(goal => goal.done).length);
  assert.ok(partyGoals(4, {earned: 0, served: 0, cleaned: 0})[1].label.includes('Serve'));
});

test('difficulties trim goals, change patience and mistake costs, map old paces, and survive a save', () => {
  const {medals: goalsFor, difficulties} = globalThis.oscarCafe;
  const stats = {earned: 40, served: 2, flawless: 1, adoptions: 0, cleaned: 0, specials: 0, duets: 0};
  assert.equal(goalsFor(0, stats).filter(goal => goal.done).length, 2);
  assert.equal(goalsFor(0, stats, 'standard').filter(goal => goal.done).length, 3);
  assert.equal(goalsFor(0, stats, 'relaxed').filter(goal => goal.done).length, 3);
  assert.deepEqual(goalsFor(5, {}, 'relaxed').map(goal => goal.label), ['Earn $110', 'Serve 5 orders', 'Make 3 perfect orders']);
  assert.deepEqual(goalsFor(5, {}, 'expert').map(goal => goal.label), ['Earn $190', 'Serve 7 orders', 'Make 4 perfect orders']);
  const [relaxed, standard, expert] = ['relaxed', 'standard', 'expert'].map(pace => createCafe({pace}, () => 0));
  [relaxed, standard, expert].forEach(cafe => cafe.start());
  assert.equal(relaxed.state.orders[0].patience - expert.state.orders[0].patience, 20);
  assert.equal(standard.state.orders[0].patience - expert.state.orders[0].patience, 10);
  assert.ok(difficulties.relaxed.mistake < difficulties.expert.mistake);
  assert.equal(readCheckpoint(standard.snapshot()).pace, 'standard');
  // Saves from before difficulties: the old cozy default is Standard, the old classic pace is Expert.
  assert.equal(readCheckpoint({...standard.snapshot(), pace: 'cozy'}).pace, 'standard');
  assert.equal(readCheckpoint({...standard.snapshot(), pace: 'classic'}).pace, 'expert');
  assert.equal(readCheckpoint({...standard.snapshot(), pace: undefined}).pace, 'expert');
  assert.equal(createCafe({pace: 'cozy'}).state.pace, 'standard');
  const parties = ['relaxed', 'expert'].map(pace => createCafe({pace}, () => 0, false, {crewSize: 2, party: true}));
  parties.forEach(party => party.start());
  assert.equal(parties[0].state.orders[0].patience, parties[1].state.orders[0].patience);
});

test('the Pastry Cart unlocks its recipes in order and they play as everyday specials', () => {
  const {recipeIds, shopItems, expansionRecipe, stackPosition, stackPeriod, workFor} = globalThis.oscarCafe;
  assert.equal(shopItems(6, [])[13].locked, true);
  assert.equal(shopItems(7, [])[13].locked, false);
  assert.deepEqual(recipeIds(4, [13]), [0, 1, 2, 4, 18]);
  assert.deepEqual(recipeIds(4, [13, 13, 13]), [0, 1, 2, 4, 18, 16, 17]);
  assert.equal([16, 17, 18].some(expansionRecipe), false);
  assert.equal(stackPosition(stackPeriod / 4), .5);
  const cafe = createCafe({day: 6, upgrades: [13, 13]}, () => .5);
  cafe.start();
  const order = cafe.state.orders[0];
  order.recipe = 16;
  assert.equal(play(cafe, 0, 'claim', order.id), true);
  walk(cafe, 0, 'kitchen');
  assert.equal(workFor(order).kind, 'knead');
  const expires = order.expires;
  assert.equal(play(cafe, 0, 'knead', order.id, {attempt: order.attempt, taps: 9, ms: 3000}), true);
  assert.equal(order.lastMiss, true);
  assert.ok(order.expires < expires);
  assert.equal(play(cafe, 0, 'knead', order.id, {attempt: order.attempt, taps: 10, ms: 5000}), true);
  assert.equal(order.lastMiss, true);
  assert.equal(play(cafe, 0, 'knead', order.id, {attempt: order.attempt, taps: 10, ms: 2600}), true);
  assert.equal(order.step, 1);
  assert.equal(play(cafe, 0, 'knead', order.id, {attempt: order.attempt - 1, taps: 14, ms: 2600}), false);
  assert.equal(play(cafe, 0, 'knead', order.id, {attempt: order.attempt, taps: 14, ms: 3900}), true);
  assert.equal(workFor(order).kind, 'stack');
  walk(cafe, 0, 'espresso');
  assert.equal(play(cafe, 0, 'stack', order.id, {attempt: order.attempt, elapsed: 0}), true);
  assert.equal(order.lastMiss, true);
  assert.equal(play(cafe, 0, 'stack', order.id, {attempt: order.attempt, elapsed: stackPeriod}), false);
  for (const elapsed of [stackPeriod / 4, stackPeriod * .75, stackPeriod / 4 + 60]) {
    assert.equal(play(cafe, 0, 'stack', order.id, {attempt: order.attempt, elapsed}), true);
    assert.equal(order.lastMiss, false);
  }
  assert.equal(order.status, 'ready');
  const restored = createCafe(readCheckpoint(cafe.snapshot()), () => .5);
  assert.equal(restored.state.resume.orders[0].recipe, 16);
});

test('the arcade party plays whack, sort, change and slide, and the café checks each result', () => {
  const {workFor, slideBoard, slideSolved, whackWindow} = globalThis.oscarCafe;
  // Any scramble is short and solvable: undoing the taps in reverse order solves it.
  let seed = 7;
  const random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 50; i++) {
    const board = slideBoard(random);
    assert.equal(slideSolved(board, []), false);
    assert.equal(board.slice().sort().join(''), '012345678');
  }
  const cafe = createCafe({}, () => .5, false, {party: true, partyMenu: 'arcade'});
  cafe.start();
  const order = cafe.state.orders[0];
  assert.ok([19, 20, 21, 22, 2].includes(order.recipe));
  const open = (recipe, station) => {
    Object.assign(order, {recipe, stage: 0, status: 'new'});
    delete order.player;
    delete order.pattern;
    cafe.state.hands.fill(null);
    if (cafe.state.crew[0].station !== 'tickets') walk(cafe, 0, 'tickets');
    assert.equal(play(cafe, 0, 'claim', order.id), true);
    if (cafe.state.crew[0].station !== station) walk(cafe, 0, station);
    return workFor(order);
  };
  assert.equal(open(19, 'kitchen').kind, 'whack');
  const go = (action, value) => play(cafe, 0, action, order.id, {attempt: order.attempt, ...value});
  assert.equal(go('whack', {hits: 3, ms: 5000}), true);
  assert.equal(order.lastMiss, true);
  assert.equal(go('whack', {hits: 4, ms: whackWindow + 2000}), true);
  assert.equal(order.lastMiss, true);
  assert.equal(go('whack', {hits: 4.5, ms: 100}), false);
  for (const hits of [4, 5, 6]) assert.equal(go('whack', {hits, ms: 6000}), true);
  assert.equal(workFor(order).kind, 'stack');

  assert.equal(open(20, 'espresso').kind, 'sort');
  assert.equal(go('sort', {right: 4, wrong: 1}), true);
  assert.equal(order.lastMiss, true);
  for (const right of [4, 6, 8]) assert.equal(go('sort', {right, wrong: 0}), true);
  assert.equal(workFor(order).kind, 'pour');

  assert.equal(open(22, 'kitchen').kind, 'knead');
  for (const taps of order.pattern.slice()) assert.equal(go('knead', {taps, ms: 2500}), true);
  if (cafe.state.crew[0].station !== 'espresso') walk(cafe, 0, 'espresso');
  const sums = order.pattern.slice();
  assert.equal(workFor(order).kind, 'change');
  assert.equal(go('change', {sum: sums[0] + 1}), true);
  assert.equal(order.lastMiss, true);
  for (const sum of sums) assert.equal(go('change', {sum}), true);
  assert.equal(order.status, 'ready');

  const slide = open(21, 'kitchen');
  assert.equal(slide.kind, 'slide');
  const board = order.pattern[0];
  assert.equal(go('slide', {moves: [0, 1, 2]}), true);
  assert.equal(order.lastMiss, true);
  // Reverse the scramble: find a solving path by search over the tiny state space.
  const solve = () => {
    const key = b => b.join('');
    const goal = '123456780', seen = new Map([[key(board), null]]), queue = [[board, []]];
    while (queue.length) {
      const [b, path] = queue.shift();
      if (key(b) === goal) return path;
      const gap = b.indexOf(0);
      for (const cell of [gap % 3 ? gap - 1 : -1, gap % 3 < 2 ? gap + 1 : -1, gap > 2 ? gap - 3 : -1, gap < 6 ? gap + 3 : -1].filter(n => n >= 0)) {
        const next = b.slice();
        [next[gap], next[cell]] = [next[cell], next[gap]];
        if (!seen.has(key(next))) { seen.set(key(next), 1); queue.push([next, [...path, cell]]); }
      }
    }
  };
  const moves = solve();
  assert.ok(moves.length > 0 && moves.length <= 14);
  assert.equal(go('slide', {moves}), true);
  assert.equal(order.lastMiss, false);
  assert.equal(workFor(order).kind, 'recipe');
});

test('VIP critics arrive from shift 3, wait a little less, and tip half the menu price', () => {
  const early = createCafe({day: 1}, () => .5);
  early.start();
  for (let i = 0; i < 60; i++) {
    early.tick(5);
    assert.equal(early.state.orders.some(order => order.vip), false);
  }
  assert.equal(early.state.stats.arrivals > 4, true);
  const cafe = createCafe({day: 4}, () => .5);
  cafe.start();
  let vip;
  for (let i = 0; i < 400 && !vip; i++) {
    cafe.tick(.5);
    vip = cafe.state.orders.find(order => order.vip);
  }
  assert.ok(vip, 'a VIP shows up');
  const restored = createCafe(readCheckpoint(cafe.snapshot()), () => .5);
  restored.start();
  assert.equal(restored.state.orders.find(order => order.id === vip.id)?.vip, true);
  for (const other of cafe.state.orders) if (other !== vip) other.status = 'oven';
  assert.equal(play(cafe, 0, 'claim', vip.id), true);
  vip.status = 'ready';
  walk(cafe, 0, 'service');
  const before = cafe.state.stats.earned;
  const {menu} = globalThis.oscarCafe;
  assert.equal(play(cafe, 0, 'serve', vip.id), true);
  assert.equal(cafe.state.stats.earned - before, menu[vip.recipe].value + 2 + Math.round(menu[vip.recipe].value * .5));
  assert.equal(cafe.state.stats.vips, 1);
  assert.ok(cafe.state.achievements.includes('vip'));
  const training = createCafe({day: 4}, () => .5, true);
  training.start();
  for (let i = 0; i < 40; i++) training.tick(1);
  assert.equal(training.state.orders.some(order => order.vip), false);
});

test('foster personalities change needs, adoption thresholds, and adoption funds', () => {
  const {fosterTrait} = globalThis.oscarCafe;
  const idsFor = trait => Array.from({length: 20}, (_, id) => id).filter(id => fosterTrait(id).id === trait);
  const cat = (id, extra = {}) => ({id, name: 'Test ' + id, coat: 'cream', food: 80, joy: 80, trust: 0, careAt: {}, ...extra});
  const [snacky] = idsFor('snacky');
  const [sleepy] = idsFor('sleepy');
  const cafe = createCafe({day: 3, cats: [cat(snacky), cat(sleepy)], catIndex: 20}, () => .5);
  cafe.start();
  cafe.tick(10);
  const [hungry, napping] = cafe.state.cats;
  assert.ok(hungry.food < napping.food - 5);
  const [shy] = idsFor('shy');
  const timid = createCafe({day: 3, cats: [cat(shy, {food: 55, joy: 55, trust: 3})], catIndex: 20}, () => .5);
  assert.equal(timid.canAdopt(timid.state.cats[0]), false);
  timid.state.cats[0].food = timid.state.cats[0].joy = 70;
  assert.equal(timid.canAdopt(timid.state.cats[0]), true);
  timid.start();
  walk(timid, 1, 'fosters');
  const {adoptionReward} = globalThis.oscarCafe;
  timid.state.cats[0].food = timid.state.cats[0].joy = 90;
  assert.equal(play(timid, 1, 'adopt', shy), true);
  assert.equal(timid.state.stats.earned, adoptionReward(3, []) + 10);
  const [cuddly] = idsFor('cuddly');
  const warm = createCafe({day: 3, cats: [cat(cuddly, {food: 40})], catIndex: 20}, () => .5);
  warm.start();
  walk(warm, 1, 'fosters');
  assert.equal(play(warm, 1, 'feed', cuddly), true);
  assert.equal(warm.state.cats[0].trust, 2);
});

test('decor is bought between shifts, unlocks by shift, adds patience, and is saved', () => {
  const {decor} = globalThis.oscarCafe;
  const cafe = createCafe({day: 2, cash: 2000, decor: [0]}, () => .5);
  cafe.start();
  cafe.tick(400);
  assert.equal(cafe.state.phase, 'shop');
  assert.equal(play(cafe, 0, 'decor', 2, {id: 1}), false, 'the armchair waits for chapter 2');
  assert.equal(play(cafe, 0, 'next', 2), true);
  cafe.tick(400);
  const cash = cafe.state.cash;
  assert.equal(play(cafe, 0, 'decor', 3, {id: 1}), true);
  assert.equal(play(cafe, 0, 'decor', 3, {id: 1}), false, 'only once');
  assert.equal(cafe.state.cash, cash - decor[1].cost);
  const saved = readCheckpoint(cafe.snapshot());
  assert.deepEqual(saved.decor, [0, 1]);
  const plain = createCafe({day: 2}, () => .5);
  const cozy = createCafe({day: 2, decor: [0]}, () => .5);
  plain.start();
  cozy.start();
  assert.equal(cozy.state.orders[0].patience - plain.state.orders[0].patience, 1);
  assert.deepEqual(readCheckpoint({...cafe.snapshot(), decor: [0, 0, 99, 'x']}).decor, [0]);
});

test('achievements unlock once, celebrate new ones, credit old saves quietly, and skip training', () => {
  const cafe = createCafe({day: 0}, () => .5);
  cafe.start();
  const first = cafe.state.orders[0];
  assert.equal(play(cafe, 0, 'claim', first.id), true);
  walk(cafe, 0, 'espresso');
  assert.equal(play(cafe, 0, 'pour', first.id, {elapsed: 945, attempt: first.attempt}), true);
  walk(cafe, 0, 'service');
  assert.equal(play(cafe, 0, 'serve', first.id), true);
  assert.deepEqual(cafe.state.fresh, ['first-order']);
  assert.deepEqual(cafe.state.achievements, ['first-order']);
  const saved = readCheckpoint(cafe.snapshot());
  assert.deepEqual(saved.achievements, ['first-order']);
  assert.deepEqual(createCafe(saved).state.fresh, []);
  const veteran = createCafe({day: 10, served: 150, adopted: ['A', 'B'], history: [{day: 0, stars: 3}]});
  assert.deepEqual(veteran.state.fresh, []);
  for (const id of ['first-order', 'regulars', 'first-home', 'three-stars']) assert.ok(veteran.state.achievements.includes(id), id);
  const training = createCafe({}, () => .5, true);
  training.start();
  const order = training.state.orders[0];
  play(training, 0, 'claim', order.id);
  walk(training, 0, 'espresso');
  play(training, 0, 'pour', order.id, {elapsed: 945, attempt: order.attempt});
  walk(training, 0, 'service');
  assert.equal(play(training, 0, 'serve', order.id), true);
  assert.deepEqual(training.state.achievements, []);
});

test('a pastry party serves only dessert-rush recipes, tallies each barista, and trims its order goals', () => {
  const {partyGoals, partyMenus, workFor} = globalThis.oscarCafe;
  const cafe = createCafe({}, () => .3, false, {crewSize: 3, party: true, partyMenu: 'pastry'});
  cafe.start();
  for (let i = 0; i < 30; i++) cafe.tick(5);
  assert.ok(cafe.state.stats.arrivals > 3);
  const seen = new Set();
  const fresh = createCafe({}, () => .7, false, {crewSize: 2, party: true, partyMenu: 'pastry'});
  fresh.start();
  for (let i = 0; i < 25; i++) {
    fresh.state.orders.forEach(order => seen.add(order.recipe));
    fresh.tick(4);
  }
  for (const recipe of seen) assert.ok(partyMenus.pastry.includes(recipe), 'recipe ' + recipe);
  const order = fresh.state.orders.find(item => item.status === 'new');
  assert.equal(play(fresh, 1, 'claim', order.id), true);
  order.status = 'ready';
  walk(fresh, 1, 'service');
  assert.equal(play(fresh, 1, 'serve', order.id), true);
  assert.deepEqual(fresh.state.stats.servedBy, [0, 1]);
  const stats = {earned: 0, served: 0, cleaned: 0};
  const rushOrders = Number(partyGoals(2, stats, 'rush')[1].label.match(/\d+/)[0]);
  const pastryOrders = Number(partyGoals(2, stats, 'pastry')[1].label.match(/\d+/)[0]);
  assert.ok(pastryOrders < rushOrders);
  assert.equal(workFor({recipe: 16, stage: 0}).kind, 'knead');
  assert.equal(createCafe().state.partyMenu, undefined);
});

test('progression is spread over the campaign and every chapter changes the café', () => {
  const {availability, unlocksAt, renovationsAt, shopItems, stationOpen, upgrades} = globalThis.oscarCafe;
  const ceilings = [[3, .2], [11, .45], [23, .75], [35, .92]];
  for (const [day, ceiling] of ceilings) {
    const open = availability(day);
    for (const share of [open.upgrades, open.decor, open.recipes]) assert.ok(share <= ceiling, 'day ' + day + ': ' + share);
  }
  const end = availability(47);
  assert.deepEqual([end.upgrades, end.decor, end.recipes, end.renovations], [1, 1, 1, 1]);
  const firstNight = shopItems(0, []).filter(item => !item.locked);
  assert.equal(firstNight.length, 2, 'only two upgrades on the first night');
  const tiers = upgrades.reduce((total, item) => total + item.tiers.length, 0);
  assert.equal(tiers, 40);
  for (let chapter = 1; chapter < 12; chapter++) {
    const fresh = unlocksAt(chapter * 4);
    assert.ok(fresh.some(item => item.kind === 'renovation'), 'chapter ' + (chapter + 1) + ' renovates');
    assert.ok(fresh.some(item => item.kind === 'upgrade' || item.kind === 'decor'), 'chapter ' + (chapter + 1) + ' opens shop items');
  }
  assert.deepEqual(renovationsAt(1), []);
  assert.deepEqual(renovationsAt(2), ['kitchen']);
  assert.equal(renovationsAt(47).length, 12);
  assert.equal(stationOpen('kitchen', 1), false);
  const cafe = createCafe({day: 1}, () => .5);
  cafe.start();
  assert.equal(play(cafe, 0, 'travel', 'kitchen'), false, 'the kitchen is boarded up until shift 3');
});

test('chapter finales bring a guest of honor, and homed cats come back to visit', () => {
  const finale = createCafe({day: 3, adopted: ['Miso']}, () => .5);
  finale.start();
  finale.tick(6);
  finale.tick(shifts[3][2]);
  const honor = finale.state.orders.find(order => order.honor);
  assert.ok(honor && honor.vip, 'the third guest of a finale is the guest of honor');
  assert.equal(honor.recipe, shifts[3][4].featured);
  assert.equal(shifts[3][4].finale, true);
  assert.equal(shifts[4][4].finale, false);
  const resumed = readCheckpoint(finale.snapshot());
  assert.equal(resumed.resume.orders.find(order => order.id === honor.id).honor, true);

  const visit = createCafe({day: 5, adopted: ['Miso', 'Plum']}, () => .5);
  visit.start();
  visit.tick(6);
  const guest = visit.state.orders[1];
  assert.ok(['Miso', 'Plum'].includes(guest.visitor));
  const saved = visit.snapshot();
  assert.equal(readCheckpoint(saved).resume.orders[1].visitor, guest.visitor);
  assert.equal(readCheckpoint({...saved, adopted: []}).resume.orders[1].visitor, undefined, 'only cats you homed can visit');
  assert.equal(createCafe({day: 5}, () => .5).state.orders.length, 0);
  const lonely = createCafe({day: 5}, () => .5);
  lonely.start();
  lonely.tick(6);
  assert.equal(lonely.state.orders[1].visitor, undefined);
});

test('god mode is a sandbox: everything open, free purchases, endless patience, all stars and chapter jumps', () => {
  const {shopItems, decor, sandbox, godCash, difficultyOrder} = globalThis.oscarCafe;
  assert.equal(difficultyOrder.includes('god'), false);
  assert.equal(sandbox('god'), true);
  assert.equal(sandbox('expert'), false);
  assert.equal(medals(30, {earned: 0, served: 0}, 'god').every(goal => goal.done), true);
  assert.equal(shopItems(0, [], true).some(item => item.locked), false);
  const god = createCafe({pace: 'god'}, () => 0);
  assert.equal(god.state.cash, godCash);
  god.state.phase = 'shop';
  const late = shopItems(0, []).find(item => item.locked);
  assert.equal(play(god, 0, 'buy', 0, {id: late.id, level: 0}), true);
  const lateDecor = decor.find(piece => piece.chapter > 3);
  assert.equal(play(god, 0, 'decor', 0, lateDecor.id), true);
  assert.equal(god.state.cash, godCash);
  // A normal save still can't buy what its chapter hasn't opened.
  const normal = createCafe({pace: 'standard', cash: 5000});
  normal.state.phase = 'shop';
  assert.equal(play(normal, 0, 'buy', 0, {id: late.id, level: 0}), false);
  assert.equal(normal.jump(20), false);
  // Guests wait forever and the run can't be failed.
  god.state.phase = 'lobby';
  assert.equal(god.jump(40), true);
  assert.equal(god.state.day, 40);
  god.start();
  assert.ok(god.state.orders[0].patience > 9000);
  god.tick(shifts[40][1] + 5);
  assert.equal(god.state.history.at(-1).stars, 3);
  // The jump and the sandbox survive a save, even after jumping back to the first shift.
  const back = createCafe(readCheckpoint(god.snapshot()));
  assert.equal(back.state.pace, 'god');
  back.state.phase = 'lobby';
  back.state.catIndex = 200;
  assert.equal(back.jump(0), true);
  const reloaded = readCheckpoint(back.snapshot());
  assert.equal(reloaded.day, 0);
  assert.equal(reloaded.catIndex, 200);
});

test('save names and difficulty are kept per save', () => {
  const cafe = createCafe({pace: 'relaxed'});
  cafe.state.name = 'The Purring Bean';
  const saved = readCheckpoint(JSON.parse(JSON.stringify(cafe.snapshot())));
  assert.equal(saved.name, 'The Purring Bean');
  assert.equal(saved.pace, 'relaxed');
  assert.equal(readCheckpoint({...cafe.snapshot(), name: 'x'.repeat(40) + '\u0007'}).name.length, 24);
  assert.equal(readCheckpoint({...cafe.snapshot(), name: 7}).name, '');
});

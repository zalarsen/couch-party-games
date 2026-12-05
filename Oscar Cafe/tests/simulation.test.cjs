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
  let cafe = createCafe({cash: 50}, () => .6);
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
      assert.equal(cafe.state.cash, 28);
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
  const cafe = createCafe({cash: 250}, () => 0);
  cafe.start();
  cafe.tick(shifts[0][1]);
  assert.equal(play(cafe, 0, 'buy', 0, {id: 4, level: 0}), true);
  assert.equal(play(cafe, 1, 'buy', 0, {id: 4, level: 0}), false);
  assert.equal(play(cafe, 1, 'buy', 0, {id: 4, level: 1}), false);
  assert.equal(play(cafe, 0, 'buy', 0, {id: 3, level: 0}), true);
  assert.equal(play(cafe, 0, 'buy', 0, {id: 3, level: 1}), true);
  assert.equal(shopItems(0, cafe.state.upgrades)[3].level, 2);
  assert.deepEqual(recipeIds(1, cafe.state.upgrades), [0, 1, 3]);
  play(cafe, 0, 'next', 0);
  cafe.tick(6);
  assert.equal(cafe.state.orders[1].recipe, 3);
  const worker = cafe.state.crew[0];
  cafe.tick(.2, [[1, 0]]);
  assert.ok(worker.x > 22);
});

test('stick motion arrives near a station and releases without auto-walking', () => {
  const cafe = createCafe();
  cafe.start();
  cafe.tick(.8, [[1, 0]]);
  const worker = cafe.state.crew[0];
  assert.equal(worker.station, 'espresso');
  assert.equal(worker.destination, null);
  const x = worker.x;
  cafe.tick(1, [[.03, 0]]);
  assert.equal(worker.x, x);
  assert.equal(play(cafe, 0, 'claim', cafe.state.orders[0].id), false);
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
  const cafe = createCafe({day: 10, upgrades: Array(4).fill(4)}, () => 0);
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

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

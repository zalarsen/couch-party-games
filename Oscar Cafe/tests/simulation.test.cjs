const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');

runInThisContext(readFileSync(join(__dirname, '../simulation.js'), 'utf8'));
const {createCafe, shifts} = globalThis.oscarCafe;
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
      cafe = createCafe(JSON.parse(JSON.stringify(cafe.snapshot())), () => .6);
      assert.equal(cafe.state.cash, 28);
      assert.equal(cafe.state.day, 1);
      assert.deepEqual(cafe.state.upgrades, [0]);
      cafe.start();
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

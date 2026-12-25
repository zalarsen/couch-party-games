'use strict';
const test = require('node:test');
const assert = require('node:assert');
const {range, fits, decide, ring} = require('../lobby.js');
global.window = {};
require('../games.js');

test('every game declares a readable player range', () => {
  for (const game of window.couchGames) {
    const [min, max] = range(game.players);
    assert.ok(/\d/.test(game.players) && min >= 1 && max >= min && max <= 64, game.key);
  }
});

test('any headcount from 1 to 64 has something to play', () => {
  for (let people = 1; people <= 64; people++) {
    assert.ok(window.couchGames.some(g => !g.hidden && fits(Object.fromEntries(range(g.players).map((n, i) => [i ? 'max' : 'min', n])), people)), people);
  }
});

test('votes: unanimous, majority, split and waiting', () => {
  assert.deepEqual(decide(['a', 'a']), {key: 'a', wait: 3});
  assert.deepEqual(decide(['a', 'a', 'b']), {key: 'a', wait: 7});
  assert.deepEqual(decide(['a', 'b']), {key: 'split', wait: 6});
  assert.equal(decide(['a', null]), null);
  assert.equal(decide([null, null]), null);
  assert.equal(decide([]), null);
});

test('pads stay inside the plaza and never overlap', () => {
  for (let count = 6; count <= 28; count++) {
    const spots = ring(count);
    assert.equal(spots.length, count);
    for (const [i, a] of spots.entries()) {
      assert.ok(a.w > 0 && a.d > 0 && Math.abs(a.x) + a.w / 2 <= 32.01 && Math.abs(a.z) + a.d / 2 <= 22.01, count + ':' + i);
      for (const b of spots.slice(i + 1)) {
        assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2, count + ' overlap ' + i);
      }
    }
  }
});

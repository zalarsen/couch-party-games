// Run: node "Blitz Alpine/tests/sim.test.js"
const assert = require('node:assert');
const sim = require('../sim.js');

const people = n => Array.from({length: n}, (_, i) => ({id: 'h' + i, human: true, skill: .5}));
// A started race with no obstacles, so only the thing being tested happens.
const race = (event, n, opts) => {
  const s = sim.create(event, people(n), {seed: 3, ...opts});
  s.t = -.001;
  s.rowY = 1e9;
  s.things = [];
  sim.step(s);
  s.events.length = 0;
  return s;
};
const run = (s, seconds, each) => { for (let i = 0; i < seconds * 60; i++) { each?.(); sim.step(s); } };
const put = (s, kind, x, y, r) => s.things.push({kind, x, y, r, gone: false, look: 0});

{ // Nobody moves before GO, even while holding buttons.
  const s = sim.create('downhill', people(2));
  s.skiers[0].in.act = true;
  run(s, 2.5);
  assert.equal(s.skiers[0].y, 0);
}
{ // Tucking is faster, turning is slower while tucked, and both sides together brake.
  const s = race('downhill', 3);
  const [plain, tuck, brake] = s.skiers;
  tuck.in.act = true;
  run(s, 4);
  assert(tuck.y > plain.y + 6, 'tuck wins a straight run');
  brake.in.left = brake.in.right = true;
  run(s, 1);
  assert(brake.v < 5, 'both sides brake');
  brake.in.left = brake.in.right = false;
  plain.angle = tuck.angle = 0;
  plain.in.left = tuck.in.left = true;
  run(s, .2);
  assert(plain.angle < tuck.angle * 2, 'tucked skiers barely turn');
  assert(plain.angle < 0, 'left goes left');
}
{ // A tree crashes you once, then you are safe for a moment.
  const s = race('downhill', 1);
  const p = s.skiers[0];
  put(s, 'tree', 0, 20, .85);
  put(s, 'tree', 0, 24, .85);
  run(s, 5);
  assert.equal(p.stats.trees, 1);
  assert(p.y > 24, 'gets going again');
}
{ // Ramps carry you over trees.
  const s = race('downhill', 1);
  put(s, 'ramp', 0, 20, 2.1);
  put(s, 'tree', 0, 26, .85);
  run(s, 3);
  assert.equal(s.skiers[0].stats.trees, 0);
  assert.equal(s.skiers[0].stats.air, 1);
}
{ // A tucked skier shoves harder than a standing one.
  const s = race('downhill', 2);
  const [a, b] = s.skiers;
  Object.assign(a, {x: 0, y: 50, v: 12, angle: .8, tuck: true});
  Object.assign(b, {x: 1.5, y: 50.3, v: 12});
  a.in.act = true;
  s.cam = 20;
  sim.step(s);
  assert(b.push > 3, 'b is shoved away');
  assert(b.push > Math.abs(a.push), 'and further than a');
}
{ // Falling off the top of the screen in a race gets you a ride back.
  const s = race('downhill', 2);
  const [lead, slow] = s.skiers;
  lead.in.act = true;
  slow.in.left = slow.in.right = true;
  run(s, 6);
  assert(slow.stats.rescues > 0);
  assert(slow.y > s.cam - 3, 'and is back on screen');
}
{ // A yodel makes the avalanche surge and then needs a rest.
  const quiet = race('avalanche', 2), loud = race('avalanche', 2);
  loud.skiers[0].in.yodel = true;
  sim.step(loud); sim.step(quiet);
  loud.skiers[0].in.yodel = true;
  run(loud, 1); run(quiet, 1);
  assert(loud.front > quiet.front + 3);
  assert.equal(loud.skiers[0].stats.yodels, 1);
}
{ // Buried skiers throw snowballs that slow a survivor; the last one skiing wins double.
  const s = race('avalanche', 3);
  const [a, b, c] = s.skiers;
  s.front = 15; a.y = 40; b.y = 40; b.x = 12; c.y = 14;
  sim.step(s);
  assert(c.buried && c.place === 3);
  run(s, 1);
  a.x = c.x = 0;
  c.in.act = true;
  sim.step(s);
  assert.equal(s.balls.length, 1);
  c.in.act = false;
  run(s, 1.5, () => { a.x = 0; });
  assert.equal(c.stats.hits, 1);
  b.y = s.front - 1;
  sim.step(s);
  run(s, 2.4);
  assert(s.over);
  const table = sim.award(sim.rank(s), s.event.mult);
  assert.deepEqual(table.map(r => [r.p.id, r.points]), [['h0', 20], ['h1', 16], ['h2', 12]]);
}
{ // CPU meets always end, with every place filled, for 1 to 8 skiers at each level.
  for (const event of Object.keys(sim.EVENTS)) for (const cpu of Object.keys(sim.CPU_LEVELS)) for (const n of [2, 5, 8]) {
    const s = sim.create(event, Array.from({length: n}, (_, i) => ({id: i})), {seed: n * 31, cpu});
    let i = 0;
    while (!s.over && i++ < 60 * 90) sim.step(s);
    assert(s.over, `${event} ${cpu} ${n} ends`);
    assert.equal(sim.rank(s).length, n);
    assert(s.skiers.every(p => Number.isFinite(p.x + p.y + p.v)));
  }
}
{ // The practice slope never ends and keeps making obstacles.
  const s = sim.create('downhill', people(1), {practice: true});
  run(s, 60);
  assert(!s.over && s.things.some(o => o.y > s.skiers[0].y));
}
console.log('ok');

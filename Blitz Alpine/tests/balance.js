// Run: node "Blitz Alpine/tests/balance.js" [runs] [event] [cpu level]
// One stand-in human against four CPUs. "beginner" sees less and reacts late, "regular" is a decent
// player. Prints how often the human beats at least half the CPUs, and their average place.
const sim = require('../sim.js');
const runs = Number(process.argv[2] ?? 200);
const HUMANS = {beginner: {think: .5, ahead: .8, tuck: .3, noise: 2.4}, regular: {think: .28, ahead: 1.15, tuck: .7, noise: 1.2},
  masher: null}; // holds random buttons and ignores the slope

const [, , , onlyEvent, onlyCpu] = process.argv;
for (const eventId of onlyEvent ? [onlyEvent] : Object.keys(sim.EVENTS)) for (const cpu of onlyCpu ? [onlyCpu] : Object.keys(sim.CPU_LEVELS)) for (const [name, brain] of Object.entries(HUMANS)) {
  let place = 0, half = 0, time = 0, trees = 0, rescues = 0, human = 0;
  for (let n = 0; n < runs; n++) {
    const s = sim.create(eventId, [{id: 'h', human: true, skill: .5}, ...[1, 2, 3, 4].map(id => ({id}))], {seed: n * 77 + 5, cpu});
    const h = s.skiers[0];
    // Think like a CPU of our own level, but with a human's full speed and no easing off.
    const shadow = Object.assign(Object.create(s), {cpu: {...brain, band: 1, slack: 99, top: 1}});
    // A random start spot, so nobody always gets the middle.
    const swap = s.skiers[n % 5]; [h.x, swap.x] = [swap.x, h.x];
    let guard = 0;
    while (!s.over && guard++ < 60 * 120) {
      if (brain) sim.think(shadow, h, 1 / 60);
      else if (guard % 20 === 0) {
        const r = s.random();
        h.in.left = r < .25; h.in.right = r > .25 && r < .5; h.in.act = r > .6;
      }
      sim.step(s);
      s.events.length = 0;
    }
    const at = sim.rank(s).findIndex(r => r.p === h) + 1;
    place += at; half += at <= 3; time += s.t; trees += h.stats.trees; rescues += h.stats.rescues; human += h.done ? h.time : h.buriedAt || s.t;
  }
  const avg = v => (v / runs).toFixed(1);
  console.log(`${eventId.padEnd(10)} CPUs ${cpu.padEnd(7)} ${name.padEnd(9)} avg place ${avg(place)} of 5, beats half ${Math.round(half / runs * 100)}%, event ${avg(time)} s, own ${avg(human)} s, trees ${avg(trees)}, rescues ${avg(rescues)}`);
}

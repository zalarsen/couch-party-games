'use strict';
// Shows where CPU pairs get stuck. Usage: node tests/trace.js [seed] [stage]
const sim = require('../sim.js'), {mulberry} = require('./bots.js');
const seed = +process.argv[2] || 2, stage = +process.argv[3] || 0;
const s = sim.create(Array.from({length: 8}, (_, i) => ({id: 'p' + i, cpu: true})), {random: mulberry(seed)});
const c = s.course;
const feats = [...c.gates.map(g => ['gate', g.x]), ...c.movers.map(m => ['mover', m.x0]), ...c.crumbles.map(m => ['crumble', m.x]), ...c.pads.map(m => ['pad', m.x]), ...c.hazards.map(h => [h.kind, h.x ?? h.x0])].sort((a, b) => a[1] - b[1]);
console.log('features', feats.map(f => f[0] + '@' + Math.round(f[1])).join(' '), 'finish', Math.round(c.finishX));
for (let i = 0; i < 60 * 95; i++) { sim.step(s, 1 / 60); if (i % 600 === 0 && s.phase === 'race') console.log('t', Math.round(s.t), s.pairs.map(p => Math.round(p.progress)).join(' ')); }
const deaths = {};
for (const p of s.players) deaths[p.id] = p.kills;
console.log('kills', JSON.stringify(deaths));

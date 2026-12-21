'use strict';
// Prints the README card tables from cards.js + sim.rulesText so the docs never drift. Usage: node tests/readme-cards.js
const sim = require('../sim.js');
const row = c => `| ${c.icon} ${c.name} | ${c.rarity} | $${c.cost} | ${sim.rulesText(c)} |`;
for (const [title, list] of [['Attacks', sim.CARDS.filter(c => c.type === 'attack')], ['Defenses', sim.CARDS.filter(c => c.type === 'defense')], ['Assets', sim.CARDS.filter(c => c.type === 'asset')], ['Utilities', sim.CARDS.filter(c => c.type === 'utility')], ['Market events', sim.EVENTS]]) {
  console.log(`\n### ${title} (${list.length})\n\n| Card | Rarity | Cost | What it does |\n|---|---|---|---|`);
  for (const c of list) console.log(row(c));
}

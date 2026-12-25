'use strict';
// Family-safety filter for the question bank: no profanity, sexual, drug, alcohol, violence, hate or political/religion-debate terms.
// Used by sim.test.js (and runnable alone: node tests/safety.js).
const BLOCK = [
  // profanity and crude
  'fuck', 'shit', 'bitch', 'bastard', 'asshole', 'damn', 'hell', 'crap', 'piss', 'dick', 'cock', 'pussy', 'slut', 'whore', 'fart', 'butt', 'boob', 'penis', 'vagina', 'balls',
  // sexual / adult
  'sex', 'sexy', 'porn', 'nude', 'naked', 'strip', 'stripper', 'lingerie', 'erotic', 'orgasm', 'condom', 'make out', 'makeout', 'hookup', 'one night stand', 'adult film', 'onlyfans', 'tinder',
  // drugs, alcohol, tobacco
  'drunk', 'beer', 'wine', 'whiskey', 'whisky', 'vodka', 'liquor', 'booze', 'alcohol', 'champagne', 'hangover', 'hungover', 'baileys', 'rum', 'tequila', 'cocktail', 'drug', 'drugs', 'weed', 'marijuana', 'cocaine', 'heroin', 'vape', 'vaping', 'cigarette', 'cigarettes', 'cigar', 'smoking', 'high on', 'stoned',
  // violence and weapons
  'kill', 'murder', 'suicide', 'rape', 'gun', 'guns', 'pistol', 'bomb', 'terrorist', 'stab', 'abuse', 'rob it', 'robbery', 'jail', 'prison', 'criminal', 'arrested',
  // hate / slurs / politics / religion debate
  'nazi', 'hitler', 'racist', 'slur', 'retard', 'faggot', 'nigger', 'trump', 'biden', 'obama', 'democrat', 'republican', 'politics', 'political', 'election', 'abortion', 'religion', 'immigration',
];
const re = new RegExp(`(^|[^a-z])(${BLOCK.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})([^a-z]|$)`, 'i');
function offenders(questions) {
  const bad = [];
  for (const q of questions) for (const t of [q.text, ...q.answers.flatMap(a => [a.text, ...a.aliases])]) { const m = re.exec(t); if (m) bad.push(`${q.id} "${t}" -> ${m[2]}`); }
  return bad;
}
module.exports = {BLOCK, offenders};
if (require.main === module) { const bad = offenders(require('../cards.js').QUESTIONS); console.log(bad.length ? bad.join('\n') : 'clean'); process.exitCode = bad.length ? 1 : 0; }

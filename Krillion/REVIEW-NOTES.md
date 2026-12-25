# Krillion content review notes

Result: 146 -> 318 prompts, every one with 100+ distinct commons; cards.js 327 KB -> ~557 KB (limit 4 MB); loads in a few ms in Node (decode is lazy; not measured in Chrome). `node tests/sim.test.js` passes; `node tests/bots.js 30` rates unchanged (2p 3.0 krillions / 11.3 basic, 4p 6.5 / 23.7, 8p 14.4 / 45.6 per game).

## What changed and why
- Wikidata aliases are no longer used (they produced junk like pineapple=anana). Sitelink floor 25 (12 for proper-noun pools). This dropped 17 old prompts below 100 (e.g. bread, color, sport, dance); several were re-covered by hand top-ups.
- Generic junk filter in build-data.mjs ("as food" glosses etc.); `stop=` option cuts leaky Wikidata tails (farm animal and pet stop before wild animals; reptile and dinosaur dropped because their pools were mostly birds and Latin genera).
- tools/rev-remove.txt: about 120 per-prompt removals (police/soldier/president jobs, gambling, funeral/body/religion-adjacent items, knives and spears, gypsy, non-answers like climate change in natural disasters, non-cuisines).
- Hand-ranked heads (rev-a..h), tail top-ups (top-a..c), recategorizing (rev-rename.txt) so categories follow the requested spread.
- ~170 new prompts: sports, music, movies/TV, kids, jobs, descriptors ("Something yellow..."), words, silly/worst, school, travel, tech, brands, etc.

## Per-category prompt counts
sports 11, music 11, movies 9, pop 8, kids 8, animals 16, nature 10, food 39, body 8, house 12, descriptors 27, jobs 11, hobbies 7, holidays 9, school 10, travel 11, vehicles 7, clothing 9, games 8, tech 8, brands 4, words 11, silly 15, worst 16, people 6, arts 3, everyday 2, life 7, geography 15.
Under 8: hobbies 7, vehicles 7, people 6, arts 3, brands 4 (not required categories except hobbies/vehicles, which are one short).

## Before/after samples
- A job: pool order with cop/soldier/prison officer -> @jobs list, those removed.
- A kind of tea: sprite/"pineapple spear" leaks -> removed.
- A reptile / A dinosaur: birds and genus names -> prompts dropped.
- A farm animal: tail of lion, tiger, wolf -> cut at 113 real answers.
- Worst job in the world: president, police officer, soldier -> removed; stays silly.
- A kind of cuisine: keto, paleo, gluten free -> removed.
- A natural disaster: climate change, erosion, smog -> removed, real events added.
- A famous athlete: doping/wrestling-persona names removed.
- A famous museum: hagia sophia, colosseum, stonehenge -> removed (not museums).
- A pet: neanderthal, imaginary friend, plant -> removed.
- A kind of cat: "Asian" -> removed.
- Something you can throw: spear, axe, knife, grenade -> removed.
- A famous movie: Blood Diamond -> removed.
- A famous band: Cannibal Corpse, Napalm Death -> removed.
- Christmas song: top-ups with carols; Something yellow/orange: real items added.

## Residual doubts
- Wikidata-driven long tails (birds, mammals, fish, cities, lakes, rivers) were only sampled; obscure names remain past rank ~60.
- Hand lists contain some padding-ish tails (descriptor prompts are capped at 135; silly/worst lists not fully audited).
- Aliases: no cross-entry collisions per the matcher; some broad aliases remain (spider=bug, anchovies=fish) in silly lists. football/soccer is not aliased.
- Safety beyond safety.mjs checked by keyword scan only; religion-adjacent Christmas/holiday entries kept.
- Category skew: food 39 (12%), within the 30% cap.

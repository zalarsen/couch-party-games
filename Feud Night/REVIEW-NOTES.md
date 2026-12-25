# Question bank review notes

Scope: all 261 questions in `tools/rows-*.txt`, reviewed as a skeptical party audience. `cards.js` rebuilt with `node tools/build-cards.js`. Result: 263 questions (177 easy / 70 medium / 16 hard), 163 Fast Money (114 with a 30+ point top), 0 safety hits.

## Issues found and fixed (approximate counts)

| Type | Count | Fix |
|---|---|---|
| Aliases that belonged to a different answer (catch-all tails such as "Rapunzel: tiana", "Cheese: provolone", "Bat: raccoon,alligator") | ~110 answers in ~100 questions | Rewrote the rows: stray concepts became their own answer or were dropped; aliases are now real alternatives only |
| Factually wrong or invalid answers | 6 | "swim" while holding breath, spider as an insect, unicycle on a two-wheel list, banana-as-wrong-tree, Cherry as the only non-berry, shark/piranha in "never in your bed" |
| Ambiguous or overlapping answers | 12 | e.g. "Office supplies" overlapped Pens/Paper/Paperclips, "Food" vs "Milk" at the store, Watch TV vs Scroll phone at 3 a.m., "Gesture" vs "Wave", "kind of car" (brands vs body styles) now answered by brands only |
| Safety / inclusivity | 14 | Removed church/prayers/funeral answers (now "Place of worship", "Museum"), sword/bullet/knife/"weapons" aliases, "drink"/"drinking" at New Year, smoke rings, "Votes", "pass gas", streaking, "vegan food" on tofu, toilet-seat-up gender joke, "Grandma driving" ageism, "massage parlor", "Blood" for red |
| Near-duplicates and low-value body-part filler | 12 deleted | type of shoe, wear on head, has wings, farm animal noise, winter sport, eyes/mouth/ears/hands, kitchen appliance, hard to find (duplicate of "lose all the time") |
| Flat or trivial rankings (all 7 days/months/colors) | 3 reframed | "favorite day", "month with a big holiday", "favorite color" |
| Phrasing over 60 chars or unclear | 3 | night-sky question (also factually odd), meeting question, others shortened |
| Fast Money flagged on flat boards | 35 flags removed | Flag now only where the top answer holds 25%+ of the raw weight; none on hard questions |
| Difficulty skew | 4 relevelled | a few easy/hard rows moved to medium so each level stays well populated |

13 new questions replaced the deletions (toolbox, hiccups, campfire, summer vacation, cooking an egg, cooling off, relaxing after a long day, daytime sky, excited, sleepover, hike, answering the phone, disliked gift).

## 15 before / after samples

1. Night sky: "Name something you can only see in the night sky when you're far from the city" (Stars 44, no Moon) -> "Name something you see in the night sky" (Stars, Moon, Planets...).
2. Rapunzel: aliases `tangled,tiana` -> `tangled,flynn's girlfriend` (Tiana is a different princess).
3. Never in your bed: Bear alias "lion,tiger", Bat alias "raccoon,alligator" -> separate Cockroach and Alligator answers.
4. Hold breath: Swim 14 ("swim underwater") -> Sing, Whistle, Cough, Hum.
5. Insect: Spider as an alias bucket -> Beetle, Grasshopper (spiders are not insects).
6. Two wheels: Rickshaw with alias "unicycle" -> E-bike, Tandem bike.
7. Days of week (all 7 near-equal) -> "Name your favorite day of the week" (Friday 30, Saturday 26).
8. Months (all near-equal) -> "Name a month that has a big holiday in it" (December 34, October 20).
9. Quiet places: Church (alias temple, mosque...) and Funeral -> "Place of worship" and "Museum".
10. Office thefts: Office supplies 10 (overlapped Pens, Paper, Paperclips) -> Sticky notes, Coffee mug.
11. Boss dread: "New hire" with aliases "restructuring,layoffs" -> "Layoffs" with the right aliases.
12. Slow things: "Grandma driving: old person, elderly person" -> Glacier, Molasses.
13. Pirate chest: Sword with "knife,dagger,weapons" -> Compass, Skull, Eye patch.
14. Halloween candy: "Raisins: toothbrush,apple,pennies" (not candy) -> M&M's, Peanut butter cups.
15. Meeting: "Name something you do in a meeting that could have been an email" (64 chars) -> "Name something people do in a boring meeting".

## Alias coverage

Aliases per answer rose from ~2.8 to 3.1 after the loader's dedup (singular/plural variants and label-identical forms collapse, and the build caps at 6). About 300 real alternatives were added (brand/generic names, UK/US variants, multiword phrasings, slang); concrete nouns like Tent, Barn, Clown have few honest alternatives. 42 answers still have fewer than 2 aliases.

## Residual doubts

- `tests/eval-matcher.js` pins several texts and answers, so I kept "Name a kind of car" (brand answers; a body-style reading remains possible) and "Bonnie and Clyde" (real criminals, mild; swap if the test owners agree) and "Name a fruit that is red" (overlaps "something that is red").
- Hand case `onios -> Onions` fails in eval-matcher with the matcher as it is now, even with an empty vocabulary and the original pizza row, so it looks matcher-side, not data.
- The bank is US-leaning (Thanksgiving, Fourth of July, football positions, US cities); fine for the audience but not neutral.
- Rankings are still hand-judged; the closest top-two margins are in a handful of deliberately contested boards (hot dog ketchup vs mustard, OJ vs coffee, Superman vs Batman).

// Helper: find Wikidata class ids. node tools/qid.mjs "video game" "tool" ...
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const term of process.argv.slice(2)) {
  await sleep(1500);
  const res = await fetch('https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&limit=5&search=' + encodeURIComponent(term), {headers: {'User-Agent': 'KrillionGameDataBuilder/1.0'}});
  const text = await res.text();
  if (!text.startsWith('{')) { console.log(term + ': (rate limited)'); await sleep(5000); continue; }
  console.log(term + ': ' + JSON.parse(text).search.map(x => `${x.id} ${x.label} (${(x.description || '').slice(0, 40)})`).join(' | '));
}

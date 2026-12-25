// Quick check of hand-written deep lists: distinct answers per prompt after dedupe with the real matcher. node tools/count-deep.mjs [file...]
import fs from 'node:fs';
import {createRequire} from 'node:module';
const match = createRequire(import.meta.url)('../match.js');
const files = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync('.').filter(f => /^deep-.*\.txt$/.test(f) && f !== 'deep-specs.txt');
for (const f of files) for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [cat, text, list] = line.split(' | ');
  const seen = new Set(); let n = 0;
  for (const chunk of list.split(',')) { const k = match.form(chunk.split('=')[0].trim()).flat; if (k && !seen.has(k)) { seen.add(k); n++; } }
  console.log(String(n).padStart(4), n < 100 ? 'SHORT' : '     ', text);
}

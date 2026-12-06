const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');

runInThisContext(readFileSync(join(__dirname, '../simulation.js'), 'utf8'));
const {createCafe, readCheckpoint} = globalThis.oscarCafe;
const key = 'couch-oscar-cafe-v1';
const moduleReady = import('../checkpoint.js');

function browser() {
  let cookie = '';
  let attrs = '';
  let blockLocal = false;
  let clock = 100;
  const storage = new Map();
  return {
    storage,
    withNoLocalStorage() { blockLocal = true; },
    attributes() { return attrs; },
    corruptCookie() { cookie = key + '=broken'; },
    async tab() {
      const {createCheckpointStore} = await moduleReady;
      return createCheckpointStore({
        document: {
          get cookie() { return cookie; },
          set cookie(value) { [cookie, ...attrs] = value.split(';'); },
        },
        location: {href: 'https://example.test/couch-party-games/Oscar%20Cafe/?build=2', protocol: 'https:'},
        getStorage() {
          if (blockLocal) throw Error('Blocked');
          return {getItem: name => storage.get(name), setItem: (name, value) => storage.set(name, value)};
        },
        normalize: readCheckpoint,
        now: () => ++clock,
      });
    },
  };
}

test('legacy local saves migrate to a secure cookie and resume an active shift without local storage', async () => {
  const env = browser();
  const game = createCafe({cash: 52, adopted: ['Miso']});
  env.storage.set(key, JSON.stringify(game.snapshot()));
  const first = await env.tab();
  assert.equal(first.load().save.cash, 52);
  game.start();
  game.tick(3);
  assert.equal(first.save(game.snapshot()), 'saved');
  assert.match(env.attributes().join(';'), /Path=\/couch-party-games\/Oscar%20Cafe\/.*SameSite=Lax.*Secure/);
  env.withNoLocalStorage();
  const loaded = (await env.tab()).load();
  assert.equal(loaded.save.resume.time, 3);
  assert.deepEqual(loaded.save.adopted, ['Miso']);
  assert.equal(loaded.limited, false);
});

test('oversized cookie-only backups preserve the campaign and report their limited detail', async () => {
  const env = browser();
  env.withNoLocalStorage();
  const game = createCafe({cash: 90});
  game.start();
  const raw = game.snapshot();
  raw.resume.extra = 'x'.repeat(4500);
  const first = await env.tab();
  first.load();
  assert.equal(first.save(raw), 'limited');
  const backup = (await env.tab()).load();
  assert.equal(backup.save.cash, 90);
  assert.equal(backup.save.day, 0);
  assert.equal(backup.limited, true);
});

test('a stale tab cannot overwrite the latest save and corrupt cookies fall back to local storage', async () => {
  const env = browser();
  const a = await env.tab();
  const b = await env.tab();
  a.load();
  b.load();
  const original = createCafe({cash: 12}).snapshot();
  assert.equal(a.save(original), 'saved');
  assert.equal(b.save({...original, cash: 0}), 'conflict');
  env.corruptCookie();
  assert.equal((await env.tab()).load().save.cash, 12);
});

test('the full campaign medal ledger fits alongside a compact cookie checkpoint', async () => {
  const env = browser();
  env.withNoLocalStorage();
  const game = createCafe({day: 47, history: Array.from({length: 48}, (_, day) => ({day, stars: day % 4}))});
  game.start();
  const raw = game.snapshot();
  raw.resume.extra = 'x'.repeat(4500);
  const tab = await env.tab();
  tab.load();
  assert.equal(tab.save(raw), 'limited');
  assert.deepEqual((await (await env.tab()).load()).save.history, raw.history);
});

test('a reset clears campaign progress in both storage copies and blocks an older tab from restoring it', async () => {
  const env = browser();
  const previous = createCafe({day: 5, cash: 120, adopted: ['Miso'], history: [{day: 4, stars: 3}]});
  previous.start();
  const stale = await env.tab();
  stale.load();
  assert.equal(stale.save(previous.snapshot()), 'saved');

  const resetting = await env.tab();
  assert.equal(resetting.load().save.day, 5);
  assert.equal(resetting.save(createCafe().snapshot()), 'saved');
  assert.equal(stale.save(previous.snapshot()), 'conflict');

  for (let copy = 0; copy < 2; copy++) {
    if (copy) env.withNoLocalStorage();
    const {save} = (await env.tab()).load();
    assert.equal(save.day, 0);
    assert.equal(save.cash, 0);
    assert.deepEqual(save.adopted, []);
    assert.deepEqual(save.history, []);
    assert.equal(save.resume, undefined);
  }
});

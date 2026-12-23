// Load test for the local phone relay. See README.md. Usage:
//   node loadtest/run.mjs --n 40 --hz 30 --secs 20 [--describe-hz 5] [--describe-bytes 7000]
// Internal: the same file forks itself with --worker to run groups of fake phones.
import {fork, spawn, execFileSync} from 'node:child_process';
import {createServer} from 'node:net';
import {parseArgs} from 'node:util';
import {fileURLToPath, pathToFileURL} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const sdk = pathToFileURL(root + 'node_modules/joinstick/public/').href;
const {values: a} = parseArgs({options: {
  n: {type: 'string', default: '40'}, hz: {type: 'string', default: '30'}, secs: {type: 'string', default: '20'},
  'describe-hz': {type: 'string', default: '5'}, 'describe-bytes': {type: 'string', default: '7000'},
  server: {type: 'string'}, worker: {type: 'boolean'}, quiet: {type: 'boolean'}, json: {type: 'boolean'},
}});
const N = +a.n, HZ = +a.hz, SECS = +a.secs, DHZ = +a['describe-hz'], DBYTES = +a['describe-bytes'];
const nowMs = (t0) => performance.timeOrigin + performance.now() - t0;
const pct = (v, p) => v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))] : NaN;
const sorted = (v) => Float64Array.from(v).sort();
// Phone input is {x, y, b}; there is no spare field, so a timestamp rides in the low digits of x
// (0.1 ms units * 1e-11, so a run is limited to ~40 s) and a sequence number in y (seq * 1e-6). Both stay far below stick resolution.
const encode = (stick, seq, t) => [Math.round(stick * 100) / 100 + Math.round(t * 1e4) * 1e-11, -seq * 1e-6];
const decode = (x, y) => ({seq: Math.round(-y * 1e6), t: Math.round((x - Math.round(x * 100) / 100) * 1e11) / 1e4});

if (a.worker) {
  // ---- phone worker: owns a slice of the fake phones --------------------------------------------
  const {join} = await import(sdk + 'client.js');
  const pads = [], stats = [];
  let t0, timers = [];
  process.on('message', async (m) => {
    if (m.cmd === 'join') {
      t0 = m.t0;
      const res = await Promise.allSettled(m.slots.map(async (slot) => {
        const began = performance.now();
        const pad = await Promise.race([
          join({room: m.room, slot, name: 'P' + slot, server: m.server}),
          new Promise((_, rej) => setTimeout(() => rej(new Error('join timeout 15s')), 15000)),
        ]);
        const st = {slot, joinMs: performance.now() - began, got: 0, lastSeq: 0, lost: 0, delays: []};
        pad.on('message', (d) => {
          if (!d?.seq) return;
          st.got++; st.lost += d.seq - st.lastSeq - 1; st.lastSeq = d.seq;
          st.delays.push(nowMs(t0) - d.t);
        });
        pads.push({pad, st}); stats.push(st);
      }));
      process.send({ev: 'joined', ok: res.filter((r) => r.status === 'fulfilled').length,
        errors: res.filter((r) => r.status === 'rejected').map((r) => r.reason.code ?? r.reason.message),
        joinMs: stats.map((s) => s.joinMs)});
    } else if (m.cmd === 'go') {
      t0 = m.t0;
      for (const {pad, st} of pads) {
        let seq = 0, phase = Math.random() * 6.28, held = 0;
        setTimeout(() => timers.push(setInterval(() => {
          seq++; phase += 0.15;
          if (held > 0 && --held === 0) st.btn = null;
          else if (!st.btn && Math.random() < 1 / (HZ * 1.5)) { st.btn = 'b' + [0, 1, 2, 3, 5, 7][Math.floor(Math.random() * 6)]; held = Math.ceil(HZ * 0.15); }
          const [x, y] = encode(0.9 * Math.sin(phase), seq, nowMs(t0));
          pad.setInput({x, y, buttons: st.btn ? {[st.btn]: true} : {}});
          st.sent = seq;
        }, 1000 / HZ)), Math.random() * 1000 / HZ);
      }
    } else if (m.cmd === 'stop') {
      timers.forEach(clearInterval);
      setTimeout(() => {
        process.send({ev: 'done', stats: stats.map((s) => ({slot: s.slot, sent: s.sent ?? 0, got: s.got, lost: s.lost, delays: s.delays}))});
        pads.forEach(({pad}) => pad.leave());
        setTimeout(() => process.exit(0), 200);
      }, 500);
    }
  });
  process.send({ev: 'ready'});
} else {
  // ---- main: relay child + host + coordinator ---------------------------------------------------
  const freePort = () => new Promise((res) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
  let relay, port, server = a.server;
  if (server && !/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(server)) throw new Error('Refusing to load-test a non-local server.');
  if (!server) {
    port = await freePort();
    relay = spawn(process.execPath, ['server.js', '--port', String(port)], {cwd: root, stdio: ['ignore', 'pipe', 'inherit']});
    await new Promise((res) => relay.stdout.on('data', (d) => /listening/.test(d) && res()));
    server = `http://127.0.0.1:${port}`;
  }
  const relayPid = relay?.pid;
  const cpuSecs = () => { // ps cputime is "[H:]M:SS.ss"; delta of it is a true CPU% (ps %cpu on macOS is a decayed average)
    const [t, rss] = execFileSync('ps', ['-o', 'cputime=,rss=', '-p', String(relayPid)]).toString().trim().split(/\s+/);
    return {cpu: t.split(':').reduce((s, v) => s * 60 + +v, 0), rssMb: +rss / 1024};
  };

  // Spy on the host socket (the only WebSocket in this process) to see every raw frame, as the TV browser would.
  const RealWS = globalThis.WebSocket;
  const tick = {inMsgs: 0, inBytes: 0, delays: [], gaps: 0, late: 0};
  const lastSeq = new Map();
  let t0 = performance.timeOrigin + performance.now();
  globalThis.WebSocket = class extends RealWS {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', (e) => {
        const raw = e.data;
        tick.inMsgs++; tick.inBytes += raw.length;
        if (!raw.startsWith('{"t":"input"')) return;
        const m = JSON.parse(raw), {seq, t} = decode(m.x, m.y);
        const d = nowMs(t0) - t;
        tick.delays.push(d);
        if (d > 100) tick.late++;
        const prev = lastSeq.get(m.slot) ?? 0;
        if (seq > prev) { tick.gaps += seq - prev - 1; lastSeq.set(m.slot, seq); }
      });
    }
  };
  const {host} = await import(sdk + 'host.js');
  const {maxPhoneConnections} = await import(pathToFileURL(root + 'room-capacity.js').href);
  const log = a.quiet || a.json ? () => {} : console.log;
  if (N > maxPhoneConnections) throw new Error(`N=${N} exceeds maxPhoneConnections=${maxPhoneConnections}`);
  const layout = {arrangement: 'arc', stick: 'dpad', buttons: [0, 1, 2, 3, 5, 7, 9].map((n) => ({id: 'b' + n, label: String(n), system: n === 9}))};
  const room = await host({server, slots: maxPhoneConnections, layout});

  const per = 16, groups = [];
  for (let s = 1; s <= N; s += per) groups.push(Array.from({length: Math.min(per, N - s + 1)}, (_, i) => s + i));
  const workers = groups.map(() => fork(fileURLToPath(import.meta.url), ['--worker', '--hz', String(HZ)], {execArgv: []}));
  const wait = (w, ev) => new Promise((res) => w.on('message', function h(m) { if (m.ev === ev) { w.off('message', h); res(m); } }));
  await Promise.all(workers.map((w) => wait(w, 'ready')));
  t0 = performance.timeOrigin + performance.now();
  const joinStart = performance.now();
  workers.forEach((w, i) => w.send({cmd: 'join', room: room.code, server, slots: groups[i], t0}));
  const joined = await Promise.all(workers.map((w) => wait(w, 'joined')));
  const joinOk = joined.reduce((s, j) => s + j.ok, 0);
  const joinMs = joined.flatMap((j) => j.joinMs).sort((x, y) => x - y);
  const joinErrors = joined.flatMap((j) => j.errors);
  log(`joined ${joinOk}/${N} in ${(performance.now() - joinStart).toFixed(0)} ms (per-phone p50 ${pct(joinMs, .5).toFixed(0)} ms, max ${pct(joinMs, 1).toFixed(0)} ms) ${joinErrors.length ? joinErrors : ''}`);

  // Game-like host loops: sample() every frame, describe fan-out.
  let dSeq = 0, dSent = 0, dBytes = 0;
  const filler = 'x'.repeat(Math.max(0, DBYTES - 200));
  const sampler = setInterval(() => { for (let n = 1; n <= N; n++) room.input(n); }, 1000 / 60);
  const describer = DHZ > 0 && setInterval(() => {
    dSeq++;
    for (let n = 1; n <= N; n++) {
      const flat = JSON.stringify({seq: dSeq, t: nowMs(t0), slot: n, describe: filler});
      room.send(n, JSON.parse(flat)); dSent++; dBytes += flat.length;
    }
  }, 1000 / DHZ);

  t0 = performance.timeOrigin + performance.now(); // time zero for stamps starts with the traffic
  workers.forEach((w) => w.send({cmd: 'go', t0}));
  const rows = [];
  let prev = cpuSecs(), prevT = performance.now();
  log('sec  in/s  inKB/s  delay p50/p95/max ms  late  gaps  relayCPU%  rssMB');
  for (let s = 1; s <= SECS; s++) {
    await new Promise((r) => setTimeout(r, 1000));
    const c = cpuSecs(), now = performance.now();
    const d = sorted(tick.delays);
    const row = {sec: s, inPerS: tick.inMsgs, inKB: tick.inBytes / 1024, p50: pct(d, .5), p95: pct(d, .95), max: pct(d, 1),
      late: tick.late, gaps: tick.gaps, cpu: (c.cpu - prev.cpu) / ((now - prevT) / 1000) * 100, rss: c.rssMb};
    prev = c; prevT = now;
    Object.assign(tick, {inMsgs: 0, inBytes: 0, delays: [], gaps: 0, late: 0});
    rows.push(row);
    log(`${String(s).padStart(3)} ${String(row.inPerS).padStart(5)} ${row.inKB.toFixed(0).padStart(7)}  ${row.p50.toFixed(1).padStart(6)}/${row.p95.toFixed(1)}/${row.max.toFixed(1)}  ${row.late} ${row.gaps}  ${row.cpu.toFixed(0).padStart(6)}  ${row.rss.toFixed(0)}`);
  }
  clearInterval(sampler); if (describer) clearInterval(describer);
  workers.forEach((w) => w.send({cmd: 'stop'}));
  const done = await Promise.all(workers.map((w) => wait(w, 'done')));
  const ph = done.flatMap((d) => d.stats);
  const dd = sorted(ph.flatMap((p) => p.delays));
  const steady = rows.slice(3); // skip ramp-up
  const avg = (k) => steady.reduce((s, r) => s + r[k], 0) / steady.length;
  const sentTotal = ph.reduce((s, p) => s + p.sent, 0);
  const result = {
    n: N, hz: HZ, secs: SECS, joinOk, joinErrors, joinP50Ms: pct(joinMs, .5), joinMaxMs: pct(joinMs, 1),
    hostInPerS: avg('inPerS'), relayCpuAvg: avg('cpu'), relayCpuMax: Math.max(...steady.map((r) => r.cpu)), rssMb: Math.max(...rows.map((r) => r.rss)),
    delayP50: avg('p50'), delayP95: avg('p95'), delayMax: Math.max(...rows.map((r) => r.max)),
    lateTotal: rows.reduce((s, r) => s + r.late, 0), gapTotal: rows.reduce((s, r) => s + r.gaps, 0), phonesSent: sentTotal,
    describe: {sentByHost: dSent, bytesEach: dSent ? Math.round(dBytes / dSent) : 0, received: ph.reduce((s, p) => s + p.got, 0),
      lost: ph.reduce((s, p) => s + p.lost, 0), p50: pct(dd, .5), p95: pct(dd, .95), max: pct(dd, 1)},
  };
  if (a.json) console.log(JSON.stringify(result)); else console.log(result);
  room.close(); workers.forEach((w) => w.kill()); relay?.kill();
  setTimeout(() => process.exit(0), 200);
}

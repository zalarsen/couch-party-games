# Phone relay load test

Local-only harness for the Joinstick relay in `../server.js`. It starts the relay as a child on a free
localhost port, joins one host (the TV role, using the package's own `host.js`) and N fake phones (the
package's own `client.js`, spread over worker processes of 16 phones each), then runs for `--secs`.

    node loadtest/run.mjs --n 40 --hz 30 --secs 25            # one run
    node loadtest/run.mjs --n 64 --hz 60 --secs 25 --json     # one JSON line, for scripting

Options: `--n` phones (max `room-capacity.js`), `--hz` input rate per phone, `--secs` (max ~35),
`--describe-hz` (default 5) and `--describe-bytes` (default 7000) for the host-to-phone fan-out,
`--quiet`. It refuses any `--server` that is not localhost.

What it measures: join success and time, host-side message rate and bytes, per-message delay
(phone send time to host receive time, same machine clock), late (>100 ms) and missing (sequence gap)
messages, relay CPU% and RSS (from `ps` cputime deltas), and delivery, loss and delay of the
host-to-phone `describe` messages.

Phones have no spare field in `input`, so the send time rides in the low digits of `x` and a sequence
number in `y`; this makes frames a few bytes larger than real ones. Sticks sweep a sine, with an
occasional 150 ms button press. Delay includes the host process's own event-loop queueing, as in a real
game page. After changing `room-capacity.js`, reinstall `node_modules/joinstick` (the patch is not
re-runnable on an already patched copy): `rm -rf node_modules/joinstick && npm install`.

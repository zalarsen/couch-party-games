# Answer-phone protocol (Feud Night `feud`, Krillion `krillion`)

One phone UI, `answer-controller.js`, serves both games. It draws a screen from whatever the TV last described and sends small messages back. The TV never has to know about pads, rotation or keyboards.

## TV to phone: `couchJoinstick.describe`

```js
couchJoinstick.describe(() => ({
  [playerIndex]: {answer: {mode: 'type', prompt: 'Name a pizza topping', maxLen: 24, timer: 30}},
  _default:      {answer: {mode: 'wait', emoji: '📺', text: 'Watch the TV'}},
}));
```

`describe` runs whenever the game polls its pads (`couchJoinstick.sample()`, which game-runtime.js calls every frame; keep your game loop reading pads even on non-action screens); the host only sends a phone its object when the JSON changes (and again after a phone rejoins). The phone treats the describe as the single truth. Fields below are all optional unless marked. Unknown `mode` shows the wait screen. Text is clipped (prompt 140, others 120 chars) and always rendered as text, never HTML.

Common to every mode: `team: {name, color: '#hex', icon: '🍕'}` (colored chip), `locked: true` (all inputs disabled, nothing is sent), `hint` (small line), `id` (any value; when `id`, `prompt` or `mode` changes the phone clears the typed draft).

| mode | fields |
|---|---|
| `wait` | `emoji`, `text` ("Watch the TV", "Waiting for others…", "Your team is up"), `sub` |
| `type` | `prompt`, `maxLen` (default 40, max 120), `placeholder`, `chips: ['Pepperoni', ...]` (up to 8 tap-to-fill), `timer` (seconds left, phone counts down locally), `timerTotal` (ring size; default is the largest `timer` seen this screen), `answered` (`true` or the accepted text: shows the locked-in screen), `canEdit` (answered screen offers Edit, which sends another `submit`), `hint` |
| `buzz` | `prompt` (small), `label` (default BUZZ), `timer`, `result`: `'pressed'` \| `'won'` (green) \| `'lost'` (red, button disabled) |
| `vote` | `answer` (the text to judge, big) with the Legit / Nope buttons, or `choices: [{id, label}]` for a pick list; `prompt`, `id` (echoed back in the vote), `voted` (`true`, `'ok'`/`'no'` or the picked choice id: shows "Voted"), `locked` closes voting |
| `ready` | `prompt`, `ready: true` (shows "Ready ✓") |

Because the host dedupes by JSON, a changing `timer` is re-sent on each change. Send it once at the start of a round for a smooth local countdown, or every second if you want it exact after a rejoin.

## Phone to TV: `couchJoinstick.onStudioMessage((playerIndex, msg) => ...)`

`msg` is the inner object (the host unwraps `{answer: ...}` for both keys). Every message has an increasing `seq` per phone.

| `msg.type` | extra fields |
|---|---|
| `submit` | `text` (trimmed, at most `maxLen`, never empty) |
| `buzz` | none (phone sends on press, 400 ms debounce, the TV decides who was first) |
| `vote` | `id` (echo of the describe `id`, else null), `ok` (boolean) |
| `pick` | `id` (the chosen `choices[i].id`) |
| `ready` | none |

The phone drops duplicates within 400 ms and sends nothing while `locked`. Treat messages defensively: a phone can resend after reconnect, so keep the first buzz and let a later `submit` replace an earlier one only when you allow edits.

## Acknowledgement

The TV acknowledges by changing the next describe (for example `answered: 'Pepperoni'`, `result: 'won'`, `voted: true`, or a new `mode`). The phone shows "Sending…", turns it into "Sent ✓" after 1.2 s on its own, and discards that guess the moment the describe changes. Never assume the phone knows more than you described.

## Haptics, rejoin

`couchJoinstick.haptic(playerIndex, [30, 40, 30])` buzzes one phone. The phone also buzzes by itself on taps and when it switches from waiting to an active screen. A reconnecting phone keeps its slot (same `?s=` link) and the host re-sends its describe, so keep describing every player each frame and rejoin just works.

## Minimal TV usage

```html
<script src="/joinstick-host.js" data-game="feud" defer></script>
<script>
const answers = {};                               // playerIndex -> text
couchJoinstick.describe(() => ({
  _default: {answer: {mode: 'type', prompt: 'Name a pizza topping', maxLen: 24, canEdit: true, timer: Math.ceil(secondsLeft)}},
  ...Object.fromEntries(Object.keys(answers).map(i => [i, {answer: {mode: 'type', prompt: 'Name a pizza topping', canEdit: true, answered: answers[i]}}])),
}));
couchJoinstick.onStudioMessage((i, m) => { if (m.type === 'submit') answers[i] = m.text; });
</script>
```

Players are indexed as in the rest of Joinstick (`couchJoinstick` pad index); `describe` keys with no entry fall back to `_default`.

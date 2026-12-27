# Couch Party Games: notes for Claude

Browser party games. One **TV** (any computer browser) shows the game; **phones** are controllers. No framework, no bundler. To add a game, read [ADDING-A-GAME.md](ADDING-A-GAME.md) first.

## The two screens

| | TV | Phone |
| --- | --- | --- |
| Page | `index.html` (launcher + lobby); each game in an `<iframe>` | `phone-controllers/public/phone/index.html`, reloaded for each game (`?g=<key>&r=<room>&s=<seat>`) |
| Connection code | `joinstick-host.js` (launcher mode, and game mode inside the iframe) | `pad.js`, plus one module per game that needs a custom screen |
| Input | games call `gameControllerInputs()`; phones look like standard gamepads | stick and `[data-action]` buttons |

Messages go through a relay (`phone-controllers/server.js`; hosted on Render) and, when it can, a direct WebRTC link for stick and buttons. One relay frame is at most 8 KB.

### The handshake (do not break this)

1. The TV sends `{couchGame: key | null}` (`null` = lobby).
2. A phone on a different page reloads into that one. A phone already there **must answer** `{ready: true, couchGame}` every time.
3. The TV ignores a phone's messages and input until that answer. It sends `couchPulse` every 2 s and repeats step 1 (with `couchResync`) to any phone it has lost track of.

If step 2 is skipped, phones look connected but do nothing after the TV reloads or goes back.

### Messages a game can use

- TV to one phone: `window.couchJoinstick.describe(() => ({[padIndex]: info, _default}))`. It arrives as `{<gameKey>: info}`.
- Phone to TV: `send({<gameKey>: ...})`, received with `onStudioMessage((padIndex, message))`. A new key needs a `case` in the `switch (game)` in `joinstick-host.js`.
- Also `haptic(index, ms)`, `label(index)`, `profile(index)`, `invite()`, `backToLobby()`.

## Player 1's menu (free for every game)

The lowest-numbered phone is Player 1. `createMenuMirror` in `joinstick-host.js` reads the game's on-screen menu every 300 ms and `host-menu.js` on the phone lists it; a tap clicks the real control on the TV. The button that reopens the list sits in the phone's top bar: always in the lobby, and in a game only while a menu or pause screen is up (or if the controller has no Pause button). So **write menus as ordinary HTML**:

- Use `<button>`, `<select>`, `<summary>` or checkboxes. Canvas-drawn or gamepad-only choices are invisible to phones.
- Put them in a `<dialog>` or an element whose id or class includes `menu`, `lobby`, `setup`, `options`, `results`, `paused`, `overlay`, `title`, `start` or `card` (the `MENU` regex). That is what opens the sheet on the phone; other buttons are listed below it.
- A label written `Name: value` shows as a two-column row. `aria-pressed` shows as selected. A label starting Start, Play, Resume, Rematch and so on becomes the big button.
- Hide a menu with `hidden`, `display: none` or `visibility: hidden` when play starts, or the sheet stays up.

## Lobby

`lobby.js` is a plaza with a pad per game; players run onto pads to vote. The host can switch between 3D and a flat top-down 2D view of the same scene (`#lobby-view`, also in Player 1's list). It reads cards built by `launcher.js` from `games.js`. **Keep it a playable minigame** (the owner wants that, not a static menu). `players` must hold a real range such as `"2–8 players"`.

## Run and test

```sh
python3 serve.py --no-open --joinstick http://127.0.0.1:3000   # TV
node phone-controllers/server.js --port 3000                   # relay (restart after editing files it serves to phones)
find . -name node_modules -prune -o \( -name '*.test.js' -o -name '*.test.mjs' \) -print0 | xargs -0 -n1 node --test
```

To script both screens in one browser tab (TV and phone on one origin, so both pages are readable):

1. `python3 build-site.py <fresh folder> --relay https://relay.example`, replace `https://relay.example` with `http://127.0.0.1:3000` in the output, serve it with `python3 -m http.server`.
2. On any page of that server, make two iframes: the TV at `/`, the phone at the TV's `.phone-invite` href.
3. Drive the TV with `couchPartyLauncher.lobbyLaunch(key)`; the lobby has `couchLobbyWorld.debug()`.

Two phones in one browser share storage and steal each other's seat: load the second from `localhost` instead of `127.0.0.1`.

## Publish

Push to `main`. `games-watch.yml` in `zalarsen/zacharylarsen-dev` checks hourly (8am to midnight Central) and deploys new commits; with a `SITE_DEPLOY_TOKEN` secret here a push deploys at once. To publish now, run `gh workflow run deploy.yml --ref main` in that repo. The deploy fails unless the live `couch-party-games/build.json` shows the new commit. Files are cached for 30 days: `build-site.py` puts `?v=<build>` on every script and stylesheet, and `launcher.js` reloads once if `version.json` shows a newer build. **Ask before pushing or deploying.**

New phone module or launcher file? Add it to `build-site.py` (copy, `?v=` replacement) and, for launcher files, to `LAUNCHER_FILES` in `serve.py`.

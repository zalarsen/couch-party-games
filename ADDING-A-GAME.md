# Adding a game

Every game is one folder plus one entry in [`games.js`](games.js). That entry gives the game its launcher card, its pad in the lobby plaza, phone routing, local serving (`serve.py`) and publishing (`build-site.py`). Nothing else needs to change.

## 1. Make the folder

Copy `Game Template/` to a new folder, for example `Space Race/`. The template is a working game: every phone, gamepad or keyboard player is a dot that runs and jumps. Its `index.html` has the two lines every game needs:

```html
<script src="../game-runtime.js" defer></script>
<script src="/joinstick-host.js" data-game="space" defer></script>
```

Set `data-game` to the game's key (step 2). Keep the `← All games` link pointing at `/`: inside the launcher it returns everyone to the lobby.

In `game.js`, read controllers with `gameControllerInputs()`. Phones show up there as standard gamepads (`axes[0..1]` is the stick, `buttons[n].pressed` for buttons 0, 1, 2, 3, 5, 7 and 9). `window.couchJoinstick` adds `label(index)`, `profile(index)`, `haptic(index, ms)`, `invite()` and `backToLobby()`.

## 2. Add the registry entry

Add an object to the list in `games.js`. The list order is the order of the cards and the plaza pads.

```json
{
  "key": "space",
  "title": "Space Race",
  "folder": "Space Race",
  "genre": "Zero-g racing",
  "players": "2–8 players",
  "details": "Versus · About 5 min",
  "pad": "2–8 · Versus",
  "accent": "#8fd3ff",
  "cover": "covers/space.webp",
  "coverAlt": "Two rockets racing past a ringed planet",
  "coverSize": [960, 450],
  "files": ["game.js", "style.css"],
  "controller": {"title": "Space Race", "move": "Steer", "actions": [[0, "Boost"], [1, "Brake"], [9, "Pause"]],
    "hint": "Hold Boost on the straights."}
}
```

| Field | Meaning |
| --- | --- |
| `key` | Short id, lowercase letters, numbers and dashes. Must match `data-game`. |
| `folder` | The game's folder (can be nested, like `Blitz 7/game`). |
| `title`, `genre`, `players`, `details` | The launcher card text. |
| `pad` | Optional shorter line kept for older pages; the plaza uses `players`. Defaults to `players`. |
| `accent` | Card and pad highlight colour. |
| `cover`, `coverAlt`, `coverSize` | Card and pad art, relative to the repository root, with its pixel size. Wide art (about 2:1) looks best. |
| `files` | Every file in the folder that the published site needs, besides `index.html`. |
| `controller` | Optional phone layout for games the phone page does not know yet: `move` (stick label, leave out for no stick), `aim: true` for a second stick, `actions` as `[button, label]` pairs using buttons 0, 1, 2, 3, 5, 7 or 9, and `hint`. |

`games.js` must stay valid JSON inside the brackets (double quotes, no trailing commas), because the Python tools read it too. `python3 -c "import games; games.load()"` checks it.

## 3. Try it

Run `Play.command` (or `python3 serve.py`). the site opens straight into the lobby: click your game’s pad. For phones, run the relay (`node phone-controllers/server.js`) and `python3 serve.py --joinstick http://127.0.0.1:3000`.

Pads go round the edge of the plaza and shrink as games are added; past about 28 they get small. `players` must hold the real range, such as "2–8 players", because the lobby reads it to decide which games fit.

## Menus and Player 1

Write setup, pause and results screens as ordinary HTML buttons inside `<section id="menu">`, `#paused`, `#results` or a `<dialog>`, and Player 1 gets them as a tap list on their phone with no extra code. Label choices `Name: value`. Hide the screen when play starts. The rules are in [CLAUDE.md](CLAUDE.md#player-1s-menu-free-for-every-game).

## When a game needs more

Games with a custom phone screen (Blitz 7's playbook, the Cat Cafe, Control Room) have their phone code in `phone-controllers/public/phone/` and their own message handling in `joinstick-host.js`. Start with the generic `controller` layout above and only add game-specific phone code when buttons are not enough.

# Couch Party Games

Local multiplayer browser games for a shared screen. The site opens on a room chooser: **Party Games** (1–8 players, the lobby plaza where phone-controlled runners vote for a game by standing on its pad) or **Big Room** (16–64 phones in a crowd lobby that votes with the stick and button 0; shows games flagged `"big": true` in `games.js`). The choice lasts for the tab session; `?room=party` or `?room=big` skips the chooser and `?bots=N` fakes N players in the Big Room for testing. The games are listed in [`games.js`](games.js); to add one, see [ADDING-A-GAME.md](ADDING-A-GAME.md).

On macOS, open `Play.command` with Python 3 installed. Blitz Hoops uses Wi-Fi phone controllers for player input. Other games also accept keyboard input or standard gamepads. See [Joinstick.md](Joinstick.md) for browser-based phone controllers.

## Hosting

Play at [zacharylarsen.dev/couch-party-games](https://zacharylarsen.dev/couch-party-games/). The `zalarsen/zacharylarsen-dev` portfolio deployment builds the browser assets from this repository's `main` branch and publishes them to Bunny Storage. After updating the games, run **Deploy to Bunny CDN** in the portfolio repository to publish the latest version. GitHub Pages serves redirects for existing links.

For a local static build, run `python3 build-site.py dist` with a fresh output directory. Pass `--relay https://your-relay.example` to include the phone controller page.

To change the relay for the hosted games, set the `CONTROLLER_RELAY_ORIGIN` Actions variable in the portfolio repository and rerun its deployment. The generated phone page uses the same domain and path prefix as the games. The relay runs separately and needs WebSocket support. The relay address is public.

For a Node hosting service, use `phone-controllers` as the root directory, `npm ci` as the build command, and `npm start` as the start command. The relay respects the service's `PORT` setting.

The generated game pages request that search engines omit them from results. Anyone with the address can open them.

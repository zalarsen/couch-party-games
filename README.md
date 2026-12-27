# Couch Party Games

Local multiplayer browser games for a shared screen. The site opens on one lobby (`lobby.js`): a 3D plaza with a pad for every game, for 1 to 64 phones. Every phone, gamepad or keyboard player is a runner who can dash into friends, honk and kick the ball about. Stand on a pad to vote: everyone on it starts the game in 3 seconds, a majority in 7, and if everyone is standing somewhere different a wheel picks between their choices. Games that do not fit the number of players are dimmed. The person at the computer can click any pad to start it, press R for a random one, and Escape to cancel a countdown. The first phone is Player 1 and gets every game's setup, pause and results menu as a tap list. `?bots=N` fakes N players for testing. The games are listed in [`games.js`](games.js); to add one, see [ADDING-A-GAME.md](ADDING-A-GAME.md).

On macOS, open `Play.command` with Python 3 installed. Blitz Hoops uses Wi-Fi phone controllers for player input. Other games also accept keyboard input or standard gamepads. See [Joinstick.md](Joinstick.md) for browser-based phone controllers.

## Hosting

Play at [zacharylarsen.dev/couch-party-games](https://zacharylarsen.dev/couch-party-games/). The `zalarsen/zacharylarsen-dev` portfolio deployment builds the browser assets from this repository's `main` branch and publishes them to Bunny Storage. New commits on `main` are published automatically within about an hour in the daytime; run **Deploy to Bunny CDN** in the portfolio repository to publish at once. GitHub Pages serves redirects for existing links.

For a local static build, run `python3 build-site.py dist` with a fresh output directory. Pass `--relay https://your-relay.example` to include the phone controller page.

To change the relay for the hosted games, set the `CONTROLLER_RELAY_ORIGIN` Actions variable in the portfolio repository and rerun its deployment. The generated phone page uses the same domain and path prefix as the games. The relay runs separately and needs WebSocket support. The relay address is public.

For a Node hosting service, use `phone-controllers` as the root directory, `npm ci` as the build command, and `npm start` as the start command. The relay respects the service's `PORT` setting.

The generated game pages request that search engines omit them from results. Anyone with the address can open them.

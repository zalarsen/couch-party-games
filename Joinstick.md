# Joinstick phone controllers

The Joinstick option works alongside Steam QR Controller, physical pads, and the built-in Blitz 7 Wi-Fi controller. Launch normally for the usual game screens.

## Same Wi-Fi

With Node.js 22 or newer and npm, install the phone relay once from the Couch Party Games folder, then start it:

```sh
npm install --prefix phone-controllers
npm start --prefix phone-controllers
```

Keep it running. In a second terminal, from the Couch Party Games folder:

```sh
./Play.command --joinstick http://127.0.0.1:3000
```

On the games home page, choose **Phone controllers → Start room**. Scan the QR code or open the invite on a phone on the same Wi-Fi. Close the panel and choose a game. The phone switches to that game’s controls. Tap Join to claim a seat. Return to the games home page to change games or disconnect the room.

If the QR points at the wrong network interface, restart the relay with `npm start --prefix phone-controllers -- --public-url http://YOUR-MAC-LAN-IP:3000`. Allow Node to accept incoming connections if macOS prompts you.

## Controller layouts

- **Blitz 7** has an analog stick and buttons that change with your player's role and phase. Hold **Pass** to charge, then release to throw.
- **Blitz Hoops** uses phones exclusively. A holds/releases **Shoot**, becomes **Block** on defense, and taps **Free throw** at the line. B holds **Turbo**, X taps **Steal**, and Y passes or calls for the ball. Start/Pause/Resume stays centered. Chaos adds a named power button below the center controls. Basic skips the CPU draft. In Chaos, captains browse CPU ratings and powers on their phones with Previous/Next and confirm with Draft. After an injury, read the phone instructions and tap Ready, memorize the TV order, then repeat it on the phone. Both clocks stop until recovery ends. Your nickname and accent follow you, with your accent on your jersey stripe. The CPU covers disconnections, and reconnecting returns the same seat.
- **Blitz Track** is a free-for-all track meet for 1–8 phones, with CPUs filling empty lanes. The phone shows two big feet (LEFT = button 2, RIGHT = button 1) and one ACTION button (0) that the TV relabels per event (DIVE, JUMP, PLANT, THROW, RELEASE, PUSH), plus HONK (3), the meet length toggle (5) and START / PAUSE (9). Alternate feet to run; the same foot twice trips you. The phone UI lives in `phone-controllers/public/phone/track-controller.js` and is driven by the TV's `describe` messages. Saved accents color running shoes; a CPU covers a disconnected runner until the phone returns.
- **Bedrock Rivals** jets when you push the stick up. Hold **Dig** or **Fire** while steering. Tap **Pick minion** or **Pick upgrade** for a quick choice on the phone, then **Summon** or **Upgrade** to spend ore. In the lobby, the host can change the match size or start the round.
- **Ringout** uses phones for all player inputs and has independent movement and aiming sticks. Tap **Join** to claim a fighter, then **Ready** after customizing. Hold **Push** to charge it while moving and aiming, then release. Between rounds, choose directly from the upgrade cards on your phone after a short reading pause. The shared screen still shows every option.

## Internet invites

Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) and make sure it is available in your terminal. On the Mac running the game, run:

```sh
npm run internet --prefix phone-controllers
```

This starts a temporary public HTTPS tunnel for the phone relay and opens the local game launcher. Keep the terminal open during play. On the games home page, select **Phone controllers → Start room**. Check that the invite link starts with `https://`. Share that link or scan its QR code. Restarting the command gives you a new link. Test it with Wi-Fi turned off on your phone.

If you already host a relay, forward HTTP routes and WebSocket upgrades to its port, and set `--public-url` or `PUBLIC_URL` to the public HTTPS origin. Then launch the games locally with your relay's address:

```sh
./Play.command --joinstick https://your-relay.example
```

Use a relay you control or trust because the launcher loads its Joinstick browser code. The game itself still runs on the host Mac. Remote phones get the controls, and players elsewhere need a separate view of the game. Stock Joinstick uses four-letter room codes, so use it for trusted playtests and add stronger room admission before offering a public service.

The project's relay accepts up to 64 phone connections per room (raise or lower `maxPhoneConnections` in `phone-controllers/room-capacity.js`, then run `rm -rf node_modules/joinstick && npm install` in `phone-controllers` so the package patch re-applies). The games decide how many players can take a seat. Physical and Steam QR Controller pads count toward each game's own seat limit. A stock Joinstick 0.2.0 relay still works with its original limits and generic D-pad layout.

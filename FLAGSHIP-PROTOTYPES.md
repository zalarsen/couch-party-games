# Flagship prototypes: Control Room + Live on Air

> Control Room has since been rebuilt as a 3D co-op game; see [Control Room/README.md](Control%20Room/README.md). The Control Room notes below describe the old prototype.

These **prototype games are isolated on the `feature/control-room-live-on-air-prototypes` branch** and are **not deployed** to the public site. The existing launcher, games and room system have been preserved.

## Play locally

1. Use this branch of the repository, and install the relay dependencies in `phone-controllers` with `npm ci` (Node.js 22+).
2. Run the regular local game server and Joinstick relay as documented in the repository README and `Joinstick.md`. The game launcher is at the root of the local website; a shared screen opens a phone room and players scan its QR code.
3. Open **Control Room** or **Live on Air** from the launcher. The mobile controllers switch to role-specific portrait touch boards. No downloads, accounts or microphone permissions are needed.
4. For a short simulated session, append `?test=1` to either individual game's URL. This changes Control Room to a 90-second shift and Live on Air to 15/25/8-second production/broadcast/reveal phases per round.
5. Do not publish to `main` or run the portfolio's production deployment until actual multi-device testing and balance review are complete.

## Control Room — Midnight Pier

**Original illustrated boardwalk operations tycoon** with a 9-minute shift, animated Ferris wheel, coaster, boardwalk buildings, customers, three upgrades, electricity, staffing, queues, guest satisfaction, income, and nine possible failures. Emergencies require different departments to complete their action steps in sequence. Available phone roles: **Operations, Engineering, Finance and Guest Experience**.

Roles are automatically combined for fewer players; the intended test group is **3–8**, with best cooperative coverage at 4+. A solo host can preview the animated environment and time simulation without phones, but cannot perform phone-only actions.

## Live on Air — Plausible News Network

**Original news-production improvisation game**: three broadcasts with a preparation phase, live performance and producer review (~10 minutes at normal timings). One or two performers are anchors who speak **aloud in the room**; other roles assemble and hijack the television production through phones: editor, graphics, director and teleprompter. Includes three themed news story sets, original vector illustrations of six news scenes, lower thirds, breaking alerts, cutaways, commercial interruptions, teleprompter lines, camera changes and producer votes. For smaller groups, production responsibilities combine automatically.

## Art and audio provenance

- All custom pier, character, ride, broadcast, news-story and cover illustrations are newly authored **SVG vector drawings in this branch**. No third-party sprite packs, photographs, franchise graphics or broadcast brand assets were copied.
- The game UI uses web-loaded **DM Sans**, **Space Grotesk** and **Playfair Display** font families from Google Fonts (subject to each font's open font license and Google Fonts terms).
- Feedback sounds are original, low-volume Web Audio oscillator cues, generated on-device; no external sound recordings are bundled.
- Design references for mechanics only: *Overcooked!* (team pressure and escalation), *Keep Talking and Nobody Explodes* (asymmetric teamwork), and *Jackbox Talking Points* (in-room speech improvisation). Their artwork and proprietary prompt/scoring systems have not been reproduced.

## Verification status

**Checked:** static JavaScript syntax across the new game scripts, updated launcher, host relay and phone-controller module. Programmatic mocked-host smoke tests exercised: three-player department assignment, economy actions, emergency creation and role-authorized resolution, Control Room ending, Live on Air story selection, preparation-to-live transition, reveal voting and advance into the next broadcast.

**Not yet checked on physical devices:** QR pair/rejoin on Safari/Chrome, direct rendering of role controls after room switching, actual peer-to-relay message round-trip with multiple phones, disconnect/reconnection under poor Wi-Fi, full-screen television display readability, accessibility and game-balance playtesting. The visuals are original vector artwork but are not a replacement for full playtest-based illustration and animation refinement.

## Recommended first session

Test with **four people** on actual phones, beginning with Control Room. Verify that every participant sees their own department board and that repairing one issue visibly hands its next step to another department. Then test Live on Air: one anchor speaks, three producers alter visuals, a lower third, prompt and breaking announcement. After both rounds, record where players stall or where the UI is confusing before adding more content.

// The game registry. Every game in Couch Party Games is one entry here: the launcher cards,
// the lobby plaza pads, phone routing, the local server (serve.py) and the site build
// (build-site.py) all read this list. See ADDING-A-GAME.md.
//
// Keep the list valid JSON (double quotes, no comments or trailing commas inside it),
// because the Python tools read it too. Order here is the order of the cards and pads.
window.couchGames = [
  {
    "key": "ringout",
    "title": "Ringout",
    "folder": "Ringout",
    "genre": "Arena brawler",
    "players": "1–6 players",
    "details": "Versus · CPUs fill seats",
    "accent": "#ffba8e",
    "cover": "covers/ringout.webp",
    "coverAlt": "Two fighters facing off in a Ringout arena",
    "coverSize": [462, 220],
    "files": ["build-mode.js", "card-effects.js", "cards.js", "cosmetics.js", "floor-sprites.svg", "game.js", "kinetic.js",
      "maps.js", "pickups.svg", "sprites.svg", "style.css", "themes.js", "ui-sprites.svg"]
  },
  {
    "key": "air",
    "title": "Live on Air",
    "folder": "Live on Air",
    "genre": "Absurd TV news improv",
    "players": "3–8 players",
    "details": "Improv · About 10 min",
    "pad": "Best with 3–8",
    "accent": "#f4a8bc",
    "cover": "covers/air.svg",
    "coverAlt": "A premium television news broadcast with red on-air graphics",
    "coverSize": [960, 450],
    "files": ["game.js", "style.css"]
  },
  {
    "key": "hoops",
    "title": "Blitz Hoops",
    "folder": "Blitz Hoops",
    "genre": "3-on-3 couch basketball",
    "players": "1–6 players",
    "details": "Teams · CPUs fill seats · Chaos mode unlocks",
    "accent": "#ffc267",
    "cover": "covers/hoops.webp",
    "coverAlt": "Two basketball teams on the hardwood court",
    "coverSize": [960, 500],
    "files": ["game.js", "style.css"]
  },
  {
    "key": "control",
    "title": "Control Room",
    "folder": "Control Room",
    "genre": "Co-op disaster tycoon",
    "players": "3–8 players",
    "details": "Co-op · 9 min shift",
    "pad": "Best with 3–8",
    "accent": "#f3ba8e",
    "cover": "covers/control.svg",
    "coverAlt": "A glowing miniature amusement pier with an illuminated Ferris wheel",
    "coverSize": [960, 450],
    "files": ["game.js", "style.css"]
  },
  {
    "key": "blitz",
    "title": "Blitz 7",
    "folder": "Blitz 7/game",
    "genre": "Couch football",
    "players": "1–14 players",
    "details": "Teams · Easy party rules",
    "accent": "#caff78",
    "cover": "covers/blitz.webp",
    "coverAlt": "Football teams lining up on the field",
    "coverSize": [960, 432],
    "files": ["game.js", "style.css"]
  },
  {
    "key": "track",
    "title": "Blitz Track",
    "folder": "Blitz Track",
    "genre": "Couch track & field",
    "players": "1–16 players",
    "details": "Teams · About 5 min",
    "accent": "#d4fa87",
    "cover": "covers/track.webp",
    "coverAlt": "Two runners racing in a packed track stadium",
    "coverSize": [960, 350],
    "files": ["events.js", "game.js", "style.css"]
  },
  {
    "key": "bedrock",
    "title": "Bedrock Rivals",
    "folder": "Bedrock",
    "genre": "Mining tycoon versus",
    "players": "1–8 players",
    "details": "Team versus · CPUs fill seats",
    "pad": "1–8 · Teams of two",
    "accent": "#67f2d3",
    "cover": "covers/bedrock.webp",
    "coverAlt": "Miners digging for ore between two underground bases",
    "coverSize": [1248, 700],
    "files": ["game.js", "style.css", "phone-controller.js"]
  },
  {
    "key": "cafe",
    "title": "Oscar’s Cat Cafe",
    "folder": "Oscar Cafe",
    "genre": "Cozy café co-op",
    "players": "2–4 players",
    "details": "Co-op · Party shift or story campaign",
    "pad": "2–4 · Co-op",
    "accent": "#ff9cb9",
    "cover": "Oscar Cafe/cafe.svg",
    "coverAlt": "A striped cat café storefront with Oscar at the counter",
    "coverSize": [820, 400],
    "files": ["game.js", "simulation.js", "controller.js", "checkpoint.js", "story.js", "audio.js", "fx.js", "floor.js", "cafe-art.js", "cafe-sfx.m4a", "airport-lounge.m4a",
      "bossa-antigua.m4a", "ceramic-cup.m4a", "coffee-pour.m4a", "cat-purr.m4a", "style.css", "controller.css", "cafe.svg",
      "cat.svg", "cat-plum.svg", "cat-cream.svg", "staff.svg", "floor.svg", "menu-icons.svg"]
  }
];

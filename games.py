"""Read the game registry (games.js) for the Python tools."""
import json
from pathlib import Path
import re
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent
REQUIRED = ("key", "title", "folder", "genre", "players", "accent", "cover", "files")


def load():
    text = (ROOT / "games.js").read_text(encoding="utf-8")
    start = text.index("window.couchGames = ") + len("window.couchGames = ")
    games = json.loads(text[start:text.rindex("]") + 1])
    keys = set()
    for game in games:
        missing = [field for field in REQUIRED if field not in game]
        if missing:
            raise ValueError(f"games.js: {game.get('key', game)} is missing {', '.join(missing)}")
        if not re.fullmatch(r"[a-z][a-z0-9-]{1,23}", game["key"]) or game["key"] in keys or game["key"] == "lobby":
            raise ValueError(f"games.js: bad or repeated key {game['key']!r}")
        keys.add(game["key"])
        if not (ROOT / game["folder"] / "index.html").is_file():
            raise ValueError(f"games.js: {game['folder']}/index.html does not exist")
    return games


def route(game):
    """The URL path of a game's page, as served from the site root."""
    return "/" + quote(game["folder"]) + "/"

"""Build the public games from an explicit list of browser assets."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from shutil import copyfile
from urllib.parse import urlsplit

import games as registry


ROOT = Path(__file__).resolve().parent
# Each game's folder and the files to publish from it come from the registry in games.js.
GAMES = registry.load()
PAGES = {game["folder"]: " ".join(game["files"]) for game in GAMES}
LAUNCHER_FILES = "grid-navigation.js game-runtime.js lobby.js launcher.js"
NOINDEX = '<head>\n<meta name="robots" content="noindex">'


def build(output, relay):
    output.mkdir(parents=True)
    source = ROOT / "phone-controllers/public/phone"
    # Everything that is published counts, so any change to any game gives every page new addresses.
    version_inputs = [Path(__file__), ROOT / "joinstick-host.js", ROOT / "index.html", ROOT / "games.js"]
    version_inputs += [ROOT / name for name in LAUNCHER_FILES.split()]
    version_inputs += [ROOT / folder / name for folder, assets in PAGES.items() for name in ["index.html", *assets.split()]]
    version_inputs += [ROOT / game["cover"] for game in GAMES]
    version_inputs += sorted(path for path in source.iterdir() if path.is_file())
    digest = hashlib.sha256(relay.encode())
    for path in version_inputs:
        digest.update(path.read_bytes())
    revision = digest.hexdigest()[:12]
    host = f"joinstick-host.js?v={revision}"
    profiles = f"profiles.js?v={revision}"
    pad = f"pad.js?v={revision}"
    for folder, assets in {"": LAUNCHER_FILES, **PAGES}.items():
        destination = output / folder
        destination.mkdir(parents=True, exist_ok=True)
        html = (ROOT / folder / "index.html").read_text()
        html = html.replace("<head>", NOINDEX, 1)
        if not folder:
            html = html.replace('href="/', 'href="./')
            # The launcher adds ?v= to every game link and cover from couchGamesVersion.
            html = html.replace('src="./games.js"', f'src="./games.js?v={revision}"')
            html = html.replace('src="./launcher.js"', f'src="./launcher.js?v={revision}"')
            html = html.replace('src="./profiles.js"', f'src="./{profiles}"')
            html = html.replace('src="./lobby.js"', f'src="./lobby.js?v={revision}"')
            html = html.replace('src="./Paradox/three.min.js"', f'src="./Paradox/three.min.js?v={revision}"')
        else:
            parent = "../" * len(Path(folder).parts)
            html = html.replace('src="/joinstick-host.js"', f'src="{parent}{host}"')
            html = html.replace('src="/grid-navigation.js"', f'src="{parent}grid-navigation.js"')
            html = html.replace('href="/"', f'href="{parent}"')
        if folder == "Blitz 7/game":
            html = html.replace('<script src="qr-host.js" defer></script>\n', '')
            html = re.sub(r'  <details class="qr-controller".*?</details>\n', '', html, flags=re.S)
        if folder == "Oscar Cafe":
            html = html.replace('src="/profiles.js"', f'src="{parent}{profiles}"')
            for asset in ("game.js", "simulation.js", "style.css", "controller.css", "cat.svg"):
                html = html.replace(f'"{asset}"', f'"{asset}?v={revision}"')
        if folder in ("Masquerade", "Keep Out", "Control Room"):
            html = html.replace('href="../Paradox/style.css"', f'href="../Paradox/style.css?v={revision}"')
        if folder in ("Control Room", "Paradox", "Masquerade", "Keep Out", "Bankrupt Buddies", "Chain Gang", "Feud Night", "Krillion", "Synergize", "Wobble Bowl", "Bolt Bucket Brawl"):
            for name in ("maps", "sim", "audio", "art", "cards", "match"):
                html = html.replace(f'src="./{name}.js"', f'src="./{name}.js?v={revision}"')
        if folder in ("Control Room", "Live on Air", "Paradox", "Masquerade", "Keep Out", "Bankrupt Buddies", "Chain Gang", "Feud Night", "Krillion", "Synergize", "Wobble Bowl", "Bolt Bucket Brawl"):
            html = html.replace('src="./game.js"', f'src="./game.js?v={revision}"')
            html = html.replace('href="./style.css"', f'href="./style.css?v={revision}"')
        # Pages and files are cached for 30 days, so every script and stylesheet carries the build's version.
        html = re.sub(r'\b(src|href)="((?!https?:|//|data:)[^"?]+\.(?:js|css))(?:\?v=[^"]*)?"', rf'\1="\2?v={revision}"', html)
        (destination / "index.html").write_text(html)
        for asset in assets.split():
            if folder == "Oscar Cafe" and asset == "game.js":
                # Version every module game.js imports so a new release never mixes cached files.
                js = re.sub(r"from '\./([\w-]+\.js)'", rf"from './\1?v={revision}'", (ROOT / folder / asset).read_text())
                js = js.replace("staff.svg#staff", f"staff.svg?v={revision}#staff")
                (destination / asset).write_text(js)
            elif folder == "Oscar Cafe" and asset == "style.css":
                css = (ROOT / folder / asset).read_text()
                for artwork in ("floor.svg", "cafe.svg"):
                    css = css.replace(artwork, f"{artwork}?v={revision}")
                (destination / asset).write_text(css)
            else:
                copyfile(ROOT / folder / asset, destination / asset)
        # a page that loads a script missing from games.js "files" would 404 only on the published site
        for name in re.findall(r'src="(?:\./)?([\w.-]+\.js)', html) if folder else []:
            if not (destination / name).exists():
                raise SystemExit(f"{folder}/index.html loads ./{name} but it is not in the games.js file list")

    (output / "games.js").write_text(f"window.couchGamesVersion = {json.dumps(revision)};\n"
                                     + (ROOT / "games.js").read_text())
    for game in GAMES:
        cover = output / game["cover"]
        if not cover.exists():
            cover.parent.mkdir(parents=True, exist_ok=True)
            copyfile(ROOT / game["cover"], cover)

    copyfile(source / "profiles.js", output / "profiles.js")
    copyfile(source / "direct-link.js", output / "direct-link.js")
    script = ""
    if relay:
        script = (f"const couchJoinstickServer = {json.dumps(relay)};\n"
                  "const couchJoinstickPublicUrl = null;\n"
                  f"const couchJoinstickHostedPhone = {json.dumps(revision)};\n"
                  + (ROOT / "joinstick-host.js").read_text())
        phone = output / "phone"
        phone.mkdir()
        html = (source / "index.html").read_text().replace("<head>", NOINDEX, 1)
        (phone / "index.html").write_text(html.replace('src="./pad.js"', f'src="./{pad}"').replace('href="./pad.css"', f'href="./pad.css?v={revision}"'))
        copyfile(source / "pad.css", phone / "pad.css")
        copyfile(source / "profiles.js", phone / "profiles.js")
        copyfile(source / "direct-link.js", phone / "direct-link.js")
        copyfile(source / "ringout-controller.js", phone / "ringout-controller.js")
        copyfile(source / "track-controller.js", phone / "track-controller.js")
        copyfile(source / "alpine-controller.js", phone / "alpine-controller.js")
        copyfile(source / "action-icons.js", phone / "action-icons.js")
        copyfile(source / "paradox-controller.js", phone / "paradox-controller.js")
        copyfile(source / "masquerade-controller.js", phone / "masquerade-controller.js")
        copyfile(source / "keepout-controller.js", phone / "keepout-controller.js")
        copyfile(source / "bankrupt-controller.js", phone / "bankrupt-controller.js")
        copyfile(source / "inside-controller.js", phone / "inside-controller.js")
        copyfile(source / "synergize-controller.js", phone / "synergize-controller.js")
        copyfile(source / "synergize-controller.css", phone / "synergize-controller.css")
        copyfile(source / "host-menu.js", phone / "host-menu.js")
        copyfile(source / "answer-controller.js", phone / "answer-controller.js")
        copyfile(source / "control-controller.js", phone / "control-controller.js")
        copyfile(source / "wobble-controller.js", phone / "wobble-controller.js")
        copyfile(source / "bots-controller.js", phone / "bots-controller.js")
        copyfile(source / "flagship-controller.js", phone / "flagship-controller.js")
        copyfile(source / "flagship-controller.css", phone / "flagship-controller.css")
        phone_script = (f"const couchPhoneRelay = {json.dumps(relay)};\n" + (source / "pad.js").read_text())
        (phone / "pad.js").write_text(phone_script.replace("./profiles.js", f"./{profiles}")
                                 .replace("./flagship-controller.js", f"./flagship-controller.js?v={revision}")
                                 .replace("./track-controller.js", f"./track-controller.js?v={revision}")
                                 .replace("./alpine-controller.js", f"./alpine-controller.js?v={revision}")
                                 .replace("./paradox-controller.js", f"./paradox-controller.js?v={revision}")
                                 .replace("./masquerade-controller.js", f"./masquerade-controller.js?v={revision}")
                                 .replace("./keepout-controller.js", f"./keepout-controller.js?v={revision}")
                                 .replace("./bankrupt-controller.js", f"./bankrupt-controller.js?v={revision}")
                                 .replace("./inside-controller.js", f"./inside-controller.js?v={revision}")
                                 .replace("./host-menu.js", f"./host-menu.js?v={revision}")
                                 .replace("./answer-controller.js", f"./answer-controller.js?v={revision}")
                                 .replace("./control-controller.js", f"./control-controller.js?v={revision}")
                                 .replace("./wobble-controller.js", f"./wobble-controller.js?v={revision}")
                                 .replace("./bots-controller.js", f"./bots-controller.js?v={revision}")
                                 .replace("./synergize-controller.js", f"./synergize-controller.js?v={revision}")
                                 .replace("../Oscar%20Cafe/controller.js", f"../Oscar%20Cafe/controller.js?v={revision}"))
    (output / "joinstick-host.js").write_text(script)
    # launcher.js compares this with its own version to notice that the browser kept an old page.
    (output / "version.json").write_text(json.dumps({"revision": revision}) + "\n")
    (output / ".nojekyll").touch()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--relay", default="", help="Public HTTPS origin for Joinstick.")
    args = parser.parse_args()
    if args.relay:
        try:
            url = urlsplit(args.relay)
            if (url.scheme != "https" or not url.hostname or url.username is not None
                    or url.path not in ("", "/") or url.query or url.fragment or url.port == 0):
                raise ValueError
        except ValueError:
            parser.error("--relay must be an HTTPS origin with no credentials or path")
    if args.output.exists():
        parser.error("output directory already exists; choose a fresh folder")
    build(args.output, args.relay.rstrip("/"))

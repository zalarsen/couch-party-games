"""Build the public games from an explicit list of browser assets."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from shutil import copyfile
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
PAGES = {
    "Blitz 7/game": "game.js style.css",
    "Blitz Hoops": "game.js style.css",
    "Blitz Track": "events.js game.js style.css",
    "Oscar Cafe": "game.js simulation.js controller.js checkpoint.js story.js audio.js airport-lounge.m4a bossa-antigua.m4a ceramic-cup.m4a coffee-pour.m4a cat-purr.m4a style.css controller.css cafe.svg cat.svg cat-plum.svg cat-cream.svg staff.svg floor.svg menu-icons.svg",
    "Bedrock": "game.js style.css phone-controller.js",
    "Control Room": "game.js style.css",
    "Live on Air": "game.js style.css",
    "Ringout": ("build-mode.js card-effects.js cards.js cosmetics.js floor-sprites.svg "
                "game.js kinetic.js maps.js pickups.svg sprites.svg style.css themes.js ui-sprites.svg"),
}
COVERS = ("blitz", "hoops", "track", "ringout", "bedrock")
NOINDEX = '<head>\n<meta name="robots" content="noindex">'


def build(output, relay):
    output.mkdir(parents=True)
    source = ROOT / "phone-controllers/public/phone"
    version_inputs = [ROOT / "joinstick-host.js", source / "index.html", source / "profiles.js",
                      source / "pad.js", ROOT / "Oscar Cafe/index.html"]
    version_inputs += [ROOT / "Oscar Cafe" / name for name in PAGES["Oscar Cafe"].split()]
    version_inputs += [ROOT / game / name for game in ("Control Room", "Live on Air") for name in PAGES[game].split()]
    version_inputs += [source / "flagship-controller.js", source / "flagship-controller.css", ROOT / "index.html", ROOT / "lobby-world.js"]
    digest = hashlib.sha256(relay.encode())
    for path in version_inputs:
        digest.update(path.read_bytes())
    revision = digest.hexdigest()[:12]
    host = f"joinstick-host.js?v={revision}"
    profiles = f"profiles.js?v={revision}"
    pad = f"pad.js?v={revision}"
    for folder, assets in {"": "grid-navigation.js game-runtime.js lobby-world.js", **PAGES}.items():
        destination = output / folder
        destination.mkdir(parents=True, exist_ok=True)
        html = (ROOT / folder / "index.html").read_text()
        html = html.replace("<head>", NOINDEX, 1)
        if not folder:
            html = html.replace('href="/', 'href="./')
            html = html.replace('href="./Oscar%20Cafe/"', f'href="./Oscar%20Cafe/?v={revision}"')
            html = html.replace('src="./Oscar%20Cafe/cafe.svg"', f'src="./Oscar%20Cafe/cafe.svg?v={revision}"')
            html = html.replace('src="./profiles.js"', f'src="./{profiles}"')
            html = html.replace('src="./joinstick-host.js"', f'src="./{host}"')
            html = html.replace('src="./lobby-world.js"', f'src="./lobby-world.js?v={revision}"')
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
        if folder in ("Control Room", "Live on Air"):
            html = html.replace('src="./game.js"', f'src="./game.js?v={revision}"')
            html = html.replace('href="./style.css"', f'href="./style.css?v={revision}"')
        (destination / "index.html").write_text(html)
        for asset in assets.split():
            if folder == "Oscar Cafe" and asset == "game.js":
                js = (ROOT / folder / asset).read_text().replace("./controller.js", f"./controller.js?v={revision}")
                js = js.replace("./checkpoint.js", f"./checkpoint.js?v={revision}")
                js = js.replace("./story.js", f"./story.js?v={revision}")
                js = js.replace("./audio.js", f"./audio.js?v={revision}")
                js = js.replace("staff.svg#staff", f"staff.svg?v={revision}#staff")
                (destination / asset).write_text(js)
            elif folder == "Oscar Cafe" and asset == "style.css":
                css = (ROOT / folder / asset).read_text()
                for artwork in ("floor.svg", "cafe.svg"):
                    css = css.replace(artwork, f"{artwork}?v={revision}")
                (destination / asset).write_text(css)
            else:
                copyfile(ROOT / folder / asset, destination / asset)

    covers = output / "covers"
    covers.mkdir()
    for game in COVERS:
        file = f"{game}.webp"
        copyfile(ROOT / "covers" / file, covers / file)
    for file in ("control.svg", "air.svg"):
        copyfile(ROOT / "covers" / file, covers / file)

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
        (phone / "index.html").write_text(html.replace('src="./pad.js"', f'src="./{pad}"'))
        copyfile(source / "pad.css", phone / "pad.css")
        copyfile(source / "profiles.js", phone / "profiles.js")
        copyfile(source / "direct-link.js", phone / "direct-link.js")
        copyfile(source / "ringout-controller.js", phone / "ringout-controller.js")
        copyfile(source / "flagship-controller.js", phone / "flagship-controller.js")
        copyfile(source / "flagship-controller.css", phone / "flagship-controller.css")
        phone_script = (f"const couchPhoneRelay = {json.dumps(relay)};\n" + (source / "pad.js").read_text())
        (phone / "pad.js").write_text(phone_script.replace("./profiles.js", f"./{profiles}")
                                 .replace("./flagship-controller.js", f"./flagship-controller.js?v={revision}")
                                 .replace("../Oscar%20Cafe/controller.js", f"../Oscar%20Cafe/controller.js?v={revision}"))
    (output / "joinstick-host.js").write_text(script)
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

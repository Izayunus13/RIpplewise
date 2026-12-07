"""Blender renders -> web assets in public/brand. Run with Windows Python + Pillow: py -3.12 assets-src/scripts/brand-assets.py

Inputs:  docs/concept/logo-transparent.png, assets-src/out/fallback/plip-<mood>.png (plip.py --fallback)
Outputs: public/brand/logo-{40,80,120}.webp (header logo 1x/2x/3x), public/brand/plip/<mood>.webp (static Plip)
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / "public" / "brand"
(BRAND / "plip").mkdir(parents=True, exist_ok=True)

# header logo: trim to the visible droplet (ignore near-zero alpha haze), then scale to 40/80/120 px tall
logo = Image.open(ROOT / "docs" / "concept" / "logo-transparent.png").convert("RGBA")
bbox = logo.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
logo = logo.crop(bbox)
for h in (40, 80, 120):
    w = round(logo.width * h / logo.height)
    logo.resize((w, h), Image.LANCZOS).save(BRAND / f"logo-{h}.webp", "WEBP", quality=90, method=6)
print(f"logo aspect {logo.width}:{logo.height} -> width at 40 px = {round(logo.width * 40 / logo.height)}")

# static Plip per mood: same square framing as the live view, 512 px, alpha kept
for mood in ("calm", "worried", "alarmed", "celebrating"):
    im = Image.open(ROOT / "assets-src" / "out" / "fallback" / f"plip-{mood}.png").convert("RGBA")
    im.resize((512, 512), Image.LANCZOS).save(BRAND / "plip" / f"{mood}.webp", "WEBP", quality=82, method=6)

for f in sorted(BRAND.rglob("*.webp")):
    print(f"{f.relative_to(ROOT)}  {f.stat().st_size / 1024:.1f} KiB")

# app icons from the 3D mark: apple-icon (iOS rounds it, so full-bleed navy), manifest any + maskable (logo in the
# central safe zone so Android's circle/squircle masks never clip it)
NAVY = (7, 17, 42, 255)  # theme #07112A


def icon(size, logo_frac, bg):
    canvas = Image.new("RGBA", (size, size), bg)
    h = round(size * logo_frac)
    mark = logo.resize((round(logo.width * h / logo.height), h), Image.LANCZOS)
    canvas.alpha_composite(mark, ((size - mark.width) // 2, (size - mark.height) // 2))
    return canvas


icon(180, 0.74, NAVY).convert("RGB").save(ROOT / "src" / "app" / "apple-icon.png", optimize=True)
icon(192, 0.86, (0, 0, 0, 0)).save(BRAND / "icon-192.png", optimize=True)
icon(512, 0.86, (0, 0, 0, 0)).save(BRAND / "icon-512.png", optimize=True)
icon(512, 0.58, NAVY).convert("RGB").save(BRAND / "icon-maskable-512.png", optimize=True)
for f in [ROOT / "src" / "app" / "apple-icon.png", *sorted(BRAND.glob("icon-*.png"))]:
    print(f"{f.relative_to(ROOT)}  {f.stat().st_size / 1024:.1f} KiB")

# 3D model for the web (run after plip.py). meshopt, not Draco: drei bundles the meshopt decoder, while Draco would
# fetch its decoder from a third-party CDN. --quantization-volume scene keeps node pivots (shoulders, hips) in place;
# the default per-mesh volume bakes a dequantize offset into each node and moves the pivots.
import subprocess  # noqa: E402

subprocess.run("npx gltf-transform meshopt assets-src/out/plip.glb public/models/plip.glb --quantization-volume scene",
               shell=True, check=True, cwd=ROOT)
print(f"public/models/plip.glb  {(ROOT / 'public' / 'models' / 'plip.glb').stat().st_size / 1024:.1f} KiB")

# Push-notification icons for public/firebase-messaging-sw.js: app icon + Android badge (white on transparent; Android
# uses only the badge's alpha). The badge is the mono SVG mark rasterized by headless Chrome (Pillow has no SVG).
import shutil  # noqa: E402

ICONS = ROOT / "public" / "icons"
ICONS.mkdir(exist_ok=True)
shutil.copyfile(BRAND / "icon-192.png", ICONS / "icon-192.png")
svg = (ROOT / "brand" / "logo" / "ripplewise-mark-mono.svg").read_text(encoding="utf-8")
page = ROOT / "assets-src" / "out" / "badge.html"
page.write_text(f'<html><body style="margin:0;background:transparent;color:#fff">'
                f'{svg.replace("<svg ", "<svg width=72 height=72 ", 1)}</body></html>', encoding="utf-8")
# shortcut: fixed Chrome path on this Windows machine; pass another browser path here when building elsewhere
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000",
                "--window-size=72,72", f"--screenshot={ICONS / 'badge-72.png'}", page.as_uri()],
               check=True, capture_output=True)
badge = Image.open(ICONS / "badge-72.png").convert("RGBA")
assert badge.size == (72, 72) and badge.getchannel("A").getextrema() == (0, 255), "badge must be alpha-only artwork"
print(f"public/icons/icon-192.png, badge-72.png  {(ICONS / 'badge-72.png').stat().st_size / 1024:.1f} KiB")

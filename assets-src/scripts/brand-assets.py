"""Blender renders -> web assets in public/brand. Run with Windows Python + Pillow: py -3.12 assets-src/scripts/brand-assets.py

Inputs:  assets-src/out/fallback/plip-<mood>.png (plip.py --fallback), assets-src/out/plip.glb
Outputs: public/brand/plip/<mood>.webp (static Plip), public/models/plip.glb
(App icons and the favicon come from the RW monogram: node assets-src/scripts/rw-icons.mjs)
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / "public" / "brand"
(BRAND / "plip").mkdir(parents=True, exist_ok=True)

# static Plip per mood: same square framing as the live view, 512 px, alpha kept
for mood in ("calm", "worried", "alarmed", "celebrating"):
    im = Image.open(ROOT / "assets-src" / "out" / "fallback" / f"plip-{mood}.png").convert("RGBA")
    im.resize((512, 512), Image.LANCZOS).save(BRAND / "plip" / f"{mood}.webp", "WEBP", quality=82, method=6)

for f in sorted(BRAND.rglob("*.webp")):
    print(f"{f.relative_to(ROOT)}  {f.stat().st_size / 1024:.1f} KiB")

# 3D model for the web (run after plip.py). meshopt, not Draco: drei bundles the meshopt decoder, while Draco would
# fetch its decoder from a third-party CDN. --quantization-volume scene keeps node pivots (shoulders, hips) in place;
# the default per-mesh volume bakes a dequantize offset into each node and moves the pivots.
import subprocess  # noqa: E402

subprocess.run("npx gltf-transform meshopt assets-src/out/plip.glb public/models/plip.glb --quantization-volume scene",
               shell=True, check=True, cwd=ROOT)
print(f"public/models/plip.glb  {(ROOT / 'public' / 'models' / 'plip.glb').stat().st_size / 1024:.1f} KiB")

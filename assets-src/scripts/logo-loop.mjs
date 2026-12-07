// Header logo loop: assets-src/out/logo-loop/f_*.png (logo.py -- --loop 96) -> public/brand/logo-loop-80.webp
// (animated, loops forever) + logo-{40,80,120}.webp (frame 0, the still for reduced motion).
// Every frame is cropped to the UNION of all frames' visible pixels, so the drop never jitters inside its box.
// Run from the repo root: node assets-src/scripts/logo-loop.mjs
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SRC = 'assets-src/out/logo-loop';
const OUT = 'public/brand';
const FPS = 24;

const files = readdirSync(SRC).filter((f) => /^f_\d+\.png$/.test(f)).sort().map((f) => join(SRC, f));
if (files.length < 2) throw new Error(`no frames in ${SRC}`);

// union bbox of alpha > 8 (ignore the faint haze at the very edge)
let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
let W = 0;
let H = 0;
for (const f of files) {
  const { data, info } = await sharp(f).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  [W, H] = [info.width, info.height];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (data[y * W + x] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
}
const box = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
console.log(`${files.length} frames ${W}x${H}, crop`, box, `aspect ${(box.width / box.height).toFixed(4)}`);

const frame = (f, h) => sharp(f).extract(box).resize({ height: h, kernel: 'lanczos3' }).png().toBuffer();

// one 80 px loop (2x of the 40 px max) also serves 3x screens: 120 px cost +50 % bytes for no visible gain at this size
for (const h of [80]) {
  const frames = await Promise.all(files.map((f) => frame(f, h)));
  const out = join(OUT, `logo-loop-${h}.webp`);
  const info = await sharp(frames, { join: { animated: true } })
    .webp({ quality: 60, alphaQuality: 70, effort: 6, loop: 0, delay: frames.map(() => Math.round(1000 / FPS)) })
    .toFile(out);
  console.log(out, `${(info.size / 1024).toFixed(1)} KiB`);
}
for (const h of [40, 80, 120]) {
  const out = join(OUT, `logo-${h}.webp`);
  const info = await sharp(await frame(files[0], h)).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(out);
  console.log(out, `${info.width}x${info.height}`);
}

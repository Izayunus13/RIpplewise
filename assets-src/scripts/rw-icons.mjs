// RW monogram → every web asset. Run: node assets-src/scripts/rw-icons.mjs
// In:  assets-src/out/logo/rw-3d.png when a fresh Blender render exists (assets-src/blender/logo.py), else the committed
//      master brand/logo/ripplewise-mark-3d.png; brand/logo/ripplewise-mark-mono.svg for the notification badge.
// Out: brand/logo/ripplewise-mark-3d.png (trimmed master), public/brand/rw-logo.webp (header), src/app/icon.png (tab icon),
//      src/app/apple-icon.png, public/brand/icon-{192,512,maskable-512}.png, public/icons/icon-192.png + badge-72.png
//      (push notifications; Android uses only the badge's alpha).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const at = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const MASTER = at('brand/logo/ripplewise-mark-3d.png');
const RENDER = at('assets-src/out/logo/rw-3d.png');

// Trim to mark + shadow (alpha > ~2%), keep a small margin, store at 1200 px wide.
if (existsSync(RENDER)) {
  const { info } = await sharp(RENDER).trim({ threshold: 5, background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer({ resolveWithObject: true });
  const left = -(info.trimOffsetLeft ?? 0);
  const top = -(info.trimOffsetTop ?? 0);
  const pad = 16;
  await sharp(RENDER)
    .extract({ left: Math.max(0, left - pad), top: Math.max(0, top - pad), width: info.width + 2 * pad, height: info.height + 2 * pad })
    .resize({ width: 1200 })
    .png({ compressionLevel: 9 })
    .toFile(MASTER);
}
const master = readFileSync(MASTER);
const { width: mw, height: mh } = await sharp(master).metadata();

// Mark centred in a square; `fill` = share of the side the mark spans; bg = null keeps it transparent.
async function square(size, fill, bg, file) {
  const w = Math.round(size * fill);
  const mark = await sharp(master).resize({ width: w }).toBuffer();
  const h = Math.round((w * mh) / mw);
  const base = bg
    ? sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg[0]}"/><stop offset="1" stop-color="${bg[1]}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`))
    : sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
  await base
    .composite([{ input: mark, left: Math.round((size - w) / 2), top: Math.round((size - h) / 2) }])
    .png({ compressionLevel: 9 })
    .toFile(at(file));
}

const WALL = ['#FFFFFF', '#E8F0FF']; // light "wall" behind the raised mark, so its shadow shows on home screens
// Header: 3.6x the largest CSS height (40 px), so it stays sharp on dense screens.
await sharp(master).resize({ height: 144 }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(at('public/brand/rw-logo.webp'));
await square(96, 1, null, 'src/app/icon.png');
await square(180, 0.9, WALL, 'src/app/apple-icon.png');
await square(192, 0.9, WALL, 'public/brand/icon-192.png');
await square(512, 0.9, WALL, 'public/brand/icon-512.png');
await square(512, 0.7, WALL, 'public/brand/icon-maskable-512.png'); // inside the 80% safe zone
await square(192, 0.9, WALL, 'public/icons/icon-192.png');
const mono = readFileSync(at('brand/logo/ripplewise-mark-mono.svg'), 'utf8').replaceAll('currentColor', '#FFFFFF');
const badgeMark = await sharp(Buffer.from(mono), { density: 300 }).resize({ width: 64 }).toBuffer();
await sharp({ create: { width: 72, height: 72, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: badgeMark, gravity: 'center' }])
  .png({ compressionLevel: 9 })
  .toFile(at('public/icons/badge-72.png'));

const { channels } = await sharp(at('public/icons/badge-72.png')).metadata();
if (channels !== 4) throw new Error('badge must keep its alpha channel');
const { height } = await sharp(at('public/brand/rw-logo.webp')).metadata();
if (height !== 144) throw new Error('header logo must be 144 px tall');
for (const f of ['brand/logo/ripplewise-mark-3d.png', 'public/brand/rw-logo.webp', 'src/app/icon.png', 'src/app/apple-icon.png', 'public/brand/icon-192.png', 'public/brand/icon-512.png', 'public/brand/icon-maskable-512.png', 'public/icons/icon-192.png', 'public/icons/badge-72.png'])
  console.log(f, (statSync(at(f)).size / 1024).toFixed(1), 'KiB');

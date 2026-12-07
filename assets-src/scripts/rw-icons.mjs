// RW monogram → every raster icon. Run: node assets-src/scripts/rw-icons.mjs
// In:  brand/logo/ripplewise-mark.svg (tile), ripplewise-mark-mono.svg (letters only)
// Out: src/app/icon.svg (favicon), src/app/apple-icon.png, public/brand/icon-{192,512,maskable-512}.png,
//      public/icons/icon-192.png + badge-72.png (push notifications; Android uses only the badge's alpha)
import { copyFileSync, readFileSync, statSync } from 'node:fs';
import sharp from 'sharp';

const root = new URL('../../', import.meta.url);
const at = (p) => new URL(p, root);
const tile = readFileSync(at('brand/logo/ripplewise-mark.svg'), 'utf8');
const mono = readFileSync(at('brand/logo/ripplewise-mark-mono.svg'), 'utf8');
const letters = tile.match(/<g fill="none"[\s\S]*?<\/g>/)[0];
const defs = tile.match(/<defs>[\s\S]*?<\/defs>/)[0];
// Full-bleed square (iOS and Android masks round it themselves); the letters scaled into the safe zone.
const bleed = (scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${defs}<rect width="64" height="64" fill="url(#rw-tile)"/><rect width="64" height="64" fill="url(#rw-sheen)"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${letters}</g></svg>`;
const png = (svg, size, file) => sharp(Buffer.from(svg), { density: (72 * size) / 64 }).resize(size, size).png({ compressionLevel: 9 }).toFile(new URL(file, root).pathname.replace(/^\/(\w:)/, '$1'));

copyFileSync(at('brand/logo/ripplewise-mark.svg'), at('src/app/icon.svg'));
await png(bleed(0.92), 180, 'src/app/apple-icon.png');
await png(tile, 192, 'public/brand/icon-192.png');
await png(tile, 512, 'public/brand/icon-512.png');
await png(bleed(0.72), 512, 'public/brand/icon-maskable-512.png');
await png(tile, 192, 'public/icons/icon-192.png');
await png(mono.replace('currentColor', '#FFFFFF'), 72, 'public/icons/badge-72.png');

const { channels } = await sharp(new URL('public/icons/badge-72.png', root).pathname.replace(/^\/(\w:)/, '$1')).metadata();
if (channels !== 4) throw new Error('badge must keep its alpha channel');
for (const f of ['src/app/icon.svg', 'src/app/apple-icon.png', 'public/brand/icon-192.png', 'public/brand/icon-512.png', 'public/brand/icon-maskable-512.png', 'public/icons/icon-192.png', 'public/icons/badge-72.png'])
  console.log(f, (statSync(at(f)).size / 1024).toFixed(1), 'KiB');

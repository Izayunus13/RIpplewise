// tokens.json → CSS custom properties (prefixed --rw-* so they never collide with Tailwind's @theme names).
// Run: node scripts/build-tokens.mjs  → writes design-system/tokens.css and src/styles/tokens.css
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const tokens = JSON.parse(readFileSync(new URL('../design-system/tokens.json', import.meta.url)));
const here = (p) => new URL(p, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const outs = [here('../design-system/tokens.css'), here('../src/styles/tokens.css')];

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const lines = [];
const walk = (obj, path) => {
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'meta' || k.startsWith('$')) continue;
    const p = [...path, kebab(k)];
    if (Array.isArray(v)) v.forEach((x, i) => lines.push(`  --rw-${p.join('-')}-${i + 1}: ${x};`));
    else if (v && typeof v === 'object') {
      // spring presets are JS-only (motion library), not CSS
      if ('stiffness' in v) continue;
      walk(v, p);
    } else lines.push(`  --rw-${p.join('-')}: ${v};`);
  }
};
walk(tokens, []);

const css = `/* Generated from design-system/tokens.json — do not edit by hand. */\n:root {\n${lines.join('\n')}\n}\n`;
for (const out of outs) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, css);
  console.log(`wrote ${lines.length} custom properties → ${out}`);
}

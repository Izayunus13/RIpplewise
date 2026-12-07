// tokens.json → CSS custom properties (prefixed --rw-* so they never collide with Tailwind's @theme names).
// Run: node scripts/build-tokens.mjs  → writes design-system/tokens.css and src/styles/tokens.css
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const tokens = JSON.parse(readFileSync(new URL('../design-system/tokens.json', import.meta.url)));
const here = (p) => new URL(p, import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const outs = [here('../design-system/tokens.css'), here('../src/styles/tokens.css')];

const kebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
const walk = (obj, path, lines = []) => {
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'meta' || k.startsWith('$')) continue;
    const p = [...path, kebab(k)];
    if (Array.isArray(v)) v.forEach((x, i) => lines.push(`  --rw-${p.join('-')}-${i + 1}: ${x};`));
    else if (v && typeof v === 'object') {
      // spring presets are JS-only (motion library), not CSS
      if ('stiffness' in v) continue;
      walk(v, p, lines);
    } else lines.push(`  --rw-${p.join('-')}: ${v};`);
  }
  return lines;
};
const { light, ...base } = tokens;
const lines = walk(base, []);

// Themes (§18.10): :root = light, .dark = the original (dark) values. Every color/gradient/elevation token needs both.
const name = (line) => line.split(':')[0];
const lightLines = new Map(walk(light, []).map((l) => [name(l), l]));
const themed = lines.filter((l) => /^ {2}--rw-(color|gradient|elevation)-/.test(l));
const missing = themed.map(name).filter((n) => !lightLines.has(n));
const extra = [...lightLines.keys()].filter((n) => !themed.some((l) => name(l) === n));
if (missing.length || extra.length) throw new Error(`light theme out of sync. missing: ${missing} extra: ${extra}`);

const root = lines.map((l) => lightLines.get(name(l)) ?? l);
const css = `/* Generated from design-system/tokens.json — do not edit by hand. */\n:root {\n${root.join('\n')}\n}\n.dark {\n${themed.join('\n')}\n}\n`;
for (const out of outs) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, css);
  console.log(`wrote ${lines.length} custom properties (${themed.length} per theme) → ${out}`);
}

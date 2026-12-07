// WCAG 2.2 contrast gate for design tokens. Run: node scripts/check-contrast.mjs (exit 1 on failure).
import { readFileSync } from 'node:fs';

const t = JSON.parse(readFileSync(new URL('../design-system/tokens.json', import.meta.url)));

const parse = (s) => {
  if (s.startsWith('#')) return [...[1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), 1];
  const [r, g, b, a = 1] = s.match(/[\d.]+/g).map(Number);
  return [r, g, b, a];
};
// Alpha-composite fg over an opaque bg.
const over = (fg, bg) => {
  const [r, g, b, a] = parse(fg);
  const [R, G, B] = parse(bg);
  const mix = (x, y) => Math.round(x * a + y * (1 - a));
  return `#${[mix(r, R), mix(g, G), mix(b, B)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
const lum = (hex) => {
  const [r, g, b] = parse(hex).slice(0, 3).map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

// Both themes (§18.10): tokens.color is dark, tokens.light.color is light.
const checks = [];
for (const [theme, c] of Object.entries({ dark: t.color, light: t.light.color })) {
  // worst-case glass: strongest fill over the lightest (dark theme) or darkest (light theme) page surface
  const glass = over(c.glass.fillStrong, theme === 'dark' ? c.bg.raised : c.bg.navy);
  const surfaces = { 'bg.abyss': c.bg.abyss, 'bg.navy': c.bg.navy, 'bg.raised': c.bg.raised, glassStrong: glass };
  const add = (name, fg, bg, min) => checks.push([`[${theme}] ${name}`, fg, bg, min]);
  for (const [sName, s] of Object.entries(surfaces)) {
    for (const k of ['primary', 'secondary', 'muted']) add(`text.${k} on ${sName}`, c.text[k], s, 4.5);
    for (const k of ['safe', 'caution', 'alert', 'info']) add(`state.${k} text on ${sName}`, c.state[k], s, 4.5);
    add(`primary.base text on ${sName}`, c.primary.base, s, 4.5);
    add(`accent.base text on ${sName}`, c.accent.base, s, 4.5);
    add(`focus ring on ${sName}`, c.focus, s, 3);
  }
  add('text.onPrimary on primary.base', c.text.onPrimary, c.primary.base, 4.5);
  add('text.onPrimary on primary.strong', c.text.onPrimary, c.primary.strong, 4.5);
  add('text.onAccent on accent.base', c.text.onAccent, c.accent.base, 4.5);
  add('text.onCaution on state.caution', c.text.onCaution, c.state.caution, 4.5);
  add('text.onAlert on state.alert', c.text.onAlert, c.state.alert, 4.5);
  add('text.primary on alertTint/navy', c.text.primary, over(c.state.alertTint, c.bg.navy), 4.5);
  add('text.primary on cautionTint/navy', c.text.primary, over(c.state.cautionTint, c.bg.navy), 4.5);
  add('state.alert on alertTint/navy', c.state.alert, over(c.state.alertTint, c.bg.navy), 4.5);
  // the primary gradient's lightest stop must still carry on-primary text
  const stops = (theme === 'dark' ? t.gradient : t.light.gradient).primary.match(/#[0-9a-f]{6}/gi);
  for (const s of stops) add(`text.onPrimary on gradient.primary stop ${s}`, c.text.onPrimary, s, 4.5);
}

let failed = 0;
for (const [name, fg, bg, min] of checks) {
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.toFixed(2).padStart(5)} ≥ ${min}  ${name}`);
}
console.log(failed ? `\n${failed} contrast check(s) failed` : `\nAll ${checks.length} contrast checks pass (WCAG AA)`);
process.exit(failed ? 1 : 0);

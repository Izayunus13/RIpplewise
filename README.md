# Ripplewise

**Small spends, big ripples.** Ripplewise helps students and young professionals make their money last until the next pay day. It tracks everyday spending, warns *before* overspending, predicts exactly when money runs out, and plans savings goals. The guide is **Plip**, the Ripplewise AI water droplet.

> Status: **Phase 1 (architecture, design system, 3D concepts) complete, awaiting checkpoint approval.** The app itself is built in Phase 2.

| Doc | What's in it |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | system diagram, data flow, module boundaries, data model, ADRs |
| [DECISIONS.md](DECISIONS.md) | every default chosen, tooling installed and why |
| [SETUP.md](SETUP.md) | Firebase Console / CLI steps the owner must do by hand |
| [design-system/MASTER.md](design-system/MASTER.md) | design rules; tokens in `design-system/tokens.json` |
| [docs/checkpoint/](docs/checkpoint/index.html) | visual Phase 1 review page (logo, Plip, tokens, architecture) |
| [assets-src/blender/](assets-src/blender/) | Blender 5.0 scripts that build the logo and Plip |

**Stack:** Next.js 16 (App Router) · TypeScript strict · Tailwind 4 · Firebase (Auth, Firestore, Functions, FCM, App Check, App Hosting) · React Three Fiber · next-intl (23 locales, RTL) · Vitest · Playwright.

## Useful scripts (Phase 1)
```bash
node scripts/build-tokens.mjs     # design-system/tokens.json → tokens.css
node scripts/check-contrast.mjs   # WCAG AA gate for the palette
"C:/Program Files/Blender Foundation/Blender 5.0/blender.exe" -b --factory-startup -P assets-src/blender/plip.py -- --mood calm
```

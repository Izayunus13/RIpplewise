# Decisions log

Every default chosen instead of asking, with the reason. Newest phase at the bottom of each section. Architecture-level decisions are ADRs in [ARCHITECTURE.md §10](ARCHITECTURE.md#10-architecture-decision-records); this file links to them instead of repeating them.

---

## Phase 1 — Tooling (2026-12-07)

### Environment found
| Tool | Version | Note |
|---|---|---|
| Node / npm / pnpm | 22.15.0 / 10.9.2 / 10.34.9 | Node 22 satisfies AI SDK 7 and Firebase Functions v2 |
| Python | 3.12.7 | needed by ui-ux-pro-max |
| Firebase CLI | 15.20.0 | emulators + deploy |
| Blender | **5.0.0** (`C:/Program Files/Blender Foundation/Blender 5.0/blender.exe`) | available → assets are modelled in Blender, no procedural-only fallback needed |
| Git | 2.53 | remote `origin` = github.com/Izayunus13/RIpplewise (branch `main`) |
| `claude` CLI | not on PATH | used the binary bundled with the VS Code extension to install plugins |

### Installed and why
| Need | Installed | Source / signal | Why this one |
|---|---|---|---|
| Firebase | **`firebase@firebase` plugin** (marketplace `firebase/agent-skills`) | official Firebase repo; ~195K installs per skill | 15 skills incl. `firebase-auth-basics`, `firebase-firestore`, `firestore-rules-creation`, `firebase-security-rules-auditor`, `firebase-app-hosting-basics`, `firebase-ssr`. The primary marketplace path worked; no fallback needed. |
| Skill discovery | `find-skills` | vercel-labs | already installed |
| Design intelligence | `ui-ux-pro-max` | nextlevelbuilder | already installed; used for the design system |
| Video | HyperFrames core set (`hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`, `motion-doctrine`, `seam-craft`, `captions-overlay`) | heygen-com | already installed. `remotion-to-hyperframes` was already present from an earlier install; **not used**, because this repo has no Remotion composition. |
| Blender | `blender-web-pipeline` + `scenario-blender-expert` | freshtechbro (4.7K) / scenario | already installed; covers glTF/GLB export and Blender 5.x API pitfalls. Skipped `roble3/blender-*` (6K) as duplicates. |
| React Three Fiber | `threejs-react-three-fiber` | — | already installed; no better-rated R3F skill surfaced |
| Architecture | `engineering:architecture`, `engineering:system-design` | engineering plugin | already installed; used for ARCHITECTURE.md (ADR format) |
| next-intl / i18n | **`next-intl-add-language`** | github/awesome-copilot (9.4K installs) | top install count and a GitHub-owned source; other next-intl skills had ≤ 632 installs |
| Next.js | **`vercel-react-view-transitions`** | vercel-labs/agent-skills (216K) | route/page transitions synced with the 3D formations. `vercel:react-best-practices` is already present via plugin. The Next.js API source of truth is the docs bundled in `node_modules/next/dist/docs/`. |
| Web push | — (none installed) | search returned only unrelated skills (clerk-expo, grafana) | FCM web push is done from official Firebase docs + the Firebase plugin |

`npx skills add … -g` printed "PromptScript does not support global skill installation"; that only concerns another agent target. Both skills installed for Claude Code (`~/.claude/skills`).

---

## Phase 1 — Product & engineering defaults

| # | Decision | Reason |
|---|---|---|
| D1 | Repo = one Next.js 16 app at root + `functions/` package (esbuild bundles the engine) | [ADR-001](ARCHITECTURE.md#adr-001--single-nextjs-package--separate-functions-package) |
| D2 | Hosting: **Firebase App Hosting**; deploys are run by the owner only (no automatic deploys from this build, and no Vercel) | [ADR-002](ARCHITECTURE.md#adr-002--hosting-firebase-app-hosting-not-vercel); owner instruction 2026-12-07 |
| D3 | Pinned majors at start: Next 16.5, React 19.3, next-intl 4.16, firebase 13.4, firebase-admin 14.5, firebase-functions 7.4, three 0.187, @react-three/fiber 9.8, drei 10.7, postprocessing 3.2, maath 0.10, motion 15, zod 4.6, vitest 5.1, Playwright 1.65, Tailwind 4.3, date-fns 4.4 + @date-fns/tz 1.5, ai 7.1 + @ai-sdk/anthropic 4.0 | latest stable on npm on 2026-12-07 |
| D4 | Alerts created only by Functions with deterministic ids | [ADR-004](ARCHITECTURE.md#adr-004--alerts-are-created-server-side-only-keyed-by-a-deterministic-id) |
| D5 | One 15-min scheduler + per-user `nextTickAt` | [ADR-005](ARCHITECTURE.md#adr-005--one-15-minute-scheduler--per-user-nexttickat) |
| D6 | LLM: AI SDK 7 + Anthropic provider, default `claude-sonnet-5-5`, env-configurable (`AI_MODEL`); template bank is the guaranteed path | [ADR-006](ARCHITECTURE.md#adr-006--llm-through-ai-sdk-7-with-the-anthropic-provider-behind-libaiproviderts). Data-use terms must be reviewed before production (SETUP.md). |
| D7 | Goal names never reach the LLM: sent as `goal_1…`, the client swaps `[[goal:id]]` for the real name | the privacy rule allows category names but not user-written labels |
| D8 | Without the LLM, chat offers quick-action chips + a numeric "can I afford X" parser | full NLU without an LLM in 23 languages is Phase 2 scope |
| D9 | Default categories: Food & drinks, Transport, Shopping, Bills & utilities, Entertainment, Health, Education, Personal care, Gifts & social, Other; built-ins are i18n keys, custom ones are user text | cover a student/young-professional month; keys keep them localized |
| D10 | Defaults: daily reminder 20:00 local, quiet hours 22:00–07:00, currency from locale region (id→IDR, ms→MYR, en→USD, …), timezone from `Intl` | sensible, all editable in onboarding/settings |
| D11 | Currency digits = `Intl` resolved digits with a practice override table (IDR → 0, …) | ISO 4217 lists IDR with 2 decimals, but everyday prices in Indonesia have none |
| D12 | No analytics in the MVP | the "no amounts/notes in analytics" rule is easiest to keep by not adding any yet |
| D13 | AI rate limit 30 messages / hour / user, 500 chars per message | cost and abuse guard; adjustable |
| D14 | Locale-prefixed routes (`/id/dashboard`), proxy in `src/proxy.ts` | [ADR-009](ARCHITECTURE.md#adr-009--i18n-next-intl-4-with-locale-prefixed-routes); Next 16 renamed `middleware.ts` to `proxy.ts` |

---

## Phase 1 — Design system

| # | Decision | Reason |
|---|---|---|
| S1 | Style: **Glassmorphism** with real depth (sheen gradient + inset highlight + layered shadow) | ui-ux-pro-max top style for financial dashboards; matches "deep clear water at night" |
| S2 | Palette from the brief, not the tool (the tool suggested trust-blue + green) | brief is explicit: navy, aqua/teal, soft violet, teal/amber/coral states |
| S3 | Coral alert `#FF7A6B` instead of rose `#FB7185` | reads as "coral", ≥ 4.5:1 on all surfaces, and distinct from the violet accent |
| S4 | **Manrope** for Latin/Cyrillic/Vietnamese; Noto Sans {Arabic, Devanagari, Bengali, Thai, SC, TC, JP, KR} per locale | tool's first type pick (Caveat/Quicksand) is handwritten; its fintech search ranked DM Sans first, but DM Sans has no Cyrillic/Vietnamese. Manrope covers 14 of 23 locales in one file family, with tabular figures. |
| S5 | Urdu uses Noto Sans Arabic (Naskh-style) in the UI, not Nastaliq | Nastaliq needs very tall line boxes and breaks compact UI; revisit with a native reviewer |
| S6 | Contrast gate script in CI (`scripts/check-contrast.mjs`) — 47 pairs incl. muted text on strongest glass over lightest bg | "WCAG AA contrast for all text" made testable |
| S7 | Tokens single-sourced in `design-system/tokens.json` → CSS vars → Tailwind `@theme` + R3F mood colors | [ADR-010](ARCHITECTURE.md#adr-010--design-tokens-as-the-single-styling-source) |

---

## Checkpoint — scope cuts approved by the owner (2026-12-07, "setuju teruss")

| # | Brief asked | Built instead | Why |
|---|---|---|---|
| C1 | AI bank ≥ 1,000 templates × 23 locales | Full set (≥ 60 intents × 3 moods × 6 variants) for **en + id**; other locales start with 2 variants per cell, same schema, `needsReview: true` | ~23k unreviewed machine strings is cost without quality; the instant-fallback need is met |
| C2 | 23 locales polished at launch | Routing, fonts, RTL and all UI keys for 23 locales; polish priority en, id, ar (the 3 QA locales) | QA in the brief covers 3 locales |
| C3 | 20–30 s promo video | Hero loop only; promo deferred | the landing page needs only the loop |
| C4 | Framer Motion + View Transitions (+ GSAP) | View Transitions + CSS for DOM, `maath` damping for 3D; no Motion/GSAP dependency | one animation system per layer |
| C5 | Header logo: AVIF/WebP 1x/2x/3x + animated WebM | WebP 1x/2x/3x + CSS shimmer | a video loop at 32 px is not worth the bytes |
| C6 | Postprocessing DOF + AO + bloom | Bloom only, high tier | protects the ≥ 30 fps phone target |
| C7 | Blender bone rig for Plip | Named nodes + pivots, code-driven; blink via shape key/scale | animation lives in code by design |

---

## Phase 1 — 3D

| # | Decision | Reason |
|---|---|---|
| T1 | Logo + Plip modelled in Blender 5.0 via headless Python scripts (`assets-src/blender/*.py`), re-runnable | Blender is installed; scripts make assets reproducible and reviewable in git |
| T2 | Plip GLB = named nodes with pivots now; bone rig + blink shape keys finalised in Phase 2d | animation and mood logic live in R3F code (asset-swappable), as the brief requires |
| T3 | Header logo = pre-rendered transparent AVIF/WebP 1x/2x/3x (+ short WebM loop), never a WebGL canvas | brief §9.1; protects LCP |
| T4 | Scene lighting in the app = drei Lightformers (no HDR download) | keeps total 3D payload < 3 MB |

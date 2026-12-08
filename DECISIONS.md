# Decisions log

Every default chosen instead of asking, with the reason. Newest phase at the bottom of each section. Architecture-level decisions are ADRs in [ARCHITECTURE.md §10](ARCHITECTURE.md#10-architecture-decision-records); this file links to them instead of repeating them.

---

## Phase 1 — Tooling (2026-12-07)

### Environment found
| Tool | Version | Note |
|---|---|---|
| Node / npm / pnpm | 22.15.0 / 10.9.2 / 10.34.9 | Node 22 satisfies vitest 5 and Firebase Functions v2 |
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
| D3 | Pinned majors at start: Next 16.5, React 19.3, next-intl 4.16, firebase 13.4, firebase-admin 14.5, firebase-functions 7.4, three 0.187, @react-three/fiber 9.8, drei 10.7, postprocessing 3.2, maath 0.10, zod 4.6, vitest 5.1, Playwright 1.65, Tailwind 4.3, date-fns 4.4 + @date-fns/tz 1.5, @anthropic-ai/sdk 1.17 | latest stable on npm on 2026-12-07. Phase 3 swapped the planned `ai` + `@ai-sdk/anthropic` for the official SDK (see D6). |
| D4 | Alerts created only by Functions with deterministic ids | [ADR-004](ARCHITECTURE.md#adr-004--alerts-are-created-server-side-only-keyed-by-a-deterministic-id) |
| D5 | One 15-min scheduler + per-user `nextTickAt` | [ADR-005](ARCHITECTURE.md#adr-005--one-15-minute-scheduler--per-user-nexttickat) |
| D6 | LLM behind `LlmProvider`. Since A6, Gemini Developer API is the default; the official `@anthropic-ai/sdk` (`claude-opus-5-5`, server-side refusal fallbacks) remains the alternative; template bank is the guaranteed path | [ADR-006](ARCHITECTURE.md#adr-006--llm-behind-libaiproviderts-gemini-default-anthropic-alternative). Changed in Phase 3 from "AI SDK 7 + claude-sonnet-5-5": the Claude API reference recommends the official SDK and Opus 5.5 as the default model. Data-use terms must be reviewed before production (SETUP.md). |
| D7 | Goal names never reach the LLM: tools return `[[goal:<doc id>]]` tokens (random ids), the client swaps them for the real name; recurring names likewise as `[[recurring:<id>]]` | the privacy rule allows category names but not user-written labels |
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

---

## Phase 2a — Engine (lead, 2026-12-07)

| # | Decision | Reason |
|---|---|---|
| E1 | Goal contributions made this cycle leave the spendable balance: `B = I − S − C` (`Snapshot.saved` = C). `G_future` = each auto-goal's per-cycle amount not yet contributed this cycle, capped at what the goal still needs | otherwise safe-to-spend jumps up the moment a user moves money to savings |
| E2 | `safeToday = floor(max(0, B + spentToday − R_future − G_future) / whole days left incl. today)`; `safeRemainingToday = safeToday − spentToday` (manual expenses only) | the brief's literal fractional `D_rem` makes the allowance grow through the day and explode in the last hours before pay day; this version is stable within a day and exact after each expense |
| E3 | Trigger keys carry a suffix for `milestone` (the milestone) and `recurring-due` (the due day) | a 50 % milestone or the second weekly bill would otherwise be deduped by the earlier alert of the same cycle |
| E4 | Fewer than 3 days of data → `insufficient-data`, **unless** the balance runs out before pay day even with zero further spending (then that certain date is shown) | "not enough data" must not hide a run-out that's already certain |
| E5 | Run-out simulation: pending planned contributions and unlogged/overdue recurring items are charged on day 0; past pay day it continues without income for the ± σ range | matches §4.5; the range can honestly extend past pay day |
| E6 | Only the highest category level reached is emitted (info / caution / alert); budgets ≤ 0 have no level | jumping from 40 % to 105 % should produce one alert, not three |
| E7 | `canAfford` = amount ≤ `safeRemainingToday`; the run-out "after" projection books the purchase as one-time (so it doesn't distort the burn rate) | a one-off purchase is not a new spending pace |

## Phase 3 — Ripplewise AI (lead, 2026-12-07)

| # | Decision | Reason |
|---|---|---|
| A1 | `POST /api/ai/chat` `{message ≤ 500, locale}` → `{text, source: 'llm'|'template', mood}`; 400 invalid, 401 auth/App Check, 409 onboarding incomplete, 429 `{retryAfter}` | one small contract for the UI and the evals |
| A2 | `answer()` in `lib/ai/chat.server.ts` is HTTP- and Firestore-free | the eval suite runs exactly the production path with fixtures |
| A3 | Free text without the LLM → "AI is resting" line + the most important status line (`selectIntent(open)`); quick-action chips are answered client-side from the local engine + bank | NLU in 23 languages without an LLM is out of scope (D8); the status line is always correct and localized |
| A4 | User text is sent with emails and 13–19-digit runs redacted; the last 6 turns are sent as history | privacy rule + enough context for follow-ups |
| A6 | Default LLM switched to the Gemini Developer API, `gemini-3.5-flash-lite` (owner request, 2026-12-07). It goes through REST `generateContent` with plain `fetch`. Gemini is used when `GEMINI_API_KEY` is set, otherwise Anthropic | Free tier and Flash-Lite, as the owner asked. `fetch` avoids adding an SDK for one endpoint. The model was chosen as the stable Flash-Lite id that this key could call with a full tool round trip. **Free-tier data may be used by Google to improve products:** use the paid tier or get an explicit OK before production (SETUP.md §7) |
| A5 | Rate limit: fixed 1-hour window, 30 messages, Admin-only doc `users/{uid}/rateLimits/ai` (transaction) | cost/abuse guard; plan quotas from `src/config/plans.ts` replace the constant in §16 |

## Owner approvals (2026-12-07, "lakukan semua, dan keputusan saya izinkan")

| # | Open item | Owner decision |
|---|---|---|
| O1 | Firestore / Functions region | `asia-southeast2` (Jakarta) confirmed. Already pinned in `functions/src/index.ts` and SETUP.md §1b |
| O2 | Gemini free tier (A6: Google may use free-tier prompts to improve products) | Allowed by the owner. The data rule is unchanged: only computed numbers, dates, category names and the redacted question are sent |
| O3 | Paid LLM eval runs (X4) | Approved. Evals run against the configured provider; every reported number comes from a real run |
| O4 | Payment provider (X6) | Left to the build; see P1–P6 below |
| O5 | Rotate the Gemini key that was pasted into the chat | Only the owner can do this, in Google AI Studio (SETUP.md §7 step 4). The key stays in git-ignored `.env.local` |

## §16.4 Payment provider (researched 2026-12-07)

| # | Decision | Why |
|---|---|---|
| P1 | **Paddle Billing** is the first provider: hosted overlay checkout (Paddle.js), monthly + yearly prices, subscriptions with proration, customer portal, webhooks signed with HMAC-SHA256 (`Paddle-Signature: ts=…;h1=…`, signed text `ts + ":" + raw body`) | Prices are in USD for a global audience in 23 languages; as merchant of record Paddle collects and remits sales tax / VAT worldwide. Paddle's own comparison page lists Indonesia among the seller countries it supports |
| P2 | Xendit is the planned second provider, for IDR and local methods | Recurring payments with cards, e-wallets and direct debit via tokenization. Xendit's QRIS channel page lists recurring/tokenization as not available, so QRIS cannot carry a subscription |
| P3 | Midtrans not chosen | Its Subscription API covers cards and GoPay only, and the recurring flow needs activation by Midtrans sales first |
| P4 | Stripe not chosen | Indonesia is a "preview" market (contact sales), not self-serve sign-up |
| P5 | Lemon Squeezy not chosen | New stores closed on 2026-11-16; transactions stop on 2027-03-31 (moving to Stripe Managed Payments) |
| P6 | `src/lib/billing/provider.ts` is the provider-agnostic interface (checkout config, verified webhook → normalized event, cancel, change plan, portal link). Only `paddle.server.ts` knows Paddle | §16.4 swap requirement |

Sources: developer.paddle.com (signature verification, Paddle.js `Checkout.open`, subscription and adjustment webhooks, customer portal sessions, cancel/update subscription), xendit.co (Subscriptions, QRIS channel), docs.midtrans.com (Create Subscription, Snap advanced features), Stripe availability write-ups (Nov 2026), Lemon Squeezy shutdown notices (Nov 2026). **Before going live:** confirm Indonesian seller eligibility and the payout currency directly with Paddle.

## Add-ons §15–§17 — scope notes (2026-12-07; owner may override)

| # | Brief asked | Doing instead | Why |
|---|---|---|---|
| X1 | `pnpm eval` | `npm run eval -- …` | the repo uses npm |
| X2 | Low temperature for evals | No sampling params; variance via `--samples` | Opus 5.5 rejects `temperature` (400) |
| X3 | `/admin/evals` page in the app | As asked: `/[locale]/admin/evals`, dev-only (404 in production) and behind auth; labels written to `evals/labels/` by a dev-only route | owner switched ponytail to *full* (build as specified) |
| X4 | A completed A/B experiment + calibrated judge | Built and runnable; the real runs need `ANTHROPIC_API_KEY` + owner approval of the cost, and the 50 human labels come from the owner | never invent results; API runs spend real money |
| X5 | §16 plan matrix rows for features that don't exist yet (family budget, multi-currency wallets, NL input / receipt scan, what-if simulator, PDF / scheduled export, custom reports, animated VIP themes) | Shown only when built; until then marked "coming soon" honestly | no fake content |
| X6 | Pick a payment provider | Researched recommendation in this file; sandbox checkout needs the owner's sandbox keys | the right provider depends on the owner's business entity |
| X7 | `npx shadcn init` (§17.1) | As asked: run init, then map shadcn's CSS variables (`--background`, `--card`, `--primary`, …) onto the `--rw-*` tokens so tokens.json stays the single source | owner switched ponytail to *full* (build as specified) |
| X8 | — | `motion` allowed for the pricing page only (amends C4); code-split to that route | owner asked for it explicitly in §17.3 |
| X9 | Prices: §17.4 USD 1200 / 4800 / 11200 vs §16.2 Rp19k / 49k / 99k (≈ $1.2 / $3 / $6) | **Resolved 2026-12-07: the owner chose USD 19 / 49 / 99 a month** (yearly = 10×, "2 months free"). `plans.ts` holds USD only | the two sections disagreed by ~10× |

## §18.10 Theme — dark & light mode (2026-12-07)

| # | Question | Decision | Why |
|---|---|---|---|
| T1 | Where the light palette lives | `tokens.json` gets a `light` block with the same color / gradient / elevation names; `build-tokens.mjs` emits it under `:root` and the original values under `.dark` (fails if the two sets drift). Every `--rw-*` name is unchanged, so no component changed for theming | one source of truth; Tailwind's `@theme inline` already reads the vars |
| T2 | Light palette | Pearl `#F3F7F9` → dawn gradient (warm white top, soft aqua tint), ink `#0B1838`, teal `#0F766E` / violet `#7C3AED` with white on-colors, amber `#A6520A`, coral `#A93222`, frosted white glass (58 % / 78 %) with soft navy shadows | brief §18.10; `check:contrast` now runs all 51 checks per theme (102, all AA) plus on-primary over every gradient stop |
| T3 | `disableTransitionOnChange` "only for the initial load" | Passed as `!hydrated` (useSyncExternalStore), so it is on during hydration and off afterwards; user switches go through `switchTheme()` | next-themes has no "initial only" option |
| T4 | Switch animation | `switchTheme()` sets the class synchronously inside `document.startViewTransition` and animates a `clip-path` circle on `::view-transition-new(root)` from the clicked control (520 ms); no VT API → `data-theme-switch="fade"` adds 300 ms color transitions; reduced motion → instant. Scoped by a `data-theme-switch` attribute so the `.page` route transitions are untouched | next-themes applies the class in an effect, after the VT snapshot |
| T5 | Firestore sync | `users/{uid}.theme` (`light|dark|system`, optional in `ProfileSchema`). `ThemeSync` lives in the signed-in shell, not the theme feature: on the first profile snapshot the stored value wins (follows the user to new devices), later local changes are saved | keeps Firebase out of the landing bundle (the theme feature is imported by the public nav) |
| T6 | Toggle placement in the app | Icon (sun↔moon) next to the logo in the side nav; Light / Dark / System segmented control in the mobile "more" sheet and in Settings → Theme. The mobile top bar keeps only the menu button | space on 375 px; the sheet is the mobile menu |
| T7 | 3D | Store gets `theme` (SceneRoot mirrors next-themes). One shared `look.light` blend (0 night … 1 dawn) is damped per frame (smooth time 0.15 s ≈ 600 ms): bloom 0.9 → 0.35, key light cool → warm and brighter, rim lights weaker, blade cores lose the white-hot boost, rings / halos / sparkles switch from additive to normal blending with deeper light-theme mood colors, Plip's contact shadow × 0.55 | additive light is invisible on a pale page |
| T8 | Plip under light glass | Any `.glass` card that holds a PlipView gets no backdrop blur and a clear fill token (`glass.fillClear`, 24 % white in light) | Plip is drawn on the canvas behind the page; the frosted light fill washed it out |
| T9 | Category colors | Stored category colors stay as data (pastels); in light the chip icon mixes the color 50 % with ink | user data must not change with the theme; keeps icons ≥ 3:1 |
| T10 | Static assets | Plip WebP fallbacks: checked on the light and dark page, the opaque glossy body reads well on both, so no light variants. Still not done: light logo glow, hero poster, OG images | need Blender renders; no faked assets |

## §18 Landing — template re-implementation (2026-12-07)

| # | Question | Decision | Why |
|---|---|---|---|
| L1 | Where the files live | `src/components/landing/*` (spec's `/components/landing` under `src/`), data in `src/config/landing-features.ts` + `src/config/plans.ts`; the old `src/features/landing` is deleted. The route stays `src/app/[locale]/(marketing)/page.tsx` | the repo keeps all code under `src/` |
| L2 | Licence | Template is MIT: copyright notice in `CREDITS.md`, one-line credit in the footer. `reference/` is never imported; no template copy, asset, font file or hotlink remains | MIT requires the notice |
| L3 | Look | Owner: "improvise and adapt it to my theme". Kept the template's layout, springs and timings; swapped its white/ink styling for Ripplewise: aqua gradient CTAs and ink pill, teal accents, glass surfaces, always-dark navy tiles (switch tile, cards, popular plan, footer), the persistent 3D water scene + Plip instead of photos | brand over template where they clash |
| L4 | Fonts | Inter Tight + Playfair Display italic via `next/font` in `Landing.tsx` (spec §18.0), not Manrope. Locales whose font key is not `latin` (ar, ur, hi, bn, th, zh, ja, ko) render accents in their Noto face, upright and bold (`data-script`) | the spec names the pair; Playfair has no glyphs for those scripts |
| L5 | Hero parallax on a fixed canvas | `src/three/HeroCamera.tsx` (wired in `Scene.tsx`): 2.4 s settle from 1.14× zoom when the hero mounts (ease-out ≈ the template curve), then view-offset `scroll × 0.32` and zoom `1 + progress/12` while the hero is on screen; eases back to the plain camera after the hero. Uses `zoom` + `setViewOffset` only, so it never fights `Ornaments` over `camera.position` | the canvas is fixed and shared; a permanent offset would push later formations off screen |
| L6 | Formations per section | New `features`, `story`, `bento`, `closing` formations; `landing` re-laid for the centred hero (ripples under Plip). Sections carry `data-formation`; the scroll-spy observer (`-45% 0px -50% 0px`) calls `setFormation`, reset to `null` on unmount | §18 shared motion rule |
| L7 | Ink-pill springs | Copied the template exactly: moving right, left edge `k=150,c=17`, right edge `k=420,c=34` (swapped moving left). The spec text calls k=150 the "fast leading" edge, but k=420 is the stiffer one; the template's behaviour wins as §18.3 asks | "keep the template behavior exactly" |
| L8 | Nav links | Home → hero, Features → coverflow, How it works → philosophy + bento, Pricing → pricing + facts, Ripplewise AI → scrolls to the coverflow and turns it to the AI card. "See all features" goes to the pricing comparison | there is no separate features page yet |
| L9 | Feature artwork | Plip WebP renders (calm / worried / celebrating) for AI, warnings, goals; token-coloured SVG/CSS illustrations for run-out, safe-to-spend, languages. Cards and the sheet are opaque, so they use the WebPs, not live PlipViews (the canvas is behind the page) | only live Plips are the hero and the bento tile |
| L10 | Pricing section | Built in `src/components/landing/Pricing.tsx` (not the §17 21st.dev component, which isn't built), reading `src/config/plans.ts`. **Prices: USD 19/49/99 a month, yearly = 10× (owner, 2026-12-07; X9).** No billing: paid CTAs go to sign-up with `plan` + `interval`; a note says paid plans open soon. No Plip outfits, comparison table or FAQ here (§16.6 pricing page) | §16/§17 not built; no fake checkout |
| L11 | Footer legal links | Privacy / Terms / Refund Policy listed with a "soon" tag, not linked | §16.8 pages don't exist; a link would 404 |
| L12 | Facts | 23 languages (`locales.length`), 4 plans (`PLANS.length`), 3 warning levels (safe / caution / alert), 1 AI companion. Digits roll in the locale's own numerals | only true facts |
| L13 | Morph in joined scripts | Arabic, Devanagari, Bengali and Thai morph per word (Intl.Segmenter word), others per grapheme | per-letter spans break Arabic joining / Indic shaping |
| L14 | Signed-in redirect | `Landing` watches `useAuthUser()` and `router.replace('/dashboard')` client-side; the page stays static (○) | auth is Firebase in the browser |
| L15 | Sheet a11y | Page wrapper gets `inert` while the sheet is open (focus can't leave the dialog), focus to the close button, Escape / veil closes, focus returns to the carousel | spec + aria-modal semantics |
| L16 | Copy | en, id, ar written by hand; the other 20 locales got English placeholders via `translate-sync` (their old `Landing` keys were dropped first so stale translations of changed keys don't survive) | C2 |
| L17 | Card rotation | `cardPose` keeps the template maths: 15° at one card out, +5° per card up to 22.5° (the spec says "up to ±20°"); cards past 2.05 fade out, so the visible maximum is ≈ 22° | "keep the mechanics exactly" |

## §19 Flow-field background + blue palette (2026-12-07)

| # | Decision | Reason |
|---|---|---|
| F1 | `components/ui/flow-field-background.tsx` is the owner's §19.3 code verbatim; mounted once in the locale layout (`features/theme/FlowBackground`), landing sections tagged `data-flow`, the app shell `data-flow="app"` | as specified |
| F2 | Brand primary is blue in both themes: night = black + `#60A5FA`/`#3B82F6`, day = white + `#1D4ED8`. Changed in `tokens.json` only (3D, Plip and every component read tokens). Amber/coral stay state colours. 102/102 WCAG AA contrast checks pass | §19.2 |
| F3 | Page colour on `<html>` (`--flow-bg`); `<body>` is transparent, not `--flow-bg` as §19.2's snippet says | a body background would paint above the fixed `-z-10` field (negative z-index layers sit under in-flow block backgrounds), hiding it |
| F4 | `@/lib/utils` `cn` = join of truthy class names (no tailwind-merge) | the component only appends one optional class; no dependency for two lines |
| F5 | "Background animation" On/Off in Settings → Theme: localStorage `rw-bg-motion`, mirrored to `users/{uid}.backgroundMotion` by ThemeSync (rules + tests updated) | §19.4.5 |
| F6 | The flow field uses `Math.random` particles and per-section moods, unlike the fixed-loop rule for the other animations | the owner supplied this code explicitly; it still loops forever and never changes tier mid-session |
| F7 | Ripple-ring and light-blade background ornaments removed (droplets + sparkles stay) | owner request, 2026-12-07 |
| F8 | **2026-12-08: the flow field is replaced by a CSS gradient** (`features/theme/GradientBackground.tsx`, styles in `globals.css`). Three soft radial glows from the brand tokens on the `--page-bg` base; the `data-flow` section under the middle of the screen picks the mix and colours ease between sections (`@property`). The Background-animation setting now toggles a slow fixed-loop drift (transform only); reduced motion = still. F1, F3's `--flow-bg` and F6 are superseded; the `data-flow` tags and the F5 setting stay | owner request: "ganti backgroundnya … mending gradasi aja menyesuaikan" |
| F9 | **2026-12-08: new RW logo** from the owner's reference image, traced to polygons (`brand/logo/ripplewise-mark-mono.svg`), extruded and rendered in Blender (`assets-src/blender/logo.py`: glossy blue gradient from the §19 palette, bevelled edges, one soft shadow down-right so it reads as raised). `assets-src/scripts/rw-icons.mjs` makes the header image (`public/brand/rw-logo.webp`), the tab icon (`src/app/icon.png`, replaces `icon.svg`), Apple/PWA icons on a light wall, and the white notification badge. Header keeps the fixed-loop light sweep, masked to the mark | owner request with reference image |
| F10 | **2026-12-08: header shows the wordmark, not the mark.** `<HeaderLogo />` is the text "Ripplewise" in Exo 2 ExtraBold Italic (slant echoes the RW strokes) with the mark's blue gradient, a raised edge + soft shadow and the same 7 s light sweep. The 3D RW mark (F9) stays the tab, Apple/PWA icon and badge; `public/brand/rw-logo.webp` is gone. Landing feature coverflow also drops the "23 languages" card: languages are a baseline, not a selling point | owner request |
| F11 | **2026-12-08: boot cover on a fresh load** (`app/[locale]/_lib/BootLoader.tsx`): page-coloured cover (follows light/dark from the first paint) with the wordmark and a looping bar; lifts with a 0.6 s fade once fonts, window load and the 3D Plip are ready (no Plip / no WebGL = no wait), min 0.7 s, max 5 s, CSS failsafe at 8 s, hidden without JS. Landing entrance animations and the hero camera settle wait under it, so the static Plip image and half-played blur-in never show on open. Client navigations never show it | owner request |
| F12 | **2026-12-08: boot cover uses the liquid-wave spinner** (owner-supplied "spinner-10", now `src/components/ui/spinner-10.tsx`): the liquid fills the RW monogram (brand gradient, two sliding waves) instead of a circle, then the wordmark and a status line that morphs between three translated lines (`Common.bootReady/bootPlip/bootRipples`, per word in joined scripts). Ported from `motion` to CSS keyframes: it must move from the first paint, before hydration, and the root layout should not carry an animation library; the random durations became fixed ones (identical loop every load). No `motion` dependency added | owner request |
| F13 | **2026-12-08: floating glass droplets removed from the 3D background.** `three/background/Ornaments.tsx` keeps only the drifting particles (high/medium tiers) and the scroll/cursor camera drift; the per-route droplet formations (`formations.ts`, `useRouteFormation`, `setFormation`, `data-formation`) are gone. Supersedes the formation part of ARCHITECTURE §7 | owner request |
| F14 | **2026-12-08: language choice is a dropdown** (`features/common/LanguagePicker.tsx` = a `SelectField`, "Native — English" labels) in onboarding and Settings, instead of the searchable two-column list. **Amount inputs group thousands as you type** in the UI language (`groupAmountInput`: 3.000.000 in id, 3,000,000 in en, 10,00,000 in hi, Polish from 5 digits), ASCII digits, caret kept on the same digit, the phone keypad regrouped too; shorthand like "450rb" stays as typed. `parseAmountInput` reads both | owner request |
| F15 | **2026-12-08: Plip talks like a person and can look things up.** Replies are typed out piece by piece in the chat (`Assistant.tsx` `Reply`: ~28 ms per character, longer pauses after punctuation, fixed rhythm; screen readers get the whole text at once; reduced motion shows it at once). Prompt v2: everyday chat language for all ages, varied wording, no stock AI phrases. Questions outside the budget go to the `searchWeb` tool = Gemini Google Search grounding in a separate request (`webSearch`, `AI_SEARCH_MODEL`, default gemini-3.5-flash-lite); budget numbers still come only from the engine tools. Search needs a Gemini key with billing (free tier answers 429; the tool error makes Plip say it couldn't look it up) | owner request |

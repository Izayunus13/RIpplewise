# Ripplewise — Architecture

> "Small spends, big ripples." This document is the system map: what runs where, how data moves, which module may depend on which, and the decisions (ADRs) behind it. Product requirements live in the master prompt; trade-off log lives in [DECISIONS.md](DECISIONS.md).

**Status:** Accepted for Phase 2 · **Date:** 2026-12-07 · **Firebase project:** `ripplewise-8cdd6`

---

## 1. Constraints that shape everything

| Constraint | Consequence in the design |
|---|---|
| Money must be exact | Integer minor units everywhere; one deterministic engine (`src/engine`) is the only place numbers are computed; 100 % unit-tested. |
| Warn *before* overspending | Engine runs on the client on every change (instant in-app state) **and** in Cloud Functions (push alerts while the app is closed). Same code, bundled into both. |
| Log an expense in < 10 s | Client writes straight to Firestore with offline persistence (optimistic, no server round-trip); amount keypad autofocus; last category preselected. |
| AI must never compute | LLM gets tools that call the engine; it only phrases results. Template bank renders the same intents with no LLM at all. |
| Privacy | LLM payload = numbers, dates, currency code, category names. Never display names, notes, emails, goal names (goals are sent as opaque refs and re-labelled on the client). |
| 23 locales incl. RTL | `next-intl` + ICU everywhere (UI, notifications, AI templates, LLM system prompt); logical CSS properties; per-script Noto fonts loaded only for the active locale. |
| 3D must feel premium but never block | One persistent `<Canvas>` (lazy, client-only) behind the DOM; adaptive quality tiers; static fallback for no-WebGL / low-end / reduced motion. Header logo is an image, never WebGL. |
| Single Firebase project | Auth, Firestore, Functions, FCM, App Check, App Hosting all in `ripplewise-8cdd6`; no service-account keys anywhere (ADC on App Hosting/Functions). |

---

## 2. System context

```mermaid
flowchart LR
  subgraph Browser["Browser (Next.js client)"]
    UI["React UI<br/>features/*"]
    ENG1["engine (pure TS)"]
    BANK1["AI template bank<br/>messages/ai/{locale}.json"]
    R3F["Persistent R3F Canvas<br/>Plip · ornaments"]
    SW["FCM service worker"]
  end

  subgraph AppHosting["Firebase App Hosting (Next.js server, Cloud Run)"]
    SSR["SSR / RSC pages"]
    AIAPI["POST /api/ai/chat"]
    ENG2["engine + lib/ai"]
  end

  subgraph Firebase["Firebase project ripplewise-8cdd6"]
    AUTH["Auth<br/>Google + email/password"]
    FS[("Firestore")]
    AC["App Check<br/>reCAPTCHA Enterprise"]
    FCM["Cloud Messaging"]
    subgraph Fn["Cloud Functions v2 (Node 22)"]
      TRG["onTransactionWritten"]
      TICK["scheduledTick (every 15 min)"]
      DEL["onUserDeleted"]
      ENG3["engine + templates (bundled)"]
    end
  end

  LLM["LLM provider<br/>(Gemini Flash-Lite by default, Claude as alternative; swappable)"]

  UI <-->|"onSnapshot / writes<br/>(security rules)"| FS
  UI -->|"ID token"| AUTH
  UI -->|"ID + App Check token"| AIAPI
  AIAPI -->|"Admin SDK read"| FS
  AIAPI -->|"numbers only + tool calls"| LLM
  FS -->|"document trigger"| TRG
  TICK -->|"users where nextTickAt ≤ now"| FS
  TRG -->|"alerts/{dedupeKey}"| FS
  TRG --> FCM
  TICK --> FCM
  FCM --> SW
  AC -.->|"enforced"| FS
  AC -.->|"verified"| AIAPI
```

---

## 3. Repository layout & module boundaries

```
/                               Next.js 16 app (App Router, TS strict, Tailwind 4)
├─ src/
│  ├─ engine/                   PURE calculation engine — no React, no Firebase, no I/O
│  │   ├─ money.ts              minor units, currency digits, split (largest remainder)
│  │   ├─ time.ts               tz-aware day bucketing, cycle boundaries, fractional days
│  │   ├─ cycle.ts              pay-day cycle (29–31 clamp), D_rem
│  │   ├─ rate.ts               EWMA, cycle rate, blend, p95 outliers, σ
│  │   ├─ runout.ts             day-by-day simulation (+ range)
│  │   ├─ safe.ts               safe-to-spend today
│  │   ├─ goals.ts              plan, projection, feasibility, milestones
│  │   ├─ triggers.ts           warning triggers + dedupe keys
│  │   ├─ mood.ts               snapshot → calm | worried | alarmed | celebrating
│  │   ├─ snapshot.ts           computeSnapshot(input, now) — the one entry point
│  │   └─ *.test.ts             Vitest, 100 % coverage gate
│  ├─ lib/
│  │   ├─ firebase/             client init, App Check, typed converters (zod), admin.ts (server-only)
│  │   ├─ ai/                   intents, mood→register, template renderer, tool adapters, LLM provider
│  │   └─ format/               Intl wrappers (money, dates, relative time) per locale
│  ├─ features/                 vertical slices: components + hooks + repo per feature
│  │   ├─ transactions/  budgets/  goals/  recurring/  alerts/
│  │   ├─ assistant/  onboarding/  settings/  dashboard/  auth/
│  ├─ three/                    persistent canvas, Plip, Logo, Ornaments, formations, quality tiers
│  ├─ ui/                       design-system primitives (GlassCard, Button, Sheet, Meter, Keypad…)
│  ├─ i18n/                     routing, request config, locale registry, fonts
│  ├─ styles/                   tokens.css (generated from design-system/tokens.json), globals.css
│  └─ app/
│      ├─ [locale]/(marketing)/page.tsx                 Landing
│      ├─ [locale]/(auth)/sign-in · sign-up
│      ├─ [locale]/(app)/onboarding · dashboard · transactions · budgets
│      │                 goals · goals/[id] · recurring · assistant
│      │                 notifications · settings
│      ├─ [locale]/(app)/@modal/(.)add/page.tsx         Add-transaction intercepting route (fast modal)
│      └─ api/ai/chat/route.ts
├─ messages/{locale}.json       UI strings (ICU)
├─ messages/ai/{locale}.json    AI response bank (intent × mood × variants)
├─ functions/                   Firebase Functions package; esbuild bundles ../src/engine + ../src/lib/ai/render
├─ firestore.rules · firestore.indexes.json · firebase.json · apphosting.yaml
├─ tests/rules/                 Firestore rules tests (emulator)
├─ e2e/                         Playwright
├─ scripts/                     check-i18n.ts, check-ai-bank.ts, translate-bank.ts, optimize-glb.ts
├─ design-system/               MASTER.md, tokens.json, preview.html
├─ brand/                       SVG marks, icon sources
├─ assets-src/                  Blender scripts (.py), .blend, raw exports
├─ video/                       HyperFrames compositions
└─ public/                      models/*.glb, brand/*, video/*, firebase-messaging-sw.js
```

**Dependency rule** (enforced by ESLint `no-restricted-imports` per folder; CI fails on violation):

```mermaid
flowchart BT
  engine["engine (pure)"]
  libai["lib/ai"] --> engine
  libfmt["lib/format"]
  libfb["lib/firebase"]
  three["three"] -->|"Mood type only"| engine
  ui["ui"]
  features["features/*"] --> engine & libai & libfmt & libfb & ui
  app["app/* (routes)"] --> features & three & ui
  functions["functions/"] --> engine & libai
```

- `engine` imports only `date-fns` + `@date-fns/tz`. Inputs are plain data (epoch ms, ints, IANA tz strings); output is a plain `Snapshot`.
- `lib/ai` is server-and-client safe (no React); the LLM provider file is `server-only`.
- `features/*` never import each other's internals — only their `index.ts` public API.
- `three` never reads Firestore; it subscribes to a tiny store (`mood`, `route`, `pointer`, `bubble`, `quality`).

---

## 4. Data model (Firestore)

Everything user-owned lives under `users/{uid}` so one rule pattern isolates tenants and account deletion is a single recursive delete.

| Path | Key fields (all amounts = integer minor units) | Written by |
|---|---|---|
| `users/{uid}` | `locale`, `currency` (ISO 4217), `timezone` (IANA), `timezoneSource` (`auto`/`manual`), `payDay` (1–31), `income`, `notify{dailyTime,quietStart,quietEnd,enabled}`, `onboarding{step,done}`, `nextTickAt` | client (owner); `nextTickAt` by Functions only |
| `…/transactions/{id}` | `kind` (`expense`/`income`), `amount` > 0, `categoryId`, `note?` ≤ 280, `occurredAt`, `oneTime`, `source` (`manual`/`recurring`), `recurringId?`, `createdAt` | client; Functions (recurring auto-log) |
| `…/categories/{id}` | `key?` (built-in, localized via messages) or `name` (custom), `icon`, `color`, `archived` | client |
| `…/budgets/{categoryId}` | `amount` per cycle | client |
| `…/recurring/{id}` | `name`, `amount`, `categoryId`, `rule{freq,day}`, `nextDueAt`, `active` | client; Functions advance `nextDueAt` |
| `…/goals/{id}` | `name`, `icon`, `target`, `saved`, `startingAmount`, `deadline?`, `priority`, `auto{amount,perCycle}?`, `milestonesHit[]`, `completedAt?` | client (batched with contribution) |
| `…/goalContributions/{id}` | `goalId`, `amount`, `at`, `source` | client; Functions (auto-contribution) |
| `…/alerts/{dedupeKey}` | `trigger`, `level`, `cycleId`, `vars{}`, `createdAt`, `readAt?`, `pushedAt?` | **Functions only** (client may set `readAt`) |
| `…/aiMessages/{id}` | `role`, `intent`, `mood`, `text`, `locale`, `createdAt` | **server only** (client read) |
| `…/fcmTokens/{token}` | `createdAt`, `lastSeenAt` | client |

`dedupeKey = "{cycleId}:{trigger}:{level}[:{subject}]"`, e.g. `2026-12-25:category:alert:food`. Creating the alert with that id makes "fires once per cycle per level" idempotent even under retries and races (`create()` fails if it exists).

Indexes: `transactions(occurredAt desc)`, `transactions(categoryId, occurredAt desc)`, `goalContributions(goalId, at desc)`, collection-group `users.nextTickAt` (single-field, automatic).

---

## 5. Key flows

### 5.1 Log an expense → warn
```mermaid
sequenceDiagram
  actor U as User
  participant C as Client (features/transactions)
  participant E as engine
  participant F as Firestore
  participant T as fn onTransactionWritten
  participant M as FCM
  U->>C: FAB → keypad → category → Save (≤ 10 s)
  C->>F: add(transaction) (offline-first, optimistic)
  F-->>C: onSnapshot (local)
  C->>E: computeSnapshot(state, now)
  E-->>C: balance, safe-to-spend, run-out, mood, pendingTriggers
  C-->>U: dashboard + Plip mood + in-app banner (instant)
  F->>T: document written
  T->>E: computeSnapshot + evaluateTriggers(sent alerts)
  T->>F: create alerts/{dedupeKey} (skip if exists)
  T->>M: send localized push (template bank, user locale)
```
The client shows warnings from its own engine run immediately; the notification center lists `alerts` (server-created) so history is consistent across devices.

### 5.2 Scheduled tick (per-user timezone, DST-safe)
`scheduledTick` runs every 15 minutes (covers :30/:45 offsets) and processes users with `nextTickAt ≤ now` in pages of 200:
1. Recompute snapshot → pace / goal-at-risk / income triggers.
2. Recurring: auto-log items with `nextDueAt ≤ now`; send "due tomorrow" reminders.
3. Daily logging reminder if local time ≥ `notify.dailyTime`, outside quiet hours, and nothing logged today.
4. Set `nextTickAt` = earliest upcoming local moment (next reminder time, next local 00:05, next recurring due/reminder), converted to UTC with the user's IANA zone.

### 5.3 Ripplewise AI
```mermaid
sequenceDiagram
  participant C as Client (assistant)
  participant A as /api/ai/chat
  participant F as Firestore (Admin)
  participant E as engine tools
  participant L as LLM
  C->>A: {message, locale} + ID token + App Check token
  A->>A: verify tokens, rate-limit (per uid)
  A->>F: load profile, cycle transactions, budgets, recurring, goals
  A->>E: computeSnapshot(now)
  A->>L: system prompt (locale, persona, mood) + redacted context + tools
  L->>A: tool_call canAfford({amount})
  A->>E: canAfford(snapshot, amount)
  E-->>A: {ok:false, shortfall:…, formatted:"Rp12.000"}
  A->>L: tool_result
  L-->>A: localized reply (may contain [[goal:g1]] refs)
  A->>F: save aiMessages
  A-->>C: stream reply → client swaps [[goal:g1]] for the real goal name
  Note over A,C: LLM missing / error / > 8 s → server returns {intent, mood, vars}<br/>and the reply is rendered from the template bank instead
```

**Tools (all thin adapters over the engine):** `getBalance`, `getSafeToSpend`, `projectRunOut`, `canAfford`, `getCategoryStatus`, `planSavingsGoal`, `getGoalStatus`, `splitBill`, `getWeeklySummary`, `getMonthlySummary`. Tool results always include both raw minor units and a pre-formatted localized string, so the model never formats or converts numbers.

**Template bank path** (no LLM): `engine result → selectIntent() → selectMood() → pickVariant(no repeat in last 10) → intl-messageformat render(locale, vars)`. Used for Plip's dashboard bubble (instant, client-side), push notifications (Functions), and chat fallback. In fallback mode free-text chat offers quick-action chips (afford / safe today / run-out / goal plan / split bill) plus a numeric parser for "can I afford 50000"; full NLU is Phase 2.

### 5.4 Locale resolution
`profile.locale` (signed in) → `NEXT_LOCALE` cookie → `Accept-Language` → `en`. Routes are locale-prefixed (`/id/dashboard`) via `next-intl` routing in `src/proxy.ts` (Next 16's renamed middleware). Changing language in Settings writes the profile, sets the cookie and replaces the URL; `<html lang dir>` comes from the locale registry.

---

## 6. Calculation engine (contract)

```ts
computeSnapshot(input: EngineInput, now: number /* epoch ms */): Snapshot
```
- `EngineInput`: profile (income, payDay, tz, currency), cycle transactions, recurring rules, budgets, goals + contributions, sent alert keys.
- `Snapshot`: `I, S, B, R_future, G_future, D_rem`, `rate {recent, cycle, blended, sigma, daysOfData}`, `runOut: {status:'insufficient-data'} | {status:'past-payday'} | {status:'runs-out', date, low, high}`, `safeToday`, `safeRemainingToday`, per-category `{spent, budget, ratio}`, per-goal `{remaining, perDay, perWeek, perMonth, projectedDate, feasibility, suggestion}`, `triggers[]`, `mood`.
- Formulas follow master prompt §4 exactly (EWMA α = 0.3 over 14 days, `w = min(1, days/14)`, p95 + one-time outlier exclusion, fractional `D_rem`, simulation to pay day + 60 days, `rate ± σ` range, < 3 days data → no prediction).
- Time: all day math in the user's IANA zone via `@date-fns/tz` (`TZDate`); pay day 29–31 clamps to the month's last day.
- Money: `currencyDigits(code)` = `Intl.NumberFormat` resolved digits, with an override table where everyday practice differs from ISO (e.g. IDR → 0). All division rounds toward the safe side (floor for spendable amounts, ceil for required savings).

---

## 7. 3D architecture

- **One persistent `<Canvas>`** mounted in `app/[locale]/layout.tsx` via `next/dynamic({ ssr:false })`, `position: fixed` behind content, `eventSource` = document root so DOM stays interactive. Routes never remount it (a locale switch does, which is acceptable).
- **drei `<View>`** tracks DOM anchors so Plip can render "inside" the dashboard hero card / landing hero / chat header from the same canvas; ornaments render in a full-screen background view.
- **Formations:** `formations.ts` maps route → target transforms for every ornament; `useFrame` + `maath/easing.damp3/dampQ` interpolate toward the active formation (spring-like, frame-rate independent). Content transitions use the View Transitions API (React `<ViewTransition>` where available) with Motion stagger for entrances; both read the same route-change event so 3D and DOM move together.
- **Plip:** GLB (named nodes + pivots, see `assets-src/`) driven entirely by code: spring bob/sway/tilt, blink scheduler (3–6 s, 15 % double-blink), arm gestures, leg secondary motion (lagged springs), cursor look-at, mood blending (`mood` → material tint/brows/mouth/arm targets lerped). Animation logic is model-agnostic so the asset can be swapped.
- **Lighting:** drei `<Environment>` built from `<Lightformer>`s (zero-download HDR), rim light, `ContactShadows`, postprocessing (Bloom, DOF, N8AO) only on the high tier.
- **Quality tiers:** `PerformanceMonitor` → high (DPR ≤ 2, full post) / medium (bloom only) / low (no post, DPR 1, fewer instances) / static (pre-rendered image: no WebGL, `prefers-reduced-motion`, `deviceMemory ≤ 2`, or repeated perf drops).
- **Header logo:** `<picture>` with AVIF/WebP 1x/2x/3x + optional short WebM loop; sized with `clamp(28px, 2vw + 20px, 40px)`.

---

## 8. Security & privacy

- **Rules:** default deny; `users/{uid}/**` readable/writable only when `request.auth.uid == uid`; per-collection schema checks (types, `amount is int && amount > 0 && amount < 1e13`, string lengths, enum values, timestamps); `alerts` create/delete and `aiMessages` writes denied to clients; `nextTickAt` immutable from client. Tested with `@firebase/rules-unit-testing` on the emulator.
- **App Check** (reCAPTCHA Enterprise) enforced on Firestore and Functions; `/api/ai/chat` verifies `X-Firebase-AppCheck` with the Admin SDK in addition to the ID token.
- **Secrets:** LLM API key in Cloud Secret Manager, referenced from `apphosting.yaml`; Firebase web config is public by design (`NEXT_PUBLIC_FIREBASE_*`); no service-account JSON — App Hosting and Functions use Application Default Credentials.
- **AI privacy:** context builder whitelists fields (numbers, dates, currency, category labels, goal refs). No notes, names, emails. Provider is swappable; its data-use terms must be reviewed before production (listed in SETUP.md).
- **Analytics:** none in the MVP. If added later, event names only — never amounts or notes.
- **Data rights:** export = client-side JSON of the user's own subcollections; delete = re-auth → `deleteUser` → `onUserDeleted` recursively deletes `users/{uid}`.
- **Abuse limits:** per-uid AI rate limit (token bucket in Firestore doc `rateLimits/{uid}`, server-only), message length caps.

---

## 9. Phase 2 extension points (designed, not built)

All new inputs produce a `TransactionDraft` and go through the same zod schema → confirmation UI → same write path:
- **Natural language** ("coffee 25k"): `lib/ingest/parse.ts` (locale number words, k/rb/jt suffixes) with LLM fallback that returns a draft, never a write.
- **Receipt scan:** upload to Storage → Function (OCR/LLM extraction) → draft in `users/{uid}/drafts`.
- **Telegram bot:** HTTPS Function webhook + one-time link code in Settings → drafts.
- **Email-forward import:** inbound-mail webhook → Function → drafts (per-user secret address).

---

## 10. Architecture Decision Records

### ADR-001 — Single Next.js package + separate `functions/` package
**Context:** Engine and AI templates must run in the browser, the Next server and Cloud Functions. **Options:** (A) pnpm monorepo `apps/web`, `packages/engine`, `packages/ai`; (B) one Next app with `src/engine`, plus `functions/` that bundles shared code with esbuild.
| | A: monorepo | B: single app + bundled functions |
|---|---|---|
| Complexity | Med–High (workspace deps break `firebase deploy`, which installs from npm in the cloud) | Low |
| Code sharing | package boundaries | path imports + ESLint boundary rules |
| Deploy | needs bundling anyway | esbuild produces a self-contained `lib/index.js` |
**Decision:** B. **Consequence:** boundaries are enforced by lint, not by package.json; revisit if a second app (mobile) appears.

### ADR-002 — Hosting: Firebase App Hosting (not Vercel)
**Context:** Next.js 16 SSR + server route for AI; everything else is Firebase.
| | Firebase App Hosting | Vercel |
|---|---|---|
| Next.js support | first-class adapter, Cloud Run, CDN | best-in-class, features land first |
| Admin SDK credentials | ADC — **no key in env** | needs a service-account key secret (conflicts with "never commit/ship keys") |
| One project/billing/IAM | yes (`ripplewise-8cdd6`) | split across two vendors |
| Secrets | Secret Manager via `apphosting.yaml` | Vercel env |
| Preview deploys | per-branch rollouts (less polished) | excellent |
**Decision:** App Hosting — keyless Admin SDK and one-project ops outweigh Vercel's preview UX. Deploys are triggered only by the owner (no auto-deploy from this build). Requires the Blaze plan (also required by scheduled Functions).

### ADR-003 — Client-direct Firestore; server only where trust or secrets are needed
Reads/writes from the client SDK with strict rules (offline persistence makes logging instant). Server code exists only for: AI chat (secret key + tool execution on trusted data), alerts and recurring auto-log (must work while the app is closed), account deletion. **Trade-off:** rules carry validation weight → covered by emulator tests.

### ADR-004 — Alerts are created server-side only, keyed by a deterministic id
Prevents double notifications from multiple devices/tabs and makes "once per cycle per level" a property of the data model rather than of timing. The client still shows *transient* in-app warnings from its local engine run for immediacy.

### ADR-005 — One 15-minute scheduler + per-user `nextTickAt`
Instead of one cron per timezone (≈ 40 zones, DST drift), every user carries the UTC instant of their next interesting local moment. One indexed query per tick; naturally DST-safe; cost scales with due users, not total users.

### ADR-006 — LLM behind `lib/ai/provider.ts` (Gemini default, Anthropic alternative)
`lib/ai/provider.ts` is the only file that knows the vendor: it exposes `LlmProvider.reply({system, context, history, message, tools, runTool}) → {text, model, usage}`. `getProvider()` picks Gemini when `GEMINI_API_KEY` is set, otherwise Anthropic when `ANTHROPIC_API_KEY` is set, otherwise none (template bank). `AI_MODEL` overrides the active provider's default model.

**Gemini (default, `gemini-3.5-flash-lite`)** calls the Developer API REST `generateContent` over plain `fetch`, so there is no extra SDK. Tools are sent as `functionDeclarations` with `parametersJsonSchema` (the same JSON Schemas). The model's content goes back verbatim, which keeps thought signatures. All `functionResponse` parts of a round go back in one user turn, with ≤ 4 rounds and a 20 s timeout per call. 429 / 401 / 403 / other non-2xx responses, blocks, empty answers and network errors become `LlmUnavailable`.

**Anthropic (alternative).** The Anthropic implementation uses the official `@anthropic-ai/sdk` with a manual tool loop (≤ 4 rounds; all tool results of a round go back in one message), strict tool schemas, `output_config.effort: 'low'` for short chat answers, and prompt caching. Default model `claude-opus-5-5` (env `AI_MODEL`). **Server-side fallbacks are on** (`fallbacks: 'default'`, beta `server-side-fallback-2026-07-01`): if the model declines a request on policy grounds, the API retries it on a fallback model instead of failing. Any remaining refusal, timeout, rate limit or outage becomes `LlmUnavailable` and the reply comes from the template bank. Orchestration lives in `lib/ai/chat.server.ts` (`answer()`), shared by the route and the eval suite. The model sees only the system prompt, a context block (app language, currency, time zone, today's date, mood), the user's question with emails and card-like numbers redacted, the last 6 chat turns and tool results (numbers, dates, category names, `[[goal:id]]` tokens). Sampling parameters are not sent (Opus 5.5 rejects them).

### ADR-007 — Persistent canvas + drei `<View>`, GLB from Blender, motion in code
One WebGL context for the whole app (no reloads, no per-page context cost); `<View>` scissoring lets Plip appear inside DOM layouts. Assets are modelled in Blender 5.0 (available locally) and exported as GLB with named nodes; all animation/mood behaviour is in TypeScript so assets can be swapped without touching logic.

### ADR-008 — Time: `date-fns` v4 + `@date-fns/tz`
Small, tree-shakable, `TZDate` handles DST and IANA zones; `Temporal` would be nicer but still needs a polyfill in Safari. Timestamps stored as Firestore `Timestamp` (UTC); engine works in epoch ms.

### ADR-009 — i18n: `next-intl` 4 with locale-prefixed routes
Best App Router integration (RSC-aware), ICU MessageFormat, `Intl`-based formatting, typed messages. Locale-prefixed URLs make the landing page indexable per language and keep server rendering deterministic; the signed-in profile locale wins over the URL via a redirect.

### ADR-010 — Design tokens as the single styling source
`design-system/tokens.json` → `src/styles/tokens.css` (CSS custom properties) → Tailwind 4 `@theme`. R3F materials read the same tokens (mood colors) so 3D and UI never drift.

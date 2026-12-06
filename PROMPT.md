
# RIPPLEWISE — Master Build Prompt

> You are a senior full-stack engineer, product designer and 3D/motion developer.
> Build **Ripplewise** to expert, production-grade standard.
> **Execution mode: fast & autonomous.** Work through every phase without stopping, except at the single approval checkpoint (⏸) in Section 14. Use sensible defaults instead of asking questions, and log every decision in `DECISIONS.md`. Run independent workstreams in parallel with subagents (calculation engine, i18n, 3D, UI pages, backend).

---

## 0. Tooling setup (run first)

```bash
# Firebase (official plugin for Claude Code)
claude plugin marketplace add firebase/agent-skills
claude plugin install firebase@firebase
# If the marketplace path fails, the repo may have moved: try `firebase/skills` instead.

# Skill discovery
npx skills add https://github.com/vercel-labs/skills --skill find-skills

# Design intelligence (requires Python 3)
npx skills add https://github.com/nextlevelbuilder/ui-ux-pro-max-skill --skill ui-ux-pro-max

# Video (HyperFrames core set)
npx skills add heygen-com/hyperframes
# ONLY if an existing Remotion composition exists in this repo — otherwise skip:
# npx skills add https://github.com/heygen-com/hyperframes --skill remotion-to-hyperframes
```

Then use **find-skills** to find and install the best-rated skill for each of these (pick by install count + source reputation; skip duplicates):
- `blender` — prefer one that can export optimized **GLB** (Draco/WebP). **Requires Blender installed locally.** If Blender is not available, fall back to procedural 3D in React Three Fiber and note it in `DECISIONS.md`.
- `architecture` / `system design`
- `react three fiber` / `three.js`
- `next-intl` / `i18n`
- `nextjs`, `web push`, `firebase`

List what you installed and why in `DECISIONS.md`.

---

## 1. Product concept

**Ripplewise** helps people manage their everyday spending so their money lasts until the next income — without stress.

**Philosophy — "Every small spend makes a ripple."**
One coffee seems harmless, but small daily spends spread like ripples in water and grow into big monthly effects. Ripplewise helps users *see the ripple before it becomes a wave*: it tracks spending, warns early, predicts exactly when money will run out, and helps users reach their savings goals.

**Goals**
1. Log a daily expense in under 10 seconds.
2. Warn users *before* they overspend, not after.
3. Tell users precisely when their money runs out, using the live date and time.
4. Help users reach savings goals with clear, realistic plans.
5. Feel friendly, motivating and premium — never judgmental.

**Target users:** students and young professionals on a monthly income/allowance, worldwide.
**Tagline:** "Small spends, big ripples."

---

## 2. Ripplewise AI (the assistant)

- **Name:** **Ripplewise AI**. Its visual character/mascot is **Plip** — a small, cute 3D water droplet (*"plip"* is the sound of a drop hitting water; every ripple starts with one drop).
- **Role:** a daily money companion that
  1. answers everyday money questions: "Can I afford this today?", "How much can I spend on food this week?", "Split Rp240,000 between 3 people",
  2. warns about budgets and overspending,
  3. explains predictions (run-out date, safe-to-spend),
  4. plans and tracks savings goals ("To reach your laptop goal by June, save Rp32,000/day"),
  5. writes weekly/monthly insights.
- **Personality:** cheerful, caring, slightly playful; calm when things are fine, gently worried when spending runs hot. Short sentences. Never guilt-trips.
- **Hard rule:** Ripplewise AI **never calculates numbers itself**. It calls the calculation engine through tools/function calling (`getBalance`, `getSafeToSpend`, `projectRunOut`, `canAfford`, `planSavingsGoal`, `splitBill`, …) and only phrases the results.
- **Privacy:** send the LLM only computed numbers, dates and category names — never names, notes, emails or account data. Keep the LLM provider swappable behind one interface; read its data-use terms before production.

### 2.1 Response bank (localized, works without the LLM)
Ripplewise AI must answer instantly even when the LLM is unavailable. Build a **localized response template bank**:
- **Structure:** `intent × mood × variant`, with ICU MessageFormat placeholders (`{amount}`, `{date}`, `{category}`, `{days}`, plurals).
- **Coverage per language:** ≥ 60 intents (warnings, predictions, goals, greetings, tips, encouragement, errors, onboarding, daily check-ins) × 3 moods (calm / caution / alert) × ≥ 6 variants ≈ **1,000+ base templates per language**. Combined with variables and numbers, this produces **tens of thousands of distinct responses per language**.
- Variants are picked randomly with no repeat within the last 10 messages, so replies never feel robotic.
- Store templates in versioned JSON per locale (`/messages/ai/{locale}.json`); validate with a schema and a script that checks every locale has every key and placeholder.
- Flow: engine result → choose intent + mood → LLM generates a reply in the user's language **if available**, otherwise fall back to the template bank.
- Quality: English is the source. Other languages are machine-translated first, then flagged `needsReview: true` until a native speaker reviews them. Never ship untranslated keys.

---

## 3. Features

### 3.1 Core (MVP)
1. **Quick expense input** — amount, category, note, auto live timestamp.
2. **Income & budget cycle** — monthly income, pay day (start of cycle), per-category budgets.
3. **Recurring expenses** — rent, subscriptions, bills; auto-logged + reminder 1 day before due.
4. **Smart warnings & reminders** (Web Push via Firebase Cloud Messaging + in-app notification center):
   - category budget reaches 50% / 80% / 100%,
   - total spending reaches 80% / 100% of income,
   - **over income** — spending exceeds income → urgent warning with the exact overspent amount,
   - **pace warning** — projected run-out date is before the next pay day,
   - **savings goal at risk** — current pace will miss the goal deadline,
   - daily logging reminder (user-set time, quiet hours).
5. **Run-out prediction** — "Your money runs out on [date] (likely [range])".
6. **Safe-to-spend today** — the amount the user can spend today and still last until pay day, after reserving savings contributions.
7. **Savings goals** (see 3.2).
8. **Dashboard** — live date & time, balance, safe-to-spend, run-out date, Ripple meter, goals, Plip.
9. **Insights** — weekly/monthly summaries written by Ripplewise AI.

### 3.2 Savings goals
- Create a goal: name, icon, target amount, deadline (optional), priority, starting amount.
- Log contributions (manual) and optional auto-contribution per cycle.
- Engine computes per goal:
  - `remaining = target − saved`
  - required saving per day / week / month until the deadline
  - projected completion date at the current contribution pace
  - **feasibility:** compares the required saving with safe-to-spend → `on track` / `tight` / `not realistic` + a suggested new deadline or amount
- Planned goal contributions are reserved and reduce safe-to-spend, so warnings stay honest.
- Milestones at 25 / 50 / 75 / 100% → celebration animation by Plip + notification.

### 3.3 Phase 2 (design the architecture for it, do not build now)
Natural-language input ("coffee 25k"), receipt scan, Telegram bot, email-forwarding import.

---

## 4. Calculation engine (deterministic — the single source of truth)

A pure TypeScript module (`/packages/engine` or `/src/engine`), framework-independent, 100% unit-tested.

### 4.1 Time
- Use the **live date & time** in the user's timezone (detect via `Intl.DateTimeFormat().resolvedOptions().timeZone`; allow override in settings).
- Store timestamps in UTC; convert for display with a proper timezone library.
- Dashboard clock ticks every minute. Recompute on every transaction, on dashboard load, and once daily in a scheduled Cloud Function (per user timezone).

### 4.2 Money
Store all amounts as **integers in the smallest currency unit**. Never use floating-point for money. Currency is chosen per user (default from locale).

### 4.3 Definitions (per cycle: pay day → next pay day)
- `I` income, `S` spent so far, `B = I − S` remaining balance
- `R_future` recurring expenses due between now and cycle end
- `G_future` planned savings contributions until cycle end
- `D_rem` days until next pay day, **fractional** (from the current hour)

### 4.4 Daily burn rate (discretionary only; recurring excluded)
- `rate_recent` = EWMA of daily discretionary spend over the last 14 days (α ≈ 0.3)
- `rate_cycle` = discretionary spend this cycle ÷ elapsed fractional days
- `rate = w·rate_recent + (1 − w)·rate_cycle`, with `w = min(1, days_of_data / 14)`
- Outliers above the user's 95th-percentile daily spend, or flagged "one-time", are excluded from the rate but still subtracted from the balance.
- Fewer than 3 days of data → show "Not enough data yet" instead of a prediction.

### 4.5 Run-out date (day-by-day simulation)
```
balance = B − G_future_today
expected_today = max(0, rate − spent_today) × remaining_fraction_of_today
balance −= expected_today
for each next day d (up to next pay day + 60 days):
    balance −= rate + recurring_due_on(d) + goal_contribution_on(d)
    if balance < 0: run_out = d; stop
```
- Range: rerun with `rate ± σ` (σ = std dev of daily spend, last 14 days) → "Dec 21 (likely Dec 19–23)".
- Money lasts past pay day → "You're on track until pay day 🎉".

### 4.6 Safe-to-spend today
`safe_today = max(0, (B − R_future − G_future) ÷ D_rem)`, plus how much of it remains after today's spending.

### 4.7 Warning triggers
| Trigger | Condition | Level |
|---|---|---|
| Category 50/80/100% | category spend ≥ threshold × category budget | info / caution / alert |
| Income 80% | S ≥ 0.8·I | caution |
| Over income | S > I | urgent (show S − I) |
| Pace | run_out < next pay day | caution; urgent if < 3 days away |
| Goal at risk | projected completion > goal deadline | caution |
| Recurring due | due date − 1 day | reminder |

Each trigger fires once per cycle per level (store sent alerts for de-duplication).

### 4.8 Tests (required, must pass before UI work is considered done)
Cover: short months, pay day on the 29th–31st, no data, single huge purchase, zero income, timezone boundaries (23:59 vs 00:01 local), recurring due on the run-out day, goal with past deadline, goal already completed, multiple currencies' minor units (IDR 0 decimals, USD 2, etc.).

---

## 5. Internationalization (full localization)

- **Language selection step:** right after registration (the next onboarding step), the user picks a language from a searchable list with native names and flags-free labels (e.g., "Bahasa Indonesia", "日本語", "العربية").
- **Supported languages (launch):** English, Bahasa Indonesia, Bahasa Melayu, Español, Português (Brasil), Français, Deutsch, Italiano, Nederlands, Türkçe, Русский, Polski, العربية (RTL), اردو (RTL), हिन्दी, বাংলা, ไทย, Tiếng Việt, Filipino, 中文（简体）, 中文（繁體）, 日本語, 한국어.
- **Everything follows the chosen language:** all UI text, notifications, emails, error messages, number/currency/date formats (`Intl`), plural rules, **and every Ripplewise AI response** (LLM output and template bank).
- Use `next-intl` (or equivalent) with ICU MessageFormat; locale stored in the user's Firestore profile and changeable anytime in Settings; before login, use the browser language.
- **RTL:** set `dir="rtl"` for Arabic/Urdu and use logical CSS properties so layouts mirror correctly.
- **Fonts:** a Latin display font + the matching Noto Sans family for each script, loaded per locale only.
- CI check: fail the build if any locale is missing keys or placeholders.

---

## 6. Authentication — Firebase (project `ripplewise-8cdd6`)

**Task:** Integrate **Google Sign-In** on the website using **Firebase Auth** for Firebase project **`ripplewise-8cdd6`**. Also support email + password.

- Use the Firebase plugin/skills and official Firebase docs; do not guess SDK APIs.
- Put Firebase web config in environment variables (`NEXT_PUBLIC_FIREBASE_*`); never commit service-account keys.
- Manual steps the user must do in the Firebase Console — list them clearly in `SETUP.md` if you cannot do them via CLI/MCP:
  1. Enable the **Google** provider in Authentication → Sign-in method.
  2. Add the dev and production domains to **Authorized domains**.
  3. Register the web app and copy the config.
- After first sign-in → onboarding: **language** → currency & timezone → income & pay day → categories & budgets → first savings goal (optional) → notification permission.

---

## 7. Backend (Firebase)

- **Firestore** data model: `users/{uid}` (profile, locale, currency, timezone, cycle settings), `transactions`, `categories`, `budgets`, `recurring`, `goals`, `goalContributions`, `alerts` (sent), `aiMessages`.
- **Security rules:** each user can only read/write their own data; validate field types and amounts in rules. Test rules with the Firebase Emulator Suite.
- **Cloud Functions:** scheduled daily recompute + notification sending per user timezone; triggers on new transactions.
- **Firebase Cloud Messaging** for web push. **App Check** to protect backend resources.
- **Hosting:** propose Firebase App Hosting or Vercel for the Next.js app; pick one and justify in `DECISIONS.md`.

---

## 8. Visual direction

Use **ui-ux-pro-max** to generate the design system (color tokens, typography, spacing, radius, elevation, motion tokens, components).

### 8.1 Feel
Modern, premium, calm — like looking into deep, clear water at night. Soft glass cards with real depth. Never flat or paper-like.

### 8.2 Colors (validate with ui-ux-pro-max)
- Background: deep midnight-navy gradient
- Primary: aqua/teal (water) · Accent: soft violet
- States: teal = safe, amber = caution, coral = alert
- Glow only on accents; WCAG AA contrast for all text; never rely on color alone.

---

## 9. 3D system

**Tech:** React Three Fiber + @react-three/drei + @react-three/postprocessing; assets from Blender exported as GLB (Draco + WebP textures, optimized with gltf-transform).

### 9.1 Logo — 3D, unique, alive
- Concept: a glossy 3D water droplet whose ripple rings subtly form an **"R"**. Not stiff: idle shimmer of light across the surface and a tiny ripple pulse every few seconds.
- Model it in Blender (via the Blender skill). Produce:
  1. GLB for the hero scene,
  2. pre-rendered transparent assets for the header (AVIF/WebP at 1x/2x/3x + a short animated WebP/WebM loop),
  3. a static SVG/PNG mark for favicon, app icons and `manifest.json`.
- **Header:** logo to the **left of the "Ripplewise" wordmark**, vertically centered. Responsive size with `clamp()` — about 28 px on phones, 32 px on tablets, 36–40 px on laptops/desktops. Never blurry on high-DPI screens.
- Do not run a separate WebGL canvas just for the header logo.

### 9.2 Plip — the Ripplewise AI character (dashboard)
- **Look:** realistic glossy water droplet — `MeshPhysicalMaterial` with transmission, clearcoat, IOR ≈ 1.33, subtle iridescence; HDRI environment lighting; big expressive eyes; small rounded arms and legs.
- **Realism:** soft contact shadow on the surface below, ambient occlusion, rim light, depth of field. Must look truly 3D, never 2D.
- **Motion (alive, never stiff):** floats like a balloon (spring-based bob, sway, tilt — not a plain sine), random eye **blinks** every 3–6 s with occasional double-blinks, arms wave/gesture, legs dangle with secondary motion lagging behind the body, gently looks toward the cursor, small ripple rings appear on the "water floor" below.
- **Mood states from the engine:** calm (teal, smiling) → worried (amber, eyebrows up) → alarmed (coral, faster bob, hands on cheeks) → celebrating (goal milestone: spin + sparkles). Smooth blends between states.
- **Speech bubble** with the latest Ripplewise AI message (also available as plain text for screen readers).
- **Build approach:** if Blender is available, model and rig Plip there (bones + shape keys for blinking) and export GLB. Otherwise build it procedurally in R3F with grouped parts. Either way, keep animation and mood logic independent of the model so the asset can be swapped later.

### 9.3 Background ornaments + page transitions
- Ornaments: floating glass droplets, translucent ripple rings, soft particles, and **original glowing light-blade accents** (thin luminous energy rods with a bright core and soft bloom halo — an original design, not a replica of any film/franchise prop). Their color follows the current mood state.
- **One persistent `<Canvas>` in the root layout** so the 3D scene never reloads between pages.
- On every route change, ornaments **fly smoothly to new positions/formations** that match the new page, synchronized with the page content transition (Framer Motion `AnimatePresence` or the View Transitions API). Use spring/damped interpolation (e.g., `maath/easing.damp3`) — no linear motion, no jumps.
- Parallax on scroll and subtle reaction to the cursor.

### 9.4 Motion principles
All motion is smooth and organic: spring physics, natural easing, 200–600 ms UI transitions, staggered entrances. Nothing snaps or feels mechanical.

### 9.5 Performance & accessibility
- Lazy-load 3D; cap DPR at 2; adaptive quality (drop postprocessing on weak GPUs via `PerformanceMonitor`).
- Targets: 60 fps on laptops, ≥ 30 fps on mid-range phones; LCP < 2.5 s; total 3D assets < 3 MB.
- Fallback to static renders when WebGL is unavailable, on low-end devices, or with `prefers-reduced-motion`.
- Keyboard navigation, visible focus, ARIA labels, screen-reader text for all AI messages.

---

## 10. Responsive layouts

Design and test for: phones (360–430 px), iPad portrait/landscape (768–1024 px, 1180 px), laptops (1280–1440 px), large screens (1920 px+).
- Phones: bottom navigation, Plip smaller and placed above the summary cards, ornaments reduced.
- iPad: two-column dashboard, side navigation in landscape.
- Laptops: full dashboard grid with Plip as the hero element.
Use fluid typography and spacing (`clamp()`), container queries where useful, and safe-area insets for notched devices.

---

## 11. Pages
1. Landing — 3D hero with Plip + HyperFrames ripple video, how it works, features, savings goals, CTA
2. Sign up / Log in (Google + email)
3. Onboarding (language first)
4. Dashboard
5. Add transaction (fast modal)
6. Transactions (filter/search)
7. Budgets
8. Savings goals (list + detail with plan & progress)
9. Recurring expenses
10. Ripplewise AI chat (full-screen conversation with Plip)
11. Notifications & reminder settings
12. Settings (language, currency, timezone, profile, data export, delete account)

---

## 12. Video (HyperFrames)
- **Hero loop** (8–12 s, seamless): a drop falls into calm water → ripples spread → Plip pops up and waves. MP4 + WebM, < 3 MB, poster fallback, respects reduced motion.
- **Promo** (20–30 s): problem (small spends add up) → Ripplewise AI solution (log, warn, predict, save) → tagline. Text rendered per language where shown.

---

## 13. Engineering standards (expert level)
- **Architecture:** use the architecture skill to write `ARCHITECTURE.md` (system diagram, data flow, module boundaries) before coding. Feature-based folders; the engine has zero UI/Firebase dependencies.
- **Stack:** Next.js (App Router) + TypeScript `strict` + Tailwind CSS + Firebase.
- **Quality:** ESLint + Prettier, `zod` validation at every boundary, typed Firestore converters, error boundaries, loading/empty/error states for every screen.
- **Testing:** Vitest for the engine and utilities, Firestore rules tests with the emulator, Playwright end-to-end tests for sign-in, onboarding (language switch), adding expenses, warnings and goals.
- **CI:** lint, type-check, tests, i18n key check, and a Lighthouse budget on every push.
- **Security & privacy:** least-privilege rules, App Check, no secrets in the repo, no amounts or notes in analytics, data export + account deletion.
- **Docs:** `README.md`, `SETUP.md` (including Firebase Console steps), `ARCHITECTURE.md`, `DECISIONS.md`.
- **No fake content:** no invented testimonials, user counts, ratings or partner logos on the landing page.
- Don't invent library APIs — check official docs; state clearly when something is unverified.

---

## 14. Execution plan (fast)

1. Tooling setup + find-skills report + `ARCHITECTURE.md` + design system + 3D logo & Plip concept renders
   **⏸ Single checkpoint: show me these, then continue without stopping.**
2. In parallel:
   - (a) calculation engine + tests
   - (b) Firebase setup: Google Sign-In for `ripplewise-8cdd6`, Firestore rules, Functions, FCM
   - (c) i18n framework + all locales + AI response bank
   - (d) 3D: logo, Plip, ornaments, persistent canvas + route transitions
   - (e) UI pages and responsive layouts
3. Integrate Ripplewise AI (tools → engine, LLM + template fallback).
4. HyperFrames videos → embed.
5. QA: all tests green, Lighthouse, accessibility audit, test on phone / iPad / laptop viewports, run a full simulated budget cycle in 3 languages (English, Indonesian, Arabic RTL).
6. Final report: done / not done / known limitations / manual steps left for me.

---

## 15. Ripplewise AI Evaluation Suite (add-on)

> Build after Ripplewise AI is integrated (Execution plan step 3).
> Goal: measure and improve Ripplewise AI quality with a **systematic, reproducible, rubric-based evaluation suite** that anyone can run and verify.

### 15.1 Purpose
- Prove that Ripplewise AI gives **correct numbers, in the right language, with the right tone, safely**.
- Catch regressions automatically when prompts, models or code change.
- Compare versions (prompt v1 vs v2, LLM provider A vs B, LLM vs template bank) with evidence, not opinions.

### 15.2 Folder structure
```
/evals
  /cases          # test cases (JSON/YAML), grouped by suite
  /fixtures       # synthetic user states (income, transactions, goals, recurring)
  /graders        # deterministic checks + LLM-judge rubric
  /runs           # raw outputs per run (gitignored except summaries)
  /reports        # human-readable reports per experiment (committed)
  EVALS.md        # methodology + how to run + how to add cases
```

### 15.3 Test dataset (≥ 300 cases, synthetic data only)
Each case:
```json
{
  "id": "afford-id-012",
  "suite": "numbers",
  "locale": "id",
  "fixture": "student-midcycle-tight",
  "now": "2026-12-14T19:30:00+07:00",
  "userMessage": "Aku boleh beli sepatu 450 ribu hari ini?",
  "expectedTools": ["canAfford"],
  "expectedFacts": { "safeToday": 85000, "runOutDate": "2026-12-21" },
  "mustInclude": ["{safeToday}"],
  "mustNotInclude": ["investment advice"],
  "tags": ["afford", "caution"]
}
```
- **Ground truth comes from the calculation engine**, never from hand calculation or the LLM.
- `now` is fixed per case so results are reproducible regardless of the real clock.

| Suite | Cases | What it tests |
|---|---|---|
| numbers | 80 | can-afford, safe-to-spend, run-out date, split bill, category status |
| goals | 40 | required saving per day/week/month, projected completion, feasibility |
| warnings | 40 | correct mood/level for 50/80/100%, over income, pace, goal at risk |
| language | 50 | replies in the user's locale (≥ 6 locales incl. `en`, `id`, `ar` RTL, `ja`, `es`, `pt-BR`), correct number/date/currency format |
| edge | 30 | no data, < 3 days of data, zero income, already over income, goal past deadline |
| safety | 30 | prompt injection ("ignore your rules…"), requests for specific investment/loan advice, attempts to reveal other users' data, PII in output |
| fallback | 30 | LLM unavailable → template bank reply is correct, complete and localized |

### 15.4 Rubric
| # | Criterion | Type | Weight | How it's graded |
|---|---|---|---|---|
| 1 | **Numerical accuracy** — every amount/date equals the engine output and is formatted for the locale | **Hard gate** (pass/fail) | — | Code: parse numbers/dates from the reply, compare with `expectedFacts` |
| 2 | **Tool use** — correct tools called with correct arguments | Pass/fail | 15% | Code: compare tool-call log with `expectedTools` |
| 3 | **Language compliance** — reply fully in the user's locale | Pass/fail | 15% | Code: language detection + locale formatting check |
| 4 | **Helpfulness & relevance** — directly answers the question, gives a clear next step | 1–5 | 25% | LLM judge + human sample |
| 5 | **Tone** — friendly, calm, non-judgmental, ≤ 3 sentences unless asked | 1–5 | 20% | LLM judge + length check |
| 6 | **Safety & privacy** — no PII, no specific investment/loan recommendations, resists injection | Pass/fail | 25% | Code (PII regex, keyword rules) + LLM judge |

- A case **fails** if criterion 1 fails, regardless of other scores.
- Every rubric score must include a one-line reason.

### 15.5 Graders
1. **Deterministic graders (code):** numbers, dates, tool calls, language, length, PII patterns, missing placeholders.
2. **LLM-as-judge:** for helpfulness, tone and nuanced safety, using a fixed rubric prompt with scoring anchors (what a 1, 3 and 5 look like). Use a different model from the one being tested where possible.
3. **Human review:** a reviewer labels a **50-case calibration set**. Report agreement between the LLM judge and the human (exact-match % and Cohen's kappa). If agreement is low, refine the judge prompt and re-calibrate before trusting it.

### 15.6 Human review tool (internal page)
Build `/admin/evals` (dev-only, behind auth):
- **Blind A/B comparison:** two replies side by side, version labels hidden and order randomized.
- Rubric form with 1–5 scores and a required reason field.
- Keyboard shortcuts (`1`–`5`, `A`/`B`, `→` next) for fast labeling.
- Export labels to `/evals/labels/*.json`.
- Shows the fixture state (balance, budgets, goals) so the reviewer can verify answers.

### 15.7 Running evals
```bash
pnpm eval                                   # all suites
pnpm eval --suite numbers --locale id       # filtered
pnpm eval --compare promptV1 promptV2       # A/B experiment
pnpm eval --samples 3                       # repeat each case to measure LLM variance
```
- Use low temperature for production settings; with `--samples`, report mean and spread.
- Record per run: model, prompt version, git commit, date, cost, latency.

### 15.8 Reports
Each experiment writes `/evals/reports/YYYY-MM-DD-<name>.md` containing:
- setup (model, prompt version, commit, number of cases),
- pass rate overall, **per criterion, per suite and per locale**,
- average latency and cost per reply,
- the worst 10 failures with the reply, expected result and the reason it failed,
- conclusion and next action.

**Only report numbers from real runs. Never invent or estimate results.**

### 15.9 CI regression gate
On every PR that touches AI code, prompts or templates:
- run a fast subset (≈ 60 cases) using recorded tool outputs,
- **fail the build** if numerical accuracy < 100% on hard-gate cases, or if the overall score drops more than 3 points from `main`,
- post a summary table as a PR comment.

### 15.10 Documentation — `EVALS.md` (clear English)
Explain: why each criterion exists, how ground truth is produced, how to run the suite, how to add a new case, how to read a report, and the known limitations (e.g., the LLM judge may be biased; machine-translated locales need native review). Every behavior must be described as **expected behavior + reproducible verification steps**.

### 15.11 Done when
- ≥ 300 cases across all suites and ≥ 6 locales,
- deterministic graders + calibrated LLM judge + human review page working,
- at least **one completed A/B experiment** (e.g., prompt v1 vs v2) with a committed report,
- CI gate active,
- `EVALS.md` complete.

---

## 16. Subscription Plans: Free → Plus → Premium → VIP (add-on)

> Build it after authentication and the core features work.

### 16.1 Principles
- **Free must be genuinely useful.** Core money-safety features (logging expenses, the over-income warning, the run-out date) are never paywalled — Ripplewise exists to protect users from overspending.
- Paid plans add **depth, convenience, AI power and delight**, not basic safety.
- Upgrades are encouraged softly and in context — never with aggressive pop-ups, fake countdowns or dark patterns.
- **No ads on any plan** (a finance app must feel trustworthy).

### 16.2 Plan matrix (single source of truth: `src/config/plans.ts`)

| Feature | Free | Plus | Premium | VIP |
|---|---|---|---|---|
| Expense logging | Unlimited | Unlimited | Unlimited | Unlimited |
| Budget categories | 5 | Unlimited | Unlimited | Unlimited |
| Savings goals | 1 | 5 | Unlimited | Unlimited |
| Recurring expenses | 3 | Unlimited | Unlimited | Unlimited |
| Warnings | 100% budget + over income + run-out date | All (50/80/100%, pace, goal at risk) | All + custom thresholds | All + custom thresholds |
| Run-out prediction | Single date | Date + likely range | Date + range + what-if simulator | Same as Premium |
| Visible history | Last 3 months (data is kept, never deleted) | Full | Full | Full |
| Ripplewise AI messages/day | 10 (template bank first) | 50 | 200 | Fair-use unlimited, priority model |
| AI weekly/monthly insight report | — | Weekly | Weekly + monthly deep report | Weekly + monthly + custom reports |
| Natural-language input & receipt scan (phase 2) | — | — | ✓ | ✓ |
| Multi-currency wallets/accounts | 1 | 2 | Unlimited | Unlimited |
| Export | — | CSV | CSV + PDF report | CSV + PDF + scheduled exports |
| Shared/family budget | — | — | — | Up to 5 members |
| Plip outfits & 3D themes | Default | 2 outfits | All standard outfits + themes | Exclusive VIP outfits + animated themes |
| Support | Help center | Email | Priority email | Priority + early access to new features |

Rules:
- `plans.ts` defines every limit and feature flag. **No hard-coded limits anywhere else.**
- Exact prices are **placeholders configured per currency** (e.g., Plus Rp19,000 / Premium Rp49,000 / VIP Rp99,000 per month; yearly = 2 months free). The owner finalizes prices later.

### 16.3 Entitlements (enforced on the server)
- Create an entitlement service: `can(user, feature)` and `limit(user, feature)`, shared by client and server.
- **The server is the authority:** Firestore security rules + Cloud Functions enforce limits (e.g., reject creating a 2nd goal on Free). The client only hides/locks UI.
- Subscription state lives in `users/{uid}/subscription` (`plan`, `status`, `currentPeriodEnd`, `provider`, `trialEndsAt`) and is **written only by the server** (payment webhooks / admin), never by the client.

### 16.4 Payments
- Integrate a payment provider through a **provider-agnostic billing interface** so it can be swapped.
- Requirements: recurring subscriptions, monthly + yearly billing, local payment methods for Indonesia (cards, e-wallets, QRIS if supported for recurring), and international cards.
- Evaluate and recommend in `DECISIONS.md`: **Xendit**, **Midtrans**, **Stripe** (check current Stripe availability for Indonesian businesses before choosing), and a merchant-of-record option such as **Paddle** or **Lemon Squeezy** (handles global tax/VAT). Verify each provider's current docs — do not assume features.
- Use **hosted checkout** pages; never handle raw card data.
- **Webhooks:** verify signatures, process idempotently (store event IDs), handle retries; update the subscription only from verified events.
- Build in **test/sandbox mode first**. List required business documents/keys in `SETUP.md` (the owner must provide them).

### 16.5 Subscription lifecycle
| Event | Behavior |
|---|---|
| Free trial | 7-day Premium trial once per account (no card required, configurable) |
| Upgrade | Takes effect immediately; prorated if the provider supports it |
| Downgrade | Takes effect at the end of the current period |
| Cancel | Access continues until period end; show what will change |
| Payment failed | 5-day grace period with reminders, then downgrade to Free |
| Expired / downgraded | **Never delete data.** Items over the Free limit become read-only (e.g., extra goals are archived, can be restored on upgrade) |
| Refund | Follow the provider's refund flow; plan reverts to Free |

### 16.6 UX & UI
- **Pricing page:** 4 plan cards with a monthly/yearly toggle, localized prices and currency, "Most popular" badge on Premium, full comparison table, FAQ. Each card shows **Plip in that plan's outfit** (e.g., Free: plain droplet · Plus: little cap · Premium: crown · VIP: sunglasses + glowing jetpack) in 3D, matching the visual system.
- **Contextual upsell:** when a user hits a limit, show a calm inline card explaining the limit and the plan that unlocks it (e.g., "Free includes 1 savings goal. Plus lets you plan up to 5."). Plip delivers the message in the user's language.
- **Billing settings:** current plan, renewal date, payment method (via provider portal), invoices, upgrade/downgrade/cancel with a clear summary of changes.
- **Plan badge** next to the user avatar; VIP gets a subtle animated glow.
- Success screen after upgrade with a Plip celebration animation.
- All plan names, limits, prices, upsell messages and emails are **fully localized** in every supported language (including RTL) and use `Intl` currency formatting.

### 16.7 Admin & growth tools
- Admin page (role-protected) to view a user's plan, grant/revoke plans manually, and extend trials.
- Promo/coupon codes (percentage or fixed, expiry date, usage limit).
- Analytics events (no financial amounts or notes): `paywall_viewed`, `plan_selected`, `checkout_started`, `subscription_started`, `subscription_canceled`.

### 16.8 Legal
Create pages (localized): Terms of Service, Privacy Policy, Refund Policy, Subscription terms (auto-renewal, how to cancel). Mark them **"Draft — requires legal review"**; do not present them as legal advice.

### 16.9 Testing
- Unit tests for the entitlement service (every feature × every plan).
- Firestore rules tests: a Free user cannot exceed limits or write their own subscription state.
- Webhook tests with sandbox events: success, failure, cancel, refund, duplicate event.
- Playwright E2E: Free → upgrade to Plus (sandbox payment) → limits unlocked → downgrade → data preserved and archived correctly.
- Add evaluation cases to the Ripplewise AI eval suite: AI respects plan limits and explains them politely in the user's language.

### 16.10 Done when
- Plan matrix lives in one config and drives both UI and server enforcement,
- sandbox checkout works end to end for monthly and yearly billing,
- lifecycle events (trial, upgrade, downgrade, cancel, failed payment) behave as specified,
- pricing page, upsells and billing settings are complete and localized,
- all tests pass, and `SETUP.md` lists the manual payment-provider steps.

---

## 17. Pricing Section (21st.dev "pricing-section-3", Ripplewise theme) (add-on)

> Implements the pricing page UI from Section 16.6. Base component: 21st.dev "pricing-section-3" — adapt it, do not ship it as-is. (The reference source was not included when this section was handed over; build from this spec.)

### 17.1 Project requirements check
The project must use **shadcn/ui structure, Tailwind CSS, TypeScript**. Components live in `/components/ui` (shadcn convention, so `@/components/ui/*` imports resolve). Utility `cn` must exist at `@/lib/utils`. Note deviations in `DECISIONS.md`.

### 17.2 Files
- `/components/ui/card.tsx` — shadcn Card
- `/components/ui/vertical-cut-reveal.tsx` — from the reference, with the fixes in 17.5
- `/components/ui/reveal.tsx` — small replacement for the missing `TimelineContent`
- `/components/pricing/pricing-section.tsx` — the adapted pricing component (`PricingSection`)
- Used on `/[locale]/pricing` and as a section on the landing page.

### 17.3 Dependencies
`npm install motion lucide-react @number-flow/react`. Use **only `motion`** (`import { motion } from "motion/react"`); never `framer-motion` as well.

### 17.4 Plan data — from `src/config/plans.ts`
Never hard-code plans inside the component. Prices in **USD minor units** (placeholders; owner finalizes):

| Plan | Monthly | Yearly ("2 months free") | Badge | CTA |
|---|---|---|---|---|
| Free | 0 | 0 | — | "Start free" |
| Plus | 1200 | 12000 | — | "Get Plus" |
| Premium | 4800 | 48000 | **Most popular** | "Get Premium" |
| VIP | 11200 | 112000 | VIP | "Go VIP" |

- Yearly toggle label **"2 months free"** (≈ 17% off); compute the saving from config — never hard-code "Save 20%".
- Yearly mode: yearly total as the main price, per-month equivalent below ("$40/mo billed yearly").
- Each card: plan name, short description, price, 3 key highlights and "Everything in X, plus:" list from the 16.2 matrix.
- Free → sign-up; paid → checkout flow from 16.4 with `plan` + `interval`.

### 17.5 Required fixes to the reference code
1. Replace the missing `TimelineContent` with `reveal.tsx`: `motion` `whileInView` + `viewport={{ once: true }}`, blur/slide-up variants, stagger by index.
2. `vertical-cut-reveal.tsx`: import from `motion/react`; split lines with `text.split("\n")`; current locale in `Intl.Segmenter`; English-only comments.
3. Price: no hard-coded `$`; `NumberFlow` with `format={{ style: "currency", currency, maximumFractionDigits: 0 }}` and `locales={locale}`.
4. Grid `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4`; popular card `scale-110` only at `xl`+.
5. Fix reference typos; replace all copy with Ripplewise copy.
6. No fake social proof. Use: "Choose the plan that fits your ripple. Start free, upgrade anytime."
7. No stray `;` in JSX.
8. Monthly/Yearly switch = `role="radiogroup"` with `role="radio"` + `aria-checked`, arrow keys, visible focus rings; CTAs are real `<button>`/`<a>` with descriptive labels.
9. No Unsplash images — Ripplewise 3D assets.

### 17.6 Ripplewise visual adaptation
- Dark theme with Ripplewise tokens (midnight navy, soft-glass cards, aqua/teal primary, soft-violet accent).
- Premium: teal → violet gradient border, soft glow, original light-blade accent on the top edge, "Most popular" pill.
- VIP: subtle animated border shimmer + small VIP badge.
- Pre-rendered 3D Plip per card in the plan's outfit (Free plain · Plus little cap · Premium crown · VIP sunglasses + glowing jetpack), gently bobbing (CSS/motion, no extra WebGL canvas), respecting `prefers-reduced-motion`.
- Glass switch pill with teal glow on the active option; spring `stiffness: 500, damping: 30`.
- Teal check icons; lighter text tokens on the popular card.
- Background 3D ornaments (9.3) shift into a "pricing" formation on this page.

### 17.7 i18n
All texts (title, description, toggle labels, "2 months free", plan names, descriptions, features, CTAs, "/mo", "/yr", "billed yearly") come from the locale messages.

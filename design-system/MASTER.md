# Ripplewise Design System — MASTER

> Global source of truth for every screen. Page files in `design-system/pages/*.md` may override sections; otherwise this file wins.
> Tokens: [`tokens.json`](tokens.json) → `node scripts/build-tokens.mjs` → `tokens.css`. Contrast gate: `node scripts/check-contrast.mjs` (51 checks per theme, light + dark, all WCAG AA). Light theme = the `light` block in tokens.json (§18.10).

**Generated with** ui-ux-pro-max (`--design-system`, density 5, motion 6). Kept from the tool: **Glassmorphism** style (its top match for financial dashboards), backdrop blur 10–20 px with 1 px light borders, the stagger-list motion pattern, the pre-delivery checklist, and the role structure of the palette (on-colors, card, muted, border, ring). **Overridden from the brief:** palette (the tool's palette was trust-blue/green; the brief asks for night water: navy, aqua, violet) and type (the tool's first pick, Caveat + Quicksand, is handwritten and casual; its typography search ranked DM Sans first, but DM Sans has no Cyrillic or Vietnamese, so **Manrope** covers 14 of our 23 launch locales in one family).

---

## 1. Feel

Deep, clear water at night. Calm surfaces with real depth underneath: glass catches light at its top edge, casts soft shadows, and lets the 3D scene glow through. Never flat or paper-like, never neon-gamer. Glow is reserved for accents (primary actions, Plip, light blades); text and data stay crisp.

## 2. Color

| Role | Token | Hex | Use |
|---|---|---|---|
| Page | `bg.abyss → bg.deep → bg.raised` | `#040814 → #07112A → #10224A` | `gradient.page` (radial, lighter at top like moonlight on water) |
| Surface | `glass.fill` / `fillStrong` | navy-tinted white @ 7 % / 11 % | cards / elevated cards, always with `blur.card` |
| Text | `text.primary / secondary / muted` | `#EAF2FF / #B3C2DB / #8E9FBE` | muted ≥ 4.5:1 even on the strongest glass |
| Primary (water) | `primary.base` / `strong` | `#5EEAD4` / `#2DD4BF` | primary buttons, focus of attention, safe state, calm Plip |
| Accent | `accent.base` | `#A78BFA` | AI/Plip surfaces, goals, celebrations, secondary highlights |
| Safe | `state.safe` | `#2DD4BF` | on track, under budget |
| Caution | `state.caution` | `#FBBF24` | 50–80 %, pace warnings, goal tight |
| Alert | `state.alert` | `#FF7A6B` (coral) | ≥ 100 %, over income, run-out < 3 days |
| Focus ring | `focus` | `#A5F3FC` | 2 px ring + 2 px offset on every focusable element |

**Rules**
- State is never color alone: pair with an icon (check / alert-triangle / octagon-alert) and a word ("On track", "Careful", "Over budget").
- Text on primary/caution/alert fills uses the matching dark `text.on*` token (all ≥ 4.5:1).
- Category colors (`color.category[1..8]`) are for chart marks and category dots only, never for text.
- Mood colors drive Plip, the Ripple meter and the 3D ornaments together (`mood.calm|worried|alarmed|celebrating`).

## 3. Typography

- **Manrope** variable (400–800) for Latin, Cyrillic, Vietnamese. Script locales load **only** their Noto family: Arabic & Urdu → Noto Sans Arabic; Hindi → Noto Sans Devanagari; Bengali → Noto Sans Bengali; Thai → Noto Sans Thai; zh-Hans/zh-Hant/ja/ko → Noto Sans SC/TC/JP/KR. Manrope stays first in the stack for digits and Latin.
- Money and all numbers: `font-variant-numeric: tabular-nums` so values don't jitter when they update.
- Scale (fluid `clamp()`): `xs 12 · sm 14 · base 16 · lg 17–18 · xl 20–24 · 2xl 24–32 · 3xl 30–40 · money 36–60 · display 40–72`. Body never below 16 px; captions ≥ 12 px.
- Display/headings: weight 700–800, `letter-spacing -0.03em / -0.015em`, line-height 1.1–1.3. Body 400–500, line-height 1.55. Labels 600, uppercase only in Latin scripts (`letter-spacing 0.06em`), never uppercase CJK/Arabic/Indic.
- Line length 60–75 ch for prose (landing, insights).

## 4. Space, radius, depth

- 4 px base grid: `4 8 12 16 20 24 32 40 48 64 80 96`; gutters `clamp(16px, 3vw, 32px)`; section rhythm `clamp(48px, 8vw, 120px)`.
- Radius: `sm 10` chips/inputs · `md 16` buttons/small cards · `lg 24` cards · `xl 32` sheets/hero cards · `pill` nav, toggles.
- **Glass card recipe** (the default container):
  ```css
  background: var(--rw-gradient-glass-sheen), var(--rw-color-glass-fill);
  backdrop-filter: blur(var(--rw-blur-card)) saturate(140%);
  border: 1px solid var(--rw-color-glass-border);
  border-radius: var(--rw-radius-lg);
  box-shadow: var(--rw-elevation-2);
  ```
  Fallback when `backdrop-filter` is unsupported or on the low-quality tier: `--rw-color-glass-fill-solid`. In components use the Tailwind names (`bg-glass`, `border-line`, `shadow-e2`, …) defined in `src/app/globals.css`.
- Elevation 1 = list rows/chips, 2 = cards, 3 = sheets/modals. Glows (`elevation.glowPrimary/Accent`) only on the primary CTA, the FAB, and Plip's bubble.

## 5. Layout by device

| Range | Navigation | Dashboard | 3D |
|---|---|---|---|
| Phones 360–430 | bottom nav (5 items, FAB center = Add) + safe-area insets | single column; Plip (≈ 140 px) above the summary cards | ornaments reduced (≈ 40 %), no DOF |
| iPad portrait 768–834 | bottom nav | two columns: Plip + safe-to-spend / run-out + meter | medium tier |
| iPad landscape 1024–1180 | side nav (icons + labels, 248 px) | two columns + goals rail | medium/high |
| Laptop 1280–1440 | side nav | 12-col grid; Plip hero (left 5 cols), stats (right 7) | high |
| Large 1920+ | side nav | max content width 1440 px, centered; ornaments fill the margins | high |

Container queries on cards (`@container`) decide compact vs. expanded stat layouts.

## 6. Components (MVP inventory)

`GlassCard` · `Button` (primary / secondary-glass / ghost / danger; ≥ 44 px tall; pressed state scales to 0.97 in 120 ms) · `IconButton` (always `aria-label`) · `FAB` (Add expense) · `AmountKeypad` (large digits, locale numerals, currency suffix/prefix from `Intl`) · `CategoryPicker` (grid of 8 recents + search) · `StatTile` (label, money value, delta, state icon) · `RippleMeter` (concentric rings filling outward — % of income spent; color by state; text value always visible) · `RunOutCard` (date + likely range + plain-language line) · `SafeToSpendCard` (today's amount + remaining after today's spend) · `GoalCard` / `GoalRing` (progress ring + milestones 25/50/75/100) · `BudgetBar` (stacked with 50/80/100 ticks) · `Sheet` (bottom sheet on phones, centered dialog ≥ 768 px; focus-trapped, Esc closes) · `Toast` · `NotificationItem` · `Chip` / `FilterChip` · `SpeechBubble` (Plip's message; also `aria-live="polite"` text) · `LanguagePicker` (searchable, native names, no flags) · `EmptyState` (Plip illustration + one action) · `Skeleton` (shimmer in `glass.fillStrong`).

**Icons:** Lucide (stroke 1.75, 20/24 px), SVG only. No emoji as icons (emoji may appear inside copy).

## 7. Motion

- Durations: press 120 · fast 200 · base 320 · slow 480 · slower 600 ms. Exits are faster than entrances.
- Easing: `standard cubic-bezier(.2,.8,.2,1)`, `emphasized cubic-bezier(.16,1,.3,1)`; UI springs `gentle 120/20`, `snappy 320/30`, `bouncy 200/12` (celebrations only).
- Entrances: stagger 45 ms, fade + 12–16 px rise + scale 0.96 → 1; never `back.out` overshoot on data tables or numbers.
- Numbers animate by counting (≤ 600 ms, tabular nums) only when the value changes from user action.
- Route change: DOM content cross-fades/slides (View Transitions); 3D ornaments fly to the new formation with `damp3` (λ = 3.2) at the same moment.
- Plip: spring float (`float 18/4`), blink every 3–6 s, mood blends ≤ 600 ms.
- `prefers-reduced-motion`: no parallax, no ornament flight (instant formation), Plip static render, numbers don't count, transitions become 120 ms fades.

## 8. Accessibility

WCAG 2.2 AA minimum: contrast gate in CI; visible focus ring everywhere; logical tab order; skip link; all interactive targets ≥ 44 × 44 px with ≥ 8 px spacing; labels always visible above inputs (placeholder is never the label); errors next to the field + `aria-describedby`; Plip and AI messages mirrored as screen-reader text; charts have text equivalents; no information by color alone; canvas is `aria-hidden` (decorative) with every meaningful number in the DOM.

## 9. RTL (ar, ur)

`<html dir="rtl">`; only logical properties (`margin-inline-start`, `inset-inline-end`, `text-align: start`); directional icons (chevrons, arrows, back) mirror via `rtl:-scale-x-100`; progress bars and meters fill from the inline-start edge; numbers and currency use `Intl` (Arabic-Indic digits where the locale defaults to them); charts keep time flowing in reading direction; 3D formations mirror on the X axis.

## 10. Voice

Plip is cheerful, caring and slightly playful. Short sentences. Never guilt-trips: say "Let's slow down a little this week" instead of "You overspent". Always give one concrete next step with a number. Celebrate small wins.

## 11. Anti-patterns (never)

Pure white/flat backgrounds · gray-on-gray text · glow on body text · color-only status · emoji icons · horizontal scroll on phones · disabling zoom · animating width/height/top/left (use transform/opacity) · overshoot easing on money · layout shift when fonts or 3D load (reserve space) · a second WebGL canvas for the header logo · fake testimonials, user counts, ratings or partner logos.

## 12. Pre-delivery checklist

- [ ] Contrast gate passes (`node scripts/check-contrast.mjs`)
- [ ] SVG icons only, `aria-label` on icon-only buttons
- [ ] Hover + pressed + focus-visible + disabled + loading states on every control
- [ ] Empty / loading / error states on every screen
- [ ] Tested at 360, 390, 430, 768, 1024, 1180, 1280, 1440, 1920 px; no horizontal scroll
- [ ] RTL screenshots (ar) reviewed
- [ ] `prefers-reduced-motion` and no-WebGL fallbacks verified
- [ ] Safe-area insets on notched phones

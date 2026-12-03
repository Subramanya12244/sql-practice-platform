# Phase 4B design system: usage guide for the Stage 2 agents (H, D, Q, L, S)

Built by Agent A. Read `PHASE4B_CONTRACT.md` and `PHASE4_DESIGN_DIRECTION.md` section 12 first; this file says how to use what was built and what not to do. Everything is in `frontend/src/site/`: tokens in `site.css`, shape and rule CSS in `styles/ledger.css`, fonts in `styles/fonts.css` and `fonts/`, primitives in `components/ledger/`, shared UI in `components/ui.tsx`.

The token names did not change. Every page already re-skins (see the screenshots section). What did not change with the tokens is anything that hard-codes a shape or a colour; that is your work, and the last section lists where it is.

## 1. The one-paragraph version

Dark (default) is warm charcoal and bone, light is paper. There is one accent, **ember**, and it means "rows you changed or earned" (progress, earned state, the strike on a correct result). Steel is the cold end of the heat ramp and the second data series. Corners are 0 to 2 px. The only shape device is the **chamfer** (one 45 degree cut corner, from the anvil mark). Panels are hairlines, not shadows. Display type is a serif, every number that is a measurement is mono, lists end with `(N rows)`.

## 2. Colour: what each token means

All are `R G B` triplets in `site.css`; use the Tailwind names (`bg-surface`, `text-ink-muted`, `border-surface-border`, ...). Dark / light values are in `site.css`; contrast for every pair is asserted by `src/test/siteDesignContrast.test.ts` (text 4.5:1, UI 3:1, 220 checks).

| Use | Token (Tailwind) | Notes |
| --- | --- | --- |
| Page, panel, menu, hover row | `surface`, `surface-raised`, `surface-overlay`, `surface-soft` | Raised is for the one panel that earns it (editor frame, result set). Most content sits on `surface` with rules, not on a raised card. |
| Text | `ink`, `ink-muted`, `ink-faint` | `ink-faint` is AA on all four surfaces; use it for keys, captions, types. |
| Hairline | `border-surface-border` (12 to 14 percent) | Decorative separation only. |
| Control edge | `var(--color-border-strong)` (`border-[color:var(--color-border-strong)]`) | Input, select, secondary button edges. 3:1 on every surface. A control with only a hairline edge fails WCAG 1.4.11. |
| Accent / ember | `accent`, `accent-dim`, `text-accent`, `bg-accent` | Earned or changed state only: progress fill, earned tick, strike, a "new" marker. **Not** Run, Submit, Save, Continue, links, active nav, focus. On a soft fill (inline code, small ember label) use `text-accent-muted`. |
| Steel | `steel`, `secondary` (same colour) | Second data series, cold end of the ramp, "info that is not a verdict". |
| Hot | `hot` | The hot end of the ramp. A fill or a border only; not text-safe on paper (use `accent-muted` for text). |
| Heat ramp | `heat-0` to `heat-4`, `--heat-0..4` | 0 nothing yet, 1 dim steel, 2 steel, 3 ember, 4 hot. Levels 1 to 4 hold 3:1 on the page. |
| Verdicts | `success`, `danger` (+ `-dim`) | Correct and wrong are green and red **plus a word and a glyph**. Never ember against amber. `warn` and `info` are for notices. |
| Logo mark | `mark`, `mark-ember` | Used by `BrandMark` only. |
| Text on a filled accent or status fill | `text-on-accent` | Charcoal on dark fills, white on the deeper light fills. |

Rules:

- **Ember is not a button colour.** `buttonClass("primary")` is bone on charcoal (`bg-ink text-surface`), charcoal on bone in paper. Do not write `bg-accent text-white` for an action. The old pattern still exists in about 300 places (section 8); replace it with `Button` / `ButtonLink` / `buttonClass`.
- **Every colour-coded value needs a second cue** (fill length, a number, a glyph, a word). `HeatBar` and `HeatGlyph` do this for you.
- **Focus is a 2 px bone ring** (charcoal on paper), set globally in `site.css`. Do not set your own `focus:ring-accent`; it is ember and it fights the rule. A chamfered element drops its clip while focused so the ring is complete.
- **No shadows, no glows.** `--shadow-panel` and `--shadow-glow` are `none`; `shadow-glow` and `shadow-panel` classes resolve to nothing. Only overlays (menus, dialogs) keep `shadow-soft`. Delete the classes when you touch a file, they are noise.
- **No gradients.** `.hero-gradient` is now a flat raised surface with a heavy rule on top. Any `bg-gradient-to-*`, `from-accent`, `to-secondary` is a leftover.
- **Do not use `brand` or `brand-ember`** for new work. They stay for icons, social cards and the old logo revert.

## 3. Shape

- **Radius.** Every Tailwind radius key (`rounded`, `-md`, `-lg`, `-xl`, `-2xl`, `-3xl`, `rounded-card`, `rounded-control`) now reads a CSS variable that is 1 to 2 px on the site (`--radius*` in `site.css`), so a leftover `rounded-xl` is already square. Delete it anyway (checklist item 2 counts classes). `rounded-full` is untouched on purpose: a status dot or radio circle is a circle. A `rounded-full px-2 py-0.5` text pill is a leftover: use `Badge` or `chamferClass("tr", "sm")`.
- Arbitrary radii (`rounded-[14px]`) are not covered by the variables. There are 2 in the codebase.
- **Chamfer.** Classes from `styles/ledger.css`; helper `chamferClass(corner, size, bordered)`; component `ChamferBox`.

```tsx
<ChamferBox className="p-4">…</ChamferBox>                 // raised hairline panel, cut top-right
<a className={`${chamferClass("tl", "sm")} bg-ink text-surface px-3`}>…</a>   // a filled tag, cut top-left
<div className="chamfer chamfer-edge border border-surface-border">…</div>   // bordered: needs chamfer-edge
```

  - One cut per element. Corners: `chamfer` (top-right, the default), `chamfer-tl`, `chamfer-br`, `chamfer-bl` (each is a complete class on its own, never combine two). Sizes: default 8 px, `chamfer-sm` 4 px, `chamfer-lg` 14 px, or set `--chamfer`.
  - **A border loses its diagonal** where the clip cuts it. Add `chamfer-edge` (or use `ChamferBox`) to carry the hairline round the cut. `--edge` sets that line's colour (default the hairline token; buttons set it to match their border).
  - **`clip-path` clips everything outside the box**, including a popover or tooltip that sticks out of a card and any absolutely positioned child in the cut corner. Do not chamfer a container that hosts those (`<Card chamfer={false}>`), or move the popover outside it.
  - A focused chamfered element (or one that contains the focused element) shows with square corners and a full ring. That is intended.
  - Use the active-nav notch as `chamfer-bl` or `chamfer-tl` on a 2 px bone rule, not a filled block.
- **Rules.** `Rule` / `.rule-heavy` (3 px, ink) above a section; `.rule-row` (1 px hairline) between rows; `.rule-row-strong` for a divider that must read at control contrast. Space is the other divider: 6 rem between sections on editorial routes, 2.5 rem on working routes.

## 4. Type

Three faces, all self-hosted (`styles/fonts.css`, files in `fonts/`):

| Face | Tailwind | Use |
| --- | --- | --- |
| Instrument Serif 400 (one weight, no italic) | `font-serif`, and `text-display` / `text-h1` (set in `site.css`) | Page titles and big headlines. **Never below 28 px, never bold, no italic-word headlines.** `text-display` and `text-h1` pick the serif up by themselves, with the right tracking. |
| Inter 400 to 700 | `font-sans` (default), `font-display` | UI, prose, card titles. `font-display` is still Inter bold: it is the UI heading face, not the serif. |
| JetBrains Mono 400 to 700 | `font-mono`, and `text-label` | Every measurement, key, count, schema notation, row index, SQL. Add `tabular-nums` for columns of numbers. `text-label` is now mono caps. |

New size token: `text-figure` (a measurement shown large, 32 to 52 px). Use `font-mono tabular-nums text-figure` for the figures on dashboard rules.

Loading: no request goes to Google. One file is preloaded in `site.html` (Instrument Serif, 13.9 KB); Inter and JetBrains Mono load when the CSS references them. All three are `font-display: swap` with size-adjusted local fallbacks (`Inter Fallback`, `JetBrains Mono Fallback`, `Instrument Serif Fallback`), so the swap moves no line (measured, section 9). Do not name a font family in your own CSS: use `var(--font-serif)`, `var(--font-sans)`, `var(--font-mono)` or the Tailwind classes, otherwise you lose the fallback. If you add a glyph outside Latin-1, general punctuation and the arrows in the subset, it falls back per glyph (the `∅` and `→` fall back to a system face; this is the same as before).

## 5. Ledger primitives (`components/ledger/`)

Import from `../components/ledger` (adjust the path). All are server-render safe, unstyled by JS, and tested (`siteDesignLedger.test.tsx`).

| Component | What it is | Use it for | Do not |
| --- | --- | --- | --- |
| `Rule weight="heavy\|row\|strong"` | A rule. Decorative by default; `separator` makes it a real `<hr>` | The 3 px rule above each section; 1 px between rows | Put a box around a section instead |
| `RowCount count noun?` | `(23 rows)`, `(1 row)`, `(0 rows)` psql footer | The end of every list, table and result set; the empty state (the sentence above it explains why). `noun="task"` gives `(3 tasks)` | Show it above a list, or omit it on a list |
| `SchemaEyebrow` | `orders.total  numeric` (`table`, `column`, `type`); `-- 02  WHERE` (`section`, children); `-- LEARN` (children only) | Replaces tracked-caps labels ("THE PATH") and the dot-and-caps eyebrow | Number a list that has one part; invent `01 02 03` ornaments |
| `RowGutter value label? width?` | The real key of a row, hung in the margin, mono, faint, right aligned | Northwind order ids, question numbers, row counts. It is data and is read out | Decorative numbering |
| `Null` | `∅`, announced as "null" | A missing value in a cell | The word "null" or "N/A" in a data cell |
| `Tally count label?` | Strokes in gates of five; above 20 it prints `× 27`; 0 prints `∅` | Small counts (attempts, mistakes) | Large counts, or as the only place a count appears (the number is in the accessible name already) |
| `HeatBar value max label showValue?` | A bar on the ramp. `role="meter"`; the fill steps steel, ember, hot by quarter; quartile ticks; optional printed number | Mastery, progress that is "heat". Wire the value, never a hard-coded level | Hide the number where the value matters; use it for a simple loading bar (use `ProgressBar`) |
| `HeatGlyph level max label showLabel?` | `max` ascending bars, `level` filled, colour from the ramp | Difficulty (`max={3}` with `showLabel`), mastery steps (`max={4}`), the per-day cell of a heat strip | Rely on the colour; leave out `label` |
| `ChamferBox corner size bordered as` | A raised hairline panel with one cut corner | An editor frame, a result set, a callout | A stack of equal boxes (that is the pattern this revision removes) |
| `heatLevel(value,max)`, `percent`, `rowCountLabel`, `tallyGroups` | The pure logic behind them | Compute a level for your own cell colour: `heatLevel(v, max)` then `bg-heat-{n}` | |

`HeatBar` animates a re-fill only after the first paint settles and not at all under reduced motion; the first render is the final layout.

For a heat **strip** (26 weeks, D's work) use `bg-heat-{0..4}` for each cell plus a `HeatGlyph`-style mark or a count in the title, so a cell is never colour only; for a verdict read `ROWS MATCH 5/5` / `ROWS DIFFER 3/5` in mono with a tick or cross glyph (Q), those are not primitives because their wording belongs to the page.

## 6. `ui.tsx` changes (what existing call sites get for free)

`Button` / `ButtonLink` / `buttonClass`: all variants chamfered (6 px) and flat. `primary` bone on charcoal, `secondary` a strong hairline with transparent fill, `ghost`, `danger` (red, on-accent text). No glow, no lift on hover.
`Card`: chamfered hairline panel, no shadow; new prop `chamfer={false}` for a panel whose popovers must escape; `interactive` now only darkens the edge on hover (no lift, no glow).
`Badge`, `Difficulty`: small chamfered mono tags, not pills. `Expert` is steel (ember means earned).
`ProgressBar`, `SegmentedProgress`: flat 6 px bars, square ends, ember fill. `ProgressRing`: butt caps.
`StatCard`: no icon tile (the icon is a bare faint glyph), figure in mono. This is still a boxed stat card: D replaces it on the dashboard with figures on rules.
`PageHeader`: the eyebrow is a `SchemaEyebrow` (`-- LABEL`), the title is the serif via `text-h1`.
`EmptyState`: no icon tile. `SwitchRow`: a squared switch. `QuestionCard`: no lift, no glow, underline on hover instead of ember text.

## 7. The logo mark

`BrandMark` and `BrandLogo` (`src/components/BrandMark.tsx`) now draw the working face in ember and the waist and base in bone (charcoal on paper), through `--color-mark` and `--color-mark-ember` in `site.css` (Tailwind `fill-mark`, `fill-mark-ember`). In forced-colours mode the whole mark takes the system text colour, as before.

**One-line revert to the old product-blue mark:** in `BrandMark.tsx` set `const USE_BRAND_BLUE = false;` to `true`. The blue tokens (`--color-brand`, `--color-brand-ember`), the old Tailwind classes and the blue icon and social-card files are all still in place and `siteBrandAssets.test.ts` still pins them. (`siteBrandMark.test.tsx` was updated for the new default; the revert would need its expected classes switched back.) The favicon, apple-touch icon, manifest and the `theme-color` meta (`#070b14`) are the blue brand and were not changed: they are brand assets and the device-icon decision is open.

## 8. Rules for everyone, in one list

1. Ember = earned or changed. Not actions, not links, not active nav, not focus.
2. 0 to 2 px corners. Cut a corner with the chamfer; do not round one. No `rounded-xl` cards, no `rounded-full` text pills, no icon in a tinted tile.
3. Hairlines separate; space groups; the section opens with a 3 px rule.
4. Serif for titles (28 px and up, one weight); mono for anything measured; sans for the rest.
5. Lists end `(N rows)`; empty states say `(0 rows)`.
6. Colour never carries a verdict, a level or a state alone.
7. No gradient, glow, shadow (except overlays), blur or glass.
8. Do not name a font; use the tokens.
9. Reduced motion: you are given no new motion here. If you add any, gate it the way `HeatBar` does.

## 9. Measured

Private build of the whole site (`build-site.mjs` copy, 1,159 pages) against the same build of base `c9941e0`:

| | base | now | change |
| --- | --- | --- | --- |
| Entry JS (`site-*.js`, the one `index.html` loads), raw | 3,721,869 B | 3,722,406 B | +537 B |
| Entry JS, gzip | 1,108,406 B | 1,108,664 B | +258 B |
| Entry CSS, raw | 156,232 B | 165,682 B | +9,450 B |
| Entry CSS, gzip | 27,124 B | 29,174 B | +2,050 B |
| Web fonts | Google: Inter 48.4 KB + JetBrains Mono 31.3 KB + a render-blocking stylesheet + 2 preconnects | Self-hosted: Instrument Serif 13.9 KB (preloaded), Inter 28.6 KB, JetBrains Mono 28.7 KB = 71.2 KB | the Google request is gone from the public pages and from the CSP |

The whole revision budget is 25 KB gzip; this stage used about 2.3 KB (CSS grows as pages use the new utilities; JS grows when pages import the primitives, a few hundred bytes of component code in total).

Layout shift from the font swap (CLS, Chrome, cold load, fonts held back 1.5 s so the page paints in the fallback first, then swaps): at most 0.0012 on any of `/ /dashboard /questions /learn /daily /practice/python/chunk-generator /settings /projects-lab` at 1440 and 390. The shifts of 0.02 on `/dashboard` and 0.015 on `/daily` at 1440 are in the base build too (0.024, 0.020), measured with the fonts loading at once; they come from hydration, not fonts. The python practice page was 0.067 in the base build (the font swap) and is 0.0004. Repeat with `node scripts/measure-font-shift.mjs --url http://127.0.0.1:5511`.

## 10. What still looks generic after the token change (targets for Stage 2)

Rendered review of the ten routes in dark and light at 1440 and 390 (screenshots in the report; tablet was not part of this stage). The tokens, radius, serif titles, mono labels, bone primary button, chamfered buttons, cards and tags and the new mark all show on every route. What the tokens cannot reach:

**Everywhere (the shell, S)**
- The active sidebar item is a solid ember block and the active group a tinted ember block; ember is meant to be earned. Re-set as a 2 px bone rule with a notch (`chamfer-tl`), no fill. The sidebar group labels are plain Inter; mono numerals per direction.
- Hand-rolled ember actions: 308 `bg-accent` and about 420 `text-accent` uses across the site (in the pages S owns alone: 53 ember buttons and 229 `text-accent`). Links, "Open ->", "View path", search buttons, "Check Tests", "Run All", "Submit", "Jump to the editor" are all ember today. Convert actions to `Button` / `ButtonLink`, links to ink with an underline (`.prose-site` already does this), keep ember for earned state.
- `rounded-full` text pills (`px-2 py-0.5`, topic chips, filter chips, tag bubbles) are still round: about 6 per editorial route and 53 elsewhere. Replace with `Badge`, `chamferClass("tr", "sm")` or a ruled toolbar.
- Icon-in-a-tile (`h-9 w-9 ... bg-accent-dim` around a lucide icon) is intact on the Learn path cards, the Dashboard next-action rows, Home step list and the Projects cards.
- `rounded-xl`/`rounded-2xl` classes remain in code (86 and 3 uses; Home 5, Dashboard 2, Learn 7, Daily 15, Workspace 5). They render at 2 px now but checklist item 2 counts classes.
- The Monaco editor theme (`src/site/lib/monacoTheme.ts`) is hard-coded navy `#0b1120` with teal keywords on dark and a white editor on paper. It is the largest off-palette surface on every practice screen. Not changed (not in any agent's file list). Suggested values: dark background `#11100f`, foreground `#eee8dc`, line numbers `#928a7c`, line highlight `#191715`, selection `#849cac33`, cursor `#eee8dc`, keyword `#849cac` bold, string `#e4b24c`, number `#70c48e`, comment `#b0a89a`; light background `#fcfaf5`, foreground `#1c1916`, keyword `#3e5868`, string `#924e08`, number `#186c3c`, comment `#524c42`. Needs an owner (Q for practice, S for the rest).
- The visualizer's group colours (`--cx-g0..5` in `classic-motion.css`: blue, pink, green, orange, violet, cyan) are untouched on purpose: one hue per match group needs six distinct hues and each is paired with a number. They read as the old palette inside the otherwise warm page.
- Background decoration that is gradient or glow: `.hero-grid` (Home), radial blobs behind the Dashboard welcome card and the Home hero (blue and ember shapes in `home.css`), `df-sweep` and `df-timeline` gradients (Daily). The `brand` blue still appears in `home.css` and `projects-motion.css` (`--color-brand`) so the Home steps, pipeline marks and the Projects rail show indigo-blue next to ember.
- `anim.css` primitives (`Bubble` pill, `Sticker` tile with 3D lift, `PipelineNode` boxes) were re-toned and squared but are still the Phase 4 shapes, to be replaced by the lens, stamps and plates.

**Home (H).** Hero is a left-aligned serif headline (good) but with the SQL . Python . Analytics pill above it, a stat row (270, 150, 170, 12) of four equal figures, the pipeline card with icon tiles and dashed connectors on the right, and the "THE PATH" tracked-caps eyebrow and a bold sans section title under it. Everything below the fold is Phase 4 composition. Light mode shows a peach arc and a lavender block behind the hero (brand blue, ember at low alpha).

**Dashboard (D).** A boxed welcome card, a "Start here" card and a "What to do next" card with icon tiles, four equal `StatCard` boxes below, a `ProgressRing`. No heat strip, no ruled sheet. Radial glows behind the welcome card. Use `HeatGlyph`/`HeatBar`, `Rule`, `text-figure`.

**Questions (Q).** Topic chips as rounded-full pills, a stat row of three coloured boxes (Easy / Medium / Hard) beside a progress panel, two-up equal cards per topic. This is the pattern the ledger replaces. `QuestionCard` in `ui.tsx` is still a card.

**SQL question (Q).** Description tabs, the "Task" callout with an ember bar, ember "Run All" and "Submit", rounded-full concept chips, navy Monaco, a result pane with an empty state ("Run a query to see results here" should read `(0 rows)`). Expected-output tables are plain prose-site tables.

**Python practice (Q).** Solid ember "Check Tests" and "Run Script" outline in ember, a white editor on paper, rounded tag chips, ember file-tab selection.

**Projects lab (L).** A three-up boxed stats strip (it kept its chamfer from `Card`), pill level filters, a segmented tab, equal project cards each with an icon tile, status pill and a pipeline mini-map in blue and ember. No ruled list, no plates.

**Learn (D).** Four equal path cards in one row, each with an icon tile and a "Beginner to Advanced" tag; a pill "jump to" row; a boxed "Start here" panel; ember Search button. This is the exact three/four-up equal card row the checklist forbids.

**Daily (D).** A boxed "Today's learning" card with a thin coloured top rule, ember dot and tracked-caps label, a four-up stat row of boxes, a progress ring. No route-map track.

**Settings and Workspace (S).** Settings is a stack of identical bordered sections (a card per group); sections should be ruled, not boxed. The workspace landing is a two-by-two grid of equal cards with ember titles.

**Mobile (390).** No horizontal overflow on any of the ten routes in either theme. Nothing generic that desktop does not already show; the stat rows collapse to two columns, the hero stays left aligned. The mono labels wrap when long ("FROM RAW DATA TO A DECISION" on Home wraps to two lines at 390).

## 11. How this was checked

- `src/test/siteDesignContrast.test.ts`: 220 WCAG checks (dark and light) computed from the CSS variables and the Tailwind `-dim` alphas.
- `src/test/siteDesignTokens.test.ts`: radius at most 2 px, the Tailwind radius keys, the four chamfer polygons and the focus rule, rule weights, no shadow and glow tokens, three self-hosted fonts within the size budget with size-adjusted fallbacks, no Google request (HTML and CSP), exactly one preload, no looping motion, reduced-motion guard, mark tokens and the `USE_BRAND_BLUE` switch.
- `src/test/siteDesignLedger.test.tsx`: the logic and markup of every primitive and the `ui.tsx` variants.
- Changed on purpose: `siteBrandMark.test.tsx` (the default mark is now ember face plus bone body, four paths in `BrandLogo` and classes `fill-mark-ember` and `fill-mark`). No other existing test changed. Full suite: 226 files, 9,264 tests pass, 10 skipped (the Supabase live and help-examples cases skip by design). One run showed a `[vitest-worker] Timeout calling onTaskUpdate` on `siteWorkspaceDailyAdapters.test.ts` while three other vitest processes were running; it passes alone (6 of 6, 40 s) and on the base checkout.

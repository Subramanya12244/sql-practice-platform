# Phase 4B, Agent H: the Home page (`/`), rendered review

Built by Agent H. Scope: `pages/HomePage.tsx`, `components/home/**`, and the shell edits listed at the end. Everything below was checked in real Chrome against a private build (`dist-h`, port 5512, `serviceWorkers: "block"`, the first-visit help tour dismissed). Screenshots live in the Agent H scratchpad:
`/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/h/` (`shots/` full pages and folds, `crops/` per-section crops).

## What was built

| Piece | Composition |
| --- | --- |
| Shell | Full-bleed. Sidebar starts collapsed on `/` only (stored choice wins, the toggle still expands). Home footer is one plain line. |
| Hero | A 3 px rule that draws once, a serif headline across 10 columns (`Become a Data Professional.`, unchanged h1 text), then an asymmetric row: manifesto, the two calls to action and a `\dt`-style inventory on the left; the live result set on the right. |
| Result set | The query and its five rows are real. `siteHomeData.test.ts` re-runs the displayed SQL in PGlite on `public/data/northwind.sql` and compares every constant. Rows enter 150 ms apart (CSS), the first (order 10346) is struck: a press and an ember flash, left to a tinted row, an ember key bar, bold figures and the sentence `[10346 struck] the largest unshipped order`. Real order ids are the margin gutter. `(5 rows)` footer, `∅ in 15 of 100 rows`, typed column headers. |
| Story | One ledger rule down the index margin (draws once), five compositions on it: raw lines of `orders.csv` with the gaps inverted; 22 row strips filtered by `WHERE shipped_date IS NULL` (4 stay); a trace column with real values (`100 rows`, `15 gaps`, `6.27`); a fact joined to a dimension by drawn wires (order 10251, 4 of 7 product rows); a chart of the same unshipped orders grouped by country with every value printed. GSAP timelines play once on entering view. |
| Next | A ruled work queue (daily lesson, next SQL, next Python, active project, today's challenges, mock interview) beside a narrow side ledger (7-day strip with the count printed in each cell, mistakes as tallies, recently solved). A new learner sees `Where to start`. |
| Lens | Twelve terms in large serif. Hover (mouse), focus or tap opens a circular lens with a row diagram and the one-line explanation. WCAG 1.4.13 (see checks below). |
| Stamps | Earned stamps (ember double rule, dated, links) and exactly one unrotated `NEXT` stamp (the closest unearned achievement, progress as `0 of 1` and a bar). Nothing tilted. |
| Index | Four areas as a ruled index (serif names, tracks as ruled link rows), the journey as a stage table, six tools as a two-column ruled index, topics as a ruled list with the question count as the key. Each ends `(N rows)`. |
| Footer | One line. The anvil mark is a "back to the top" link; on hover or keyboard focus its three rows spread apart. |

Ember is used only for earned or changed state: the struck result row, earned stamps, the existing progress-bar fills (daily programme and project checks) and the top of the heat ramp in the 7-day strip. Every button is bone on charcoal.

## The 8-point checklist (direction section 12)

1. **Logo hidden, still DataForge?** Pass. `crops/nologo-dark.png` and `nologo-light.png` hide the header logo and the footer mark. What remains: the large Instrument Serif headline, the chamfered result panel and buttons, schema-notation eyebrows (`orders.shipped_date  date`), the psql `(5 rows)` footer, the `\dt` inventory, mono keys in the gutter. It reads as this product, not as a template. (The word "DATAFORGE" is in the eyebrow; remove that too and the identity still holds through the psql and ledger devices.)
2. **Zero `rounded-xl` cards, no icon-in-tile.** Pass for Home. `siteHomeMotion.test.tsx` asserts the server HTML has no `rounded-full` or `rounded-xl`; there is no lucide icon in a tile anywhere (the only icons are bare arrows on links). One `rounded-full`-free circle exists on purpose: the Lens itself.
3. **No three-up equal card row; no shared section layout.** Pass. There are no cards. The five story steps use five different compositions; the sections differ (grid with margin and rules, queue plus side ledger, lens rows, stamp sheet, index rows, journey table, two-column tool index, three-column topic list). Tablet stacks them; phone is a single column.
4. **Ember only for earned or changed state; Run is not ember.** Pass. Ember: the struck result row, earned stamps, progress fills and the hot end of the week strip. Links, buttons and focus are bone.
5. **Non-colour cue for every colour-coded value; AA in dark and paper.** Pass. Struck row: text sentence, bold figures, key bar. Week cells print their count. Chart bars print their values. Stamp progress prints `0 of 1`. Strip rows print the total and an `∅`. Both themes were looked at (`shots/*-light-*`). Text colours are tokens whose contrast is asserted by `siteDesignContrast.test.ts`.
6. **Lens and stamps work by keyboard, touch and screen reader.** Pass (measured in real Chrome, `lens.mjs`): hover opens the lens; Tab to a term opens it; a tap on a phone opens it; Escape closes it and focus stays on the term; `aria-describedby` points at the lens text, which is in the DOM from the server HTML; the lens contains no link or button; the lens never overlapped a sibling term on desktop or phone and stayed inside the viewport. Stamps are plain links. Nothing is hover-only.
7. **Reduced motion: complete final layouts, nothing loops, nothing animates while typing.** Pass. With `reducedMotion: reduce` GSAP is never requested (0 GSAP chunks), the rows are already in place with the struck row tinted, every rule is drawn, and the full page was captured (`shots/*-rm-full.png`). The in-app Animations switch is honoured (`:root[data-df-motion="reduce"]` removes the CSS animations; the foundation gate turns GSAP off). No animation loops. The page runs no motion while a query runs or while typing (there is no editor on this page).
8. **Budgets.** Entry JS and CSS growth are small (numbers in the final report), no font layout shift or other shift (CLS 0.0000 at 1440, 820 and 390, reduced motion on and off), no horizontal scroll at 390 (`hscroll = 0` in every combination).

## What was seen, and what was rejected and fixed

- **First render of the story was empty (rejected, fixed).** The scenes sat at their hidden start state because the scene helper pauses every tween while its section is off screen at creation. The story's timelines are one-shot and scroll-triggered, so the scene now opts out (`pauseWhenInactive: false`). Seen fixed: all five compositions complete on scroll.
- **`dataforge.\\dt` printed two backslashes (rejected, fixed):** a JSX string attribute does not process escapes; it is now `{"\\dt"}`.
- **Result set pushed below the first phone screen (rejected, fixed):** the inventory moved after the result set in the DOM (and sits under the copy on wide screens by grid placement).
- **Result table clipped on phones (rejected, fixed):** header type marks are hidden under 30 rem and the paddings tighten so the `total` column fits at 390.
- **Orphaned headline words (`defend`, `path`) (rejected, fixed):** `text-wrap: balance` on the serif headings and a wider measure.
- **Concept rows left a 21 rem void at rest (rejected, tightened):** now 17 rem; the lens is allowed to overlay the padding of the row below.
- **Python recommendation printed the stage name twice (rejected, fixed).**
- **Strip rows marked `∅` on the wrong rows (rejected, fixed):** `∅` now sits on the four kept rows (their `shipped_date` is null), matching the clause above.
- **Pre-existing data mismatch, not mine:** the new-learner card says `Day 1 of 180` while the inventory lists `270` daily lessons (`CURRICULUM.programme.totalDays` against `CURRICULUM.days.length`). Left as it is.

## Not verified

Firefox and WebKit; a real touch device (touch was emulated with `hasTouch`); a screen reader (the name, description and state wiring is asserted in unit tests and in the DOM, not heard); a signed-in account and a returning learner with progress (the earned-stamp, week-strip, mistakes and recent-solved blocks are covered by unit logic and by code, not by a screenshot, because the screenshots use an empty browser). The e2e `homepage: every link opens a real page` test needs a full prerender; the private build here prerendered `/` only, so link validity was checked with the route-matching unit test instead.

## Numbers (private build of the final code; whole site, base for comparison is Agent A's own table in PHASE4B_DESIGN_SYSTEM.md section 9)

| | A's stage 1 | Home + shell now | change |
| --- | --- | --- | --- |
| Entry JS `site-*.js`, raw | 3,722,406 B | 3,725,756 B | +3,350 B |
| Entry JS, gzip | 1,108,664 B | 1,111,907 B | +3,243 B |
| Entry CSS, raw | 165,682 B | 192,881 B | +27,199 B |
| Entry CSS, gzip | 29,174 B | 34,195 B | +5,021 B |

The home page's own CSS is 30,223 B raw, 5,998 B gzip (it replaced a 9,143 B / 2,382 B file, so +3.6 KB gzip from this agent). The rest of the CSS growth and some of the JS growth comes from other agents editing the same worktree at the same time, so these totals are an upper bound for Home. Home's JS (component code, the Northwind constants, no icon set additions) is part of the entry chunk; GSAP stays in its own lazy chunks (`index-*.js` ~70 KB raw and `ScrollTrigger-*.js` ~43 KB raw), requested on `/` only when motion is allowed. Under reduced motion no GSAP chunk is requested (measured: 0).

CLS, real Chrome, cold load, then a programmatic scroll of the whole page, reduced motion on and off: 0.0000 at 1440x900, 820x1180 and 390x844 (`cls.mjs`; one sub-0.0001 shift from the webfont swap on the row keys). An earlier figure of 0.15 to 0.44 in reduced-motion runs came from my full-page screenshot resizing the viewport, not from the page, and is not a page measurement.

## Verification state at the end

- `tsc`: no error in any file I own. It reports parse errors in `src/site/pages/ReadinessPage.tsx`, which Agent S is editing (not mine).
- `eslint`: clean on `components/home`, `HomePage.tsx`, `AppSidebar.tsx`, `siteHome*` tests.
- Tests: `siteHomeData` (2, runs the displayed SQL in PGlite), `siteHomeLogic` (9), `siteHomeScrollReveal` (7), `siteDesignTokens` (19), `siteNav` (6) pass. `siteHomeMotion` (9, written for the new page: links, fixed order, server HTML complete, hydration without mismatch, Lens keyboard, Escape, tap, one open at a time) and `siteUxHome` passed in my last green run before Agent S's `ReadinessPage.tsx` edit; they currently fail to load only because `matchRoute` imports `routes.tsx`, which imports the broken `ReadinessPage.tsx`. They need a re-run once S's file parses.
- Playwright against the private build: `ux-redesign: homepage: the headline, both calls to action and the four domains` passes on desktop and mobile; `a11y-basics: focus ring` passes. `motion: reduced motion` could not run (it opens `/learn`, which my one-page private build did not prerender).

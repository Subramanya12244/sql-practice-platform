> ARCHIVED, NOT SHIPPED: this document describes the Phase 4d navy/teal direction, which Phase 4B (the forged ledger) superseded. Kept for the record; see docs/roadmap/PHASE4D_TRIAGE.md for what was ported.

# Phase 4D, Agent D: homepage, navigation, dashboard

Status: built, tested and measured in a private build (`DF_DIST=dist-site-d`). Nothing is committed or deployed. Paths below are under `frontend/` unless they start with `docs/`.

## What changed

### Navigation
- `src/site/lib/navigation.ts`: `APPEARANCE_LINKS` (Theme Studio, Motion Studio) and `activeItem(pathname)` (exact match first, else the longest base that covers the path). `NAV_GROUPS` is unchanged (six groups; older tests depend on it).
- `src/site/lib/navFocus.ts`: pure roving-focus index logic (Arrow Up and Down clamp, Home and End jump, other keys ignored).
- `src/site/components/AppSidebar.tsx`: one sliding active marker (`.nav-ind`) that moves with `transform` only. Its position is measured from layout (`offsetTop` sums, so a FLIP transform on a group does not skew it). Server HTML and no-JS pages show a static marker on the active row; `data-ind="on"` on the nav hides the static one once the sliding one is placed. Roving tabindex starts after hydration (one row is tabbable; Arrow Up and Down, Home and End move between rows). Studio quick links sit in the footer.
- `src/site/components/nav/AppearanceMenu.tsx` (header popover: Light and Dark with `aria-pressed`, links to both Studios, the current motion profile and speed), `nav/popover.tsx` (shared outside-click and Escape dismiss), `nav/SiteFooter.tsx` (closing call to action and four link columns; the mark rows close up on hover or focus).
- `src/site/components/SiteLayout.tsx`: the mobile drawer uses `useModalFocus` (Tab stays inside, Escape closes, focus goes back to the menu button), has a Close button, active-route state on links and an Appearance section. Header buttons share `.hdr-btn`. `<main>` is focusable so the skip link lands on it.
- `src/site/styles/nav.css`: marker, popover, drawer and footer states. The drawer scrim now uses `--color-scrim` (it was a hard-coded black).

### Homepage (`src/site/components/home/`, `src/site/pages/HomePage.tsx`)
- `HomeHero`: the headline says what the site is: "Learn SQL and data engineering by running real queries." A short paragraph, two calls to action, a one-line progress sentence (only after hydration, only when the visitor has progress) and a four-figure ledger. All figures come from the real data: `CURRICULUM.days.length` (270 daily lessons), `data.index.length` (150 SQL questions), the Python problem count (170) and the project count (12).
- `QueryLab` + `queryLabModel.ts`: a query you can change (topic, difficulty, order, limit) over the real 150-question index. It runs in plain JavaScript and is labelled that way; every result row links to the real question, where the same clauses run on PostgreSQL. The server HTML already holds the default query and its five rows.
- `NextSteps`: a ruled list built from real progress (or "Where to start" for a new visitor).
- `HomeStory`: scroll story (only its head effect was touched).
- `LearningPath` + `pathModel.ts`: the real curriculum as a timeline, with real completion.
- `HomeSections`: the four areas as an index list with real counts and the tools section with the one tilt card.
- `TopicIndex`: real topic counts and solved counts.
- Effects, all through Agent C's primitives and gated by Motion Studio switches: headline split reveal (once), parallax on the query lab, animated table-row backdrop (CSS only, paused off screen), cursor spotlight inside the hero. With the switches off or reduced motion, the page is the same and still.
- Removed: `HeroPipeline`, `ConceptBubbles`, `StickerWall` (repeated card grids, a glass card, decorative blobs). Their links moved into the areas index. The large brand-mark watermark in the hero was also removed late in the work: the query lab covers most of it, so only unexplained orange fragments showed in light and dark themes.

### Dashboard
- `src/site/components/dash/dashLedger.ts`: pure ledger rows plus the "seen snapshot" helpers. `src/site/components/dashboard/ProgressLedger.tsx` and `ledger.css`: the ledger (label, bar, count, change since the last visit, link). `src/site/components/dash/WeekBars.tsx`, `DashMotion.tsx` (`DashCount` takes `from`), `TopicBubbles.tsx` (first-view gating).
- Progress numbers and bars animate from the value stored at the last visit (a UI cache under `df.dash.seen.v1`, not part of Progress, not synced) to the real value. The real value is always in the text and the accessible name. No calculation changed: every number comes from the existing sources (`isDone`, `programmeStats`, `getOverallProgressSummary`, `projectActivity`).
- `src/site/pages/LearnPages.tsx`: the dashboard hero's two radial glows are gone; the ledger and the week bars are wired in; values that depend on storage render only after mount.

### Hydration error 418 on /dashboard
Reported by Agent A in the integrated build (about 20 per load). I could not reproduce it: a Chrome run of my private build (several locales and stored states) logged 0 hydration errors on `/` and `/dashboard`, and a jsdom render-to-string then hydrate test passes. I made the dashboard and home first render deterministic on purpose: values that read storage or the clock (`useProgress` has an empty server snapshot, the seen snapshot, the week bars, the day label) render placeholders until `mounted`. A regression test (`src/test/siteHydrationDashHome.test.tsx`) guards that. The report may have come from an earlier or another agent's state of the tree; if it still appears in the integrated build, the first thing to check is any other component that reads `Date`, `localStorage` or `Math.random` during render on that page.

## Tests

Added: `src/test/siteDashLedger.test.tsx`, `src/test/siteNavFocus.test.tsx` (roving focus, marker, drawer focus trap and restore, Studio links), `src/test/siteHydrationDashHome.test.tsx`, `src/test/siteBubbleFocus.test.tsx` (BL-6), a new case in `src/test/siteAnimFixes.test.tsx` (BL-1), `e2e/home-nav.spec.ts` (home, sidebar marker and roving focus, appearance popover, mobile drawer, scroll-down-and-up headline, Tab never reaching the body).

Changed on purpose (not a regression):
- `src/test/siteHomeMotion.test.tsx` and `src/test/siteUxHome.test.tsx`: they imported the removed `HeroPipeline`, `ConceptBubbles` and `StickerWall` and asserted the old headline and sections. They now assert the new headline (four fixed lines, each its own readable copy, one accessible name), the query lab, the new sections and the Motion Studio gating of the new effects.
- `e2e/ux-redesign.spec.ts`: the old homepage test expected "Become a Data Professional." and a five-step "Learning journey" list. It now expects the new headline and the "Four areas, one connected path" section.
- `src/test/siteNavMotion.test.tsx` (mobile menu test): the first-visit welcome card opens 1.2 s after load and takes focus; on a loaded machine the test reached that point mid-run and failed. The test now marks the welcome card as seen first. Not a behaviour change.

## Rejected ideas
- A canvas or WebGL hero: too heavy, and the static fallback would be a different page.
- Counting the query lab's result with the real PostgreSQL engine: it would add a database load to the home page. The plain-JavaScript version is labelled as such.
- Animating the marker with `top` or `height`: layout cost. Transform only, with the height as a CSS variable set once per measure.
- Storing the "seen" values inside Progress: it would sync across devices and change export. It is a separate UI cache.

## Not verified / open
- Firefox and WebKit: not run (Chromium via system Chrome only).
- Touch hover states on real devices.
- The 1440x900, 820x1180 and 390x844 screenshots in Original dark, Original light and Arctic Light were taken in Chrome from my private build and reviewed; the nav popover, drawer and collapsed sidebar states are covered by the e2e spec, not by separate screenshots.
- Last test runs: vitest (24 files, 215 tests) for the home, nav, dashboard, hydration, theme-derive, motion (`siteAnim*`) and bubble-focus tests, `tsc --noEmit` clean, eslint clean on my files and on the two shared files I touched, `check-theme-tokens` lists nothing for owner D. e2e against the final private build: `e2e/home-nav.spec.ts` and the home, dashboard and nav parts of `e2e/ux-redesign.spec.ts`, desktop and mobile, 24 passed and 6 skipped (the skips are desktop-only and mobile-only tests on the other project). The Format SQL visualizer test failed once under load in an earlier run and passed on re-run against both my build and the baseline.
- The font-stack, headline and lab changes were checked in Chrome only.
- Deployment is out of scope.

## Deviations from the brief
- The agreed dev port 5524 was held by another project's server, so my e2e and measurement runs used `http://localhost:5544` (my dist) and `http://localhost:5546` (the baseline dist, read-only).
- Three edits outside my own files, authorised or required by the task: the font stacks and two `@font-face` groups in `src/site/styles/tokens.css` (CLS), `src/site/lib/anim/useGsapContext.ts` (BL-1) and `src/site/components/anim/Bubble.tsx` (BL-6). Each is small and the motion tests (`siteAnim*`) pass.
- Ledger CSS lives in `dashboard/ledger.css`, not `dash/dash.css`: `siteDashMotionUi.test` forbids colour and size transitions in `dash.css`.

## Layout shift at the web-font swap (home CLS)

Problem: Inter and JetBrains Mono come from Google Fonts with `display=swap`, so the first paint uses a local font and the page changes when the web font arrives (about 0.5 s later). On the new home this moved the hero text column by 32 px: CLS 0.07 at 1440 px (baseline 0.0013), 0.03 to 0.08 at other widths.

Fix, in three parts (authorised edit of the font stacks in `src/site/styles/tokens.css`; nothing else in that file changed):

1. Metric-matched fallback for Inter. `@font-face "Inter Fallback"` (local Arial, Arial Bold for 600 and 700), placed before `system-ui` in `--font-heading` and `--font-body`. Method (Chrome, Inter loaded from the page's own Google Fonts link, against local Arial, text set in a hidden `nowrap` span):
   - size-adjust = Inter width / Arial width, averaged over prose and UI samples at 12, 14, 16, 24, 40 and 60 px (5 strings each, mixed case). The ratio did not depend on font size. Result per weight: 400 = 1.0649, 500 = 1.0756, 600 = 1.0075, 700 = 1.0174, so 106.49%, 107.56%, 100.75% and 101.74%. Weights 500 and 600 have their own faces because local Arial has only regular and bold. A sentence-case sample alone gives 1.0717 at 400; using it (106.8%) was tried and gave more wrap mismatches across widths than 106.49% (3 against 1 in 196), so the mixed-case value stays.
   - Vertical metrics: Inter measured with `measureText` at 1000 px gives ascent 0.969 em, descent 0.241 em, line gap 0. Overrides are those values divided by size-adjust (ascent 91.00, 90.09, 96.18 and 95.24%; descent 22.63, 22.41, 23.92 and 23.69%), line gap 0%.
   - Check: with the faces in place, fallback width over Inter width is 0.998 to 1.006 on prose at every weight (mean 1.001 at 600 and 700, 1.009 at 400 and 500 including a digit and punctuation string that is wider), and line box height and baseline position are identical to Inter at line-height normal, 1.04 and 1.5 (49, 41.59 and 60 px at 40 px; baseline at 39, 35 and 44).
2. Metric-matched fallback for JetBrains Mono. It did shift something visible: the lab's code lines were 2 px taller in Inter-era JetBrains Mono than in the fallback (the lab box grew 24 px at 1280 px). `@font-face "JetBrains Mono Fallback"` (local Courier New, Bold for 600) after "JetBrains Mono" in `--font-code`. Measured: advance JetBrains / Courier New = 0.9998 on a 100-character SQL line at all three weights, so size-adjust 100%; JetBrains ascent 1.02 em and descent 0.30 em (Courier New 0.833 and 0.30), set as overrides; line gap 0%.
3. Layout that does not depend on the font. Arial and Inter still differ per word by up to 5% (measured at 60 px bold: "SQL" +5%, "data" -3.5%, "queries." -3%), so a line that sits within a few percent of its box width can wrap differently before and after the swap. Where that moved the hero, the layout no longer decides by width:
   - Headline: fixed line breaks and a type size that follows the column width (container query units) with a margin larger than that difference. Narrow column (every two-column layout): 4 lines ("Learn SQL and / data engineering / by running real / queries."), size = column width / 8.8, at most 3.75 rem. One-column layouts from a 720 px column: 2 lines, size = column width / 15.2. The reservation is by construction: the line count is always 4 or 2. The accessible name is unchanged ("Learn SQL and data engineering by running real queries."). Without container-query support the page falls back to the old clamp size and normal wrapping (`@supports`).
   - Query lab footer: note and link are stacked unless the box is at least 36 rem wide (they used to share a row with 3% to spare and wrapped differently per font).
   - Ledger labels hold two lines (`min-height: 2.6em`).
   - The progress sentence is one short line on desktop and holds two lines on small screens.
   - Ideas rejected: a hidden ghost copy of the headline in the same grid cell (a boundary just moves to the ghost, since both copies change fonts together), a fixed `min-height` per breakpoint (wrong at the widths between breakpoints), `font-display: optional` or editing `site.html` to preload the font (outside this task and changes Original on first visit).

Verification, in a fresh private build (`DF_DIST=dist-site-d`), Chrome, median of 5 loads, welcome card dismissed, `PerformanceObserver` layout-shift:

| Viewport | Home CLS (median of 5) | Baseline `/` |
|---|---|---|
| 390x844 | 0.0004 | 0.0013 (1440 px) |
| 820x1180 | 0.0005 | |
| 1100x900 | 0.0002 | |
| 1280x800 | 0.0004 | |
| 1440x900 | 0.0004 | |
| 1920x1080 | 0.0002 | |

All six are at or below 0.01 (the five runs at each width were identical to four decimals). `/dashboard` at 1440 px: 0.0055 (baseline 0.0239).

Residual risk: the wrap of body copy is still decided by width. A dense check of the hero (every 8 px from 360 to 1920 px, fallback font against loaded Inter, positions of the hero, headline, lead paragraph, ledger, lab and the next section) found 1 width of 196 where the lead paragraph wraps differently before and after the swap (1032 px, a shift of about 30 px of the text column); the other 195 widths are identical. The other sections of the page below the first screen also change height by a few pixels at the swap, but they are off screen at that moment and do not count.

Original pixels after the font loads: screenshots (reduced motion, fonts ready) with the stacks as shipped against the same page with the old stacks forced (`--font-heading` and `--font-body` set back to "Inter", system-ui, ...): `/cheatsheet` dark 2 of 1,296,000 pixels differ and light 3; `/learn` dark 2 and (390 px, light) 0; `/` dark 2. That is noise (a caret or sub-pixel edge), not a visible change. A comparison against the baseline build is not a clean test, because the header, footer and sidebar changed in this phase.

## Other defects fixed late (baseline BL-1, BL-6)

- BL-1 (home headline invisible after scrolling down and back up): reproduced on my build with real wheel events (words at opacity 0 and 105% down after returning to the top, even 9 s after load). Cause, found with a DOM breakpoint: `useGsapContext` pauses a scene when it leaves the screen and plays it again when it returns, skipping tweens that "have finished" by `progress() >= 1`. A completed zero-duration tween reports `progress()` 0 (and `totalProgress()` 1), so it was not skipped, and GSAP restarts a completed tween on `play()`, drawing its start values (hidden). Fix in `src/site/lib/anim/useGsapContext.ts`: a tween is also finished when `totalProgress() >= 1`. Test: `src/test/siteAnimFixes.test.tsx` (new case). e2e: "the headline is still visible after scrolling down and back to the top".
- BL-6 (mobile `/dashboard`: focus falls to `<body>` at Tab stops from about 31): reproduced on my build; focus dropped to the body at every second stop from the first skill bubble on (stops 39, 41, 43, ...). Cause: `Bubble` closed its detail on the button's blur, and the detail holds a link, so the link was hidden before Tab reached it. Fix in `src/site/components/anim/Bubble.tsx`: focus and blur are tracked on the whole bubble (blur closes only when focus leaves it). Tests: `src/test/siteBubbleFocus.test.tsx`; e2e "Tab never drops focus to the page body". Both fixes are in files owned by the motion agent (C); they are small and their existing tests still pass.

## Measurements (other)
Method: system Chrome, 1440x900, fresh context, welcome card marked seen, median of 5 to 7 loads, `PerformanceObserver` for largest-contentful-paint and layout-shift, entry JS = uncompressed script bytes received. Mine is the private build on port 5544; the baseline is the read-only baseline dist on port 5546. The machine was busy with other agents' builds, so LCP is noisy (single runs ranged 500 to 1100 ms in both builds); treat it as "no regression", not as a precise number.

| Page | Build | LCP (ms) | CLS | Entry JS (KB) |
|---|---|---|---|---|
| `/` | baseline | 524 | 0.0013 | 3758 (3 files) |
| `/` | mine (final build) | 528 | 0.0004 | 3824 (3 files) |
| `/dashboard` | baseline | 808 | 0.0239 | 3645 (1 file) |
| `/dashboard` | mine | 444 | 0.0055 | 3711 (1 file) |

Entry JS grew by about 66 KB uncompressed on both pages (about 1.8 percent): the query lab, the ledger and the appearance menu, minus the removed hero components. No new dependency; GSAP stays lazy.

The progress sentence under the hero buttons also appears after hydration. It is now one line on desktop (shortened to "Solved 2 of 150 SQL questions · 1 of 90 daily lessons done."), and on screens under 640 px the two lines of room are held from first paint, so it causes no shift (a first-time visitor sees no sentence).

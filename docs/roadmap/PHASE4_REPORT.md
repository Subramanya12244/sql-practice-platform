# Phase 4: motion and interaction experience, integration report

Branch `phase4/motion-experience` (base `5e579ef`). Not committed, not deployed. Contract: `PHASE4_CONTRACT.md`. Foundation usage: `PHASE4_FOUNDATION.md`. Baseline: `PHASE4_BASELINE.md`.

## What was built

| Area | What changed | Library |
| --- | --- | --- |
| Foundation | Lazy GSAP and ScrollTrigger loader, reduced-motion gate (OS setting and the in-app "Animations" switch, also a row in Settings), scene context with guaranteed cleanup, pause while hidden or while a query/Python run is busy, pointer-depth cards, accessible Bubble, Sticker and PipelineNode, split text that keeps the real text readable | GSAP 3.15.1 (lazy chunks, 71 KB + 44 KB raw) |
| Home `/` | Animated hero text, anvil watermark, a five-step scroll story (native scroll, no pin), 12 concept bubbles that link to real routes, a sticker wall from real achievements, hydration fix for the date-dependent chart (UX-001) | GSAP, only with motion |
| Dashboard `/dashboard` | 2.5D stat cards, topic bubbles sized by progress, count-up and fills on first view | CSS only |
| Daily `/daily` | Learning journey with milestone connectors that reveal once, plus the fix for the frame-time problem (hover tint is now an opacity fade) | CSS only |
| SQL Practice and Python Practice | Verdict flashes, result arrival, Visualize tab cue, checks-passed meter and "Got" rows; question list cards with one shared listener for 150 cards; layout-shift fix (solve timer space) | CSS only |
| Project Lab `/projects-lab` | Horizontal native-scroll gallery per level (vertical stack below 768 px), 2.5D cards, interactive SVG pipeline per project built from its own diagram | GSAP for the edge draw-on, only on detail pages |
| Navigation | Interruptible route transition (no first-load animation, never delays slow routes), animated mobile drawer and sidebar groups, animated search dialog with focus trap, Escape and focus restore (UX-004, UX-014) | none |

The original SQL visualizer (`VizViewClassic`) is unchanged. No WebGL or Three.js was used: nothing needed it.

## Measurements (same machine, medians of 3, AC power, Low Power Mode off, Chrome 158; mobile = 4x CPU slowdown)

| Route | LCP ms before → after (desktop / mobile) | CLS before → after (desktop / mobile) | Frame p95 desktop |
| --- | --- | --- | --- |
| `/` | 388 → 452 / no LCP entry in baseline, FCP 684 → LCP 396 | 0 → 0.0013 / 0 → 0 | 16.7 → 16.7 |
| `/dashboard` | 388 → 300 / 688 → 372 | 0.024 → 0.024 / 0.010 → 0 | 16.8 → 16.8 |
| `/questions` | 380 → 328 / 736 → 416 | 0.001 → 0.0015 / 0 → 0 | 16.8 → 16.7 |
| `/questions/q01-product-revenue` | 372 → 328 / 688 → 368 | 0.010 → 0.004 / **0.154 → 0** | 16.7 → 16.8 |
| `/practice/python/chunk-generator` | 364 → 364 / 624 → 640 | **0.095 → 0.067** / 0.031 → 0 | 16.7 → 16.8 |
| `/daily` | 380 → 360 / 636 → 648 | 0.020 → 0.020 / 0.034 → 0.034 | **33.3 → 16.7** (frames over 25 ms: 11 → 1) |
| `/projects-lab` | 364 → 392 / 616 → 652 | 0 → 0 / 0 → 0 | 16.8 → 16.7 |

- LCP differences of a few tens of milliseconds are within run-to-run noise on this machine; I did not measure the noise floor separately.
- Mobile total blocking time is unchanged on every route (Monaco and Pyodide start-up dominates; Python mobile is about 1,090 ms before and after).
- The remaining Python desktop CLS (0.067) is a web-font swap in the problem text, not motion.
- Entry chunk: 3,655,384 → 3,721,947 B raw (+66.5 KB, +1.8%), 1,089,074 → 1,108,507 B gzip (+19.4 KB). That is app code from all areas; the entry is still one monolithic file (UX-006, not part of this phase). GSAP is not in it. `/` additionally loads about 115 KB raw (46 KB gzip) of GSAP chunks, only for visitors with motion on.
- Frame times during a live PGlite query or Pyodide run were not sampled. `markHeavyWork` is wired around runs and unit-tested.

## Integration fixes (after the agents finished)

- `createScene.pause()/resume()` re-played finished tweens and could leave content hidden after a fast scroll jump. Fixed, with a regression test that fails without the fix.
- `PipelineNode` position was replaced by its CSS hover lift (nodes jumped). Fixed with an outer positioning group, with a test.
- Closed bubble popovers made the page scroll sideways before they were measured (39 px at 340 px). The home concepts section now clips sideways.
- Question cards (`.pm-card`) and project cards (`.pl-card`) hover transition was 320 ms; the existing motion spec requires 140 to 200 ms. Both now use the 180 ms token.
- `ux-redesign.spec` "finishing lesson work…" seeded progress that Phase 1 validation correctly rejects; the seed now includes the core sections.

## Test results

- `tsc` and `eslint src` clean.
- Full Vitest: 223 files, 9,003 passed, 10 skipped, 0 failed (before the last two CSS edits; the related unit files were re-run after: 55 passed).
- Playwright on the built site (served like Cloudflare), desktop and mobile: the broad run had 355 passed, 3 failed, 1 flaky; every failure was fixed or explained below, then the affected specs re-ran green (210 passed in the wide re-run, then 34 passed for motion and projects-lab).
- Known, not a regression: `help-tours.spec` imports `/src/site/help/registry.ts`, which only the dev server serves, so it cannot run against the built site.

## Not verified

Firefox and WebKit; a real phone; any screen reader; a clean run with sign-in sync; frame times during live query/Python runs; the mobile-reduced screenshots for Python practice. Screenshots from the agents are in the session scratchpad, not in the repo.

## Known limits and choices to review

- Project Lab edge draw-on animates `stroke-dashoffset` (paint only, once, about six paths), a deliberate exception to transform and opacity only.
- Pipeline stage-to-task links on project pages are heuristic; 1 to 5 of 5 to 7 stages link to a task.
- After choosing a link in the mobile drawer, focus falls to the page body (Escape and backdrop restore it correctly).
- The sidebar collapse still animates width (pre-existing).
- On the home page the scroll story now sits between the hero and "Continue learning".

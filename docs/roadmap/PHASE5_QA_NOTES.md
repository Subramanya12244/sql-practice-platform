# Phase 5 QA notes

Date 2026-12-05. Tree: `phase5/learning-intelligence` at `d9a9444` (pre-QA snapshot, includes the wave-2 fixes for review findings H-01 to H-10 by agents FA, FB and FC) plus the QA changes listed below. Baseline for comparisons: `main` at `7985e75` (live), built from worktree `sql-practice-platform-release` with the same script. Machine: macOS, Node 26.12.0, system Chrome. Run by the coordinator, not by a separate QA agent (the earlier QA agent left `e2e/phase5-flows.spec.ts` and `scripts/qa/phase5-*` but no notes).

## Results

| Check | Command | Result |
| --- | --- | --- |
| Types | `npx tsc --noEmit -p tsconfig.json` | exit 0 |
| Lint | `npx eslint src` | exit 0 |
| Unit and integration | `DAILY_PYTHON=<venv313> TZ=UTC npx vitest run --poolOptions.threads.maxThreads=4` | 272 files, 10,150 passed, 10 skipped, 0 failed |
| Build and prerender | `DF_DIST=dist-site-p5qa node scripts/build-site.mjs` | exit 0, 1,162 pages (baseline 1,161; +1 is `/assessment/practice`) |
| Entry chunk (gzip -6, `site-*.js` + `site-*.css`) | baseline 1,131,627 + 35,638 B; Phase 5 after QA fixes 1,143,019 + 35,865 B | **+11,619 B** (JS +11,392, CSS +227). Budget 15 KB. |
| E2E, full Chromium suite, desktop 1440 and mobile 390 | `E2E_BASE_URL=http://localhost:5609 npx playwright test --project=desktop --project=mobile` (all specs except `prod-smoke`), `retries: 1`, `workers: 1` | 770 tests: 707 passed, 23 failed, 5 flaky, 35 skipped. Every failure is classified below. |

The full e2e run took 11.5 hours of wall time because the machine was idle or asleep for parts of it; the per-test durations are normal.

## Classification of the 23 e2e failures

Every failing test was rerun on its own, against both the Phase 5 build and the `main` build.

### Intended Phase 5 changes: test updated (5 failures)

| Test | Why it failed | Change |
| --- | --- | --- |
| `learn-hub-release.spec.ts:117` (desktop) | Dashboard redesign (agent E): "Revision and mistakes" is now the "What you are struggling with" sheet; the Projects card is the `projects.completed` group inside "What you have learned"; recommendations are the "What to do next" sheet (no separate "Recommended next" heading). | Heading list updated, projects group checked as text |
| `ux-redesign.spec.ts:59` (desktop and mobile) | Same redesign; the empty state is now "Nothing flagged". | Assertions updated |
| `smoke.spec.ts:92` (mobile) | Mistake notebook "Retry" now opens a revision session `/review?item=sql:1` with the editor inline (agent C, intended), so the question page's "Jump to the editor" link is not there. Desktop passed because it never clicks that link. | Waits for `/review` instead of clicking the link |
| `phase5-flows.spec.ts:92` (mobile) | Test defect: on a phone the question page's editor mounts only after "Jump to the editor"; the test waited for Monaco without jumping. | Mobile clicks the link first |

All five pass after the change (desktop and mobile, rerun on the Phase 5 build).

### Fixed in the product during QA (2 failures, both also fail on `main`)

| Test | Defect | Fix |
| --- | --- | --- |
| `learn-hub-release.spec.ts:25` (mobile) | `/learn/topic/row-number` scrolled sideways by 76 px at 390 px. | `LearnHubPages.tsx` `ResourceGroup`: grid tracks `minmax(0,1fr)` (a plain `1fr` track grew to the truncated, `nowrap` title's full width), `min-w-0` on the row. |
| `learn-hub-release.spec.ts:40` (mobile) | Same cause on other topic pages. | Same fix. |

Both pass on the rebuilt Phase 5 site (`dist-site-p5qa2`, full `learn-hub-release.spec.ts`: 14 passed, 2 skipped by design). They fail on `main` too, so this also fixes the live site when Phase 5 ships.

A second product fix came from Phase 6 work on the same day and is applied here because the same worker path serves the Python workspace's dataset picker (`PyDatasetPicker` adds CSV files): `pyodide.worker.ts` scanned code, tests AND data-file text joined together for `import` statements. Pyodide's import finder parses with `ast` and returns nothing when the parse fails, so any CSV in the virtual file system hid `import pandas` (seen in the browser as `ModuleNotFoundError: No module named 'pandas'`). The worker now scans the code, the tests and each `.py` file separately. Proven in the browser on the Phase 6 build (all 15 Python debugging challenges, 10 of them with dataset CSVs, and the pandas pipeline transform pass in Pyodide). Not reproduced on the live (`main`) build in this QA: a scripted attempt could not reach the picker, so whether live learners hit it is unverified.

Python regression check on the rebuilt Phase 5 site (`dist-site-p5qa2`, desktop): `workspace.spec.ts`, `story-pandas.spec.ts`, `smoke.spec.ts`: 30 passed.

### Pre-existing on `main`, not changed by Phase 5 (8 failures)

| Test | Failure | Note |
| --- | --- | --- |
| `help-tours.spec.ts:13` (desktop) | `Failed to fetch dynamically imported module: /src/site/help/registry.ts` | The spec imports source paths; it only works against the dev server, not a built site. |
| `help.spec.ts:89` (desktop, mobile) | expects light background `rgb(255,255,255)`, gets the paper theme `rgb(252,250,245)` | Test predates the Phase 4B paper theme. |
| `sql-practice-release-matrix.spec.ts:667` light and dark (desktop, mobile) | compact step bar play glyph contrast 2.06:1 (needs 3:1), colour 82,76,66 on 28,25,22 | Real accessibility defect on the live site, predates Phase 5. Not fixed here. |

### Load flakiness: pass in isolation on both builds (6 failures)

`sql-practice-visualizer-qa.spec.ts:377, :454 (light, dark), :503, :524` and `story-numpy.spec.ts:62, :151` (desktop): rerun alone on the Phase 5 build, all pass (7 of 7 with the ux test fixed). They failed late in an 11-hour run with Pyodide and PGlite workers loaded many times.

### Phase 5 specs failing only in the long run (2 failures)

`phase5-flows.spec.ts:167` (d) and `:366` (h, populated learner) on mobile: both pass when rerun alone on the Phase 5 build.

### Flaky (passed on retry, 5)

`sql-practice-visualizer-qa.spec.ts:544`, `phase5-flows.spec.ts:199` (mobile), `phase5-flows.spec.ts:357 /assessment/practice` (mobile), `projects-lab.spec.ts:244` (mobile), `smoke.spec.ts:20` (mobile).

## QA changes to the tree

- `frontend/src/site/pages/LearnHubPages.tsx`: grid overflow fix (above).
- `frontend/src/site/lib/pyodide.worker.ts`: per-source import scan (above).
- `frontend/e2e/learn-hub-release.spec.ts`, `ux-redesign.spec.ts`, `smoke.spec.ts`, `phase5-flows.spec.ts`: updates for intended changes, each with a comment naming the change.

## Not verified

- Firefox and WebKit (opt-in projects, not run).
- Screen reader and axe passes.
- Real Supabase sync with events (no staging project; owner action from Phase 1).
- A phone CPU profile; all timings are desktop.
- The rendered review at 820 px and the reduced-motion screenshot pass with `scripts/qa/phase5-shots.mjs` were not run by the coordinator. Agent E's screenshots (1440, 820, 390, dark and paper) and the e2e layout and overflow checks at 1440 and 390 are the evidence for the dashboard.
- `prod-smoke.spec.ts` (targets the live URL).

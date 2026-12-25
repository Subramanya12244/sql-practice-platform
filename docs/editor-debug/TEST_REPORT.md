# Editor + Debug Studio: test report

Every count below comes from a real run on this machine (macOS, Apple silicon) on 2026-12-25. Nothing is estimated. The machine was shared with other sessions running Playwright/WebKit suites (load average 20–57 during the runs), which explains the timeout-type failures that pass when re-run alone.

Branch `feature/editor-integrate`, rebased onto origin/main `2e52b5b`, one commit on top.

## Static gates (rebased tree)

| Gate | Result |
|---|---|
| `npx tsc -b` | exit 0, 0 errors |
| `npm run lint` | exit 0 |
| `npm run build:site` | exit 0 |
| `npm run check:prerender` | exit 0 |
| `npm run check:bundle` | exit 0: entry JS 280,196 B gzip (budget 285,000), entry CSS 44,947 B (budget 47,000) |
| `check:content-registry`, `check:klib-index`, `check:motion-wiring`, `check-anim-lazy`, `check-theme-tokens` | all exit 0 (theme tokens: 0 findings in 1,030 files) |
| `scripts/check_python_blocks.py` | 18 failures, all "timed out" in 8 `notes/spark/*` files (local pyspark under load). This commit touches no content file. |

## Vitest

Full suite on the rebased tree, `DAILY_PYTHON`/`KLIB_PYTHON` set to the library venv (absolute path):

- **447 files: 436 passed, 9 failed, 2 skipped. 19,734 tests: 19,673 passed, 16 failed, 45 skipped.** Duration 12–13 min under load.
- The 16 failures, classified:

| Failure | Count | Classification | Evidence |
|---|---|---|---|
| `handwrittenNotes` (d009 ex27, d023 ex20, d025 ex8, d071 ex39, e092 ex24) | 5 | Fails on main too | Same 5 fail on `ed-mainbase` (origin/main e8654c9) with the same Python: local CPython output differs from the recorded output |
| `siteStatsStreak` 7-day streak | 1 | Fails on main too | Known IST date bug, recorded in earlier rounds |
| `siteSqlPracticeOriginalVisualizer`, `siteVisualTraceScale`, `siteHomeMotion`, `sitePerformancePage`, `siteWorkspaceDailyParity` (3), `siteGenerator`, `siteVisualEquivalencePython` (2) | 10 | Load timeouts (the production build ran in parallel) | Re-run one file at a time: 13/13, 54/54, 9/9, 5/5, 16/16, 5/5, 145/145 passed |

An earlier full run (before the rebase) also found two real test defects in this work's own tests, both fixed:
- `editorTests` "never carries hidden source": the scan for `49|50` also matched the run's millisecond timestamp. The scan now drops the `at`/`durationMs` timing fields.
- `siteHelpContent` tooltip-ambiguity guard: new e2e lookups of a button named "Schema" clashed with the existing "What is the schema explorer?" tooltip. Those lookups now use `exact: true`.

The first full run was invalid: a relative `DAILY_PYTHON` path made every CPython-backed test fail or hang (klib examples timed out for over an hour). It was stopped and re-run with an absolute path.

### New test files from this work (31)

Debug: debugSession 13, debugSqlStages 15, debugSqlAdapter 13, debugSqlMismatch, debugSqlVisual 21, debugSqlVisualPanels 11, debugPyTracer 16, debugPyAdapter 14, debugPyVisual 13, debugDataInspect 16, debugStudio 19 (+2 focus tests).
Editor: editorDebugApi, editorVersioned, sqlLint, sqlQuickFix 17, editorPrepareWatch, editorNavSql 26, editorNavPython 12, editorNavCm 12, sqlIntel 27, pyIntel 35, pyIntelEditor 6, pyIntelMonaco 1.
Workbench: editorWorkbench 13, editorWorkbenchShortcuts 16, editorSnapshots 17, editorSnapshotsUi 8, editorSchemaTool 9, editorTests 27, editorInlineResults 12, editorAccessory 25.

All of them pass in the full run.

## Browser tests (Playwright, production build)

Served from `dist-site` by `scripts/serve-dist.mjs` (how Cloudflare serves it), Chrome, projects `desktop` (1440×900) and `mobile` (390×844, touch), `--retries=1`.

### Run 1 (production build before the HelpTooltip fix; CDN downloads not cached)

| Group | Specs | Result |
|---|---|---|
| A, 4 workers | CI P0 gate (`regression-p0-grading`, `-flow`, `-runtime`), `editor-workbench`, `debug-sql-visual`, `editor-parity`, `editor-mobile` | **63 passed, 3 flaky, 1 failed, 33 skipped** (skips are engine-conditional cases) |
| axe, desktop | `a11y-axe` | **11 passed, 1 flaky** (`/visual-notes`, a page this work does not touch) |
| B, 1 worker | `debug-studio`, `debug-a11y`, `debug-py-visual` | stopped at 8/22: 7 passed, 1 failed (keyboard-only focus return) |

- The 1 failure and 3 flaky tests in group A were all `?editor=monaco` cases where Monaco missed its 10 s CDN load budget and the app fell back to CodeMirror (the designed fallback). The failed one passed on retry when run alone. The connection measured 420 KB/s (`pyodide.asm.wasm`, 8.6 MB in 20.6 s), and every test downloaded Monaco and Pyodide again in a fresh browser context; in an earlier attempt every Python debug test failed with "Python could not start" for the same reason.
- Fix for the tests: `e2e/cdnCache.ts` keeps the version-pinned jsDelivr files (Monaco, Pyodide) on disk for the run. It is enabled only in the 7 new specs; existing suites still fetch from the real CDN.
- The keyboard-only failure was a real defect, fixed in the product (next section).

### Real defect found and fixed: focus after closing the Debug Studio

Pressing Escape closed the studio and returned focus to the Debug button. Within 3 ms, three help "?" tooltips left open by hover then took focus, one after another. The cause is in the existing `help/HelpTooltip.tsx`: each open tooltip's document-level Escape handler closed it and focused its own button, even when another component had already handled that Escape, and wherever focus was. The handler now ignores an Escape that is `defaultPrevented`, and refocuses its button only when focus was on the button, inside its popover, or lost to `<body>`. Verified on a rebuilt production build: the keyboard-only test passes; siteHelpContent 31/31; tsc and lint clean.

### Run 2 (rebuilt production build with the fix, CDN cache on)

Finished after the push (the owner asked to deploy while it ran).

| Group | Result |
|---|---|
| A (CI P0 gate + workbench, SQL visuals, parity, mobile) | **64 passed, 2 flaky, 1 failed, 33 skipped** |
| axe, desktop | **12 passed** |
| B (debug-studio, debug-a11y, debug-py-visual), 2 workers | **15 passed, 1 flaky, 6 skipped** (the keyboard-only focus test passes) |

- Failed: `editor-parity` "a share link opens the code without running it" (Monaco): the test opens a second browser context, which did not have the CDN cache, so Monaco missed its budget again. The test now gives that context the cache (a test-only change made after the push).
- Flaky: `regression-p0-flow` q01 → Next (desktop, "submit counted" 0 on the first attempt), `editor-mobile` overflow with the studio open, `debug-py-visual` pandas ("Python could not start" on the first attempt, before the cache held Pyodide).
- Re-run of those 4 tests, both projects, `--retries=0`: **7 passed, 3 skipped, 0 failed.**

### Live site after deploy

Deploy run 51802111634 for `d3570d7`: deploy job success (unit tests, content guards, browser gate, Cloudflare) and the workflow's live check success. Then `debug-studio` (SQL and Python) and the `debug-a11y` keyboard-only test ran against https://dataforge.dataforge-learn.workers.dev on desktop: **1 passed, 2 flaky** (the first attempts of the two SQL cases stopped with "Timeout" while PGlite downloaded over the same slow connection; both passed on retry).

Not run: Firefox and WebKit projects. No browser coverage is claimed for them.

## Agent-reported runs (development, dev servers)

These ran during development on per-agent dev servers. They are listed for traceability; the release evidence is the production-build run above.

| Agent | Reported |
|---|---|
| A editor API | 13 files 140/140 |
| B SQL adapter | 35/35 on real PGlite |
| C Python replay | 30/30 on CPython 3.13.9, plus 367 existing |
| D shell | 12 + 17 unit; e2e 4/4 on a production build |
| E1 SQL intel | 27/27 + 103 existing; completion p95 6.9–12.4 ms |
| E2 nav + fixes | 91/91 |
| E3 Python intel | 35 + 6 + 1 + existing |
| E4 workbench | 13 + 16 unit; e2e 8/8 |
| E5 SQL visuals | 79/79; e2e 4/4 (port 5205) |
| E6 Python visuals | 75/75; e2e desktop 3/3 in one run, final run hit Pyodide CDN slowness |
| E7 schema + history | 34/34 |
| E8 tests + inline | 27 + 12 |
| E9 mobile + a11y | 25/25; desktop parity + a11y 30 passed, 1 flaky, 1 failed (focus on close, fixed afterwards by E6); mobile 7/7 |

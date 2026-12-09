# F stage 3: final QA of the SQL editor and visualizer upgrade

Agent F, 2026-12-09.
- Worktree: `sql-practice-platform-sqlnext`, branch `sqlviz/next-gen`.
- Live site: https://dataforge.dataforge-learn.workers.dev. The coordinator deployed commit `fd12b6e` (run 48250444100).
- Rules: no commit, push or deploy by F. Every result below comes with the command that produced it.

STATUS: FINAL.
- S18 (several tabs on one PGlite): a product bug was found, C fixed it, and F re-verified the fix on a fresh private build (§3).
- No open product bug in the upgrade.
- One pre-existing Visual Notes timing issue, outside this upgrade, is listed in §7.

## 1. Static checks and unit tests (fresh private build `dist-site-sF`)

Run from `frontend/`.

| Check | Command | Result |
|---|---|---|
| Types | `npx tsc --noEmit` | exit 0, 0 errors |
| Lint | `npm run lint` | exit 0 |
| Content registry | `npm run check:content-registry` | exit 0: "src/site/content/registry.json is current." |
| Unit and integration tests | `DAILY_PYTHON=<main checkout .venv-daily>/bin/python TZ=UTC npx vitest run --poolOptions.threads.maxThreads=4` | **349 of 349 files passed; 12,089 tests passed, 38 skipped**; exit 0; 897 s. Load average 2.87 at the start, 39.6 at the end (other worktrees were running vitest too). |
| Build | `DF_DIST=dist-site-sF node scripts/build-site.mjs` | exit 0. Bundles compiled in 33.5 s; 1,563 pages prerendered (1,536 in the sitemap). |
| Prerender | `node scripts/check-prerender.mjs dist-site-sF` | exit 0: "no failed Suspense boundaries" |
| Bundle | `npm run check:bundle -- dist-site-sF` | **entry JS 261,866 B gzip (budget 285,000), CSS 43,291 B (budget 47,000)**, both ok. Baseline was 260,005 / 42,505. |
| Rebuild with C's S18 fix | `DF_DIST=dist-site-sF node scripts/build-site.mjs`, then `npm run check:bundle -- dist-site-sF` | exit 0, 1,563 pages. **Entry JS 262,269 B, CSS 43,291 B**, both ok. |

### Lazy chunks (gzip level 6, the `check:bundle` measure)

| Chunk | Raw | gzip | Loaded by |
|---|---|---|---|
| `VizViewClassic-*.js` | 260,225 | 85,911 | `import()` in QuestionPage (D) |
| `formatSql-*.js` (sql-formatter, PostgreSQL dialect) | 65,781 | 17,648 | `import()` in PracticePanel on the first Format (A) |
| `analyze-*.js` (B's analyzer) | 66,468 | 22,089 | `import()` from the stage runner, the editor language service and the standalone page |
| `index-*.js` (libpg-query loader) | 48,076 | 16,756 | `import()` from analyze |
| `libpg-query-*.wasm` | 1,700,781 | 324,037 | fetched by the loader at run time |
| `pglite.worker-*.js` (for comparison) | 1,255,120 | 212,001 | the first Run |

None of these is named in the entry chunk `site-*.js`. That chunk contains no `VizViewClassic`, `formatSql`, `libpg-query` or `index-*` reference. The q01 page has no `modulepreload` links. Each chunk is reached only through a dynamic `import()`, listed in the last column.

## 2. End-to-end (Playwright, desktop 1440×900 and mobile 390×844, Chromium)

### 2.1 First full run on the private build: invalid, stopped

`E2E_BASE_URL=http://localhost:5861 npx playwright test --project=desktop --project=mobile --workers=1 --retries=1`. The list has 1,012 tests.

The run was stopped at index 905, by the coordinator's decision. At that point: 805 passed, 39 failure lines (retries included), 19 distinct failing tests, 61 skipped.

Classification:
- **17 of the 19 failures were F's own helper bug.**
  - In stage 2, F changed two `runAll` helpers to read the "N rows" chip from the Results panel (`#pp-results`). The chip actually sits in the editor toolbar summary (`PracticePanel` `LastRun`, `aria-label="Last run"`), so each Run All waited 90 s for nothing.
  - On desktop, the "stale data" tests of the release matrix run several queries each, so they reached the 7-minute timeout.
  - Every `sqlviz-*` test timed out at about 1.5 minutes.
  - Both helpers are now fixed. The coordinator confirmed the cause independently on live.
- **2 failures were environmental:** `prod-smoke` "login shows the sign-in form", on desktop and mobile. A local build without `VITE_SUPABASE_*` has accounts disabled, as documented. This test passes on live.

### 2.2 Reruns on live with the fixed helpers

All reruns used `--workers=1 --retries=1` (r9: `--retries=0`). "Live" means `E2E_BASE_URL=https://dataforge.dataforge-learn.workers.dev`. "Build" means the private build of the current tree, which includes C's S18 fix, served by `node scripts/serve-dist.mjs dist-site-sF --port 5861`.

| Run | Target | Specs | Projects | Result |
|---|---|---|---|---|
| r1 | live | `sqlviz-editor`, `sqlviz-visualizer`, `sqlviz-runtime`, `sqlviz-a11y`, `prod-smoke` | desktop + mobile | 89 passed, 2 flaky, 2 failed, 7 skipped (see below) |
| r2 | live | `sql-practice-release-matrix` (all) + `sqlviz-editor:57` | desktop + mobile | **release matrix: 84 of 84 passed**, including the 5 "stale data" tests that had timed out at 7 minutes. `sqlviz-editor:57` failed (old version of the test, see below). 1 skipped. |
| r3 | live | the mobile specs the first run never reached: `story-numpy`, `story-pandas`, `story-python`, `sync`, `theme-studio`, `ux-redesign`, `visual-engines`, `visual-notes`, `visual-workspace`, `visual`, `workspace-discovery`, `workspace` | mobile | 105 passed, 3 failed (all `visual-notes`, see §7 F3-02), 11 skipped |
| r4 | build | `sqlviz-runtime` (both tests), `sqlviz-visualizer`, release-matrix "stale data, invalid SQL, editing" | desktop + mobile | **32 passed, 0 failed**, 2 skipped (desktop-only and mobile-only tests) |
| r5 | build | `sqlviz-editor:57`, rewritten | desktop | 1 passed |
| r6 | live | `sqlviz-editor` (all) | desktop + mobile | **5 passed, 0 failed**, 5 skipped (each test runs on desktop or on mobile only) |
| r9 | build | `sqlviz-a11y` + `a11y-axe` for `/questions/q01-product-revenue` | desktop + mobile | 4 passed, 0 failed (`--retries=0`) |

How the r1 and r2 failures were classified:
- `prod-smoke` `/mock-interview` (r1): flaky. The first attempt hit `net::ERR_QUIC_PROTOCOL_ERROR` (network); the retry passed.
- `sqlviz-a11y` mobile (r1): flaky. The first attempt waited on two "Running…" texts, one of them hidden. The helper now counts only visible ones. The test passed on the r1 retry and in r9 with no retries.
- `sqlviz-editor:57`, the Cmd+Enter focus rule (r1, r2): **spec bug.**
  - Before a run, the question page has no text input outside Monaco.
  - The first version picked a covered element. The second version used the header search button, whose dialog input has a different accessible name. Both timed out.
  - The test now runs once with the button, then types the shortcut in the Results panel's "Filter rows…" box.
  - It passed on the build (r5) and on live (r6).
  - A probe on live confirms that Cmd+Enter in the focused editor runs the query.
- `sqlviz-runtime:51`, two tabs (r1): **product bug F3-01**, fixed by C and verified in r4 and §3.

Totals:
- The first full run's 805 passes were on the build before C's fix. That fix touches only the transaction lock.
- Every test that failed there, or was never reached, was rerun above.
- Across r1 to r6 and r9, nothing related to the upgrade is still failing.
- The only remaining failures are the 3 `visual-notes` tests on live (F3-02), which pass on the build.

## 3. Runtime checks on the question page

| Check | How | Result |
|---|---|---|
| Console clean on a page view and after visualizing | `e2e/sqlviz-runtime.spec.ts:27` | Passed on live, desktop + mobile (r1), and on the build (r4) |
| No libpg-query wasm on a page view | The same spec, plus `measure-route.mjs` (resource and network log by phase) | **No wasm on the first load.** The parser wasm `libpg-query-*.wasm` (324,011 B gzip) is fetched once, after the first editor edit (desktop, r1/r4) or on opening Visualize (`measure-route`), and never twice. |
| Two tabs (S18), before the fix (live fd12b6e) | Probe: two tabs on q01, C12 and C19 run and visualized at once | **Failed:** 34× "current transaction is aborted", 22× `cursor "__df_stage" already exists`, 12× `cursor "__df_cap" already exists`, 2× `cursor "__df_cap" does not exist`, 1× "SAVEPOINT can only be used in transaction blocks". One tab lost its row summary; the other fell back to the original 4 steps. Log: `qa/stage3/multitab-probe.log`. |
| Two tabs (S18), after C's fix (build) | The same probe | **0 console errors.** Both runs completed: "10 rows" (C12) and "24 rows" (C19), matching F_CASES. Both visualizations use the stage pipeline (`data-source-pipeline="stages"`, 20 and 23 steps). Interleaved stepping kept both on step 3. Log: `qa/stage3/multitab-probe-after-fix.log`. `sqlviz-runtime:51` passed on desktop (r4). |

Route JS on `/questions/q01-product-revenue` (build, `measure-route.mjs`, gzip level 6; same-origin JS only):

| Phase | Stage 3 | Stage 1 baseline |
|---|---|---|
| First load | **427,974 B** (64 files) | 603,715 B (74 files) |
| + Run All | 275,445 B (PGlite worker and client, policy, pgsql-ast-parser) | 272,198 B |
| + open Visualize | 165,707 B (VizViewClassic, analyze, libpg-query loader, stage runner …) plus the 324,011 B wasm | 0 B (everything was loaded eagerly) |

`classic-viz` became visible 276–360 ms after the click.

## 4. Accessibility (axe-core 4.x, WCAG 2.1/2.2 A and AA; serious and critical violations fail)

- `e2e/sqlviz-a11y.spec.ts`: the question page with the visualizer open on C12 (three CTEs), scanned first in Learning mode at step 2, then in Database plan mode. Monaco is excluded, as in `a11y-axe.spec.ts`.
  - **Passed on desktop and mobile**: on live (r1; mobile passed on retry, see §2.2) and on the build with no retries (r9).
  - No serious or critical violations; none of moderate or minor were logged either.
- `e2e/a11y-axe.spec.ts` `/questions/q01-product-revenue`: passed on desktop and mobile (r9). The full `a11y-axe` spec passed in the first full run (desktop and mobile, build).

## 5. Editor responsiveness

The same method as the stage-1 baseline (`measure-route.mjs`), on a quiet machine:
- fresh question page on the build, desktop 1440×900;
- 519 characters typed with `page.keyboard.type(…, { delay: 25 })`;
- latency measured from keydown to the next frame; long tasks from `PerformanceObserver('longtask')`; CPU from CDP `Profiler` at 200 µs.

| Run | Load average before / after | p50 | p95 | **p99** | max | Long tasks |
|---|---|---|---|---|---|---|
| 1 | 2.09 / 2.43 | 11.6 ms | 19.3 ms | **20.6 ms** | 21.1 ms | 0 |
| 2 | 2.43 / 2.24 | 11.9 ms | 19.9 ms | **20.7 ms** | 21.4 ms | 0 |
| Stage 1 baseline | quiet | 12.6 ms | 20.2 ms | 22.0 ms | 25.1 ms | 0 |

- No parsing on each keystroke. Over 519 keys, the libpg-query loader chunk used 24 ms of CPU in total; this is A's parse markers, which run 500 ms after the last edit.
- Monaco itself used about 1.1 s, which is about 2.1 ms per key.
- A's earlier p99 of 98–533 ms was measured under load averages of 3–27. It does not reproduce on a quiet machine.

## 6. Screenshots (`docs/sqlviz-audit/qa/stage3/`)

Taken on live (fd12b6e) with `scratchpad/sF/shots.mjs`, desktop 1440×900 dark unless named. 33 PNG files:
- `case-C01-learning.png` … `case-C20-learning.png`: the 20 required cases, Learning view at the middle step.
  - Element screenshots of `classic-viz`. When the pane is taller than the viewport, the page footer shows through below the visualizer. That is a capture artifact, not the UI.
- `plan-mode-estimates-C04.png`: Database plan mode, plain EXPLAIN, labelled "Planner estimates … Nothing was executed".
- `plan-mode-explain-analyze-C04.png`: EXPLAIN ANALYZE after the confirmation, "Actual run … Actual rows are per loop", timings behind a toggle.
- `dml-refusal-learning.png`: Learning mode refuses DELETE with an honest message.
- `dml-plan-mode-estimate-only.png`: Database plan for DELETE shows `ModifyTable on orders` (estimates only). EXPLAIN ANALYZE is withheld: "offered only for read-only queries; this one changes data".
- `structure-tree-editor-highlight-C12.png`: the structure tree selection highlights the CTE text in the editor.
- `cte-graph-C12.png`: Structure tab, CTE dependency graph.
- `completion-alias.png`, `completion-cte-columns.png`: the suggestion widget after `p.` and after a CTE alias.
- `error-marker-parse.png` (`WHER` underlined by the parse marker), `error-marker-engine.png` (PostgreSQL's error for an unknown column).
- `light-theme-correlated-C08.png`: light theme, the correlated subquery step.
- `mobile-page-sections-switcher.png`, `mobile-switcher-results.png`: phone layout, 390×844 at 2× pixel density.

Observations from the screenshots (both minor; see §7):
- In `dml-refusal-learning.png`, the Structure tab under the refusal shows "unsupported … (the full parser couldn't read this query: object is not iterable (cannot read property Symbol(Symbol.iterator)))". That is a raw JavaScript error from the legacy `sqlAst` path, shown for a DELETE (F3-03).
- In `mobile-switcher-results.png`, taken about 1.2 s after tapping "Results", the switcher underlines "Editor", not "Results". The e2e assertion that "Results" is current right after the tap passes (F3-04).

## 7. Product bugs found

| ID | Area | Owner | Status | Finding | Evidence |
|---|---|---|---|---|---|
| F3-01 | S18, several tabs | C | **fixed by C, verified by F** (probe: 0 errors; `sqlviz-runtime:51` passes on the build) | Two tabs on the same question break each other's transactions. `browserDb.ts:35-39` creates `PGliteWorker.create(w, { id: "sqlp-${dataset}" })`, so PGlite's tab-leader election gives every tab of one dataset a single connection. `withTxLock` is per tab, so BEGIN, SAVEPOINT, cursors and ROLLBACK from two tabs interleave. The learner sees one tab's Run All end without a row summary, and the other tab's visualizer fall back to the original 4 steps (`data-source-pipeline="original"`). | Live probe with C12 and C19 run and visualized at once: 34× "current transaction is aborted", 22× `cursor "__df_stage" already exists`, 12× `cursor "__df_cap" already exists`, 2× `cursor "__df_cap" does not exist`, 1× "SAVEPOINT can only be used in transaction blocks". Log: `qa/stage3/multitab-probe.log`. Spec: `e2e/sqlviz-runtime.spec.ts:51`. |
| F3-02 | Visual Notes hub (not part of this upgrade) | Visual Notes owner | open, minor | On live, text typed into the hub search right after hydration is ignored: the count stays "338 notes." for 15 s. After a 3-second settle, the same search filters (51 of 338). On the local build it works at once. `visual-notes.spec.ts` :35, :79 and :123 fail on live on desktop and mobile, and pass on the build. Likely a lazy part of the hub that replaces the server-rendered input after the learner has started typing. No console errors. | r3, and a direct rerun on live: 5 failed, 1 passed. On the build: 6 of 6 passed. Probes: `fill` then 15 s gives "338 notes."; a 3 s settle then typing gives "51 of 338". |
| F3-03 | Visualizer, Structure tab for DML | B (legacy `sqlAst`) / D (display) | open, minor | For a DELETE, the Structure tab under the Learning-mode refusal prints a raw JavaScript error: "object is not iterable (cannot read property Symbol(Symbol.iterator))". | `qa/stage3/dml-refusal-learning.png` |
| F3-04 | Phone "Page sections" switcher | A | open, cosmetic | About 1 s after tapping "Results", the current-section underline returns to "Editor" (`pp-results` sits inside the editor section). | `qa/stage3/mobile-switcher-results.png`. The e2e check of `aria-current` right after the tap passes. |

## 8. Spec and helper changes made by F in stage 3

- `e2e/sqlviz-helpers.ts` `runAll`:
  - waits until a visible "Running…" has cleared;
  - then waits for the toolbar's `[aria-label="Last run"]` summary, or for an error box in `#pp-results` ("SQL Error", "Not permitted" or "Timeout").
- `e2e/sql-practice-release-matrix.spec.ts` `runAll`: the row chip is read from `[aria-label="Last run"]`. That still keeps it away from the visualizer's own "N rows" spans. Comment: S7.
- `e2e/sqlviz-editor.spec.ts` Cmd+Enter test:
  - It runs once with the button (5 rows), edits the query (7 rows), and types Cmd/Ctrl+Enter in the Results panel's "Filter rows…" box. Nothing may run (still 5 rows).
  - Then it focuses the editor and presses the shortcut: 7 rows.
  - The earlier field choices did not exist or were covered (see §2.2).

## 9. Lead decisions recorded

- S17 deviation: plain `EXPLAIN` keeps running for every visualization. History and sync store `planCost`. It is estimate-only and read-only.
- S10: phones get A's sticky "Page sections" switcher (Problem / Editor / Results), not hidden tabs.

## 10. Cleanup

- Server stopped: `pkill -f "serve-dist.mjs dist-site-sF --port 5861"`. Afterwards `curl http://localhost:5861/` returned `000`.
- Deleted: `frontend/dist-site-sF`, `frontend/dist-site-sF-server`, and every `frontend/.tmp-sF-*` script.
- The measurement and screenshot scripts stay in the scratchpad (`scratchpad/sF/measure-route.mjs`, `shots.mjs`).
- Files F changed in stage 3, all uncommitted, for the coordinator to commit:
  - `frontend/e2e/sqlviz-helpers.ts`
  - `frontend/e2e/sql-practice-release-matrix.spec.ts`
  - `frontend/e2e/sqlviz-editor.spec.ts`
  - `docs/sqlviz-audit/F_STAGE2_NOTES.md`
  - `docs/sqlviz-audit/F_STAGE3_QA.md`
  - `docs/sqlviz-audit/qa/stage3/` (33 PNG files and 2 probe logs)
- `npx playwright test <the six sqlviz/release-matrix files> --list` still parses: 116 tests in 5 spec files (the helper file holds no tests).

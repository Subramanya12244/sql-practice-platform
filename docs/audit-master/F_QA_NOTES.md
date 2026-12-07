# Agent F, stage 3: leftovers and full QA

Worktree `sql-practice-platform-master`, branch `master/product-polish`, HEAD `b5d2019` plus the uncommitted stage-2 work of agents A to F. No commits, stash or deploys. Stage-2 log: [F_STAGE2_NOTES.md](F_STAGE2_NOTES.md).

## 1. Leftovers fixed

Each fix is minimal. Files are listed with the change.

### Help tour targets (stale selectors)
- `src/components/SqlEditor.tsx`: the Submit button gains `data-help="sql-submit"`. Attribute only, no visual or behaviour change.
- `src/site/pages/QueryVisualizerPage.tsx`: the Visualize button gains `data-help="viz-go"`.
- `src/site/help/content/sql.ts`:
  - `sql-practice/submit` now targets `#editor [data-help="sql-submit"]`. It was `#editor button[class*="border-accent/40"]`, a class that no longer exists.
  - `query-visualizer/go` now targets `[data-help="viz-go"]`. It was `main button.inline-flex.bg-accent`, but the button is now `bg-ink`.
- Stable `data-help` hooks replace class selectors, so a restyle cannot break the tours again.

### `e2e/ux-redesign.spec.ts` regex
- The `/^(?!More)/` regex is no longer in the tree: `grep -rn "?!More" e2e src` finds nothing. The spec now opens the group's "More" with `button[aria-controls$="-more"]`. Nothing left to change.

### "Export this project (README)" help text
- Re-verified: `TZ=UTC npx vitest run siteHelpContent siteHelpCore siteVisualHelp` gave "Tests 125 passed (125)".

### F-14 and F-15 (portfolio export)
- `src/site/pages/PortfolioExportPage.tsx`:
  - F-14 copy: "DataForge does not save your GitHub token itself. It stays in this browser's sign-in session until you sign out, and is used only when you press Create."
  - F-15: the Download ZIP handler sets `busy` ("Building the ZIP…"), wraps `zipFiles` in try/catch, shows the error in the page's existing alert line with a way out ("Reload the page and try again, or download the README only."), and clears `busy` in `finally`.
- `src/site/lib/portfolioExport.ts`: the private-scope detail said "never stores the token". It now says the token is not saved by DataForge and stays in the browser session until sign-out.
- `src/test/siteGithubScope.test.ts`: the expectation follows the new wording, with an F-14 comment.
- `TZ=UTC npx vitest run src/test/siteGithubScope.test.ts src/test/sitePortfolioExport.test.ts`: "Tests 8 passed (8)".

### F-08 small targets
- `/questions` filter checkboxes (`pages/QuestionsPage.tsx`): `h-5 w-5`. Each box sits inside a 40 px-high `<label>`, so the whole row is the touch target; the box itself is now easier to see.
- Home standalone links (`components/home/home.css` `.hm-link`): `min-height: 24px`. Every `.hm-link` use is a standalone link, not inside running text.
- Daily roadmap ticks: see "Daily ticks" under the browser checks.

### `/learn/topic/left-join` without a trailing slash (reported by B)
- Not reproduced on the QA build. Server side, `curl` against `serve-dist.mjs dist-site-qa --port 5730`:
  - `/learn/topic/left-join` returns 200, with embedded page data `"path":"/learn/topic/left-join"` and title "LEFT JOIN: notes, practice and projects".
  - `/learn/topic/left-join/` returns 308 to the path without the slash.
- In Chrome:
  - Both forms end on `/learn/topic/left-join` with h1 "LEFT JOIN", hydrated, no console errors.
  - Client navigation from `/learn/topic/inner-join` by clicking the LEFT JOIN link also lands on h1 "LEFT JOIN".
- Likely causes of what B saw:
  - A private build that was compiling while agents edited files. The same build race caused the hydration errors in stage 2.
  - Or `vite preview`, which answers paths it does not know with the home page. `serve-dist.mjs` exists because of that (its header comment, UX-017).
- No code change. The full route check is in section 4.

## 2. Full-vitest failures found in stage 3, and their fixes

Command: `DAILY_PYTHON=<sql-practice-platform>/.venv-daily/bin/python TZ=UTC npx vitest run --poolOptions.threads.maxThreads=4`. The first full run gave "Test Files 3 failed | 321 passed (324), Tests 3 failed | 11506 passed | 39 skipped (11548)". The final run is in section 10. The known local-venv failures (siteDaily a107 i1, d062 ex2) did **not** fail with `.venv-daily`.
1. `siteStatsDay` "captures the browser offset on the first write" ("expected +0 to be undefined").
   - **Product bug, mine (F-03).** `resetProgress` wrote a new object instead of `EMPTY`, so `write()` stamped `tzOffsetMin` on a reset record.
   - Fixed in `lib/progress.ts`: `write(next, { fresh: true })` from `resetProgress` skips the stamp.
   - Rerun of `siteStatsDay siteProgress siteSyncPyStats siteSignOutSafety siteSyncSafety siteSupabaseSync`: "Tests 128 passed | 6 skipped".
2. `siteVisualCoverage` "untracked content files outside content/workspace".
   - **Intended change.** The two new generated data files are `content/registry.json` (A-04) and `content/vnotes/datasets/generated/lab.json` (D).
   - The test allows exactly those two, with a comment. "Tests 33 passed (33)".
3. `vnotesDiagramsRegistry`: 6 lab-dataset sample tables wider than the 360 px phone canvas (387 to 469 px).
   - **Product bug (D's lab notes).**
   - Fixed in `lib/vnotes/datasets/lab.ts`: `LAB_SAMPLE_COLS = 4`. A sample table shows the first 4 columns, and the caption says "first 4 of N columns (all are listed under Columns)".
   - `vnotesLabDatasets.test.ts` now checks the columns and rows against the first 4 columns, with a comment.
   - `TZ=UTC npx vitest run vnotesLabDatasets vnotesDiagramsRegistry`: "Tests 21 passed (21)".

## Project task counts (owner requirement 6)

Code (`vite-node` script over `loadProjectIndex()`/`loadAllProjects()` and `libraryTotals()`):
```
{"totals":{"projects":18,"tasks":134,"automated":103,"decisions":24,"manual":7},"graded":127,"types":{"python":29,"sql":74,"checklist":7,"decision":24}}
```
So 103 auto-checked (74 SQL + 29 Python) + 24 decisions = 127 graded; + 7 manual = 134 tasks.

Labels:
| Place | Shows | Verdict |
| --- | --- | --- |
| `/projects-lab` header (`ProjectsPages.tsx`, from `libraryTotals`) | "134 tasks · 103 auto-checked · 24 design decisions" | correct |
| Project cards (`ProjectUi.tsx`) | "{automated} auto-checked · {decisions} decisions · {manual} manual", "{passed}/{automated} passed" | correct (sql + python only) |
| Project page (`ProjectsPages.tsx`) | "x/{sql+python} automated checks passed · x/{decisions} design decisions · {manual} manual review requirements" | correct |
| Portfolio export (`portfolioExport.ts`) | "N of {executed} automated checks passed, M design decisions answered" | correct |
| Registry (`content/registry.json`) | `"projects": 18, "projectTasks": 134` | correct |
| README `/projects-lab` line | "134 tasks" only | **fixed**: now "134 tasks: 103 auto-checked (74 SQL, 29 Python) and 24 design decisions, so 127 graded, plus 7 manual steps", and Completed needs the design decisions too |
| Help, `help/content/learning.ts` "projects" try-it steps | "7 auto-checked · 1 manual and 0/7 passed", "0/7 automated checks passed", "design decisions are automatic checks", "1/7 automated checks passed" | **fixed** to the real CSV project counts: 5 auto-checked · 2 decisions · 1 manual, 0/5, 0/2 design decisions, decisions counted apart |
| `e2e/projects-lab.spec.ts:36` | expected "134 tasks · 127 auto-checked" | **intended change** (E-06): now "134 tasks · 103 auto-checked · 24 design decisions", with a comment |
| `docs/DATAFORGE_CONTENT_COVERAGE_REPORT.md` | "134 tasks" | correct |

`TZ=UTC npx vitest run siteHelpContent siteHelpCore contentRegistry`: "Tests 60 passed (60)".

## Sync and sign-out (simulated)

Everything in this section runs against the in-memory fake Supabase client (`src/test/siteSyncFake.ts`) through the real `AuthProvider` and sync engine. **It is not real Supabase.** Real staging results: none yet (see [../SUPABASE_STAGING_VERIFICATION_CHECKLIST.md](../SUPABASE_STAGING_VERIFICATION_CHECKLIST.md)).

### Sign-out never silently discards unsynced progress (owner requirement 7)
`src/test/siteSignOutSafety.test.tsx`. `siteSyncFake.ts` gained an additive `rejectAll` switch, under which the request promise rejects as fetch does.
| Scenario | Test | Shows |
| --- | --- | --- |
| Normal sign-out with a pending sync | "normal sign-out with a pending sync: the final push delivers it…" | `{ signedOut: true }` in < 3 s; the pending study session is in the account (`profiles.state`) before the browser copy is cleared |
| Sync timeout | "sync timeout (every request stalls)…" | finalFlush gives up at 8 s; `{ signedOut: false }` in < 10 s (8.2 s); local progress kept; still signed in |
| Network failure (fetch rejects) | "network failure (the fetch promise rejects)…" | `{ signedOut: false }` in < 10 s; progress kept; still signed in |
| Stalled connection (`auth.signOut` never resolves) | "stalled connection … after a successful push" and F-04 "the Supabase sign-out call never answers" | completes in < 3 s (step limit); session key dropped; the data was already in the account |
| Opt-in "remove local data" | "opt-in 'remove local data' after a successful push…", F-02 "with removeLocalData…", "a plain sign-out keeps the learner's browser-only work", "removeLocalData does not bypass the unsynced guard" | browser-only work removed only with the opt-in; theme and motion settings stay; with unsynced progress nothing is removed even with the opt-in |

Run: `TZ=UTC npx vitest run siteSignOutSafety`: "Tests 11 passed (11)". The sync-timeout test must run last in its file, because its stalled requests stay in flight. The test comment says so.

### Python solved-state sync (owner requirement 8)
`src/test/siteSyncPyStats.test.ts`, new test "two devices, one account: Python solves merge additively":
- A laptop solves `two-sum` and a phone solves `fizz`. They sync in turn through the account blob (`mergeProgress` + `progressToState`, the read-merge-write of the engine). Both end with `fizz` and `two-sum`, and are equal.
- A later failed attempt on the phone raises `attempts` to 2. `firstSolvedAt` stays 2026-11-01, and counts never go down.
- Syncing twice more leaves the account blob byte-identical (idempotent).
- The existing tests cover the merge laws (commutative, idempotent, associative), sanitising, the one-time local merge and the reset guard.
- `TZ=UTC npx vitest run siteSyncPyStats`: "Tests 9 passed (9)".

## @axe-core/playwright is dev-only (owner condition)

- `package.json`: `@axe-core/playwright` is under `devDependencies` only. It is imported only by `e2e/a11y-axe.spec.ts`.
- `grep -rli "axe-core\|axe\.run\|AxeBuilder" dist-site-qa/assets`: no matches.
- Entry sizes are within budget (section 3). The runtime bundle does not include axe.

## 3. Build, prerender and bundle (owner requirement 5)

Commands run in `frontend/`:
- `DF_DIST=dist-site-qa node scripts/build-site.mjs`: exit 0, "Prerendered 1563 pages (1536 in sitemap)". The build was repeated after the sqlRunner fix (section 5); the result was the same.
- `node scripts/check-prerender.mjs dist-site-qa`: "no failed Suspense boundaries".
- This build has no `VITE_SUPABASE_*`, so the Sign in button does not render in it (expected; see the deploy memory note). Nothing here tests real accounts.
- `npm run -s check:bundle` (budgets from `scripts/check-bundle.mjs`):

| Asset | Budget (gzip) | b5d2019 = live | This tree (final build) |
| --- | --- | --- | --- |
| Entry JS | 285,000 B | `site-ZFzDuYAa.js` raw 3,821,631 B, gzip-6 1,148,880 B (would **fail** the budget) | 260,005 B gzip: ok |
| CSS | 47,000 B | `site-DP29579D.css` raw 218,069 B, gzip 38,984 B | 42,505 B gzip: ok |

The live figures were measured by downloading the live assets (read-only) and gzipping them at level 6, the level `check-bundle` uses.

JS decoded on first load per route (Chrome resource timing, `decodedBodySize`, all JS files; live vs the QA build on serve-dist; `scratchpad/mF/qa/measure-{live,qa}.json`):

| Route | Live (b5d2019) | This tree | Change |
| --- | --- | --- | --- |
| / | 4,170,756 B (5 files) | 1,063,213 B (22 files) | -75% |
| /daily | 4,076,132 B | 1,316,451 B | -68% |
| /questions | 4,055,384 B | 895,935 B | -78% |
| /questions/q01-product-revenue | 4,780,928 B (19 files) | 1,942,633 B (76 files) | -59% |
| /practice/python | 4,055,384 B | 1,201,960 B | -70% |
| /visual-notes | 4,165,304 B | 980,748 B | -76% |
| /projects-lab | 4,055,384 B | 1,113,160 B | -73% |
| /dashboard | 4,147,796 B | 1,014,283 B | -76% |

Axe in the runtime bundle: `grep -rli "axe-core\|axe\.run\|AxeBuilder" dist-site-qa/assets` found no matches. The entry and CSS stayed inside budget after `@axe-core/playwright` was added, so the owner's condition holds.

## 4. Static checks

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.json` | exit 0, no output. Run after the last source edit. |
| `npx eslint src` | exit 0 |
| `npm run -s check:content-registry` | "src/site/content/registry.json is current." |
| motion wiring check `--strict` | "every effect switch has a consumer." |
| theme token check | 0 findings |

## 5. Playwright, desktop and mobile (owner requirement 3)

### Full run
`E2E_BASE_URL=http://127.0.0.1:5730 PLAYWRIGHT_JSON_OUTPUT_NAME=… npx playwright test --project=desktop --project=mobile --retries=1 --workers=2`. This covers every spec except `prod-smoke`, against `dist-site-qa` served by `node scripts/serve-dist.mjs dist-site-qa --port 5730`.

Result: **"6 failed, 2 flaky, 59 skipped, 829 passed (39.3m)"**. Each failure was rerun alone and classified:

| Test | Project | Class | Cause and action |
| --- | --- | --- | --- |
| learn-hub.spec.ts:217 | desktop | Intended change | D13 renamed the link to "Learning paths". The spec now expects that label, with a comment. |
| phase6-datasets.spec.ts:35 | desktop and mobile | Intended change | B-04 left one breadcrumb trail. The spec now scopes to the visible Breadcrumb navigation, with a comment. |
| projects-lab.spec.ts:177 (and the :36 header) | desktop and mobile | Intended change | E-06 counts decisions apart: "134 tasks · 103 auto-checked · 24 design decisions". Both specs updated, with comments. |
| phase6-integration.spec.ts:104 | mobile | Test race | The test clicked "Labs" while the drawer was still animating, and the click toggled the group shut. The test now opens the group only when `aria-expanded` is not "true". |
| workspace.spec.ts:41 (flaky) | desktop | **Product bug, fixed** | Intermittent "Your query errors on the hidden test data. duplicate key value violates unique constraint customers_pkey". A repro script (`.tmp-mF-ws.mjs`, since deleted) failed 2 of 4 times on the QA build and passed 4 of 4 on live. Root cause: two `runRaw` transactions (the hidden-data setup and a Run fired at the same moment) shared one PGlite connection and interleaved, so the second setup inserted rows the first had not yet rolled back. Fix: `sqlRunner.runRaw` serialises its wrapped transactions per database (a promise chain in a WeakMap). The original body is unchanged, now `runRawNow`. New test `src/test/siteSqlRunnerSerial.test.ts` (2 tests). After the rebuild the repro passed 6 of 6. |
| sql-practice-release-matrix.spec.ts:708 (flaky) | mobile | Load flakiness | Passed on retry, and passed alone. |

### Rerun after the fixes (rebuilt QA build)
`AXE_REPORT_DIR=…/docs/audit-master/qa/axe E2E_BASE_URL=http://127.0.0.1:5730 npx playwright test e2e/workspace.spec.ts e2e/phase6-integration.spec.ts e2e/learn-hub.spec.ts e2e/phase6-datasets.spec.ts e2e/projects-lab.spec.ts e2e/sql-practice-release-matrix.spec.ts e2e/a11y-axe.spec.ts e2e/help-tours.spec.ts --project=desktop --project=mobile --retries=0 --workers=2`: **"211 passed, 9 skipped (11.0m)"**, exit 0, with no retries. This includes the help tours, which now pass against the built site.

### Final full run (final build, after every fix)
Same command as the first full run, over every spec file except `prod-smoke.spec.ts`, desktop and mobile, `--retries=1 --workers=2`. Result: **"1 flaky, 59 skipped, 836 passed (32.6m)"**, exit 0, with 0 failures. The JSON stats are `{"expected":836,"skipped":59,"unexpected":0,"flaky":1}`.

| Test | Project | Class | Cause and action |
| --- | --- | --- | --- |
| daily-study.spec.ts:4 (flaky) | mobile | Test race caused by an intended change | The value read was `null`. Alone it failed 1 of 8 times on the QA build, while live passed 8 of 8. Cause: routes are code-split now, while live ships one 3.8 MB bundle. After the click the URL changes at once, but the lesson unmounts, and `commitDayStudy` stores the session, only once the /daily chunk has loaded. The test read storage once, right after the URL changed. Polling (`expect.poll`, 10 s) shows the session is always written: **no data is lost**. Spec updated, with a comment: 20 of 20 passed (`--repeat-each=10`, desktop and mobile). |

The 59 skips are the specs' own `test.skip` conditions, for example desktop-only downloads and live-only checks. The first full run also skipped 59.

## 6. Accessibility (owner requirement 4)

- `e2e/a11y-axe.spec.ts` ran with axe-core 4.10.3 through `@axe-core/playwright` 4.10.2 on 12 key pages, desktop and mobile. It was part of the 211-pass rerun above.
- A JSON summary per page and project is in `docs/audit-master/qa/axe/`: 24 files, 96 KB. Each holds the path, project, axe version, the pass and "incomplete" counts, and the violations (id, impact, nodes, targets).
- Result: **0 violations of any impact on all 24 page and project pairs.** axe also reported 34 "incomplete" results in total, which need a human check. Only their counts were saved, not their ids. They were not counted as passes and were not reviewed one by one.
- F-08 small targets: the /questions filter checkboxes are now 20 px inside 40 px labels, and the home links are at least 24 px tall.
  - The Daily heatmap ticks are left as they are, as an **owner design decision**. There are 90 ticks at a 13 px pitch. They are `aria-hidden` with tabindex -1, so they are pointer-only.
  - 24 px targets at that pitch need a redesign. Only 15 of the 90 days have an equivalent link of 24 px or more on /daily.

## 7. Routes with and without a trailing slash (owner requirement 10)

Built site via serve-dist (curl and Chrome): `/learn/topic/left-join`, `/lab`, `/lab/cases/<id>`, `/visual-notes/dataset/lab-hr`, `/projects-lab/csv-to-postgres-etl`, `/daily/day/1`, `/questions/q01-product-revenue` and `/practice/python/<slug>`.
- Without a slash, each returns 200 with its own prerendered HTML: the right path, title and h1, and no console errors.
- With a trailing slash, each returns 308 to the slashless path.
- Client navigation from inner-join to left-join works too.

Cloudflare (`frontend/wrangler.jsonc`): `"html_handling": "drop-trailing-slash"` and `"not_found_handling": "404-page"`.
- Live answers a trailing slash with 307 to the slashless path, and serves `/X` from `X.html`. The two hosts differ only in the redirect code; the final page is the same.
- An unknown path gets `404.html` with status 404. The D-13 fix makes the client render it with `createRoot`, so there is no hydration error.
- Live today still shows React #418 x5 and #423 on such pages, for example `/visual-notes/dataset/lab-hr`, which is a 404 there.

The "`/learn/topic/left-join` without a slash shows the wrong page" report was not reproduced on the built site. The likely causes are `vite preview` or a half-written dist during a parallel build. It is not a routing bug.

## 8. Screenshots (owner requirement 9)

`.tmp-mF-shots.mjs` (since deleted) took 14 routes x {1440, 390} x {light, dark} = 56 shots on the QA build into `scratchpad/mF/final/`, and 28 light shots of live into `scratchpad/mF/final/live/`.
- All 56 hydrated, with no page errors and no horizontal scroll (`scrollWidth - clientWidth = 0`).
- I reviewed them side by side with live (contact sheets `scratchpad/mF/final/cmp{1440,390}{a,b}.png`). Differences, all intended:
  - no Sign in button (no Supabase env in this build);
  - one breadcrumb trail (B-04);
  - on work pages (lesson, question, project) the welcome is a one-line "New here?" strip instead of the card over the results (C-15);
  - the project header reads "0/5 automated checks passed · 0/2 design decisions · 1 manual review requirement" (E-06);
  - "Export this project (README)" replaces "Export Notes (PDF)";
  - live `/lab` and `/visual-notes/dataset/lab-hr` are 404 pages (new routes here).
- Dark mode is legible on all 14 routes.
- No visual regression was found.

## 9. Cross-module navigation (QA build, desktop, fresh browser profile; `.tmp-mF-nav.mjs`, since deleted)

| Check | Result |
| --- | --- |
| Home, "Start Learning" | PASS: /daily/day/1 |
| Dashboard, "Start the first lesson" (new learner) | PASS: /daily/day/1 |
| /topics/left-join, "Assess this topic" | PASS: /assessment/practice?topics=sql%3Aleft-join, with SQL and LEFT JOIN pre-selected and nothing auto-started |
| q01, "Visual notes" | PASS: /visual-notes/sql/q01-product-revenue |
| /datasets/hr: "Used in" plus the visual-notes link | PASS: "Used in" present; the link goes to /visual-notes/dataset/lab-hr |
| Project "Show a solution" (confirm accepted) | PASS: a `reveal` event `project:csv-to-postgres-etl#parse-csv` is in `sqlp.public.progress` |
| Progress survives a reload | PASS: the same event count after a reload |
| Visual Notes study book (search "Product Revenue", select all shown, Build, Save PDF) | PASS: `dataforge-my-study-book-11-notes.pdf`, 842,041 B, starts with `%PDF-` |
| Portfolio "Download ZIP" | PASS: `dataforge-portfolio.zip`, 722 B, starts with `PK`. The progress was **seeded** with one graded SQL solve, because E-10 only offers a query graded correct. |

No page errors were seen in any of these runs.

## 10. Final full vitest (after every fix)

Same command as section 2. Result: **"Test Files 325 passed (325)", "Tests 11517 passed | 39 skipped (11556)"**, exit 0.
- There is one new test file, `siteSqlRunnerSerial`.
- The 39 skipped tests include the 6 tests of `siteSupabaseSyncLive.test.ts`. That file logs: "SKIPPED: set SUPABASE_STAGING_URL and SUPABASE_STAGING_ANON_KEY … Nothing in this file has run against a real Supabase project."
- README updated: 325 test files, 11,556 tests.

## 11. Supabase: simulated vs real

- **Simulated** (fake client, section "Sync and sign-out (simulated)"): sign-out safety 11/11 and two-device Python merge 9/9, plus the existing sync suites.
- **Real staging: none yet.** Nothing in this audit was run against a real Supabase project. The release gate is `docs/SUPABASE_STAGING_VERIFICATION_CHECKLIST.md`: 8 sections, each step with Setup, Action, Expected and a blank "Result (staging)" column.

## 12. Cleanup

- Temporary scripts deleted: `frontend/.tmp-mF-*.mjs` (shots, links, slash, ws, sheet, nav, zip).
- `frontend/dist-site-qa` deleted and the serve-dist process on port 5730 stopped after the final Playwright run.
- Nothing was committed, pushed or deployed.

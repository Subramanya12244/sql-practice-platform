# DataForge master improvement report

Date: 2026-12-07.
Branch: `master/product-polish`, in worktree `sql-practice-platform-master`, based on `b5d2019`. `b5d2019` is production `main` `5098669` plus the Phase 6 QA notes.
**Status: nothing committed, pushed, merged or deployed. This report is for owner review and explicit approval.**

Audit: [DATAFORGE_MASTER_PRODUCT_AUDIT.md](DATAFORGE_MASTER_PRODUCT_AUDIT.md). That file holds 97 findings, decision defaults D1–D13, file ownership and a per-finding Status column. The other sources are:

- the agent logs in [audit-master/](audit-master/), as `<X>_FINDINGS.md`, `<X>_STAGE2_NOTES.md` and `F_QA_NOTES.md`;
- the content coverage report, [DATAFORGE_CONTENT_COVERAGE_REPORT.md](DATAFORGE_CONTENT_COVERAGE_REPORT.md);
- the Supabase gate, [SUPABASE_STAGING_VERIFICATION_CHECKLIST.md](SUPABASE_STAGING_VERIFICATION_CHECKLIST.md).

## 1. Outcome

| | Count |
| --- | --- |
| Findings | 97 (19 High, 45 Medium, 33 Low) |
| Fixed | 81 |
| Partly fixed | 9 |
| Open or not done | 5 (A-13, A-14, C-09 account results, C-12 by design, F-05 owner action) |
| No change needed | 2 |

Headline changes:

- **Content truth:**
  - A generated content registry now feeds every displayed count. A drift test fails the build when the registry and the records disagree.
  - Daily now reads: "180-day plan: a 90-day common curriculum, then one 90-day path (Analyst or Engineer). 270 lessons in all." The 90-day core and both paths are unchanged.
  - `/notes` is now "Theory notes" (167 notes) with a subject filter.
  - The swapped Visual Notes labels and the stale README are fixed.
- **One learning loop:**
  - A Python pass is recorded once.
  - SQL and Python failures carry the right kind, and the Coach panel fills in.
  - One revision scheduler serves `/history`, `/review`, `/mistakes` and Daily.
  - Topic pages show prerequisites, mastery, Review, Assess and Visual Notes.
  - Deep links work: `/questions?topic=&difficulty=`, `/practice/python?lib=pandas|numpy`, and `/assessment/practice?topics=`, which pre-fills the form.
  - Daily lessons link to Visual Notes.
- **Navigation and first run:**
  - Six destinations, regrouped. Every route stays reachable.
  - The mobile drawer collapses: 7 links visible instead of 60.
  - One breadcrumb trail, now also on phones.
  - New `/lab` index.
  - Home: Start Learning / Explore Practice; Continue sits under the hero (y=1301 px instead of 4770 px).
  - A one-step goal choice.
  - A shared Continue target for Home and the dashboard.
  - On work pages, onboarding no longer covers the results.
- **Visual Notes:**
  - 7 lab-dataset notes at `/visual-notes/dataset/lab-<slug>`, built from the verified data, with every query re-run. 338 of 338 notes are complete.
  - Multi-select, a combined study book, a ZIP, preview, per-note progress and Cancel.
  - Missing notes are listed, never counted as exported.
  - q06, q16, q51, q52 and the dataset quirk texts are corrected.
  - The Minimal motion profile no longer autoplays.
- **Projects and career:**
  - Solutions, hidden tests and decision answers are out of the prerendered page data. Every reveal is recorded.
  - All 18 projects and the older labs write learner-model events.
  - The portfolio export is honest: it includes the passing code, says what was verified, self-checked or still in progress, and makes repos private by default.
  - Readiness includes Python, lab and project evidence.
  - The task counts read 103 auto-checked + 24 decisions everywhere.
- **Foundations:**
  - Per-route lazy loading: the entry JS dropped from 1,148,880 B to 260,005 B gzip.
  - A bundle budget and the registry drift check now run in CI.
  - Each page has its own error boundary, so the layout survives an error.
  - Sign-out has timeouts, never drops unsynced data silently, and offers opt-in local removal.
  - Python solved state syncs without a migration.
  - Charts follow the theme tokens.
  - The CSP is pinned to the Monaco and Pyodide paths.
  - axe passes.
  - A real concurrency bug in SQL grading is fixed.

## 2. Agents and responsibilities

Six background agents ran in this session under [MASTER_CONTRACT.md](roadmap/MASTER_CONTRACT.md). Each was resumed with its context intact for each later stage. Their session agent IDs are internal handles of this Claude Code session; they are not reproduced here. The agents are named by letter, and each one's full work log is the file listed.

| Agent | Responsibility | Stages | Log |
| --- | --- | --- | --- |
| A | Content accuracy, registry, curriculum labels, coverage report | 1 audit, 2 fixes | `A_FINDINGS.md`, `A_STAGE2_NOTES.md` |
| B | Navigation, breadcrumbs, homepage, first run, Continue | 1, 2 | `B_FINDINGS.md`, `B_STAGE2_NOTES.md` |
| C | Learning loop: Daily, SQL and Python feedback, mistakes, revision, assessments, topic pages, URL filters | 1, 2 | `C_FINDINGS.md`, `C_STAGE2_NOTES.md` |
| D | Visual Notes content, lab-dataset notes, exports, motion | 1, 2 | `D_FINDINGS.md`, `D_STAGE2_NOTES.md` |
| E | Projects Lab, portfolio, labs, career, readiness | 1, 2 | `E_FINDINGS.md`, `E_STAGE2_NOTES.md` |
| F | Performance, reliability, data safety, accessibility, Theme and Motion Studio; final QA | 1, 2, 3 | `F_FINDINGS.md`, `F_STAGE2_NOTES.md`, `F_QA_NOTES.md` |

Usage limits interrupted the agents three times. Each time they were resumed from their own notes; no work was lost. The coordinator (this session):

- set up the worktree and the contract;
- wrote the master audit and decision defaults;
- fixed one stale help string (`help/content/learning.ts`, after E's button rename);
- corrected stale Status cells after checking that cross-agent fixes had landed;
- re-ran tsc, eslint and the registry check on the final tree.

## 3. Files changed

Against `b5d2019`: 168 tracked files modified (+3,323, −910 lines), plus 55 new paths. Each agent's notes list every file and each guest edit.

New modules:

- `lib/contentRegistry.ts` and `content/registry.json`, with generator `scripts/build-content-registry.ts`, `contentCounts.ts` and `contentRegistryBuild.ts`;
- `lib/continueTarget.ts`, `lib/learnerGoal.ts`, `pages/LabIndexPage.tsx`;
- `lib/visualNoteHref.ts`, `lib/revisionList.ts`, `components/assess/AssessFlows.tsx`;
- `lib/vnotes/datasets/{lab,labLoad}.ts`, `content/vnotes/datasets/generated/lab.json`, `components/vnotes/export/StudyBook.tsx`, `components/vnotes/StudyMaterialsLinks.tsx`;
- `lib/labLinks.ts`, `components/lab/{RelatedPractice,DatasetUsedIn}.tsx`;
- `lib/lazyPage.tsx`, `lib/localData.ts`, `lib/pyStats.ts`, `lib/theme/chartTheme.ts`;
- `scripts/check-bundle-size.mjs`.

New tests:

- 22 vitest files: `contentRegistry`, `siteContinueTarget`, 10 `siteMaster*` loop tests, `vnotesLabDatasets`, `vnotesContentFixes`, `siteLabLinks`, `siteProjectPageData`, `siteSignOutSafety`, `siteLocalData`, `siteSyncPyStats`, `siteErrorBoundary`, `siteChartTheme`, `siteMotionStudioMigration` and `siteSqlRunnerSerial`;
- e2e: `a11y-axe.spec.ts` and `master-loop-python.spec.ts`.

Dependencies:

- `@axe-core/playwright` 4.10.2 was added as a **devDependency** only, approved by the owner. The lockfile adds only it and `axe-core` 4.10.3.
- New npm scripts: `check:bundle`, `content:registry` and `check:content-registry`.
- `ci.yml` and `deploy.yml` run the bundle and registry checks.

Untouched, as the brief required: the original SQL Practice Visualizer (`VizViewClassic`, `components/visual/classic/*`, `lib/visual/classic/*`, and the question page's visualize panel). There is one exception: a single contrast rule in `classic-ui.css` for the step-bar glyph (F-07, WCAG).

## 4. Tests: commands and actual results

All results below were run on the final tree. Sources: `F_QA_NOTES.md`, plus the coordinator's re-run of the static checks.

| Check | Command | Result |
| --- | --- | --- |
| Types | `npx tsc --noEmit -p tsconfig.json` | exit 0 (re-run by the coordinator) |
| Lint | `npx eslint src` | exit 0 (re-run by the coordinator) |
| Content registry | `npm run check:content-registry` | "registry.json is current" (re-run by the coordinator) |
| Motion and token wiring | `check:motion-wiring` and the token checks | clean |
| Unit and integration | `DAILY_PYTHON=<venv> TZ=UTC npx vitest run --poolOptions.threads.maxThreads=4` | **325 of 325 files, 11,517 passed, 39 skipped, exit 0** |
| Build and prerender | `DF_DIST=dist-site-qa node scripts/build-site.mjs` + `check-prerender` | 1,563 pages (1,536 in the sitemap); no failed Suspense boundaries |
| Bundle budget | `npm run check:bundle` | entry 260,005 / 285,000 B gzip; CSS 42,505 / 47,000 B: pass |
| E2E, full, desktop and mobile | `npx playwright test --project=desktop --project=mobile --retries=1 --workers=2` (every spec except prod-smoke) | **836 passed, 1 flaky, 59 skipped, 0 failed (32.6 min)** |
| Accessibility | `e2e/a11y-axe.spec.ts`, 12 pages × 2 viewports | **0 violations** |

The 39 skipped vitest tests include the 6 in `siteSupabaseSyncLive`. These need staging credentials and did not run.

The first full e2e run had 6 failures and 2 flaky tests, before the stage 3 fixes:

- 4 were intended changes; the specs were updated, each with a comment.
- 1 was a test race (the mobile drawer animation).
- 1 was a **real product bug** (`workspace.spec.ts:41`): concurrent `runRaw` transactions on one PGlite connection caused an intermittent `duplicate key … customers_pkey`.
  - Fix: one transaction at a time per database.
  - It reproduced 2/4 before the fix and passed 6/6 after; covered by a new test.
- 1 was load flakiness.

The one flaky test in the final run is `daily-study.spec.ts:4`, on mobile. It was a test race introduced by code splitting. Polling shows the study time is always written, so no data is lost. After the fix it passed 20/20.

Owner requirement checks:

| Requirement | Result |
| --- | --- |
| 6. Task counts | 103 auto-checked + 24 decisions = 127 graded, 134 total. Checked in code and in every label: Projects Lab header, project pages, portfolio, help, README and registry. All agree. |
| 7. Sign-out never silently discards unsynced data (**simulated**, mocked Supabase) | 11/11: normal, sync timeout, network failure, stalled `signOut`, opt-in removal. Data is kept unless the learner opts in; sign-out completes within 10 s. |
| 8. Python solved-state sync (**simulated**) | 9/9: the two-device merge is additive and idempotent. |
| 9. Screenshots | 56 QA shots (14 routes × 1440/390 × light/dark), compared with live. Every page hydrated; no page errors, no horizontal scroll, no regression. Every difference is intended. |
| 10. Trailing slashes | Slashless paths serve their own prerendered page. A trailing slash redirects: 308 on serve-dist, 307 on Cloudflare (`drop-trailing-slash`), to the same page. B's `/learn/topic/left-join` report did not reproduce; it was not a routing bug. |
| Cross-module navigation | 9/9 pass. See below. |

The 9 navigation checks:

- Start Learning goes to Day 1.
- Dashboard Continue.
- Topic page, then Assess, pre-filled.
- Question, then its Visual note.
- Dataset, then "Used in" and its lab note.
- A project reveal is recorded.
- Progress survives a reload.
- A Visual Notes book PDF downloads.
- A portfolio ZIP downloads (with seeded progress).

## 5. Bundle: before and after

Gzip level 6, the level `check:bundle` uses. "Before" is the live build at `b5d2019`, measured from the downloaded live assets.

| Asset | Before | After | Budget |
| --- | --- | --- | --- |
| Entry JS | 1,148,880 B (3.82 MB raw) | 260,005 B | 285,000 B |
| Entry CSS | 38,984 B | 42,505 B | 47,000 B |

The live entry would fail the new budget. The added CSS (+3.5 KB) comes from the new UI: the lab index, export dialog, goal choice and ambient-background rules.

First-load JS decoded per route (Chrome resource timing):

| Route | Before | After | Change |
| --- | --- | --- | --- |
| / | 4,170,756 B | 1,063,213 B | −75% |
| /daily | 4,076,132 B | 1,316,451 B | −68% |
| /questions | 4,055,384 B | 895,935 B | −78% |
| /questions/q01-product-revenue | 4,780,928 B | 1,942,633 B | −59% |
| /practice/python | 4,055,384 B | 1,201,960 B | −70% |
| /visual-notes | 4,165,304 B | 980,748 B | −76% |
| /projects-lab | 4,055,384 B | 1,113,160 B | −73% |
| /dashboard | 4,147,796 B | 1,014,283 B | −76% |

`grep -rli "axe-core|axe\.run|AxeBuilder"` over the built assets finds nothing. The owner's condition holds: the dev-only dependency adds nothing to the production bundle.

Visual Notes exports:

- 3-note book: 68 pages, 653 KB, 2.3 s.
- 5-note ZIP: 1.0 MB, 2.9 s.
- All 338 notes: 9 parts, 1,821 pages, 12.7 MB, 131.5 s. The main-thread heap peaked at 63 MB; the PDF worker was not measured.

## 6. Accessibility

- axe-core 4.10.3, through `@axe-core/playwright`, ran on 12 key pages at desktop and mobile: home, Daily, Day 1, questions, q01, Python, a Python exercise, Visual Notes, Projects Lab, dashboard, Theme Studio and Motion Studio.
- **0 violations of any impact.** The JSON results are kept in `docs/audit-master/qa/axe/` (24 files).
- axe also reported 34 "incomplete" results, which need a manual check. They were not reviewed one by one.
- Also fixed:
  - the step-bar play glyph contrast (it was 2.06:1);
  - the help "?" buttons, now 24 px;
  - the /questions checkboxes;
  - the home link targets.
- Not fixed: the Daily heatmap ticks (13 px pitch, pointer-only, `aria-hidden`). That needs a design decision.
- Reduced motion is respected: OS setting, Studio "reduced", and now "minimal" for note drawing and chart animation.

## 7. Screenshots

- Curated set, 26 PNGs: `docs/audit-master/qa/screenshots/`. 13 routes, each at 1440 light and 390 dark: home, dashboard, Day 1, questions, q01, Python, Visual Notes, lab HR note, Projects Lab, a project, `/lab`, career and Theme Studio.
- Full set of 56 QA shots, 28 live shots and comparison sheets: `/private/tmp/claude-501/s/043377805808/scratchpad/mF/final/`. This is scratch space and may be cleared.
- Visible on first visit: the onboarding card still covers the lower half of a phone screen on hub pages, for example Projects Lab at 390 px. It is skippable and shows once. On work pages it is a one-line strip (C-15).

## 8. Supabase verification status

**Real Supabase synchronisation is NOT verified.** No staging results exist.

- **Simulated (mocked Supabase), run and passing:**
  - sign-out safety: 11 tests;
  - Python solved-state merge: 9 tests;
  - the existing sync, queue and progress unit tests.
- **Real staging: none.** `siteSupabaseSyncLive.test.ts` (6 tests) skips without `SUPABASE_STAGING_URL` and `SUPABASE_STAGING_ANON_KEY`.
- The gate is [SUPABASE_STAGING_VERIFICATION_CHECKLIST.md](SUPABASE_STAGING_VERIFICATION_CHECKLIST.md). Each step has setup, action, expected result and a blank "Result (staging)" column. It covers:
  - authentication;
  - SQL progress sync;
  - Python solved-state sync;
  - conflict resolution;
  - reload and cross-session persistence;
  - sign-out during pending sync;
  - network failure and retry;
  - data integrity and duplicates.

## 9. Known limitations

- **Client-side grading.** Project solutions are no longer in the page data, but they are fetched on reveal or check, so a determined learner can still obtain them. SQL question solutions (Phase 5 H-07) remain in the question page data.
- **Partly fixed:**
  - B-03: duplicate destinations are clarified and older labs moved under "More"; the routes are kept.
  - B-12: the visualizer nav label only; the page is do-not-touch.
  - B-13: keyboard access for the "More" rows.
  - D-06: Python "common mistakes" has no verified source to extend from.
  - E-17: Phase 6 labs are not in the role planner.
  - E-18: there is no expected-output test for the older 12 projects, and no capstone prose.
  - F-08: the Daily ticks.
  - F-12: parallax and 2.5D tilt are not built. Expressive is distinct through an opt-in ambient background.
- **Not done:**
  - A-13: counts ignore admin overrides.
  - A-14: search does not index projects, cases, datasets or Visual Notes.
  - C-12: passing a Daily exercise does not count as a mastery solve. This is by design.
  - C-09: `/assessments` results do not reach the event log. This is an owner decision.
- **Browsers:** Firefox and WebKit not run. Chrome only (desktop 1440 and mobile 390 emulation).
- **Local QA build:** it has no `VITE_SUPABASE_*`, so Sign in does not render in it. CI provides these at deploy.
- **Question data:** the fixes to q06, q16, q51 and q52 were made in `public/data`. The sibling source repo `northwind-sql-practice` needs the same edits, or a rebuild will restore the old text.

## 10. Remaining release blockers and owner decisions

Blockers before a release is called fully verified:

1. **F-05 (owner):** run the Supabase staging checklist on a staging project.
2. **Owner approval** to commit, push and deploy this branch.

Open owner decisions (none blocks the code):

- Any override of defaults D1–D13 (listed in the audit).
- q15–q17 titles say "correlated", but the queries are not correlated.
- Should ruled paper be the default Visual Notes background?
- Daily heatmap tick size.
- Capstone prose (E Q2).
- `/assessments` results into the learner model (C-09).
- Apply the question-data fixes in `northwind-sql-practice`.
- Supabase migrations 013 and 014, carried over from earlier phases.

## 11. Recommended next steps

1. Review this report, the audit and the screenshots. Then approve or adjust the defaults.
2. On approval:
   - commit on `master/product-polish`;
   - fast-forward `main`;
   - watch the deploy run (CI runs tsc, lint, vitest, the registry and bundle checks, and the prerender);
   - live-verify the key routes, `/login`, and the console.
3. Run the Supabase staging checklist and record its results in the checklist.
4. Run Firefox and WebKit e2e, and the manual review of the axe "incomplete" items.
5. Upstream the question-data fixes to `northwind-sql-practice`.

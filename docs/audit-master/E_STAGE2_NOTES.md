# Agent E, stage 2 notes

These notes cover Projects, portfolio, labs and career. Worktree: `sql-practice-platform-master`. I made no commit and no stash.

## Log

(Entries are added as the work lands. Each one gives the finding id, the files, the commands I ran and their results.)

### E-01 / D9: solutions out of the prerendered page data

- **`lib/projects.ts`:**
  - `redactTask` and `publicProject` blank the SQL and Python `solution`, drop the Python `hidden` and `explanation` (setting `redacted: true`), and set decision `answer: -1` and `why: []`.
  - `isRedactedTask` detects a redacted task.
  - `loadFullProject(slug)` loads only that project's Markdown chunk; the file name equals the slug, checked by a test.
- **`routes.tsx`, guest edit (one block, re-read first):** the `/projects-lab/:slug` loader returns `publicProject(project)`. It uses `await import("./lib/projects")` so the import line stays untouched.
- **`scripts/build-site.mjs`:** not touched. The page data is the loader result, so no edit was needed there.
- **`pages/ProjectsPages.tsx`:**
  - `ProjectPage.getFull()` fetches the full project once, on demand, and a failed fetch can be retried.
  - `SolutionReveal` fetches the solution when opened.
  - `DecisionBlock` fetches the answer on the first pick.
  - A Python task fetches its hidden tests when its panel is within 400px of the viewport (IntersectionObserver). Until then the workspace's Check button is disabled with "Loading the checks…", because `PythonWorkspace` already handles `redacted`.
  - SQL `check` queries stay in the page data, because the browser needs them to grade.
- **Documented limit:** grading runs on the client. A determined learner can still read the answers in the lazily loaded JavaScript chunk. They are no longer in view-source or in the page data, and every in-app reveal is recorded. SQL question solutions (Phase 5 H-07) are unchanged, per D9.
- **Tests:**
  - New `src/test/siteProjectPageData.test.ts`:
    - It renders `/projects-lab/<slug>` with `entry-server` `render()` and builds the embedded JSON exactly as build-site does.
    - It asserts that no whole solution or hidden-test line, no decision `why` text, no `"answer":<n>` and no non-empty `"solution"` appears. This runs for sales, the retail capstone, pyspark and csv-to-postgres.
    - It asserts that a known reference line, `ROUND(100 * COALESCE(a.actual_amount, 0) / t.target_amount, 1) AS attainment_pct`, is absent.
    - It checks that every task is redacted and that `loadFullProject` equals the full project.
  - First run: 4 failed. The solution-like lines were legitimately in *other tasks' starters*, because later tasks reuse the fact build. I fixed the test to compare whole lines against all visible task fields.
  - Final run: `✓ src/test/siteProjectPageData.test.ts (7 tests)`.
  - `siteProjectSolutionGate.test.tsx`: "non-capstone: no lab event" became "one project: reveal event (E-07)". This is an intended change, with a comment in the file.

### E-07: learner-model events for all 18 projects

- **`lib/lab/record.ts`:**
  - `projectTaskRef(slug, task, capstone)` gives `cap:` for capstones and `project:` for the others. `project:` is the ref already named in `lib/learning/contract.ts`.
  - `recordProjectCheck` and `recordProjectReveal` take an optional `capstone = true`, so the old call sites and tests behave the same.
  - New `projectPassAssisted(events, ref, passedAt)` returns true when a reveal, or a failed decision attempt, comes before the stored pass.
- **`ProjectsPages.tsx`:**
  - Every check, answer and reveal records an event for every project.
  - A passed task shows an "assisted" tag when the pass was assisted.
  - The reveal confirm now always says that a pass after looking counts as assisted.
- **Bug fixed on the way:** Python task passes used to store the SQL editor's `code` state, which was the starter, as the passing code. They now store the graded `solution.py` from `onCheckResult(r, code)`. E-02 depends on this.

### E-06: design decisions are not "auto-checked"

- **`ProjectMeta`:** gains `decisions?`, and `automated` now means SQL plus Python only.
- **`summarise`:** gains `decisions` and `decisionsDone`.
- **`libraryTotals`:** gains `decisions`.
- **Live index header, after the change:** "134 tasks · 103 auto-checked · 24 design decisions".
- **Project cards** (`ProjectUi.tsx`, and `projects-motion/ProjectList.tsx`, which belongs to no agent) show "N decisions".
- **Project page:** the progress bar counts executed checks, and "d/D design decisions" is shown separately.
- **Completion rule:** unchanged. Decisions are still required.
- **Retries:** every pick is recorded, with a wrong pick as `attempt ok:false kind:"decision"`. A right answer after a wrong one passes, but `projectPassAssisted` marks it assisted. The Try again button says "a later right answer counts as assisted".
- **Test:** `siteProjectsLab.test.ts` totals were updated to automated + decisions + manual = tasks. This is intended, with a comment. Log line: `PROJECT TOTALS projects=18 tasks=134 automated=103 decisions=24 manual=7`.
- **Note for A:** the figure is now 103 auto-checked plus 24 design decisions, no longer 127.

### E-11 / D12: older labs write through the shared stores

- **`lib/lab/record.ts`:**
  - `recordOlderLabCheck(lab, id, r)` writes an `attempt` event for `guided:<lab>:<id>`, plus `completeExercise("guided:<lab>:<id>")` on a pass.
  - `recordOlderLabReveal` records a reveal.
  - `olderLabPassed(lab, lessons)` returns the union of the lesson keys and the legacy keys `sqlp.guided.dq` / `sqlp.guided.de`, which are read only and never deleted.
- **How the migration works:** old passes stay visible through this read-time union. They are not copied into progress, because `completeExercise` stamps today's date as an active day, which would fabricate activity.
- **No side effects on other features:** the `guided:` keys hold no `#` and no `py:` or `scenario:` prefix, so gamification and learn-path counters ignore them (checked in `lib/gamification.ts:140` and `lib/learnPaths.ts:372`).
- **`components/lab/GuidedWorkspace.tsx`** (`/dq-exercises`, `/de-scenarios`): it reads done through `olderLabPassed` and records every check (not a start failure or Stop) and every reveal of the worked solution.
- **`components/lab/SchemaDesignWorkspace.tsx`:** design checks and the 1NF/decompose checks record `guided:schema:<id>`, and the worked solution records a reveal.
- **Tests:** `TZ=UTC npx vitest run src/test/siteGuidedHydration.test.tsx src/test/siteGuidedLabs.test.ts src/test/siteGuidedQuery.test.ts` gave `Tests 36 passed (36)`.
- **Not changed:** `/debug-lab` (`pages/DebugLabPage.tsx`, which is not in my ownership) already uses `completeExercise("debug:<id>")`. `/etl-builder` and `/dag-simulator` are ungraded sandboxes and record nothing.

### E-02..E-05, E-08..E-10, D8: an honest portfolio export

- **`lib/portfolioExport.ts`:**
  - Each passed SQL or Python step is written as its own file (`NN-<task>.sql|py`), with a header comment. The untouched starter is never exported (E-02).
  - The project README reads "Business problem" *or* "Problem statement" (E-03). It lists only the decisions the learner answered.
  - Status is one of "Completed (verified by checks)", "Completed (self-checked)" or "Completed (reviewer approved)" (`portfolioStatus`). Assisted steps are marked "assisted" (E-04).
  - The root README has "Projects: completed" and "Projects: in progress" sections. The blanket "every solution passed" line is printed only when SQL or Python work is included, and it is worded to match (E-05).
  - The Markdown blocks are joined with blank lines (E-08).
- **`pages/PortfolioExportPage.tsx`:**
  - D8: the repository defaults to private, with private access.
  - `?project=<slug>` pre-selects one project, which E-19 uses.
  - SQL items need a real practised solve that was not imported. The code comes from the visualizer's correct submit, or from `lastSql` only when the newest `sql:<n>` attempt event was ok (E-10). The event payload is not stored, so it is not used.
  - The sub-label names design decisions only when the project has them (E-19).
- **`lib/career.ts`, `pages/CareerPages.tsx` (`/portfolio`):**
  - Projects show "verified by checks" or "self-checked (manual steps not verified)".
  - A new "Lab work" section (E-09) comes from `labEvidence()`: Phase 6 lab lines plus the older guided labs, counts only.
  - The data-quality score line was removed (E-09). `Portfolio.quality` is kept as a deprecated optional field, so old callers type-check.
- **`lib/resume.ts`, `components/ResumeProjects.tsx`:** the problem-statement fallback. Decisions are not counted as automated. Assisted steps are marked from the event log.
- **Tests:** `sitePortfolioExport` 5 passed, `siteResume` 12 passed, `siteCareer` 11 passed (12 after E-17).

### E-14 / D11: readiness also shows Python, lab and project evidence

- **`lib/readiness.ts`:**
  - `pythonEvidence(events, lessons)` counts passes, and marks one assisted when a reveal or a level-2+ hint came before the first pass.
  - `projectEvidence(projects, progressOf, events)` gives completed, verified, self-checked and in-progress counts, plus assisted steps.
- **`pages/ReadinessPage.tsx`:**
  - The new section "Python, labs and projects" (`data-testid="readiness-beyond-sql"`) has three panels.
  - The SQL estimate and its label are unchanged (D11). The projects load lazily.
- **Tests:** `siteReadiness` 5 passed.

### E-12: related practice across the lab generations (every route kept)

- **New `lib/labLinks.ts`:** three groups (debugging, business SQL, data quality), each link with a one-line "how it differs". The copy has no counts.
- **New `components/lab/RelatedPractice.tsx`:** a "Related practice" strip, `data-testid="related-practice"`.
- **Inserted on** `/debug-lab`, `/lab/debug`, `/lab/cases`, `/lab/pipeline`, `/scenarios`, `/de-scenarios`, `/dq-exercises`, `/data-quality` and `/data-profiler`. The `/debug-lab` line answers A's note: B's nav desc says "the older lab; see Debugging challenges", and the page links `/lab/debug`.

### E-13: "Used in" on dataset pages

- **New `components/lab/DatasetUsedIn.tsx`:** case studies come from the case JSON `dataset` field (prerendered). Capstones come from `loadCapstoneIndex()` after mount.
- **Placement:** in `pages/DatasetDetailPage.tsx` after the head. D can add its "Visual notes" line to the same section.

### E-15: career hub completed

- **`CareerPages.tsx` TOOLS:** four cards added, for `/interview`, `/mock-interview`, `/readiness` and `/portfolio/export`.

### E-16: interview sets link their topics and notes

- **`pages/InterviewSetPages.tsx`:** "Topics in this set" (`data-testid="interview-set-topics"`) is built from the set's own questions and links `/topics/<slug>`.
- **`CareerPages.tsx` AnswerPracticePage:** "Practise this topic" links `/learn/topic/<note>`. Every note slug is a Learn topic id.
- **Mock report:** it already linked `/topics/<topic>` per revision area, so it is unchanged.

### E-17: capstones in the planner and company types; Python stage capped

- **Role paths:**
  - DA "Business scenarios": retail and customer segmentation.
  - DE "Cloud and capstone": e-commerce reporting and inventory monitoring.
  - AE "Modelling and dbt": HR workforce.
  - AE "Data quality": finance transactions.
- **Company types:** the capstones also go to product-tech, startup, services, finance and retail. Each capstone sits in at least one role path and one company type.
- **DE "Python for data":** `pythonPerCategory: 4` takes, per exercise category, the easiest 4 (Easy before Medium, never Hard). That gives at most 24 items, where it used to add all 170 (about 42 h). New export `pythonForStage`.
- **Test:** a new siteCareer case checks the capstones, the cap and the no-Hard rule. `Tests 12 passed (12)`.

### E-18: derived project outline

- **`lib/projects.ts`:** `projectOutline(project)` gives technologies and task titles by kind, plus checklist item counts. It works on the redacted copy.
- **`ProjectsPages.tsx`:** `ProjectOutlineBlock` (`data-testid="project-outline"`) shows "What this project shows" and "Completion criteria" (the exact SQL, Python, decision and checklist counts, the self-checked caveat and reviewer precedence). It appears on every project page. No Markdown was added and no prose was invented.
- **Not done:** the optional expected-output test for the older 12 projects.

### E-19: project page polish

- **Header button:** "Export Notes (PDF)" became "Export this project (README)", a link to `/portfolio/export?project=<slug>` (`data-testid="project-export"`). `/study-notes` stays in the nav.
- **Flow line:** it shows `labDatasetSlug(dataset) ?? dataset`, so "sales", not "ds-sales".
- **Export sub-label:** conditional (see above).

### Track filter param: not added

- Projects have no track field in the content. A `?track=` would need an invented project-to-track map.
- The existing `/projects-lab` params `?q=`, `?level=`, `?tech=` and `?status=` (`projectFilterFromSearch` in `lib/projectsLab.ts`) already filter it. Example: `/projects-lab?tech=Airflow`.

### E-20: search_path guard on SQL checks

- **`lib/tasks.ts`:** `runSqlTask` runs `CHECK_GUARD` (`SET LOCAL search_path = public, pg_catalog;`) between the learner's SQL and the check. It sits inside the runner's rolled-back transaction.
- **Why pg_temp is left implicit:** a first try listed `pg_temp` last, and 6 capstone tests failed. Their checks fingerprint the source tables and must still see, and name, a temporary shadow table ("changed the source tables").
- **Test:** a new siteTasks case covers a learner `SET search_path = fake, public` with a full shadow table, which now fails. A TEMP table the check reads still passes.
- **Runs (DAILY_PYTHON):**
  - `siteTasks` plus `siteGuidedLabs` plus `siteGuidedQuery`: 45 passed. siteTasks runs every project's reference SQL.
  - `siteLabCapstones` plus `siteTasks`: 56 passed.

### Older labs: test

- **New `src/test/siteLabLinks.test.tsx`, 7 passed. It covers:**
  - labLinks: routes exist, there are no counts and no self-link, and RelatedPractice renders.
  - `casesForDataset`.
  - capstone dataset mapping.
  - `projectOutline` for all 18 projects.
  - `recordOlderLabCheck`/`Reveal` events and lesson keys.
  - legacy `sqlp.guided.de` read without rewrite.

## Guest edits (each one contiguous block, re-read right before editing)

- `routes.tsx` (F): the `/projects-lab/:slug` loader block (E-01). Confirmed still present after F's lazy-routes rewrite.
- One import plus one `<RelatedPractice …/>` line each in `pages/ScenarioPages.tsx`, `DataQualityPage.tsx`, `DebugLabPage.tsx`, `DataProfilerPage.tsx`, `LabCasesPage.tsx`, `LabDebugIndexPage.tsx`, `LabPipelinePage.tsx` and `GuidedLabPages.tsx`.
- `components/projects-motion/ProjectList.tsx` (no owner): the decisions count on the card.
- `pages/DatasetDetailPage.tsx`: the `DatasetUsedIn` import and line. This file is assigned to me for "Used in".

## Final verification (2026-12-06)

- **`npx tsc --noEmit -p tsconfig.json`:** no output (clean).
- **`npx eslint`** on all 40 changed or new files: no problems.
- **`DAILY_PYTHON=… TZ=UTC npx vitest run --poolOptions.threads.maxThreads=2`** on 16 files gave `Test Files 16 passed`, `Tests 176 passed`. The files: siteCareer, siteDatasets, siteGuidedHydration, siteLabIntegration, sitePortfolioExport, siteProjectPageData, siteProjectSolutionGate, siteProjectStatus, siteProjectsLab, siteProjectsMotionModel, siteProjectsMotionView, siteReadiness, siteResume, siteSanityAudit, siteLabLinks and siteIconAndMotionUi.
- **Separately:** siteLabCapstones plus siteTasks gave 56 passed, and siteGuidedLabs plus siteGuidedQuery plus siteTasks gave 45 passed.
- **Not run:** no build and no Playwright, so there is no private dist to clean up.

## Notes for other agents

- **A (counts):** projects are 18 · 134 tasks · **103 auto-checked** · 24 design decisions · 7 manual. The figure is no longer 127.
- **B (nav):** the `/debug-lab` desc and the page line now agree. There is no `?track=`; use `?tech=` / `?level=` / `?status=` / `?q=` on `/projects-lab`.
- **D:** add the "Visual notes" line inside `DatasetUsedIn`, or right after it on `DatasetDetailPage`. The project page no longer links `/study-notes`.
- **F:** the `CHECK_GUARD` statement is a SQL `SET`. Project and guided runs pass no policy, so it is allowed. If a policy is ever added to those runs, grant `set:search_path`.

## What is left

- The E-18 optional expected-output test for the older 12 projects (their "Expected output" figures are still unverified).
- E-18 prose sections for capstones (owner question Q2). Nothing was invented.
- No render test for the four new career hub cards, the interview set topics list or the outline block markup. The logic behind them is tested.
- The client-grading limit stays, as documented under E-01.
- No live or deployed check: nothing was committed or deployed.

# E findings: Projects Lab, Labs, Portfolio and Career readiness

Agent E, stage 1 (read-only audit), 2026-12-06. Worktree `sql-practice-platform-master` at `b5d2019`. I edited no source file and made no commit.

## How I checked

- **Code:** I read the following files in full:
  - `lib/projects.ts`, `lib/projectsLab.ts`, `pages/ProjectsPages.tsx`, `lib/tasks.ts`
  - `lib/portfolioExport.ts`, `lib/resume.ts`, `pages/PortfolioExportPage.tsx`
  - `pages/CareerPages.tsx`, `lib/career.ts`, `lib/readiness.ts`, `pages/ReadinessPage.tsx`
  - `pages/InterviewSetPages.tsx`, `lib/mock.ts`, `lib/lab/record.ts`, `lib/navigation.ts` (Labs, Projects and Career groups)
  - the lab page wrappers

  I also read all 18 project Markdown files. They were parsed with a node one-liner, which listed their headings and task types.
- **Tests:** I ran `TZ=UTC npx vitest run src/test/siteProjectStatus.test.ts src/test/sitePortfolioExport.test.ts src/test/siteResume.test.tsx src/test/siteReadiness.test.ts src/test/siteCareer.test.ts src/test/siteProjectsLab.test.ts --poolOptions.threads.maxThreads=2`. The result was `Test Files 6 passed (6)`, `Tests 55 passed (55)`, with the log line `PROJECT TOTALS projects=18 tasks=134 automated=127 manual=7`.
- **Live site (anonymous, read-only):** I used Playwright from `frontend/` (channel chrome, service workers blocked).
  - **Survey:** 29 routes at widths 1440 and 390. Every route returned 200, except `/lab`, which returned 404 (see E-15). No route overflowed horizontally at 390 (`scrollWidth - innerWidth = 0` everywhere). There were no console errors. Visiting a page wrote no project, guided or progress keys to localStorage.
  - **Project check, end to end (`sales-analytics-pipeline`):**
    - On open, the status was `Not started` and `sqlp.project.sales-analytics-pipeline` was `null`.
    - Check on the starter gave `Check did not pass | column "region_id" does not exist`.
    - I seeded the reference SQL as the editor code (stored code, `passed:false`) and pressed Check. The result was `fact-order-lines passed= true msg= Check passed. 2075ms`. `monthly-revenue`, `rep-attainment` and `top-products-region` were also `PASSED`.
  - **Capstone check:** `capstone-retail-analytics extract-order-lines passed= true msg= Check passed. 1545ms`. One learner-model event was written: `{"ref":"cap:capstone-retail-analytics#extract-order-lines","t":"attempt","ok":true,...}`.
  - **Decision task:** I answered wrong, pressed "Try again" and then picked the right option. The stored result was `{"passed":true,...,"message":"Good choice."}` (see E-06).
  - **Portfolio export:** I selected 2 in-progress projects and downloaded `dataforge-portfolio.zip`. It holds 3 files: `README.md` and `projects/<slug>/README.md` ×2. I read them; see E-02, E-03, E-04, E-05.
  - Screenshots are in `/private/tmp/claude-501/s/043377805808/scratchpad/mE/`, for example `e2e-export-1440.png`, `e2e-portfolio-1440.png`, `390_capstone-progress.png` and `1440_projects-lab_capstone-retail-analytics.png`. The exported ZIP is `/private/tmp/claude-501/s/043377805808/scratchpad/mE/portfolio-export.zip`.

## Per-project elements

Key:
- Y = present.
- P = partial.
- N = missing.
- "Steps" counts the tasks as SQL / Python / decision / checklist.
- "Skills" means a section that names the skills shown. The older projects have "Learning objectives", which state intent, not evidence.
- "Completion" means project-specific completion criteria. Every page also shows the generic `COMPLETION_RULE` (`lib/projects.ts:96`).
- "Summary" is the closing section. Its word count is in brackets.

| Project | Business problem | Requirements | Dataset | Architecture (mermaid) | Steps (S/Py/D/C) | Expected outputs | Skills | Completion | Summary | Honest completion |
|---|---|---|---|---|---|---|---|---|---|---|
| csv-to-postgres-etl | Y | P (inside the problem and tasks) | Y (sales) | Y | 3/2/2/1 | Y (not test-verified) | P (objectives) | P (generic) | Y, thin (33) | Self-checkable via checklist |
| python-data-cleaning | Y | P | Y (hr) | Y | 2/3/2/0 | Y (untested) | P | P | thin (21) | Automated only |
| hr-analytics-warehouse | Y | P | Y (hr) | Y | 4/1/2/0 | Y (untested) | P | P | thin (30) | Automated only |
| sales-analytics-pipeline | Y | P | Y (sales) | Y | 4/1/2/1 | Y (untested) | P | P | thin (21) | Checklist self-check |
| data-validation-pipeline | Y | P | Y (inventory) | Y | 3/2/2/0 | Y (untested) | P | P | thin (23) | Automated only |
| incremental-loading | Y | P | Y (banking) | Y | 4/1/2/0 | Y (untested) | P | P | thin (18) | Automated only |
| rest-api-to-postgres | Y | P | Y (northwind) | Y | 3/3/2/1 | Y (untested) | P | P | thin (19) | Checklist self-check |
| star-schema-warehouse | Y | P | Y (ecommerce) | Y | 5/1/2/0 | Y (untested) | P | P | thin (24) | Automated only |
| airflow-etl-pipeline | Y | P | Y (sales) | Y | 2/3/2/1 | Y (untested) | P | P | thin (22) | Checklist ("Run the DAG in Airflow") self-check |
| dbt-analytics-project | Y | P | Y (northwind) | Y | 4/1/2/1 | Y (untested) | P | P | thin (24) | Checklist ("Run the real dbt project") self-check |
| end-to-end-pipeline | Y | P | Y (banking) | Y | 3/2/2/1 | Y (untested) | P | P | thin (25) | Checklist self-check |
| pyspark-transformation | Y | P | Y (ecommerce) | Y | 1/3/2/1 | Y (untested) | P | P | thin (29) | Checklist ("Run it on Spark") self-check |
| capstone-retail-analytics | Y ("Problem statement") | Y (business + technical) | Y (`ds-sales`, linked) | Y | 6/1/0/0 | Y (test-verified) | N | Y (summary paragraph) | P: process note (62) pointing to the learner's own `report_summary` view | Executed checks only |
| capstone-hr-workforce | Y | Y | Y | Y | 6/1/0/0 | Y (verified) | N | Y | P (62) | Executed only |
| capstone-customer-segmentation | Y | Y | Y | Y | 6/1/0/0 | Y (verified) | N | Y | P (62) | Executed only |
| capstone-ecommerce-reporting | Y | Y | Y | Y | 6/1/0/0 | Y (verified) | N | Y | P (62) | Executed only |
| capstone-inventory-monitoring | Y | Y | Y | Y | 6/1/0/0 | Y (verified) | N | Y | P (62) | Executed only |
| capstone-finance-transactions | Y | Y | Y | Y | 6/1/0/0 | Y (verified) | N | Y | P (62) | Executed only |

Other sections:
- The 12 older projects also have "Design decisions", "Common mistakes" and "Interview discussion questions".
- The 6 capstones have none of these three sections.

The two families use different headings ("Business problem" vs "Problem statement", "Summary" vs "Your project summary"). That difference breaks the portfolio README and the resume text for capstones (E-03).

## Findings

| ID | Module | Severity | Finding | Evidence | Root cause | Recommended fix | Files | Effort | Overlaps |
|---|---|---|---|---|---|---|---|---|---|
| E-01 | Projects: honest completion | High | Reference solutions, hidden Python tests and decision answers for every project, capstones included, are in the prerendered HTML (the hydration JSON). The Phase 6 claim "reference is not in the server HTML" holds only for the rendered DOM. A learner can copy a solution from view-source, and no `reveal` event is recorded, so the pass counts as unassisted. | `curl …/projects-lab/sales-analytics-pipeline` contains `"solution":"CREATE TABLE fact_order_lines AS…`. `…/capstone-retail-analytics` contains `"solution":"CREATE TABLE stg_order_lines (` and `"hidden":"clean = pd.DataFrame({`. `"answer":1` and `"why":[` are also present. `siteProjectSolutionGate.test.tsx:36` checks only the rendered lines. | The `/projects-lab/:slug` loader returns the full `Project.tasks`. Python practice redacts its tasks (`PythonTask.redacted`, PY-015); projects do not. | Redact `solution`, `hidden`, `explanation`, `answer` and `why` from the route data. Load the full task on the client (lazy `loadProject`) for Run, Check and Show solution, the way `loadExerciseTask` does. Extend the gate test to search the whole HTML string, including the data script. | `routes.tsx` (projects-lab loader only), `lib/projects.ts`, `pages/ProjectsPages.tsx`, `src/test/siteProjectSolutionGate.test.tsx` | M | F (security/perf; route data size) |
| E-02 | Portfolio export | High | Project READMEs contain no technical evidence. "Work completed" is a list of checkboxes. The learner's passing SQL and Python, which is stored in `ProjectProgress.tasks[id].code`, is not exported. Expected outputs, dataset and dates are also missing. | The live ZIP `projects/sales-analytics-pipeline/README.md` contains only the description, status, business problem, mermaid diagram, `- [x] Build fact_order_lines` and design decisions. Code: `lib/portfolioExport.ts:26-44`. | `projectReadme` takes no task code, and `ExportProject` carries only `tasksPassed` ids. | Export `projects/<slug>/<nn>-<task>.sql` or `.py` with the learner's passing code for each passed task, plus `check: passed <date>`. Add "Dataset", "Expected outputs" and "Outcome (n/N checks, self-checked or reviewer-approved)" sections, and link the task files from the README. | `lib/portfolioExport.ts`, `pages/PortfolioExportPage.tsx`, `src/test/sitePortfolioExport.test.ts` | M | none |
| E-03 | Portfolio export, resume | High | Capstone READMEs lose the business problem, because the code looks for `## Business problem` and capstones use `## Problem statement`. The resume falls back to the one-line description. | The live ZIP `projects/capstone-retail-analytics/README.md` has no problem section. `lib/portfolioExport.ts:34` (`sections["Business problem"]`), `lib/resume.ts:42` (regex `Business problem`). | Heading names differ between the two project families. | Accept both headings (`Business problem` and `Problem statement`) in both places. Also bring over "Business requirements" for capstones. Do not rename content headings, because `siteLabCapstones.test.ts:78` pins them. | `lib/portfolioExport.ts`, `lib/resume.ts` | S | none |
| E-04 | Portfolio export | High | The export claims "Every solution here passed its checks on DataForge", but it lets the learner include **In progress** projects, including ones with 0 checks passed. It also lists every **design decision with the correct answer**, even ones the learner never answered, as if they were the learner's decisions. | The live ZIP README contains that sentence and `- [Sales analytics pipeline](…) · In progress`. The sales README lists both decisions after storage was cleared and neither decision was answered. Code: `PortfolioExportPage.tsx:60-64` (only "Not started" is excluded) and `portfolioExport.ts:30,41`. | The selection filter uses `status !== "Not started"`. Decisions are read from the content, not from the progress record. | List only the decisions with `progress.tasks[d.id].passed`. Group projects into "Completed" and "In progress (n/N checks)", and reword the top claim to cover only the solutions. Either pre-select only Completed projects, or label in-progress ones clearly in the README. | `lib/portfolioExport.ts`, `pages/PortfolioExportPage.tsx` | S | none |
| E-05 | Portfolio export | Medium | Markdown formatting: `.filter(Boolean)` removes the blank-line separators, so the heading, description and `**Status:**` run together, and the description and status merge into one paragraph on GitHub. | Live README: `# Capstone…\nBuild a tested…\n**Status:** In progress…\n## Architecture`. Code: `portfolioExport.ts:44`. | Empty strings used as spacers are filtered out along with the optional sections. | Filter only the optional sections, and join the blocks with `\n\n`. | `lib/portfolioExport.ts` | S | none |
| E-06 | Projects: decision tasks | Medium | Decision tasks count as "automated checks" (127 "auto-checked" in the header). They allow unlimited "Try again", and the answer is in the page data (E-01). Picking options until one is right records a pass, and the resume then lists `Choosing the fact grain (Design decision)` as verified work. | Live: after a wrong pick, "Try again" and the right pick, the stored result was `"passed":true`. The resume card on `/portfolio` showed `- Choosing the fact grain (Design decision)` and `5 of 7 automated checks`. Code: `ProjectsPages.tsx:440-466`, `lib/resume.ts:62`. | The first answer is not kept, and decisions are treated like executed checks. | Record the **first** answer as the result. A retry may show the reasoning but must not turn a fail into a pass, unless the learner chooses "retry for practice", which then counts as assisted. Label the totals "SQL/Python checks" separately from "design decisions". | `pages/ProjectsPages.tsx`, `lib/projects.ts` (`withTaskResult` or a decision rule), `lib/projectsLab.ts` (`libraryTotals` labels), `lib/resume.ts` | S | A (the "127 auto-checked" figure) |
| E-07 | Projects: learner model | High | The 12 older projects write no learner-model events. Only capstones call `recordProjectCheck` and `recordProjectReveal`. The `lib/learning/contract.ts:38` comment says `"project:<slug>#<taskId>"` is an existing ref, but nothing emits it. Solution reveals on older projects record nothing, so a pass after a reveal counts in full. | `ProjectsPages.tsx:160` (`if (labDatasetSlug(project.dataset)) recordProjectCheck…`). Live: after "Show a solution" on `sales-analytics-pipeline`, there were `0` events. The confirm text omits "counts as assisted" for older projects. `grep 'project:'` found no emitter. | The Phase 6 hook was limited to `ds-*` datasets. | Record attempt and reveal events for every project task: `project:<slug>#<task>` for older projects, keeping `cap:` for capstones. Mark a pass after a reveal as assisted, and show "assisted" on the task, in the portfolio and in the resume. | `pages/ProjectsPages.tsx`, `lib/lab/record.ts` (or a sibling `lib/projectEvents.ts`), `lib/projects.ts` (assisted flag, additive) | M | C (learner model and revision loop) |
| E-08 | Portfolio | Medium | "Projects completed" and the export `**Status:** Completed` do not separate **self-checked** completion (checklist ticks such as "Run it on Spark" or "Run the DAG in Airflow") from executed or reviewer-approved completion. `isSelfChecked` exists but is used only on the project page. | `CareerPages.tsx:336-343,427`; `portfolioExport.ts:32`; `lib/projects.ts:150`. 7 projects have a checklist (test log `manual=7`). | The portfolio reads only `projectStatus`. | Carry `selfChecked` into `PortfolioProject`, `ExportProject` and `portfolioMarkdown`, and render "Completed (self-checked)". | `lib/career.ts`, `pages/CareerPages.tsx`, `lib/portfolioExport.ts`, `pages/PortfolioExportPage.tsx` | S | none |
| E-09 | Portfolio | Medium | The portfolio ignores most real evidence: Phase 6 lab passes (`case:`, `debug:`, `pipe:` events), `/dq-exercises` and `/de-scenarios` passes, schema-designer exercises, and Daily Learning. It does show "Data quality on X: best N%". That figure is the **dataset's** rule pass rate, not a learner achievement: one trivial rule gives 100%. | `CareerPages.tsx:328-375` (only SQL, notes, projects, `py:` and `scenario:` lessons, mocks, answers and `getRuns`). `lib/dataQuality.ts:184-191` (score = mean rule pass rate). `lib/lab/activity.ts` already summarises the lab lines. | The portfolio predates Phase 6 and was never extended. | Add a "Lab work" block from `lib/lab/activity.ts` (cases, debug, pipeline, capstones passed). Add guided DQ/DE counts once E-11 lands. Replace the DQ score line with "N data-quality rule runs on X" (activity), or drop it. | `pages/CareerPages.tsx`, `lib/career.ts` | M | C (Daily evidence) |
| E-10 | Portfolio export | Medium | Exported SQL can be the wrong query. When no correct `submit` exists in viz history, the code falls back to `progress.lastSql`, which is overwritten on **every** submit, including later wrong ones. The export also includes imported solves (`solvedAt && !practiced`), which the portfolio page itself excludes. | `PortfolioExportPage.tsx:51-55`; `lib/progress.ts:313` ("Every submit, not only correct ones"); `CareerPages.tsx:331-333` vs the export filter. | The fallback exists for old records, and the export has no `practiced` filter. | Drop the `lastSql` fallback, or use it only when the latest submit was correct. Exclude imported, unpracticed solves, or label them. | `pages/PortfolioExportPage.tsx` | S | C (progress semantics) |
| E-11 | Labs: evidence and persistence | High | Several older tools keep no shared progress, which makes them dead ends for the learner model, portfolio, readiness and sync:<br>- `/dq-exercises` (14 exercises) and `/de-scenarios` (10 scenarios) store passes only in `localStorage` `sqlp.guided.dq` / `sqlp.guided.de`. They are not in the progress store, not synced and not counted anywhere.<br>- `/schema-designer` grades 14 design exercises but persists no pass at all.<br>- `/etl-builder` and `/dag-simulator` are ungraded sandboxes. That is fine, but they are labelled like the graded labs. | `components/lab/GuidedWorkspace.tsx:13-14`, `pages/GuidedLabPages.tsx:14,24`, `components/lab/SchemaDesignWorkspace.tsx:17-36` (state only), `lib/lab/designExercises.ts` (14 ids). | These tools were built before the learning-event contract. | On a pass, call `completeExercise("guided:dq:<id>")` and `"guided:de:<id>"`, plus an attempt event. Keep reading the old keys and migrate them additively once, without deleting. Persist schema-designer passes the same way. Mark ETL builder and DAG simulator as "sandbox (not graded)" in their intro. | `components/lab/GuidedWorkspace.tsx`, `components/lab/SchemaDesignWorkspace.tsx`, `pages/EtlBuilderPage.tsx`, `pages/DagSimulatorPage.tsx` (intro text only) | M | C (learner model), F (sync, storage keys) |
| E-12 | Labs: duplication | Medium | Three parallel generations of the same skills, with no links between them:<br>- **Debugging:** `/debug-lab` (9 Python pipeline bugs, `progress.lessons debug:<id>`) and `/lab/debug` (30 SQL and Python challenges, `debug:<id>` **events**). The same `debug:` prefix lives in two stores.<br>- **Business SQL:** `/scenarios` (16, older datasets), `/lab/cases` (14, lab datasets) and `/de-scenarios` (10 pipeline scenarios). Topics repeat: duplicate orders, payments and transactions; reconciliation; incremental loads.<br>- **Data quality:** `/data-quality` (a rule builder on a dataset), `/dq-exercises` (graded) and `/data-profiler` (CSV profiling). These are complementary but unexplained.<br>None of these pages links to its counterpart. | Live prerendered `href`s: `/debug-lab`, `/de-scenarios`, `/dq-exercises` and `/data-quality` link only to the global nav. `/lab/debug` links only to `/mistakes` and datasets. `/scenarios` is in the Practice nav group, `/lab/cases` in Labs (`lib/navigation.ts:62,80`). Ids: `content/debug/scenarios.json` (9), `content/debug/*.json` (30), `content/scenarios/*.md` (16), `content/cases/*.json` (14). | Each phase added a new tool beside the old one. | Keep every route. Add a short "Related practice" strip on each page that links its counterparts and says how they differ ("guided, small data" vs "realistic dataset, reference-checked"). Make `/lab/debug` the primary debugging entry and introduce `/debug-lab` as "Pipeline debugging (Python, guided)". In the Labs nav, order Phase 6 first and the sandboxes last. Use one shared component and a link table (no content changes). | new `components/lab/RelatedPractice.tsx`, `lib/labLinks.ts`; one line each in `pages/DebugLabPage.tsx`, `LabDebugIndexPage.tsx`, `ScenarioPages.tsx`, `LabCasesPage.tsx`, `GuidedLabPages.tsx`, `DataQualityPage.tsx`, `DataProfilerPage.tsx` | M | B (Labs nav grouping and order) |
| E-13 | Datasets ↔ projects/cases | Medium | Dataset detail pages do not link to the capstone or the case studies that use them. Capstones and cases link to the dataset, but not the other way round. | Live `/datasets/sales`: in-content links only to `/datasets`. `/projects-lab/capstone-retail-analytics` appears only through the global nav. `components/lab6/datasets/*` contains no `projects-lab` or `lab/cases/` link. | No reverse index exists. | On `/datasets/<slug>`, add "Used in": the capstone(s) whose `dataset: ds-<slug>`, and cases with `dataset === slug`. Derive the list from the existing indexes, not by hand. | `components/lab6/datasets/DatasetRoutes.tsx` (or `DatasetHead.tsx`), `lib/projects.ts` (index helper) | S | none |
| E-14 | Career: readiness | High | `/readiness` is labelled "Interview readiness" in the Career nav, but it is computed from **SQL questions only**:<br>- Python, pandas, data engineering notes, projects, labs, Daily and the Phase 5 learner model (`lib/learning`) are ignored.<br>- Mock interviews are shown but not weighted.<br>- `/mock-interview` is SQL-only too.<br>The score is evidence-based, but it is not a data-engineering readiness score. | `lib/readiness.ts:61-150` (topics are SQL `Topic[]`, evidence is `p.questions`). `ReadinessPage.tsx:72` shows "SQL interview readiness by topic" in the meta description. The H1 is "Interview readiness". | Readiness was written before Python, the labs and the learner model existed. | Keep the SQL estimate unchanged. Add separate, clearly labelled evidence panels from existing models: Python (pyPractice stats), data engineering (lab activity and capstones), and projects (Completed, executed vs self-checked). Do not blend them into one number. Retitle it "SQL interview readiness", plus a "Data engineering evidence" section. | `lib/readiness.ts` (additive), `pages/ReadinessPage.tsx` | M | C (learner model), A (labels) |
| E-15 | Career: hub and linking | Medium | The `/career` hub lists only 4 tools: planner, companies, answers and portfolio. It omits Mock interview, Interview readiness, Interview sets and Portfolio export. `/interview` sits under Practice in the nav, not Career. Lab breadcrumbs show a "Lab" crumb, but `/lab` returns 404. | `CareerPages.tsx:43-48` (`TOOLS`); `lib/navigation.ts:65,104-115`. Live `/lab` returned status 404, "Page not found". | The hub was not updated as tools were added. | Add the missing tool cards to `TOOLS`. Either make the "Lab" crumb unlinked text (it is unlinked now) or point it at `/datasets`. A new `/lab` route would be B's call. | `pages/CareerPages.tsx` | S | B (nav groups, breadcrumbs, `/lab` hub) |
| E-16 | Career: interview ↔ topics/exercises | Medium | Interview sets (4 sets, about 20 SQL questions each) link only to questions. They do not link to the notes or topics they test, or to Python, data engineering or projects. Answer practice links each card back to its note, but not to any exercise. 102 of 167 notes have `questions: []`, so most data engineering interview answers lead nowhere practical. The workspace link table (`lib/workspaceLinks.ts`, topic → SQL, Python and Daily exercises) already exists and is unused here. | `InterviewSetPages.tsx:84` (only `QuestionRows`); `CareerPages.tsx:293` (only a note link); `grep -L '^questions: \[[^]]' content/notes` gives 102. | Career content predates the workspace link registry. | In Answer practice, under each revealed model answer, show "Practise this" from `topicExercises(note.slug)` and from projects whose `prerequisites` include the note. On each interview set page, list the topics covered (from `q.topic` → `/topics/<slug>`) and the notes. Mock report: link missed questions to their topic notes. | `pages/CareerPages.tsx` (AnswerPracticePage), `pages/InterviewSetPages.tsx`, `pages/MockInterviewPage.tsx` (report links only), `lib/career.ts` | M | C (workspace links), A (set counts) |
| E-17 | Career: planner and company content | Medium | Role paths and company types never mention the 6 capstones or any Phase 6 lab (cases, debug, pipeline). The data engineer "Python for data" stage adds **all 170** Python exercises (170 × 15 min = 42.5 h) as one block. | `lib/career.ts:47-53` (projects lists only older slugs), `:83-131`, `:176` (`src.exercises.forEach`); `find content/python -name '*.md' \| wc -l` gives 170. | The paths were written before Phase 6, and the Python stage has no selection. | Add capstones to the DE and AE "capstone" stages and the matching company types (finance → `capstone-finance-transactions`, retail → `capstone-retail-analytics`, and so on). Add a planner item kind for lab items, or link the stage to `/lab/cases`. Cap the Python stage at a curated subset, for example the easy and medium exercises per category, chosen by existing difficulty metadata. | `lib/career.ts`, `pages/CareerPages.tsx` (`KIND_LABEL`), `src/test/siteCareer.test.ts` | M | A (curriculum consistency) |
| E-18 | Projects: content gaps | Medium | Gaps in the project content:<br>- The **capstones** have no skills or learning-objectives section, and none of the "Design decisions", "Common mistakes" or "Interview discussion questions" sections the older 12 have.<br>- The **older 12** have no explicit requirements section and only one-sentence summaries (18–33 words).<br>- Their "Expected output" figures are not verified by any test; only the capstone table is (`siteLabCapstones.test.ts:220`). | Heading dump (see the table above); `grep -ln "Expected output" src/test` finds only the capstone test for projects. | The two content families were written to different specs. | Add a rendered "What this project shows" block, generated from task titles, check types and technologies (no invented text). Add a "Completion criteria" block listing the exact checks. Both go on every project page, and nothing is added to the Markdown. Add a test that runs each older project's reference and compares the counts or totals stated in "Expected output". I would not write new prose sections (no invented content), except to ask the owner (Q2). | `pages/ProjectsPages.tsx`, `lib/projects.ts` (derive helpers), new `src/test/siteProjectsExpectedOutput.test.ts` | M | A (content accuracy) |
| E-19 | Projects page polish | Low | Small issues on the project page:<br>- The header shows a primary-style "Export Notes (PDF)" button linking to `/study-notes`, which exports SQL and Python problem notes, not this project.<br>- The flow line prints the raw id "Dataset: ds-sales".<br>- The export picker sub-label says "README with architecture and design decisions" for capstones, which have no decisions. | `ProjectsPages.tsx:330`, `:360` (`project.dataset`); `PortfolioExportPage.tsx:114`. Screenshot `1440_projects-lab_capstone-retail-analytics.png`. | Copy-pasted UI. | Replace the button with "Export this project (README)", a deep link to `/portfolio/export?project=<slug>` that pre-selects the project. Use `labDatasetSlug(...) ?? dataset` in the flow line. Make the sub-label conditional. | `pages/ProjectsPages.tsx`, `pages/PortfolioExportPage.tsx` | S | D (`/study-notes` entry points) |
| E-20 | Projects: SQL check robustness | Low | The learner's SQL and the check run in one script, and the check's last result row decides the outcome. A learner can change `search_path` or create objects in their own schema, and that can mislead a check that uses unqualified names. Mutant fixtures cover wrong answers, not adversarial ones. | `lib/tasks.ts:71-77` (`${body}\n${task.check}`); `lib/sqlRunner.ts:45-66` (policy, last result with fields). | Shared session for the answer and the check. | Prefix every check with `RESET search_path; SET LOCAL search_path = public, pg_catalog;` (inside the existing rolled-back transaction). Low priority. | `lib/tasks.ts` | S | F (SQL safety policy) |

## Already done

- **Opening never completes anything.** Live: visiting 29 routes wrote no project, guided or progress keys. `/projects-lab/sales-analytics-pipeline` stays `Not started` with `sqlp.project.* = null` until a check runs. `projectStatus` is derived, never stored (`lib/projects.ts:115-130`). A start failure or Stop is not an attempt (`withTaskResult`).
- **Completion uses real check results.**
  - SQL checks run on PGlite in a rolled-back transaction. Live: the starter failed with a real error (`column "region_id" does not exist`), and the reference passed in about 2 s.
  - Capstones use only executed checks (36 SQL, 6 Python), with idempotency re-run tests and `EXCEPT ALL` reconciliation (PHASE6_CAPSTONES_NOTES).
  - Live: the capstone pass wrote a `cap:` attempt event.
  - A reviewer decision overrides self-attestation, and a checklist-only project never self-completes.
- **All 18 projects have** a problem statement, dataset, mermaid architecture, executed tasks and expected outputs (table above). Nav and index counts read 18 (`lib/navigation.ts:100`; live index "18 · 134 tasks · 127 auto-checked").
- **Resume bullets** are built only from passed checks, and they keep un-exercised technologies (Airflow, dbt) out of the text as "covered" (`lib/resume.ts`). Edits stay local.
- **Portfolio page** separates imported solves from practised ones and independent solves from assisted ones, and shows reviewer approval.
- **Portfolio export** works anonymously:
  - The ZIP downloaded live.
  - GitHub push asks for the smallest scope (`public_repo` unless the learner chooses private) and confirms before creating anything.
  - Repositories are private by default in the intro, but the toggle defaults to public (see Q4).
- **Phase 6 lab** (`/datasets`, `/lab/cases`, `/lab/debug`, `/lab/pipeline`) loads at 1440 and 390 with no console errors, and records evidence through `lib/lab/record.ts` into the learner model (signal S13).
- **Readiness** is evidence-only within SQL. Imported solves are never scored, assisted solves never count as independent, and at least 3 practised questions are needed per topic.
- **Mobile:** every surveyed page shows no horizontal overflow at 390. The capstone page renders the progress bar, resume button and roadmap cleanly (`390_capstone-progress.png`).
- **Targeted tests:** 6 files, 55 tests, all passed (command above).

## Stage 2 proposal

In priority order:

1. **E-01: keep solutions out of the page.** Redact the project route data and load full tasks on the client; extend the gate test.
2. **E-04, E-03, E-05, E-02: make the portfolio export honest and useful.**
   - Include only answered decisions.
   - Make the completed vs in-progress grouping and wording honest.
   - Fix the capstone problem heading and the Markdown spacing.
   - Export each passed task's code with its check result.
3. **E-07, E-06, E-08: make completion meaningful.**
   - Add project events and assisted tracking for the older 12.
   - Grade decisions on the first answer.
   - Show self-checked completion in the portfolio.
4. **E-11: shared persistence for the guided labs.** Add additive `completeExercise` keys for `/dq-exercises`, `/de-scenarios` and schema-designer passes, plus a one-time migration that reads the old keys and never deletes them.
5. **E-09, E-10: wider and correct portfolio evidence.** Add lab activity, drop the misleading DQ score, and stop the `lastSql` fallback.
6. **E-16, E-15: link interview prep to topics and exercises.** Add "Practise this" in Answer practice, topics and notes on set pages, and the missing Career hub cards.
7. **E-14: readiness.** Keep the SQL score, and add separate Python, data engineering and project evidence panels.
8. **E-12, E-13: consolidate duplicates by linking.** Add a "Related practice" strip on the lab pages and "Used in" on the dataset pages. Every route stays.
9. **E-17, E-18, E-19, E-20:** planner and company additions, derived "What this project shows" and "Completion criteria" blocks, an expected-output test, page polish, and the `search_path` guard.

**Files I would own:**
- **Projects:**
  - `frontend/src/site/lib/projects.ts`, `lib/projectsLab.ts`, `lib/resume.ts`, `lib/portfolioExport.ts`
  - `frontend/src/site/pages/ProjectsPages.tsx`, `pages/PortfolioExportPage.tsx`
  - `frontend/src/site/components/projects/ProjectUi.tsx`, `components/ResumeProjects.tsx`
- **Career and readiness:**
  - `frontend/src/site/pages/CareerPages.tsx`, `lib/career.ts`
  - `frontend/src/site/pages/ReadinessPage.tsx`, `lib/readiness.ts`
  - `frontend/src/site/pages/InterviewSetPages.tsx`
  - `frontend/src/site/pages/MockInterviewPage.tsx` (report links only)
- **Labs:**
  - `frontend/src/site/components/lab/GuidedWorkspace.tsx`, `components/lab/SchemaDesignWorkspace.tsx`
  - `frontend/src/site/pages/GuidedLabPages.tsx`, `pages/EtlBuilderPage.tsx`, `pages/DagSimulatorPage.tsx`
  - `frontend/src/site/pages/DebugLabPage.tsx`, `pages/ScenarioPages.tsx`
  - `frontend/src/site/pages/LabCasesPage.tsx`, `pages/LabDebugIndexPage.tsx`, `pages/DataQualityPage.tsx`, `pages/DataProfilerPage.tsx` (one "Related practice" line each)
  - new `frontend/src/site/components/lab/RelatedPractice.tsx` and `frontend/src/site/lib/labLinks.ts`
  - `frontend/src/site/components/lab6/datasets/DatasetRoutes.tsx` ("Used in" block)
- **Small shared changes:**
  - `frontend/src/site/lib/lab/record.ts`: add a `recordProjectTaskEvent` beside the existing functions.
  - `frontend/src/site/routes.tsx`: only the `/projects-lab/:slug` loader.
  - `frontend/src/site/lib/tasks.ts`: only the `search_path` guard in `runSqlTask`.
- **Tests:**
  - `src/test/siteProjectSolutionGate.test.tsx`, `sitePortfolioExport.test.ts`, `siteResume.test.tsx`, `siteProjectStatus.test.ts`, `siteProjectsLab.test.ts`, `siteCareer.test.ts`, `siteReadiness.test.ts`, `siteGuidedLabs.test.ts`
  - new `siteProjectsExpectedOutput.test.ts`

**Overlaps to coordinate:**
- **B:**
  - Labs nav order and grouping (15 flat items in `lib/navigation.ts:76-93`).
  - `/interview` placement (Practice vs Career).
  - The missing Career hub entry in the nav.
  - The `/lab` breadcrumb, which leads to a 404.
  - The footer "Labs and projects" column links `/debug` (a developer diagnostics page) and lists no Phase 6 lab. I will not edit `navigation.ts` or the footer; I propose that B do it.
- **A:**
  - The "127 auto-checked" figure includes 24 design decisions (E-06).
  - The comment in `lib/learnPaths.ts:5` says "12 guided projects" (code comment only; the UI is right).
  - Interview set sizes (4 × about 20).
  - Capstones are absent from the role paths (E-17).
- **C:** learner-model refs (`project:` events, guided-lab completion keys) and the `topicExercises` reuse.
- **F:**
  - Route-data redaction (E-01), which reduces HTML size.
  - Storage-key additions and migration (E-11).
  - The `search_path` guard (E-20).
- **D:** the "Export Notes (PDF)" button on project pages points at `/study-notes` (E-19).

## Open questions for the owner

1. **Retired duplicates:** should `/debug-lab`, `/de-scenarios` and `/scenarios` stay as first-class nav entries, or be listed under their Phase 6 counterparts ("More guided practice")? Either way the routes stay.
2. **Missing capstone sections:** may capstones get short "Design decisions", "Common mistakes" and "Interview questions" sections written from their existing checks and traps (the traps named in PHASE6_CAPSTONES_NOTES)? Or should the derived "What this project shows" block be the only addition?
3. **Self-checked work:** should self-checked completion (checklist ticks for "Run it on Spark", "Run the DAG in Airflow" and similar) count toward "Projects completed" at all, or only appear as "self-checked"?
4. **GitHub repository default:** the export intro says repositories are "private by default", but the toggle defaults to public, with the public-only scope. Which default do you want?

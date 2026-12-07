# A: stage 2 notes (content registry and label fixes)

## Content registry API (for B, C, D, E)

```ts
import { CONTENT_COUNTS, DAILY_PLAN_LINE, DAILY_PLAN_SHORT, numberWord, type ContentCounts } from "../lib/contentRegistry";
// from components/*: "../../lib/contentRegistry"
CONTENT_COUNTS.sqlQuestions  // 150
```

- `frontend/src/site/lib/contentRegistry.ts`: a synchronous JSON import. It is safe in the entry bundle (registry.json is under 1 kB), in SSR and in static strings such as `navigation.ts` and help content.
- `CONTENT_COUNTS: Readonly<ContentCounts>`. Fields and their current values:
  - Daily:
    - `dailyLessons` 270: lessons that exist, all routes;
    - `dailyRecords` 270;
    - `dailyPlanDays` 180: what one learner follows;
    - `dailyCoreDays` 90;
    - `dailyPathDays` 90: each path;
    - `dailyPaths` 2.
  - SQL:
    - `sqlQuestions` 150, `sqlTopics` 16;
    - `sqlLessons` 18, `sqlLessonExercises` 61 (the free SQL course);
    - `flashcards` 150.
  - Python: `pythonExercises` 170, plus `pandasExercises` 12 and `numpyExercises` 4. These two are subsets of the 170, not additions.
  - Notes and reference:
    - `theoryNotes` 167 = `sqlNotes` 65 + `trackNotes` 102;
    - `tracks` 7, data engineering tracks only;
    - `patterns` 22, `concepts` 33;
    - `mindmaps` 17 = `sqlMindmaps` 10 + `trackMindmaps` 7.
  - Practice and career: `interviewSets` 4, `scenarios` 16.
  - Data:
    - `practiceDatabases` 6: the playground (Northwind + 5);
    - `labDatasets` 7: `/datasets`.
  - Phase 6 lab:
    - `caseStudies` 14, `caseTasks` 60;
    - `debugChallenges` 30 = `debugSql` 15 + `debugPython` 15;
    - `pipelineScenarios` 3.
  - Projects: `projects` 18, capstones included; `projectTasks` 134; `capstones` 6.
  - `visualNotes` 338. This comes from the Visual Notes registry's `listNotes()`. It was 331 at first; it became 338 once D's 7 `dataset:lab-*` notes appeared, the drift test caught the change, and I regenerated.
- `DAILY_PLAN_LINE` (D1): "180-day plan: a 90-day common curriculum, then one 90-day path (Analyst or Engineer). 270 lessons in all."
- `DAILY_PLAN_SHORT`: "180-day plan · 90-day core, then Analyst or Engineer".
- `numberWord(n, capital?)`: "six" / "Six", spelled out up to twelve; larger numbers stay as digits.
- **Regenerating.** Run `npx vite-node scripts/build-content-registry.ts` from `frontend/`. Add `--check` to only verify. `src/test/contentRegistry.test.ts` fails on drift.
  - **D, after adding notes:** run the generator, or tell the coordinator, so that `visualNotes` updates.
- Generator files:
  - `frontend/scripts/contentCounts.ts`: file counts and their rules;
  - `frontend/scripts/contentRegistryBuild.ts`: adds the Visual Notes total;
  - `frontend/scripts/build-content-registry.ts`: CLI.

## Log

### Registry (A-04, A-11)
- New files:
  - `frontend/scripts/contentCounts.ts`: file counts, with self-checks that throw. The self-checks require that paths are of equal length, that `commonDays` matches, that common + path = `totalDays`, and that every track mind map exists.
  - `frontend/scripts/contentRegistryBuild.ts`.
  - `frontend/scripts/build-content-registry.ts` (CLI, `--check`).
  - `frontend/src/site/content/registry.json` (generated, 1.0 kB).
  - `frontend/src/site/lib/contentRegistry.ts`.
  - `frontend/src/test/contentRegistry.test.ts`: 12 tests. It checks drift, and it recounts every field through the app's loaders (`CURRICULUM`/`AUTHORED_IDS`, `loadIndex`, `loadTopics`, `loadLessonSummaries`, `loadAllExercises`, `loadAllNotes` + `NOTE_CATEGORIES`, `TRACKS`, `loadAllPatterns`, `guideSlugs`, `loadAllMaps`, `loadAllSets`, `loadAllScenarios`, `datasetSlugs`, `caseIds`/`loadCase`, `debugIds`, `SCENARIOS`, `loadAllProjects`/`labDatasetSlug`, `listNotes`).
- Guest edit: `frontend/package.json`, one block of scripts. It adds `"content:registry"` and `"check:content-registry"`.
- Build hook:
  - Not added. `scripts/build-site.mjs` belongs to F/E.
  - The drift test already fails CI when the file is stale.
  - Proposal for F: run `npm run check:content-registry` before `build:site` in `deploy.yml`, or in `build-site.mjs`.
- Commands:
  - `npx vite-node scripts/build-content-registry.ts` → "Wrote src/site/content/registry.json". It takes 1.2 s.
  - `npm run -s check:content-registry` → "src/site/content/registry.json is current."
  - `TZ=UTC npx vitest run src/test/contentRegistry.test.ts` → 12 passed.
  - Later, D's lab-dataset notes landed and the same test failed: "expected 331 to be 338". This is the intended drift catch. I re-ran the generator, and the test now passes (12 passed).

### A-01 / A-03 Daily (D1)
- Guest edit of `frontend/src/site/components/daily/DailyDashboard.tsx` (C's file), the `ProgrammeOverview` block only: the `totalMin`/`authored` lines down to the end of the overview `<p>`. I re-read it immediately before editing.
  - No path chosen: "180-day plan: a 90-day common curriculum, then one 90-day path (Analyst or Engineer). 270 lessons in all. About 196.5 h of study for the common curriculum, around 2 hours a day."
  - Path chosen: "180-day plan: the 90-day common curriculum, then the Data Analyst path. About X h of study in total, around 2 hours a day."
  - The "N of M lessons … are written; the rest show their topics" clause now renders only when some lessons are unwritten. Today it renders nowhere.
  - The figures come from `CURRICULUM` (already imported), so the guest edit needed no import block.
  - "Day N of 180" and the eyebrow `1..180` are plan wording and stay.
- `components/learn/LearnHero.tsx` (mine): `LESSONS` now reads `CONTENT_COUNTS.dailyLessons` (A-11). The intro now reads "Four paths, a topic library and the 180-day Daily Learning plan (90 common days, then an Analyst or Engineer path: 270 lessons in all), all tracking the same progress." The stat row "270 daily lessons" is unchanged.
- **Home: B to apply. Proposed exact strings:**
  - Hero stat: keep `{ label: "daily_lessons", value: String(CONTENT_COUNTS.dailyLessons), to: "/daily" }`. Replace `CURRICULUM.days.length` with the registry.
  - Where the hero has room for a caption, use `DAILY_PLAN_LINE`: "180-day plan: a 90-day common curriculum, then one 90-day path (Analyst or Engineer). 270 lessons in all." If space is tight, use `DAILY_PLAN_SHORT`.
  - Home meta description: "… `${CONTENT_COUNTS.sqlQuestions}` graded SQL questions … a `${CONTENT_COUNTS.dailyPlanDays}`-day Daily Learning plan …". This is optional; today's text is correct.
  - "Day 1 of 180" in "Where to start" stays. It is plan wording.

### A-02 Notes (D2)
- `frontend/src/site/pages/NotesPages.tsx`:
  - The H1 and title are now "Theory notes", and the SEO is rewritten for SQL, Python and data engineering.
  - The intro is derived: "167 topics, beginner to expert: 65 on SQL with runnable PostgreSQL examples, and 102 on Python and the data engineering tracks. …".
  - New subject filter: All subjects (167) / SQL (65) / Python and data engineering (102). It is `aria-pressed` buttons kept in `?subject=sql|de` through `useUrlFilter`, so the prerender stays neutral.
  - The route and the list are unchanged.
- **B to apply:**
  - Nav label "Theory notes", desc `${CONTENT_COUNTS.theoryNotes} topics: ${CONTENT_COUNTS.sqlNotes} SQL, ${CONTENT_COUNTS.trackNotes} Python and data engineering`.
  - `src/test/siteNav.test.tsx:58` expects the breadcrumb `{ label: "SQL notes" }`. That becomes "Theory notes" once B changes the label.

### A-04 Hand-typed counts replaced (my files)
- `help/content/library-career.ts`: SQL course 18/61, notes 167/65, patterns 22, concepts 33 and mind maps 17 (now "10 SQL, 7 data engineering tracks") all read `CONTENT_COUNTS`. So does the "18 lessons" recommendation.
- `help/content/sql.ts`: the eight "six practice databases" strings read `numberWord(CONTENT_COUNTS.practiceDatabases)`.
- `help/content/learning.ts`: no change needed. The 180/90 wording is plan wording and correct.
- `lib/learnPaths.ts`: the playground desc is derived. The stale comment "one of the 12 guided projects" now says "one of the guided projects in the Projects Lab".
- `pages/SchemaPage.tsx`: "all 8 tables" in the meta and intro now uses `schema.length`.
- **For C** (`pages/PythonPracticePages.tsx:64-65`): replace the hard-coded `170` with `CONTENT_COUNTS.pythonExercises`. Title: `` `Python Practice for Data Engineers — ${CONTENT_COUNTS.pythonExercises} Problems Graded in Your Browser` ``. The description starts `` `${CONTENT_COUNTS.pythonExercises} Python problems for data engineering: …` ``.

### A-05 README
- `README.md`, "What's on it":
  - New Daily line (D1 wording).
  - `/learn` described as the hub: 178 topics, 18-lesson course with 61 exercises.
  - Notes 167 = 65 + 102; concepts 33; mind maps 17 = 10 + 7; flashcards 150.
  - Visual Notes 338 (13 dataset notes), and `/study-notes` as "My solved-problem PDFs".
  - Python "12 of them pandas and 4 NumPy"; 4 interview sets.
  - A new **Labs** block: 7 lab datasets, 14 cases / 60 tasks, 30 debugging challenges (15 + 15), 3 pipeline scenarios, 12 DQ / 10 DE / 9 debug-lab.
  - Projects: 18 = 12 + 6 capstones, 134 tasks (was "12 projects with 69 tasks").
  - Career answers: 640 (I counted the `###` blocks that have an answer, using the rule `lib/career.ts` `interviewQA` applies).
  - The `check_python_blocks.py` comment now says "(all 170 problems)" (was 150).
  - A pointer line to `registry.json`.
- Left for F: the test and build lines ("47 test files, 333 tests", "662 static HTML pages").

### A-06 Datasets
- `pages/DatasetsPage.tsx` (copy only):
  - The `DESCRIPTION` and intro now say "The 7 lab datasets … that the SQL case studies, debugging challenges, pipeline playground and capstone projects run on".
  - A new line: "These are not the six practice databases of the SQL playground (Northwind and five others). Where a name appears in both, such as HR or sales, the data is different." It links to `/playground`, and both numbers are derived.
  - The H1 stays "Datasets", because `e2e/phase6-datasets.spec.ts:38` expects it.
- **B to apply:** nav desc `` `${numberWord(CONTENT_COUNTS.labDatasets, true)} lab datasets: dictionary, preview, CSV` ``, and playground `` `${numberWord(CONTENT_COUNTS.practiceDatabases, true)} practice databases` ``.
- **D:** the VN meta "for every dataset" is true now that the lab-dataset notes exist (D-01).

### A-07 labels: agreed wording for B (nav) and D (page titles), per D7
- `/visual-notes`: label and H1 "Visual Notes". Nav desc: "Animated sketchnotes for every dataset, subject and practice problem".
- `/study-notes`: label and H1 "My solved-problem PDFs". Nav desc: "Study-note PDFs of the problems you have solved".
- The learn hub resource "Study notes" and the footer "Visual study notes" should use the same two names. The footer is B's; the learn hub resources live in `pages/LearnHubPages.tsx`, which needs an owner.

### A-08 (D)
- `lib/vnotes/subjects/build.ts`: the Python subject summary should say "130 of the 170 Python exercises (the rest are under Pandas, NumPy and Data engineering)". Then regenerate with `VN_UPDATE=1`. This is D's file.

### A-09 Mind maps
- `pages/MindMapPages.tsx`:
  - Index title "Interactive Mind Maps — SQL and Data Engineering", new meta.
  - H1 "Mind maps", with a derived intro: "10 SQL maps and 7 data engineering track maps. …".
  - A single map's title suffix is "Interactive Mind Map" for track maps and stays "Interactive SQL Mind Map" for SQL maps.
  - Track maps are identified from `TRACKS[].mindmap`.

### A-10 Learning tracks
- `pages/DataEngineeringPage.tsx`:
  - The ring line reads "0 of 102 data engineering topics read across 7 tracks".
  - The sub-line adds "SQL (65 notes) is listed below and counted on its own."
  - The row count reads "(SQL and 7 data engineering tracks)".

### A-12 Learn paths
- Guest edit of `components/learn/PathCards.tsx`, one line (the `Next:` paragraph). It now renders the existing `next.detail`, e.g. "Next: SQL SELECT Basics (Course lesson 1)" or "Next: Install Python, the REPL and your first script (Day 1)". The file has no owner in the table.

### Not done (and why)
- **A-13 (admin overrides vs counts).** Documented as a limit in the coverage report. Changing it is optional, and it would need C's `QuestionsPage.tsx`.
- **A-14 (search coverage).** B's area. `lib/searchIndex.ts` can add projects, scenarios, sets, course lessons, cases, debug challenges, lab datasets and VN, using their loaders.
- **A-15.** The VN title should add "and data engineering". That is D's `pages/VisualNotesPages.tsx:208`.
- **A-16.** Debug hub cross-links. Nav desc for B: `/debug-lab` "Nine guided pipeline bugs (the older lab; see Debugging challenges)". The page line in `pages/DebugLabPage.tsx` belongs to E.

### Final checks
- `cd frontend && npx tsc --noEmit -p tsconfig.json` → no errors in my files. Two errors remain in other agents' in-progress work:
  - `src/test/siteIconAndMotionUi.test.tsx(135)`: `ProjectMeta` needs `decisions` (E);
  - `src/test/siteProjectsMotionView.test.tsx(58)`: `ProjectProgressSummary` (E).
- `npx eslint` on my 13 source files plus the 3 scripts → 0 errors. The 3 warnings say "File ignored" for `scripts/*.ts`, which is the repo's eslint ignore pattern.
- `TZ=UTC npx vitest run` on these files (the first run of the list also included `src/test/contentRegistry.test.ts`):
  - `src/test/siteDashMotionUi.test.tsx`
  - `src/test/siteHelpContent.test.ts`
  - `src/test/siteHelpExamples.test.ts`
  - `src/test/siteLabDatasetsUi.test.tsx`
  - `src/test/siteLearnHub.test.tsx`
  - `src/test/siteLearnPaths.test.ts`
  - `src/test/siteLearnTopicAudit.test.tsx`
  - `src/test/siteMotion.test.ts`
  - `src/test/sitePyContentNotes.test.ts`
  - `src/test/siteStatsPaths.test.ts`
  - `src/test/siteWorkspaceLinksPages.test.ts`
- Results:
  - 10 files passed.
  - `contentRegistry`: 2 tests failed because of D's new notes (the intended drift). After regenerating: 12/12 passed.
  - `siteLearnHub`: 2 tests fail with "Transform failed … LearnPages.tsx:264:8: The symbol "goal" has already been declared". That is B's in-progress `pages/LearnPages.tsx`, not mine. The `/learn` hub test in the same file passed.
- No private build was made. A temporary probe file, `src/test/zzA_vnlist.test.ts`, listed the VN dataset ids and was deleted right after. Output: `dataset:northwind … dataset:lab-sales`, 13 ids.

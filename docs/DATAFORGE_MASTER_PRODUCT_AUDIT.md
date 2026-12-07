# DataForge master product audit

Date: 2026-12-06. Audited tree: `master/product-polish` at `b5d2019`. This is production `main` `5098669`, live at https://dataforge.dataforge-learn.workers.dev, plus one docs commit.

Six agents ran the audit, read-only, under [MASTER_CONTRACT.md](roadmap/MASTER_CONTRACT.md):

- A: content
- B: navigation, homepage and onboarding
- C: the learning loop
- D: Visual Notes
- E: projects, labs and career
- F: performance, accessibility, reliability, data safety and themes

Each agent's full findings are in [audit-master/](audit-master/). Each file gives evidence (file:line, or a live URL and what was seen), root cause, recommended fix, affected files, effort and overlaps. This document is the index and the plan. The **Status** column is updated as stage 2 lands.

## Phase 0: repository state

- Every worktree is clean. Each unmerged commit on another branch is either an archive snapshot or already in `main` (checked with `git cherry`). `main` is the single source of truth.
- Earlier status claims were rechecked rather than trusted. Three turned out wrong or partial:
  - The Phase 5 "Python attempt recorded once" fix does not hold live (C-01).
  - "Solution not in the server HTML" (Phase 6) holds only for the rendered markup. The solution is still in the hydration JSON (E-01).
  - Visual Notes "every dataset" covers the 6 practice databases but not the 7 lab datasets (D-01).
- Live vs source: the live site serves this exact code (live entry 1,148,893 B gzip vs 1,148,837 B local; F). Every content route is prerendered (1,528 sitemap URLs). One linked route returns 404: `/lab`, from the lab breadcrumb (E).

## Summary

97 findings: 19 High, 45 Medium, 33 Low, 0 Blocker.

| Area | High | Medium | Low |
| --- | --- | --- | --- |
| A Content | 2 | 5 | 9 |
| B Nav, home, onboarding | 4 | 7 | 4 |
| C Learning loop | 1 | 7 | 8 |
| D Visual Notes | 3 | 6 | 4 |
| E Projects, labs, career | 7 | 11 | 2 |
| F Perf, a11y, data, themes | 2 | 9 | 6 |

The content is complete: no placeholders, empty sections, missing solutions or broken references in any category (A). What weakens the product is not missing content. It is:

1. **Labels and counts that disagree.** Daily shows 270 vs 180 vs 90, `/notes` is labelled "SQL notes" but holds 167 notes, the two Visual Notes labels are swapped, and the README is stale. There is no central content registry.
2. **Evidence that does not flow.**
   - A Python pass is recorded twice.
   - The older projects and labs write no learner-model events.
   - The older labs keep their passes in private storage.
   - Readiness uses SQL only.
   - The portfolio claims passes it has not verified.
3. **Navigation and first-run clarity.**
   - The mobile menu never collapses.
   - Group sizes are 14, 13, 15 and 2.
   - Destinations duplicate each other.
   - The dashboard "Continue" target is wrong.
   - The start block sits five screens down.
4. **Missing export features in Visual Notes:** multi-select, combined study book, ZIP, preview and cancel. Lab datasets have no notes, and some question-data text is wrong.
5. **Technical foundations.**
   - A 1.15 MB gzip entry, with no per-route lazy loading.
   - One app-wide error boundary.
   - Sign-out has gaps.
   - Supabase sync has never been tested against a real project.

What already works, verified live:

- Daily day-wise lessons, prev/next and the Day 90 path choice.
- The SQL loop: wrong answer, notebook, revision, solved.
- Real Pyodide execution (Python 3.13.2, numpy 2.2.5, pandas 2.3.3).
- Project checks on real PostgreSQL.
- Single, topic and dataset PDF exports as vector text.
- Reduced motion.
- Theme Studio with Arctic Light (the owner's hex values), custom palettes and legacy-key migration.
- Keyboard and focus basics.
- No horizontal overflow at 390 px.

## High-severity findings

| ID | Finding | Owner in stage 2 |
| --- | --- | --- |
| A-01 | Daily shows 270 lessons (home) vs a 180-day plan (nav, `/daily`, lesson header). Both are true: 90 common + 90 Analyst + 90 Engineer, and a learner follows 180. No label explains it. | Fixed (stage 2): D1 line on `/daily`, `/learn`, home hero (B) and nav (B), from the registry |
| A-02 | `/notes` is titled "SQL notes" but lists 167 notes (65 SQL). Nav says "65 topics". | A |
| B-01 | Mobile drawer groups never collapse (`hidden` is overridden by `flex`). 60 links, 2,697 px. | B |
| B-02 | Nav groups do not match the six destinations' intended contents. Pandas/NumPy, `/career` and Data Engineering projects have no entry. | B |
| B-05 | Home "Where to start / Continue" sits about 4,770 px down. | B |
| B-09 | Dashboard "Continue" uses `progress.recent[0]` (notes only), so it points at an old note. | B |
| C-01 | One Python pass is recorded as 2 attempts and 2 passes (`PythonPracticePages.tsx:402-411`). This inflates the learner model. | C |
| D-01 | None of the 7 lab datasets has a Visual Note. `/visual-notes/dataset/finance` returns 404. | D |
| D-03 | Visual Notes has no multi-select, combined study book, ZIP or export preview. | D |
| D-04 | The q06 note teaches two wrong facts (HAVING/AVG). q15–q17 are titled "correlated" but are not. q51/q52 misstate MySQL FULL OUTER JOIN. All inherited from question data. | D |
| E-01 | Project reference solutions, hidden tests and decision answers are in the prerendered hydration JSON. A copy from view-source counts as unassisted. | E |
| E-02 | Portfolio export READMEs contain no learner code, only checkboxes. | E |
| E-03 | Capstone READMEs lose the business problem: the code looks for "Business problem", the capstones use "Problem statement". | E |
| E-04 | The export claims "every solution passed its checks" but includes in-progress projects and unanswered decisions. | E |
| E-07 | The 12 older projects write no learner-model events. A pass after revealing the solution counts in full. | E |
| E-11 | `/dq-exercises` and `/de-scenarios` keep passes in private storage, and `/schema-designer` saves none. None of them reaches sync, portfolio or readiness. | E |
| E-14 | "Interview readiness" is computed from SQL questions only. | E |
| F-01 | Every page hydrates a 3.82 MB (1.15 MB gzip) entry. About 70 pages are imported eagerly in `routes.tsx`. | F |
| F-05 | Supabase sync has never been tested against a real project: two-device merge, offline then online, sign-out with unsynced data. | Open: owner action; checklist in docs/SUPABASE_STAGING_VERIFICATION_CHECKLIST.md |

## Owner decisions: defaults applied in stage 2

The brief says to implement within scope. Each question with a safe, reversible default goes ahead on that default. The owner can override any of them.

| # | Question | Default applied |
| --- | --- | --- |
| D1 | Daily headline: 180 or 270? | Both, explained: "180-day plan: a 90-day common curriculum, then one 90-day path (Analyst or Engineer). 270 lessons in all." The 90-day core and both paths are unchanged. |
| D2 | `/notes`: retitle for all 167, or show only 65 SQL? | Retitle to "Theory notes" (all 167) with a subject filter. The nav shows the derived count. The route is unchanged. |
| D3 | Visual Notes for the 7 lab datasets? | Yes, generated from the verified `dataset.json` files (no invented data). Ids are namespaced so existing URLs keep their meaning. |
| D4 | Which preset is "original orange and black"? | Forged ledger (id `original`, charcoal with an ember accent) stays the default. Its Theme Studio description says "orange and black". Forge Ember stays. No look change for existing users. |
| D5 | Parallax, animated backgrounds, 2.5D tilt | Make Expressive distinct from Balanced first. Add the three effects only as opt-in toggles, off by default, never under reduced motion, within the bundle budget, and only if time allows. |
| D6 | Three assessment flows | Keep all three. Clarify labels, cross-link them, make `/assessment/practice` deep-linkable by topic, and route Python assessment failures to the notebook. No merge. |
| D7 | `/study-notes` vs `/visual-notes` | Keep both routes. `/study-notes` becomes "My solved-problem PDFs" and the two pages cross-link. Visual Notes gains multi-select, book, ZIP, preview and cancel. |
| D8 | Portfolio repo visibility default | Private. The page copy already says private by default. |
| D9 | Solutions in page data | Projects: move solutions, hidden tests and decision answers out of the prerendered page data and fetch them on reveal or check. Client-side grading still means a determined learner can find answers. This is a documented limit. SQL question solutions (Phase 5 H-07) stay as they are and are listed as a limitation. |
| D10 | Sign-out on a shared browser | Never delete unsynced data silently. Sign-out gets a timeout on every network step, plus an explicit "Also remove this account's data from this browser" choice. |
| D11 | Readiness scope | Add Python, lab and project evidence from the event log. Keep the label. |
| D12 | Older lab tools' progress | Write their passes through the existing event log and progress (`appendEvent` / `lib/lab/record.ts`). No new tracking system. |
| D13 | Navigation | Regroup to the owner's six destinations, with sub-lists where a group is long. Every route stays reachable and every deep link works. `/lab` becomes a small Labs index built from the nav data. |

Owner-only actions, outside code:

- F-05: a Supabase staging project for real sync tests.
- Supabase migrations 013 and 014, carried over from Phase 1/3.
- Adding SQL questions to the sibling repo, where question-data fixes (D-04) must also be applied at the source.

## Stage 2 ownership

The primary owner may edit a file freely. Another agent may make a **guest edit**: one contiguous block, re-read immediately before editing, and listed in its notes. Only the coordinator integrates or commits.

| Agent | Primary files |
| --- | --- |
| A | new `lib/contentRegistry.ts`, `content/registry.json` and its generator, `src/test/contentRegistry.test.ts`; `pages/NotesPages.tsx`, `components/learn/LearnHero.tsx`, `pages/SchemaPage.tsx`, `pages/MindMapPages.tsx`, `pages/DataEngineeringPage.tsx`, `pages/DatasetsPage.tsx` (copy), `help/content/*.ts` (counts and copy), `lib/learnPaths.ts`, `README.md`, `docs/DATAFORGE_CONTENT_COVERAGE_REPORT.md` |
| B | `lib/navigation.ts`, `components/SiteLayout.tsx`, `components/AppSidebar.tsx`, `Breadcrumbs` in `components/ui.tsx`, `pages/HomePage.tsx`, `components/home/*`, `help/Onboarding.tsx`, new `lib/continueTarget.ts`, the dashboard Continue in `pages/LearnPages.tsx`, a new `/lab` index page, and nav/home tests |
| C | `pages/PythonPracticePages.tsx`, `components/PracticePanel.tsx` (failure kind and Coach), `workspace/progressPort.ts`, `lib/mistakes.ts`, `pages/MistakeNotebookPage.tsx`, `pages/HistoryPage.tsx`, `lib/extras.ts`, `components/assess/*`, `pages/PythonAssessmentPage.tsx`, `pages/AssessmentsPage.tsx`, `pages/TopicPage.tsx`, `pages/QuestionsPage.tsx`, `components/Figure.tsx` (additive prop), `lib/revision.ts` (`reasonOf`), `components/daily/*` and the Daily lesson pages, and loop tests |
| D | `lib/vnotes/**`, `content/vnotes/**`, `components/vnotes/**`, `pages/VisualNotesPages.tsx`, `pages/StudyNotesPage.tsx`, `pages/ShortcutsPages.tsx` (links), `styles/vnotes*.css`, the text fields of `public/data/q/{q06,q15,q16,q17,q51,q52}.json`, the edge-case strings in `public/data/datasets/index.json` and `scripts/build_datasets.py`, `docs/VISUAL_NOTES_COVERAGE.md`, and VN tests and e2e |
| E | `lib/projects.ts`, `lib/projectsLab.ts`, `lib/resume.ts`, `lib/portfolioExport.ts`, `lib/career.ts`, `lib/readiness.ts`, `pages/ProjectsPages.tsx`, `pages/PortfolioExportPage.tsx`, `pages/CareerPages.tsx`, `pages/ReadinessPage.tsx`, `pages/InterviewSetPages.tsx`, `pages/MockInterviewPage.tsx` (links), `components/lab/*` (older labs), `pages/DatasetDetailPage.tsx` ("Used in"), new `lib/labLinks.ts` and `RelatedPractice.tsx`, `lib/lab/record.ts` (helper), `lib/tasks.ts` (guard), the project page-data path in `scripts/build-site.mjs`, and tests |
| F | `routes.tsx` (lazy loading; B and E guest-add route entries only), `lib/auth.tsx`, `lib/progress.ts`, `lib/account.ts`, `lib/pyPractice.ts` (sync), new `lib/localData.ts`, `components/ErrorBoundary.tsx`, `classic-ui.css` (the F-07 rule only), `components/visual/{ChartExplorer,BusinessLab,Playback,groupColors}`, new `lib/theme/chartTheme.ts`, `lib/theme/*`, `lib/motion-studio/*`, `pages/ThemeStudioPage.tsx`, `pages/MotionStudioPage.tsx`, `scripts/build-site.mjs` (CSP; E guest-edits page data), new `scripts/check-bundle-size.mjs`, `e2e/help*.spec.ts`, new `e2e/a11y-axe.spec.ts`; then final QA |

Do-not-touch list (the original SQL Practice Visualizer, per C):

- `components/VizViewClassic.tsx`
- `components/visual/RowFlowClassic.tsx`
- `components/visual/classic/*`
- `lib/visual/classic/*`
- `classic-ui.css`, except F's single contrast rule (F-07)
- the `Panel id="visualize"` block in `pages/QuestionPage.tsx`, with its state and imports
- the shared engine (`browserDb`, `visualize`, `Playback` logic, `QueryDiagram`, `PlanTree`): read-only, except F's theme-token colour fixes

## Index of all findings

| ID | Module | Severity | Finding (first sentence) | Detail | Status |
| --- | --- | --- | --- | --- | --- |
| A-01 | Daily Learning / Home / Nav | High | The same programme gets two numbers, side by side. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed (stage 2): D1 line on `/daily`, `/learn`, home hero (B) and nav (B), from the registry |
| A-02 | Notes | High | `/notes` is titled "SQL notes" but lists all 167 theory notes. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed: "Theory notes" with a derived split and a subject filter; the nav label is B's |
| A-03 | Daily Learning | Medium | A stale sentence implies missing content. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed: guest edit in DailyDashboard (C's file) |
| A-04 | All content counts | Medium | There is no central content registry. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed: `lib/contentRegistry.ts` + generated `registry.json` + drift test; my files use it; nav (B) and Python SEO (C) strings are proposed |
| A-05 | README | Medium | The README feature list is stale. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed (stages 2+3): content lines (A); test and build numbers (F) |
| A-06 | Datasets | Medium | Two dataset families share names, and copy mixes them up. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed (copy): `/datasets` separates the two families; nav desc is B's |
| A-07 | Visual Notes / study notes | Medium | The labels are swapped. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed (stage 2): nav labels (B) and page titles (D) per D7 |
| A-08 | Python exercises | Low | The same 170 files are counted three ways. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed (stage 2, D): Python subject summary explains the 130 of 170 split |
| A-09 | Mind maps | Low | The `/mindmaps` title, meta and H1 say "SQL mind maps", but 7 of the 17 maps are data engineering track maps (python, etl, warehousing, spark, airflow, dbt, cloud). | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed |
| A-10 | Learning tracks | Low | `/data-engineering` says "0 of 102 topics read across 7 tracks" directly above a list of 8 tracks, SQL (65) included, captioned "(8 tracks)". | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed |
| A-11 | Home / Learn | Low | The same "daily lessons" figure is derived two ways. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed (stage 2): home and `/learn` both read the registry |
| A-12 | Learn paths | Low | The SQL Developer path card shows "30 lessons", which are Daily days 31–60. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed: path card shows "(Course lesson 1)" / "(Day N)" (guest edit, PathCards) |
| A-13 | Counts vs admin overrides | Low | `/questions` and `/practice/python` apply the admin `question_overrides` (disabled items are hidden). | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Not done: documented limit in the coverage report (optional, C's files) |
| A-14 | Search coverage | Low | Site search (⌘K) indexes 9 kinds: nav tools, Daily lessons, Python exercises, notes, patterns, mind maps, concept guides, SQL questions, shortcuts. | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Not done: B's area (`lib/searchIndex.ts`) |
| A-15 | Visual Notes SEO | Low | The `/visual-notes` title, "SQL, Python, Pandas and NumPy sketchnotes", leaves out the fifth subject: Data engineering (24 notes plus a subject map). | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed (stage 2, D): `/visual-notes` title includes data engineering |
| A-16 | Lab duplication / labels | Low | Two debugging hubs with similar names: | [A_FINDINGS.md](audit-master/A_FINDINGS.md) | Fixed (stage 2): nav description (B) and Related practice cross-link (E) |
| B-01 | Mobile nav | High | The mobile drawer's accordion does not collapse. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2, private build: drawer 7 links) |
| B-02 | IA / nav groups | High | The groups do not match the owner's six destinations. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2, D13 groups + More) |
| B-03 | IA / duplicates | Medium | There are confusing near-duplicate destinations. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Partly fixed (B stage 2: older labs under More, clarified descriptions) |
| B-04 | Breadcrumbs | Medium | Some pages show two trails at once, and they disagree. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2: one merged trail, phone trail, /lab index) |
| B-05 | Homepage | High | The "Where to start" and "Continue learning" block sits far below the fold, after a five-scene story. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2: Continue under the hero, y=1301 at 1440) |
| B-06 | Homepage | Medium | The secondary CTA is "Explore Curriculum" (to `/daily`), not "Explore Practice". | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2: Start Learning / Explore Practice) |
| B-07 | Homepage / content | Medium | Sections repeat themselves, and parts of the brief are missing. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2: paths, showcase; duplicates removed) |
| B-08 | First-time UX | Medium | There is no "choose a goal" step, and the site gives three different first steps. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2: one-step goal, firstStep shared) |
| B-09 | Returning UX | High | The dashboard's "Continue" points at the wrong thing. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2: continueTarget for Daily/SQL/Python/lab/project) |
| B-10 | Nav / reachability | Medium | Several routes are reachable only from context, or not at all. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2: every route in nav or More; /debug off the footer) |
| B-11 | Practice: Pandas/NumPy | Medium | The owner wants Pandas and NumPy in Practice, but no entry point exists. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (stage 2): nav entries (B) + `?lib=pandas|numpy` filter (C) |
| B-12 | Practice: original visualizer | Low | The nav item "SQL query visualizer" (`/query-visualizer`) is the plain original `VizView`. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Partly fixed (B stage 2: label only; page is do-not-touch) |
| B-13 | Keyboard | Low | Keyboard access is mostly sound:  | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Partly fixed (B stage 2: More rows in roving tabindex) |
| B-14 | Homepage / 4B | Low | The onboarding card uses `rounded-card`, `font-display` bold and a lucide `X`. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | Fixed (B stage 2: squared onboarding card) |
| B-15 | Mobile homepage | Low | At 390 px nothing overflows (`hscroll = 0` in both themes), and the hero, CTAs and result set are fine. | [B_FINDINGS.md](audit-master/B_FINDINGS.md) | No change needed |
| C-01 | Python practice / learner model | High | One passing Python check is recorded as two attempts and two passes. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-02 | SQL feedback → Mistake Notebook | Medium | A query that runs but returns the wrong columns, or fails the hidden test, is filed as kind "SQL error" and category "Other". | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-03 | `/history` vs revision engine | Medium | `/history` runs its own "To revise" rule (`sqlRevision` and `pyPractice.overview().revise`), separate from `lib/revision.ts`. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-04 | `/topics/:slug` | Medium | The topic page is a bare list. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-05 | `/assessment/practice` deep links | Medium | The topic-wise assessment cannot be opened scoped to a topic or domain. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-06 | `/questions` progress indicators | Low | Rows show only "Solved". | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-07 | Mistake Notebook | Low | An ungraded Run that errors creates a notebook row ("0 failed attempts · 1 run error") counted under "Challenges missed / Still open". | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-08 | Python assessments → notebook | Low | Failed items in `/practice/python/assessment` and Python items in `/assessment/practice` call `recordPyAttempt` but not `recordMistake`. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-09 | Assessment systems | Medium | There are three assessment flows with three histories. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Labels + cross-links done (D6); account results into events: owner decision |
| C-10 | Daily → revision | Low | (a) The Daily hub's "Revision schedule" uses its own list (`dueRevisions` plus days with a check below 0.6) and omits missed Daily exercises, which `/review` does schedule. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-11 | Daily lesson → Visual Notes | Low | A lesson's "Related lessons and practice" lists notes, questions and mind maps, but no Visual Notes, even for SQL questions that have one (Day 37 links Q192 and Q193; both have `/visual-notes/sql/<slug>`). | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-12 | Daily evidence → mastery | Low | Passing Daily exercises never counts as a solve for mastery, because Daily items are not in the catalogue. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Not changed by design (A, catalogue extension) |
| C-13 | Python practice page | Low | (a) Run output mixes Pyodide's package loader lines with the learner's stdout ("Loading numpy, pandas ...", "numpy already loaded from default channel", "No new packages to load"). | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-14 | Daily embedded check copy | Low | Failed checks read as a pass at first glance: "Output matches the expected output: Line 1: expected ..." and "Matches the expected result: Your query runs successfully, but the result does not match ...". | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2, not deployed) |
| C-15 | Onboarding over the feedback area | Medium | At 1440×900 and 390, the first-visit "Welcome to DataForge 1 of 5" panel sits over the Results/Coach area of `/questions/:slug` and the Console/Tests area of `/practice/python/:slug`. | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed by B (compact welcome strip on work pages) |
| C-16 | Tests | Medium | Coverage gaps on the loop:  | [C_FINDINGS.md](audit-master/C_FINDINGS.md) | Fixed (stage 2): 10 unit files + e2e/master-loop-python.spec.ts |
| D-01 | Dataset notes: Phase 6 lab datasets | High | None of the 7 lab datasets has a Visual Note. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): 7 lab notes `/visual-notes/dataset/lab-<slug>`, outcomes re-run in PGlite; e2e passed on private build |
| D-02 | Dataset notes: id collision | Medium | Four lab dataset ids are the same as practice dataset ids: `hr`, `sales`, `ecommerce` and `inventory`. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): ids `dataset:lab-<slug>`; practice and lab namesakes say which is which and link both ways; `/datasets/:slug` links its note |
| D-03 | Downloads | High | The brief's multi-note exports are missing from Visual Notes. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): hub multi-select, study book (cover, contents, parts), ZIP, preview, cancel; e2e passed on private build |
| D-04 | Content: inherited question-data errors | High | The q06 note teaches two wrong facts. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed in this repo (stage 2, not deployed), verified in PGlite; q15–q17 titles and sibling northwind repo are owner actions |
| D-05 | Content: `index.json` edge-case text | Medium | Two of the listed data quirks are false: | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): `index.json` + `build_datasets.py`, verified in PGlite |
| D-06 | Problem notes: brief sections | Medium | Some sections in the brief's list are missing or thin: | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Partly fixed (stage 2, not deployed): SQL "Reading the result" from verified facts; Python mistakes left as is (no verified source) |
| D-07 | Study materials: duplication and missing cross-links | Medium | Two separate problem-note PDF systems exist: | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): `/study-notes` = "My solved-problem PDFs"; study-materials links on 5 pages; `LearnPages.tsx:356` label is the owner's |
| D-08 | Motion | Medium | OS reduced motion and the Studio "reduced" profile both work: Play is disabled, the status reads "Animation is off (reduced motion)" and there is a link to `/settings/motion`. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): "minimal" profile ⇒ no autoplay (read-only use of Motion Studio) |
| D-09 | Export UX: large exports | Medium | The Northwind collection takes 31 s for 276 pages. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): parts of 40, per-note progress, cancel; 338 notes = 9 parts, 1821 pages, 131.5 s |
| D-10 | Export: missing-note honesty | Low | A failed fetch fails the whole collection, and nothing is recorded as downloaded (tested live). | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): missing notes listed in the dialog, collection messages and ZIP CONTENTS.txt |
| D-11 | Export: dataset collection on non-Northwind datasets | Low | "Download dataset collection (with related problems)" is offered on hr, sales, ecommerce, banking and inventory. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): dataset collection shown only with related problem notes, with the count |
| D-12 | Viewer polish | Low | When the learner scrolls without Play, the Player counter stays at "1 / 15" (or "1 / 21") and the TOC highlights section 1 while section 5–7 is on screen. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed): scroll-synced counter/TOC while idle, scroll-margin under the Player; ruled-paper default is an owner decision |
| D-13 | 404 hydration | Low | A dynamic 404 under a prefix logs React #418 five times and #423 once. | [D_FINDINGS.md](audit-master/D_FINDINGS.md) | Fixed (stage 2, not deployed, by F): client render for an unmatched 404 |
| E-01 | Projects: honest completion | High | Reference solutions, hidden Python tests and decision answers for every project, capstones included, are in the prerendered HTML (the hydration JSON). | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed); client grading is a documented limit (E_STAGE2_NOTES.md) |
| E-02 | Portfolio export | High | Project READMEs contain no technical evidence. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-03 | Portfolio export, resume | High | Capstone READMEs lose the business problem, because the code looks for `## Business problem` and capstones use `## Problem statement`. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-04 | Portfolio export | High | The export claims "Every solution here passed its checks on DataForge", but it lets the learner include In progress projects, including ones with 0 checks passed. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-05 | Portfolio export | Medium | Markdown formatting: `.filter(Boolean)` removes the blank-line separators, so the heading, description and `Status:` run together, and the description and status merge into one paragraph on GitHub. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-06 | Projects: decision tasks | Medium | Decision tasks count as "automated checks" (127 "auto-checked" in the header). | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-07 | Projects: learner model | High | The 12 older projects write no learner-model events. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-08 | Portfolio | Medium | "Projects completed" and the export `Status: Completed` do not separate self-checked completion (checklist ticks such as "Run it on Spark" or "Run the DAG in Airflow") from executed or reviewer-approved completion. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-09 | Portfolio | Medium | The portfolio ignores most real evidence: Phase 6 lab passes (`case:`, `debug:`, `pipe:` events), `/dq-exercises` and `/de-scenarios` passes, schema-designer exercises, and Daily Learning. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-10 | Portfolio export | Medium | Exported SQL can be the wrong query. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-11 | Labs: evidence and persistence | High | Several older tools keep no shared progress, which makes them dead ends for the learner model, portfolio, readiness and sync: | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-12 | Labs: duplication | Medium | Three parallel generations of the same skills, with no links between them: | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed): Related practice links; every route kept |
| E-13 | Datasets ↔ projects/cases | Medium | Dataset detail pages do not link to the capstone or the case studies that use them. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed): case studies and capstones; D adds Visual notes |
| E-14 | Career: readiness | High | `/readiness` is labelled "Interview readiness" in the Career nav, but it is computed from SQL questions only: | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-15 | Career: hub and linking | Medium | The `/career` hub lists only 4 tools: planner, companies, answers and portfolio. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-16 | Career: interview ↔ topics/exercises | Medium | Interview sets (4 sets, about 20 SQL questions each) link only to questions. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-17 | Career: planner and company content | Medium | Role paths and company types never mention the 6 capstones or any Phase 6 lab (cases, debug, pipeline). | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Partly: capstones in role paths and company types, Python stage capped; Phase 6 labs not added to the planner |
| E-18 | Projects: content gaps | Medium | Gaps in the project content: | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Partly: derived outline and completion criteria on every project page; expected-output test and capstone prose (Q2) not done |
| E-19 | Projects page polish | Low | Small issues on the project page: | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| E-20 | Projects: SQL check robustness | Low | The learner's SQL and the check run in one script, and the check's last result row decides the outcome. | [E_FINDINGS.md](audit-master/E_FINDINGS.md) | Fixed (stage 2, not deployed) |
| F-01 | Performance / bundle | High | Every page downloads, parses and hydrates a 3.82 MB (1.15 MB gzip) entry script. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): 91 pages lazy, entry 1.15 MB to 260 KB gzip; `check:bundle` in CI |
| F-02 | Data safety / privacy | Medium | Sign-out claims to clear this browser so a shared browser does not keep the account's data. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): opt-in "remove this account's data"; `lib/localData.ts` |
| F-03 | Data safety / sync | Medium | Python practice solved state and per-problem history are local only. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): `pyStats` in `profiles.state`, no migration |
| F-04 | Reliability / sign-out | Medium | Sign-out can hang without limit when Supabase is reachable but stalled (captive portal, half-open connection). | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): 5 s limit per sign-out step |
| F-05 | Data safety / verification | High | Real Supabase sync has never been verified. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Open: owner action; checklist in docs/SUPABASE_STAGING_VERIFICATION_CHECKLIST.md |
| F-06 | Reliability / error handling | Medium | There is one app-wide error boundary. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed) |
| F-07 | Accessibility | Medium | Known, still present, reproduced here. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): release-matrix :667 passes desktop and mobile |
| F-08 | Accessibility / touch targets | Low | Several targets at 390 px are smaller than the WCAG 2.2 AA 24x24 minimum: | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Partly (stage 3): help buttons, /questions checkboxes and home links fixed; Daily ticks left for an owner design decision |
| F-09 | Theme tokens / charts | Medium | Recharts grid, axes and tooltips use library defaults (grid `#ccc`, ticks `#666`, white tooltip), so they ignore every preset; in dark presets the tooltip is a white box. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed) |
| F-10 | Theme Studio vs brief | Medium | Presets now: Forged ledger (id `original`: charcoal `#11100f` and bone, with an ember `#ff6f31` accent; dark and paper variants), Arctic Light (exact owner hex values), Ocean Dark, Forest Technical, Minimal Light, Midnig | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): D4 description |
| F-11 | Theme Studio vs brief | Low | The font picker is thin. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): 8 system stacks, no downloads |
| F-12 | Motion Studio vs brief | Medium | The brief asks for Minimal, Balanced, Expressive, Reduced Motion, speed, scroll reveals, parallax, hover, page transitions, animated backgrounds and 2.5D tilt. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Partly: Expressive distinct (opt-in ambient background); parallax and tilt not built |
| F-13 | Security / CSP | Low | The CSP allows scripts from all of `https://cdn.jsdelivr.net`, which means any npm package version. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): CSP limited to the pinned Monaco and Pyodide paths |
| F-14 | Privacy copy | Low | The Portfolio export says "DataForge never stores your GitHub token". | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 3) |
| F-15 | Reliability / exports | Low | The ZIP download in the Portfolio export has no error handling: a failed `import("fflate")` (chunk) or `zipSync` throw becomes an unhandled rejection in an onClick, with no message and no busy state. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 3) |
| F-16 | Tests | Medium | These specs are stale and fail on every build: | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | Fixed (stage 2, not deployed): help specs fixed, axe spec added; help-tours now finds 2 stale tour targets (A) |
| F-17 | Performance / mobile | Low | 1,247 JS files. | [F_FINDINGS.md](audit-master/F_FINDINGS.md) | No action (as planned) |

# A: content accuracy and curriculum consistency (stage 1 findings)

Agent A, 2026-12-06. Read-only audit of `master/product-polish` (base `b5d2019`). No source file was changed.

## How the evidence was collected

- **Live prerendered HTML.** 36 hub pages plus `sitemap.xml` were fetched anonymously from https://dataforge.dataforge-learn.workers.dev, about one request every 0.3 s. Two throwaway scripts read the pages:
  - `scratchpad/mA/extract.py` pulls each page's `<title>`, meta description and every "N noun" phrase in `<main>`;
  - `scratchpad/mA/ctx.py` prints the text around a given phrase.
  - No private build was needed: the live site runs this code minus one docs commit.
- **Record counts** come from `node -e` and `python3` one-liners over `frontend/src/site/content/**` and `frontend/public/data/**`. The commands are quoted in the Evidence column or below.
- **Completeness scan.** `scratchpad/mA/scan.py` checks these files for broken references, empty sections, missing solutions, expected output, rubrics and check explanations: notes, patterns, concepts, scenarios, sets, lessons, Daily JSON and MD, Python files and projects.
  - A JSON empty-field walk covered cases, debug challenges, datasets and mind maps.
  - A placeholder grep for `TODO|TBD|FIXME|coming soon|placeholder` covered all content.
- **Tests and builds.** I ran no vitest suites and no build.

## Findings

| ID | Module | Severity | Finding | Evidence | Root cause | Recommended fix | Files | Effort | Overlaps |
|---|---|---|---|---|---|---|---|---|---|
| A-01 | Daily Learning / Home / Nav | High | The same programme gets two numbers, side by side. The home hero says **`daily_lessons 270`**, and the "Where to start" card on the same page says **`Day 1 of 180`**. The nav says **"180-day plan"**, and the `/daily` title says "a 180-day data programme". The learn hub says "270 daily lessons" next to "One lesson a day for 180 days". Both numbers are true, but neither label says why they differ: 270 records = 90 common + 90 Analyst + 90 Engineer, and a learner follows 180 of them (90 common, then one path of 90). This was first seen in Phase 4B and has stayed open since. | Live `/`: "daily_lessons 270 … Day 1 of 180". `pages/HomePage.tsx:49` (`CURRICULUM.days.length`). `lib/navigation.ts:40`. `components/learn/LearnHero.tsx:14,113`. `curriculum.json` `programme.totalDays: 180, commonDays: 90`. Days by path: `{common: 90, analyst: 90, engineer: 90}`, 270 in all. `docs/roadmap/PHASE4B_HOME_REVIEW.md:43` and `PHASE4C_TRIAGE.md:32` ("owner never confirmed"). | Two derivations with no shared label: the catalogue size (`days.length`) and the learner's route (`programme.totalDays`). | Keep both targets: the 90-day core and the two 90-day paths. Label them from one registry, e.g. hero `daily_lessons 270` with the caption "180-day plan: 90 core + 90 Analyst or Engineer", or hero `daily_plan 180 days` with a 270-lesson sub-line. The owner picks the wording (open question 1). | `pages/HomePage.tsx`, `components/home/HomeHero.tsx`, `components/learn/LearnHero.tsx`, `lib/navigation.ts`, new `lib/contentRegistry.ts` | S | B (home, nav) |
| A-02 | Notes | High | **`/notes` is titled "SQL notes" but lists all 167 theory notes.** Only 65 are SQL. The other 102 are Python, ETL, warehousing, Spark, Airflow, dbt and cloud. The intro says "167 topics … each with runnable PostgreSQL examples", but the 21 Python notes have 0 `sql` blocks and Airflow and Spark have 1 each. The nav entry for the same route says **"SQL notes — 65 topics"**, and the SEO description says "Structured SQL notes for every topic". | Live `/notes` H1 "SQL notes", intro "167 topics, beginner to expert, each with runnable PostgreSQL examples". `pages/NotesPages.tsx:37-45`. `lib/navigation.ts:43` ("65 topics"). `find content/notes -name '*.md' \| wc -l` gives 167. The 8 SQL folders hold 65. ```` ```sql ```` blocks: python 0, airflow 1, spark 1. | The page renders `NOTE_CATEGORIES` (SQL plus `TRACKS`) but kept its pre-tracks SQL copy. The nav description was hand-written for the SQL subset. | Keep the route and the list. Retitle the page "Theory notes". Derive the intro from `NOTE_CATEGORIES[].group`: "167 topics: 65 SQL, 102 Python and data engineering". Drop "PostgreSQL" from the "each with" claim. The nav description reads the same registry. | `pages/NotesPages.tsx`, `lib/navigation.ts`, `lib/contentRegistry.ts` | S | B (nav label) |
| A-03 | Daily Learning | Medium | A stale sentence implies missing content. The `/daily` overview says **"90 of 90 lessons are written so far; the rest show their topics and prerequisites."** Every lesson is written (270/270). The total-hours figure is also unclear before a path is chosen: "90 common days, then choose a path (180 days in all). About 196.5 h of study in total". The 196.5 h covers only the 90 common days. | Live `/daily`: "90 of 90 lessons are written so far; the rest show…". `components/daily/DailyDashboard.tsx:96-106`. Authored check: md 270, json 270, authored 270 (`node -e` over `content/daily/days`). | The copy was written while authoring was partial and was never made conditional. | When `authored === seq.length`, drop the "so far / the rest" clause. Label the hours "for the 90-day core" until a path is chosen. | `components/daily/DailyDashboard.tsx` | S | C (Daily flow) |
| A-04 | All content counts | Medium | **There is no central content registry.** Counts are either derived on each page from that page's own loader, or typed by hand. The hand-typed ones are correct today but will drift:<br>- nav `65 topics`, `150 graded questions`, `Six practice databases`, `Seven generated business datasets`, `18 guided data projects, six of them capstones`;<br>- the `/practice/python` title and meta `170`;<br>- the `/schema` meta "all 8 tables";<br>- help text: SQL course `18 lessons … 61 exercises`, `167 topics, 65 of them on SQL`, `22` patterns, `33` guides, `17` mind maps, and `six practice databases` 7 times. | `lib/navigation.ts:43,59,67,79,95`. `pages/PythonPracticePages.tsx:64-65`. `pages/SchemaPage.tsx:27`. `help/content/library-career.ts:24-27,91`. `help/content/sql.ts:93,139,145,150,233,243,328`. `lib/learnPaths.ts:62`. Every value checked against records (coverage table below). | Each module loads its own content, and the nav, help and SEO strings are static, so nothing can reference a live count. | Add one generated registry (`content/registry.json`, written and drift-checked by a vitest file). This follows the existing `content/lab/items.json` and `vnotes/subjects/subject-meta.json` pattern. Add a typed accessor, `lib/contentRegistry.ts`. Point every hand-typed count at it. | see Stage 2 | M | B (nav), C (Python page), D (help for notes), F (entry-chunk size) |
| A-05 | README | Medium | **The README feature list is stale.**<br>- It says "`/projects-lab`: 12 projects with 69 tasks". Live: 18 projects, 134 tasks.<br>- It says "`check_python_blocks.py` … (all 150 problems)". There are 170.<br>- It describes "`/learn`: dashboard with daily goal…", but `/learn` is the learning hub.<br>- It does not mention Daily Learning (270 lessons), Visual Notes (331), the Phase 6 lab (7 datasets, 14 cases, 30 debugging challenges, 3 pipeline scenarios) or the capstones.<br>- Test and page counts ("47 test files, 333 tests", "662 static HTML pages") are older than the 1,528 sitemap URLs. | `README.md:27,38,134,158,160`. Live `/projects-lab`: "Projects 18 · 134 tasks · 127 auto-checked". Live `sitemap.xml`: 1,528 `<loc>`. | Nobody updated the README after Phases 3–6. | Rewrite the "What's on it" section from the registry's numbers. I can do the content lines. Agent F owns the test and build numbers. | `README.md` | S | F (test/build numbers) |
| A-06 | Datasets | Medium | **Two dataset families share names, and copy mixes them up.**<br>- The playground, the scenarios and the Visual Notes dataset notes use the **six practice databases**: northwind, hr, sales, ecommerce, banking, inventory.<br>- `/datasets`, the case studies, the debugging challenges and the capstones use the **seven Phase 6 datasets**: customer, ecommerce, finance, hr, inventory, logistics, sales.<br>- Four slugs (hr, sales, ecommerce, inventory) name different data in each family.<br>- The Visual Notes meta says notes exist "for every dataset", but no Phase 6 dataset has one.<br>- `/datasets` says "query in your browser", but the playground does not list the Phase 6 datasets. | `public/data/datasets/index.json` has 5 entries; with northwind that makes 6. `content/datasets/*/dataset.json` has 7. Live `/visual-notes`: dataset filter "banking ecommerce hr inventory northwind sales", "Dataset notes (6)". `pages/VisualNotesPages.tsx:209`. `pages/PlaygroundPage.tsx:170` only adds "Your datasets". | Phase 6 added a new family without renaming the old one. | Use two fixed names everywhere: "practice databases" (6, playground) and "lab datasets" (7). Make the VN meta read "every practice database". No new content. Whether VN should cover lab datasets is open question 3. | `pages/VisualNotesPages.tsx` (meta line), `lib/navigation.ts`, `pages/DatasetsPage.tsx` (DESCRIPTION wording only) | S | D (VN), E (datasets) |
| A-07 | Visual Notes / study notes | Medium | **The labels are swapped.**<br>- The nav item "**Visual study notes**" opens `/study-notes`, whose H1 is "Visual Learning Notes" (PDFs of solved problems).<br>- The nav item "**Visual notes**" opens `/visual-notes`, whose H1 is "**Visual study notes**".<br>- The footer and the learn hub resource list add a third name, "Study notes". | Live `/study-notes` `<h1>` "Visual Learning Notes". Live `/visual-notes` `<h1>` "Visual study notes". `lib/navigation.ts:44-45`. | Visual Notes reused the older feature's name. | Give each one name and use it everywhere: e.g. `/visual-notes` "Visual notes" (sketchnotes), `/study-notes` "Study-notes PDFs". | `lib/navigation.ts`, `pages/StudyNotesPage.tsx`, `pages/VisualNotesPages.tsx` (H1 and title strings only) | S | B, D |
| A-08 | Python exercises | Low | **The same 170 files are counted three ways.**<br>- Home, `/learn` and `/practice/python` say "170 Python problems".<br>- Visual Notes splits them into "130 Python + 12 Pandas + 4 NumPy + 24 Data engineering".<br>- The learner model (`lib/learning/topics.ts`) uses Python 154 (the 24 DE files stay in Python), Pandas 12 and NumPy 4.<br>Each split is right inside its own module, but someone who reads VN "130 Python exercises" against the practice page's "170" sees a contradiction. | Live `/visual-notes`: "Python: subject map 130 Python exercises… Pandas 12… NumPy 4… Data engineering 24". `lib/learning/topics.ts:7-14`. `grep -h '^topic:' content/python/*.md` gives python-pandas 12 and python-numpy 4. | No shared subject taxonomy for the Python files. | The registry should publish both splits (total, VN subjects, learner domains). Change the VN subject summary to say "130 of the 170 Python exercises…". | `lib/vnotes/subjects/subject-meta.json` is generated by its builder, so the fix goes in `lib/vnotes/subjects/build.ts` | S | D |
| A-09 | Mind maps | Low | The `/mindmaps` title, meta and H1 say "SQL mind maps", but 7 of the 17 maps are data engineering track maps (python, etl, warehousing, spark, airflow, dbt, cloud). Each map's own title also ends in "Interactive SQL Mind Map". | `ls content/mindmaps`: 10 SQL maps + 7 `*-track.json`. `pages/MindMapPages.tsx:32-37,85`. | The copy predates the track maps. | Title "Mind maps: SQL and data engineering". For track maps, add the suffix by group. | `pages/MindMapPages.tsx` | S | D |
| A-10 | Learning tracks | Low | `/data-engineering` says "0 of **102** topics read across **7** tracks" directly above a list of **8** tracks, SQL (65) included, captioned "(8 tracks)". | Live `/data-engineering`. `pages/DataEngineeringPage.tsx:142,165`. | The progress ring leaves out SQL; the list puts it back in. | Write "102 data engineering topics across 7 tracks (SQL's 65 notes are listed separately)". Or make the ring and the list cover the same set. | `pages/DataEngineeringPage.tsx` | S | none |
| A-11 | Home / Learn | Low | The same "daily lessons" figure is derived two ways. Home uses `CURRICULUM.days.length` (every record). Learn uses the count of authored days. They agree today (270), but if a day were unauthored, home would overclaim. | `pages/HomePage.tsx:49` vs `components/learn/LearnHero.tsx:14`. | No shared accessor. | Both read `registry.daily.lessonsPublished`. | `pages/HomePage.tsx`, `components/learn/LearnHero.tsx` | S | B |
| A-12 | Learn paths | Low | The SQL Developer path card shows "**30 lessons**", which are Daily days 31–60. Its "**Next:**" is "SQL SELECT Basics", lesson 1 of the separate 18-lesson SQL course. The figure and the next step come from two different lesson sets, unlabelled. (The Analyst and Engineer cards say "90 lessons" with Next = Day 1; they do explain "Builds on the 90-day common core".) | Live `/learn`: "30 lessons 65.3 h planned … SQL Developer … Next: SQL SELECT Basics". `lib/learnPaths.ts:257-275` (course preferred when not started). | This is the design (the course is an alternative start), but the label hides it. | Show "Course lesson 1" in the next line; `detail` already holds it, so render it. This is a label fix, not a logic change. | `components/learn/*` path card (C/B own; A only supplies wording) | S | B, C |
| A-13 | Counts vs admin overrides | Low | `/questions` and `/practice/python` apply the admin `question_overrides` (disabled items are hidden). Home stats, the nav, the meta descriptions, flashcards ("Revise 150…") and VN still count every built-in item, so a disabled question makes the counts disagree. | `pages/QuestionsPage.tsx:28`, `pages/PythonPracticePages.tsx:51` apply `applyOverride`. `pages/HomePage.tsx:50`, `pages/FlashcardsPage.tsx:191` use raw `data.index.length`. | Overrides are runtime (Supabase); the other counts are build-time. | Document that the registry counts built-in content. Optional: the index pages show "N of 150 (k hidden by admin)". | `pages/QuestionsPage.tsx` (optional) | S | F (sync), C |
| A-14 | Search coverage | Low | Site search (⌘K) indexes 9 kinds: nav tools, Daily lessons, Python exercises, notes, patterns, mind maps, concept guides, SQL questions, shortcuts. It does **not** index the 18 projects, 16 scenarios, 4 interview sets, 18 SQL-course lessons, 14 lab cases, 30 debugging challenges, 7 lab datasets or 331 Visual Notes. Hand-typed nav descriptions are also indexed as search text, so a stale count would show up in search too. | `lib/searchIndex.ts:20-40`. | Search was built before those modules. | Out of A's scope to build. B or the coordinator should consider adding the missing kinds from the registry's record lists. | `lib/searchIndex.ts` | M | B |
| A-15 | Visual Notes SEO | Low | The `/visual-notes` title, "SQL, Python, Pandas and NumPy sketchnotes", leaves out the fifth subject: Data engineering (24 notes plus a subject map). | `pages/VisualNotesPages.tsx:208`. Coverage doc row "python problem · data-engineering 24". | Copy predates the DE subject. | Add "and data engineering". | `pages/VisualNotesPages.tsx` | S | D |
| A-16 | Lab duplication / labels | Low | Two debugging hubs with similar names:<br>- `/lab/debug` "Debugging challenges": 30, from `content/debug/{sql,py}-*.json`;<br>- `/debug-lab` "Pipeline debugging lab": 9 older scenarios, from `content/debug/scenarios.json`, which `lib/lab/content.ts:3` calls "older".<br>Neither page names or links the other. | `pages/DebugLabPage.tsx:12`. `lib/lab/content.ts:3`. `lib/navigation.ts:81,91`. | Phase 6 added a new hub next to the old one. | Keep both (rule 5). Add one cross-reference line to each, and in the nav describe `/debug-lab` as "9 guided pipeline bugs". | `lib/navigation.ts`, `pages/DebugLabPage.tsx` | S | E |

## Content coverage table

Records are counted from the source files. "Published" counts prerendered routes in the live `sitemap.xml`, which has 1,528 URLs.

**Incomplete** comes from the completeness scan.
- No placeholder, empty section, broken reference, or missing solution, expected output, rubric or explanation was found in any category.
- Every `TODO` hit is intended: either starter code (projects) or lesson subject matter (e179 teaches linting for leftover TODOs).
- Mind-map leaves with `children: []` are normal leaves.

| Category | Source file(s) | Records available | Published routes | Incomplete | Where counts are displayed | Displayed value | Correct? |
|---|---|---|---|---|---|---|---|
| Daily Learning lessons | `content/daily/curriculum.json` (meta), `content/daily/days/<id>.md` + `.json` | 270 records: 90 common (d001–d090), 90 Analyst (a091–a180), 90 Engineer (e091–e180). A learner's route is 180. 29 phases. Kinds: 229 lesson, 19 project, 7 checkpoint, 15 capstone. 1,869 exercises (1,259 python, 387 sql, 223 written), 1,406 checks. | 270 (90 `/daily/day/N`, 90 `/daily/analyst/day/N`, 90 `/daily/engineer/day/N`) + `/daily` | 0 missing. 90 days carry an `environment` note (44 a, 39 e, 7 d): they need software the browser cannot run. 223 written exercises are self-assessed against a rubric. This is honest by design, not a gap. | Home hero (derived, `days.length`); nav (hard-coded "180-day"); `/daily` title, meta and overview (hard-coded 180/90 + derived); `/learn` hero (derived, authored), roadmap note (hard-coded 180/90); help `learning.ts`, `library-career.ts` (hard-coded 180/90); `LessonWorkspace` "Day N of 180" | 270 / 180 / 90 | Each true; the labels clash (A-01). `/daily` "lessons written so far" is stale (A-03). |
| SQL questions | Sibling repo `../northwind-sql-practice` (150 `Q*.md`) → `scripts/build_public_data.py` → `public/data/index.json`, `topics.json`, `q/<slug>.json` | 150 (numbers 1–208 with gaps). 16 topics. 50 Easy / 60 Medium / 40 Hard. All have solution and explanation. `related` is empty on 88 (optional field). | 151 (`/questions` + 150), 16 `/topics/<slug>` | 0 | Home hero, home meta, home topics (derived); `/questions` title (derived); flashcards meta (derived); nav "150 graded questions" (hard-coded); VN subject summary (generated); README (hard-coded) | 150 / 16 topics | Yes |
| SQL course lessons | `content/lessons/*.md` | 18 lessons, 61 ```` ```exercise ```` blocks | 18 `/learn/<slug>` | 0 | Learn hub course note (derived); help (hard-coded "18 lessons … 61 exercises") | 18 / 61 | Yes (help is hard-coded) |
| Python / pandas / NumPy exercises | `content/python/*.md` (PY-001…PY-170) | 170. Note topics: python-pandas 12, python-numpy 4. 6 categories. Difficulty 58 Easy / 71 Medium / 41 Hard. All 170 have every section plus a `task` block. | 171 (`/practice/python` + 170) | 0 | Home hero (derived), `/learn` (derived), `/practice/python` intro (derived), `/practice/python` title and meta (hard-coded "170"), VN subject maps (generated: 130/12/4/24), README (hard-coded 170) | 170; VN 130+12+4+24 | Yes, but split differently by section (A-08) |
| Theory notes (SQL + tracks) | `content/notes/<category>/*.md`, `content/tracks.json` (7 tracks) | 167 = 65 SQL (8 categories) + 102 track notes (python 21, etl 15, warehousing 13, spark 15, airflow 14, dbt 11, cloud 13). 640 interview Q&A blocks. | 168 (`/notes` + 167) | 0 | Nav "SQL notes · 65 topics" (hard-coded); `/notes` H1 "SQL notes" + "167 topics" (derived count, wrong label); `/learn` "167 theory notes" (derived); `/data-engineering` "102 … 7 tracks" / "(8 tracks)" (derived); help "167 topics, 65 of them on SQL" (hard-coded); README "65 SQL theory notes", "7 tracks with 102 topics" (hard-coded) | 65 / 167 / 102 | Counts correct, labels wrong (A-02, A-10) |
| Learn topic library | `lib/learnTopics.ts` (notes + analytics modules) | 178 = 167 notes + 11 analytics modules | 178 `/learn/topic/<slug>` | 0 | `/learn` "178 topics" (derived) | 178 | Yes |
| Patterns | `content/patterns/*.md` | 22 | 23 | 0 | `/learn` resources (derived), help (hard-coded 22), README (hard-coded 22) | 22 | Yes |
| Concept guides | `content/concepts/*.md` (+ `cheatsheet.md`) | 33 (+1 cheat sheet) | 34 + `/cheatsheet` | 0 | `/learn` resources (derived), help (hard-coded 33), `/concepts` row count | 33 | Yes |
| Shortcuts / cheat sheets | `content/shortcuts/*.json` (13 categories) + 2 `.md` pages | 13 categories + 2 pages | 3 (`/shortcuts` + 2) | 0 | No count shown | n/a | n/a |
| Mind maps | `content/mindmaps/*.json` | 17 = 10 SQL + 7 track maps | 18 | 0 | `/learn` resources (derived), `/mindmaps` "17 maps" (derived), help (hard-coded 17), README (hard-coded) | 17 | Count yes; "SQL mind maps" label wrong (A-09) |
| Flashcards | Derived from the 150 SQL questions (`progress.cards`) | 150 cards | `/flashcards` | 0 | `/flashcards` meta "Revise 150…" (derived) | 150 | Yes |
| Interview sets | `content/sets/*.md` | 4 sets (data-analyst 21, data-engineer 20, faang-style 22, top-20 20 questions); all question refs resolve | 5 | 0 | `/interview` "4 sets", meta "top 20" | 4 / 20 | Yes |
| Career answer cards | `## Interview questions` → `###` in every note (`lib/career.ts:263`) | 640 | `/career/answers` | 0 | README "more than 400" | >400 | True but stale |
| Business scenarios | `content/scenarios/*.md` | 16 over 6 practice DBs (banking 2, ecommerce 3, hr 3, inventory 2, northwind 3, sales 3); all have `solution` + `alternative` | 17 | 0 | `/scenarios` meta "six realistic databases" (hard-coded), README "16" | 6 / 16 | Yes |
| Guided labs (DQ, DE) | `lib/lab/dqContent.ts`, `lib/lab/deContent.ts` | 12 DQ exercises (5 dimensions), 10 DE scenarios | `/dq-exercises`, `/de-scenarios` | 0 | Nav "Five dimensions" | 5 | Yes |
| Pipeline debugging lab (older) | `content/debug/scenarios.json` | 9 | `/debug-lab` | 0 | No count | n/a | n/a (A-16) |
| Debugging challenges | `content/debug/{sql,py}-*.json` | 30 (15 SQL, 15 Python); no empty fields | 31 | 0 | `/lab/debug` "All (30)" (derived) | 30 | Yes |
| SQL case studies | `content/cases/*.json` | 14 cases (2 per lab dataset), 60 graded tasks | 15 | 0 | `/lab/cases` (derived) | 14 | Yes |
| Pipeline playground | `lib/lab/pipeline` + lab datasets | 3 scenarios, 6 graded stages | `/lab/pipeline` | 0 | `/lab/pipeline` "3 scenarios" (derived) | 3 | Yes |
| Lab datasets (Phase 6) | `content/datasets/<slug>/dataset.json` | 7 (customer, ecommerce, finance, hr, inventory, logistics, sales) | 8 | 0 | Nav "Seven generated business datasets" (hard-coded), `/datasets` "7 datasets" (derived) | 7 | Yes; name clash with practice DBs (A-06) |
| Practice databases | `public/data/northwind.sql` + `public/data/datasets/{hr,sales,ecommerce,banking,inventory}.sql` | 6 (Northwind has 8 tables) | `/playground`, `/schema` | 0 | Nav, help (7×), `learnPaths` "Six practice databases" (hard-coded), `/schema` meta "all 8 tables" (hard-coded) | 6 / 8 | Yes |
| Projects Lab | `content/projects/*.md` | 18 = 12 guided + 6 capstones (`capstone-*`, one per lab dataset except logistics). 134 tasks, 127 auto-checked. Tasks without a `solution` are decision or manual tasks. | 19 | 0 | Home hero (derived), `/projects-lab` (derived), `/learn` "All 18 projects" (derived), nav "18 … six of them capstones" (hard-coded), README "12 projects with 69 tasks" (stale) | 18 / 6 | Yes except README (A-05) |
| Visual Notes | `lib/vnotes/registry.ts` providers; `docs/VISUAL_NOTES_COVERAGE.md` (drift-tested) | 331 = 6 dataset + 5 subject + 150 SQL + 170 Python (130 python, 12 pandas, 4 numpy, 24 DE); coverage doc says 331/331 complete | 332 (`/visual-notes` + 6 + 5 + 150 + 170) | 0 per coverage doc (not re-run) | `/visual-notes` "331 notes" (derived), subject summaries (generated) | 331 | Yes; "every dataset" meta overclaims (A-06), title omits DE (A-15) |

**Completion state.** Each learner's completion lives in that learner's own store, and nothing in a content file says "completed". I verified these keys in code:
- SQL: `progress.questions[n].solvedAt` (`pages/LearnHubPages.tsx:173`).
- Python: `progress.lessons["py:<slug>"]` (`:174`).
- Notes: `progress.read[slug]` (`pages/NotesPages.tsx:32`).
- Flashcards: `progress.cards[*].box >= 5` (`pages/FlashcardsPage.tsx:185`).
- Daily: `DailyState.days[id]` (`lib/dailyProgress`).
- Projects: `getProjectProgress`.
- Lab items: evidence refs `case:` / `debug:` / `pipe:` / `cap:` (`content/lab/items.json`, 138 items).

No module shows missing content as complete.

**Planned.** No planned or unbuilt records exist in any content source. The only "planned" state in code is Daily's "content coming" / "Lesson in preparation" branch (`lib/daily.ts:7`, `DailyDashboard.tsx:162`). It cannot be reached now because `AUTHORED_IDS` covers all 270 days, though its copy still leaks into the overview (A-03).

## Registry status

There is **no central content registry.** These partial catalogues exist, each scoped to one feature:

- `content/lab/items.json` + `lib/lab/items.ts`. Generated and drift-tested by `src/test/siteLabItems.test.ts`. Holds the 138 graded lab items (60 case, 42 cap, 30 debug, 6 pipe).
- `lib/learning/topics.ts`. The cross-domain topic taxonomy (SQL 16, Python 6, Pandas 4, NumPy 1) for the learner model.
- `lib/vnotes/registry.ts` + `subjects/subject-meta.json`. Drift-tested by `vnotesSubjects.test.ts` and `vnotesCoverage.test.ts`.
- `lib/searchIndex.ts`. A runtime list of 9 content kinds.
- `content/tracks.json`. Track to topic map.
- `lib/content.ts` and `lib/data.ts` are loaders only, with no counts.

To build one: add a vitest generator that loads each category with its existing loader (in node, as the lab items test does) and writes a small `content/registry.json` of counts, plus subsets such as SQL vs track notes, capstones, and Python subject splits. The test fails when the file drifts. Then a 1 kB typed accessor `lib/contentRegistry.ts` imports it synchronously, so the nav, help, SEO and SSR can use it with no async loading.

## 1. Already done

- **Most visible counts are derived.** These read their own loader's data:
  - home hero (SQL, Python, projects) and home meta: `pages/HomePage.tsx:31,50-52`;
  - home topic list: `HomeTopics.tsx:20-26`;
  - `/questions` title: `QuestionsPage.tsx:63`;
  - flashcards meta: `FlashcardsPage.tsx:191`;
  - `/practice/python` intro and progress: `PythonPracticePages.tsx:73`;
  - Projects Lab stats; lab cases, debug and datasets counts;
  - learn hub resources: `LearnHero.tsx:113-116`;
  - Visual Notes total.
- **Daily Learning is fully authored.** All 270 of 270 days have both `.md` and `.json`, with no orphans. Checked with `node -e` over `content/daily/days` ("authored 270 {common: 90, analyst: 90, engineer: 90}"). That agrees with `docs/DAILY_LEARNING_CONTENT_COVERAGE.md`: same exercise totals (1,869), checks (1,406) and environment-note days (90).
- **Visual Notes cover all 331 items.** All 331 eligible items have a note, per `docs/VISUAL_NOTES_COVERAGE.md`. That file is generated and drift-tested. I did not re-run the test. I re-derived 331 = 6 + 5 + 150 + 170 from the sources.
- **Generated catalogues are drift-tested:** lab items, VN subject meta, VN coverage.
- **The content is complete.** The scan found no placeholders, empty sections, broken question, project, note or Python references, or missing solutions, expected output, rubrics or check explanations in notes, patterns, concepts, scenarios, sets, lessons, Daily, Python, cases, debug or datasets.
- **Every record category is prerendered.** The live sitemap has 1,528 URLs, and the per-category counts match the records (coverage table).

## 2. Stage 2 proposal

Do not change any target. The 90-day common core, the optional 90-day Analyst and Engineer paths and every route stay as they are.

1. **Content registry (A-04, A-11).**
   - Add `src/test/contentRegistry.test.ts`. It generates `content/registry.json` (set `REGISTRY_WRITE=1` to write) and fails when the file drifts. Each count comes from the category's real loader or files:
     - daily `{records, common, analyst, engineer, programmeDays, commonDays, authored}`;
     - sql `{questions, topics, easy, medium, hard}`;
     - sqlCourse `{lessons, exercises}`;
     - python `{total, vnSubjects, learnerDomains}`;
     - notes `{total, sql, tracks, trackCount}`;
     - patterns, concepts, mindmaps `{total, sql, track}`, sets, scenarios;
     - projects `{total, capstones, tasks}`;
     - practiceDatabases, labDatasets, cases, debug `{sql, py}`, pipeline, dq, de, debugLab, vnotes.
   - Add `lib/contentRegistry.ts` with typed getters and plural helpers.
2. **Label fixes from the registry (A-01, A-02, A-03, A-07, A-09, A-10, A-15, A-06 copy).**
   - Home and learn daily stat with the 180/90 caption. The exact wording waits on open question 1.
   - `/notes` header "Theory notes", with the 65 SQL / 102 track split.
   - Nav descriptions read the registry.
   - `/daily` overview: drop the stale clause, and scope the hours.
   - Unify the names of the study-notes and visual-notes pages.
   - Mind map titles, the DE ring caption, the VN title and meta.
   - Dataset family naming ("practice databases" vs "lab datasets").
3. **Hard-coded help and SEO counts (A-04).** `help/content/library-career.ts`, `help/content/sql.ts`, `PythonPracticePages` SEO, `SchemaPage` meta and `learnPaths.ts:62` practice description all read the registry.
4. **README (A-05).** Rewrite the "What's on it" content lines from the registry numbers. F supplies the test and build lines.
5. **Optional, lower priority.**
   - A-08: VN subject summary wording, via `lib/vnotes/subjects/build.ts` and then regenerating `subject-meta.json` with `VN_UPDATE=1`.
   - A-16: cross-links between the two debugging hubs.

**Files I need to own in stage 2:**

- New files:
  - `frontend/src/site/lib/contentRegistry.ts`
  - `frontend/src/site/content/registry.json` (generated)
  - `frontend/src/test/contentRegistry.test.ts`
- Existing files, copy and count expressions only:
  - `frontend/src/site/lib/navigation.ts` (`desc` strings only; B owns structure and labels, so coordinate the label part of A-07)
  - `frontend/src/site/pages/HomePage.tsx` (hero `stats` array only; coordinate with B)
  - `frontend/src/site/components/learn/LearnHero.tsx` (stat list only)
  - `frontend/src/site/pages/NotesPages.tsx`
  - `frontend/src/site/components/daily/DailyDashboard.tsx` (overview sentence, lines 96–106 only; coordinate with C)
  - `frontend/src/site/pages/PythonPracticePages.tsx` (`Seo` title and description only; coordinate with C)
  - `frontend/src/site/pages/SchemaPage.tsx` (meta only)
  - `frontend/src/site/pages/MindMapPages.tsx`
  - `frontend/src/site/pages/DataEngineeringPage.tsx`
  - `frontend/src/site/pages/VisualNotesPages.tsx` (`Seo` lines 208–209 and the H1 string only; coordinate with D)
  - `frontend/src/site/pages/StudyNotesPage.tsx` (H1 and title strings only; coordinate with D)
  - `frontend/src/site/pages/DatasetsPage.tsx` (`DESCRIPTION` wording only; coordinate with E)
  - `frontend/src/site/help/content/library-career.ts`
  - `frontend/src/site/help/content/sql.ts`
  - `frontend/src/site/lib/learnPaths.ts` (the practice `desc` string at line 62 only)
  - `README.md` (content lines only)
- Optional:
  - `frontend/src/site/lib/vnotes/subjects/build.ts` + `subject-meta.json` (coordinate with D)
  - `frontend/src/site/pages/DebugLabPage.tsx` (one cross-link line; coordinate with E)

Targeted tests to run after: `TZ=UTC npx vitest run src/test/contentRegistry.test.ts`, plus any existing test that asserts these strings. The coordinator should grep `src/test` for "SQL notes", "180-day" and "65 topics" before assigning.

## 3. Open questions for the owner

1. **The daily headline figure.** Should the home and learn heroes lead with the learner's route ("180-day plan") or the catalogue size ("270 lessons: 90 core + 90 Analyst + 90 Engineer")? Both are true. This was deferred in 4B and 4C as an owner decision.
2. **`/notes` scope.** Should `/notes` stay as the page for all 167 notes, retitled "Theory notes"? Or should it show only the 65 SQL notes, with the 102 track notes reached only through `/data-engineering`? The route stays either way.
3. **Lab datasets in Visual Notes.** Should Visual Notes get dataset notes for the 7 lab datasets? That is new content, so it is out of scope for a label pass. If not, the copy will say "practice databases" only.

# B findings: information architecture, navigation, homepage, first-time and returning users

Agent B, stage 1 (read-only). Worktree `sql-practice-platform-master`, base `b5d2019`. No source file was changed.

Method:

- Code read: `lib/navigation.ts`, `components/SiteLayout.tsx`, `components/AppSidebar.tsx`, `components/ui.tsx` (Breadcrumbs), `routes.tsx`, `pages/HomePage.tsx`, `components/home/*`, `help/Onboarding.tsx`, `help/progress.ts`, `lib/dailyResume.ts`, `lib/resume.ts`, `components/ResumeProjects.tsx`, `pages/LearnPages.tsx` (DashboardPage), `lib/progress.ts`, `lib/dailyProgress.ts`.
- Breadcrumb and group logic: I ran a copy of `navigation.ts` with `node --experimental-strip-types` over 51 paths (output quoted below where it is used).
- Live site, anonymous, read-only: Playwright with `channel: "chrome"` and `serviceWorkers: "block"`, at 1440 and 390, in light and dark. I ran two scripts (`.tmp-mB-home.mjs`, `.tmp-mB-ret.mjs`, both deleted afterwards).
- Returning-user state was seeded only into keys the code reads:
  - `sqlp.public.progress`: Progress v1, Q1 solved, Q2 attempted, a `recent` note visit 20 days old, Daily `d001` completed and `d002` last visited yesterday;
  - `df.help.v1` with `onboarding: "skipped"`;
  - `sqlp.theme`.
- Screenshots are in `/private/tmp/claude-501/s/043377805808/scratchpad/mB/`: `home-{1440,390}-{dark,light}-{fold,full}.png`, `menu-390-dark*.png`, `ret-home*.png`, `ret-dash.png` and `crumbs-daily.png`.

## Findings

| ID | Module | Severity | Finding | Evidence | Root cause | Recommended fix | Files | Effort | Overlaps |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B-01 | Mobile nav | High | The mobile drawer's accordion does not collapse. All six groups are always expanded (60 links, 2,697 px of scroll), and every chevron still says "closed". | Live, 390 px, `/questions`, drawer open: every `[data-group-list]` has `hidden: true`, `display: "flex"` and `aria-expanded="false"`. Seen in `menu-390-dark.png`: Home and Learn are both expanded before anything is tapped. `SiteLayout.tsx:262` `<div data-group-list hidden={!isOpen} className="ml-3 flex flex-col ...">`. | The Tailwind `flex` class overrides the UA/preflight `[hidden]{display:none}` rule (same specificity, later layer). The desktop sidebar `<ul hidden>` has no display class, so it works. | Swap `flex flex-col` for `hidden:`-safe markup: put the flex on an inner wrapper, or add `[&[hidden]]:hidden`. Then check that `useDisclosureMotion` still animates. Add a unit or e2e assertion that a closed group is not displayed. | `components/SiteLayout.tsx` | S | F (a11y) |
| B-02 | IA / nav groups | High | The groups do not match the owner's six destinations. Learn has 14 items, Practice 13 and Labs 15; Projects has 2. Several of the owner's wanted entries are missing or sit in the wrong group. | Node run: `Home:6 Learn:14 Practice:13 Labs:15 Projects:2 Career:6`. Against the owner's list: <br>- **Learn** lacks a "Paths" label (it says "Learning hub") and mixes in History, Patterns, Concepts and Shortcuts. <br>- **Practice** has no Pandas or NumPy entry. Interview sets, the leaderboard, the query helper and solution comparison crowd it. <br>- **Projects** has no "Data Engineering" item. "Portfolio" sits in Career (`navigation.ts:105`) while "Portfolio export" sits in Projects. <br>- **Career** has no hub link: `/career` exists but is not in the nav. Interview sets are in Practice, and skill assessments are not under Career. | Items were added feature by feature, with no primary/secondary split. | Regroup in `NAV_GROUPS` to the owner's model, with a primary list of at most 7 per group and an optional `more` flag rendered under a `-- more` sub-label. Every current item stays in the nav, so no route is lost (proposal below). Update the `siteNav.test.tsx` expectations (`/portfolio` moves to projects). | `lib/navigation.ts`, `components/AppSidebar.tsx`, `components/SiteLayout.tsx`, `src/test/siteNav.test.tsx` | M | E (Projects/Career labels), C (Practice labels) |
| B-03 | IA / duplicates | Medium | There are confusing near-duplicate destinations. <br>- `/study-notes`, nav "Visual study notes", page title "Visual Learning Notes", is a PDF export of solved problems. `/visual-notes` ("Visual notes") is the sketchnote library. <br>- `/review` "Revision queue" and `/history` "History & revision". <br>- `/assessments` "Assessments" (server-graded, needs sign-in) and `/assessment/practice` "Practice assessment", both in Practice. <br>- `/dq-exercises` and `/data-quality`. <br>- `/lab/debug`, `/debug-lab` and footer `/debug` (developer diagnostics). | `navigation.ts:42-51,57-63,77-82`. `StudyNotesPage.tsx:135-136`. `AssessmentsPage.tsx:86-91` (sign-in required). `DebugCenterPage.tsx:149` ("Developer Diagnostics", noindex). | The labels were never reconciled when the newer features landed. | Rename, don't remove. <br>- `/study-notes`: "PDF study notes (solved problems)". <br>- `/history`: "Submission history". <br>- `/assessments`: move to Career as "Skill assessments (timed)". <br>- `/assessment/practice`: stays in Practice as "Assessments". <br>- Debug: "Debugging challenges" (`/lab/debug`) is primary; "Pipeline debugging lab" goes under more. <br>- Drop `/debug` from the public footer (see B-07). | `lib/navigation.ts`, `components/SiteLayout.tsx` (footer) | S | D (study-notes naming), C (assessments) |
| B-04 | Breadcrumbs | Medium | Some pages show two trails at once, and they disagree. The header crumb is also hidden below `md`, so phones get no trail on most pages. Group crumbs ("Learn", "Labs") are never links, because groups have no hub. | Live 1440: <br>- `/daily/day/3`: `Learn > Daily Learning` plus `Daily Learning > Python fundamentals > Day 3`. <br>- `/visual-notes/dataset/northwind`: `Learn > Visual notes` plus `Visual notes > Dataset notes > Northwind dataset`, where "Dataset notes" links to the same `/visual-notes` (`VisualNotesPages.tsx:341`). <br>- `/lab/cases`: `Labs > SQL case studies` plus `Lab > Case studies` ("Lab" vs "Labs"). <br>- 390 px: header crumb `isVisible = false` (`SiteLayout.tsx:222` `hidden ... md:block`). <br>- No crumb at all on `/career`, `/workspace`, `/settings*`, `/cheatsheet`, `/profile`, `/debug` (node run: `[]`). | Two crumb systems: the header one from `breadcrumbFor`, and per-page ones in `DailyPages.tsx:94`, `VisualNotesPages.tsx:341`, `LabHead.tsx:10` and `DatasetHead.tsx:17`. | Make `breadcrumbFor` the single source. Let it accept an optional page tail (a `PageCrumbs` context or `crumbs` prop through `Seo`/`PageHeader`). Render it once, in the header on desktop and at the top of `main` below `md`. Link group crumbs to the group's first primary item or hub (`/learn`, `/career`). Add `/career` and `/workspace` to nav or crumb rules. | `lib/navigation.ts`, `components/SiteLayout.tsx`, `components/ui.tsx` (Breadcrumbs). The per-page crumb removals touch `DailyPages.tsx`, `VisualNotesPages.tsx`, `lab6/shared/LabHead.tsx` and `lab6/datasets/DatasetHead.tsx`. | M | C (Daily), D (Visual notes), E (lab heads) |
| B-05 | Homepage | High | The "Where to start" and "Continue learning" block sits far below the fold, after a five-scene story. A returning learner must scroll about 5 screens to reach Resume. The page is 11,111 px tall at 1440 and 13,484 px at 390, with 9 sections. | Live: `#continue-learning` top is 4,770 px at 1440 (returning seed); headings order in `HomePage.tsx:45-63` (Hero, Story, Next, Lens, Stamps, Domains, Journey, Tools, Topics). `home-1440-light-full.png`. | Phase 4B ordered the page as an argument (story first) and did not give the returning-user path its own placement. | Keep the hero as it is. Move `HomeNext` directly after `HomeHero` (one line in `HomePage.tsx`). For a returning learner, the hero's primary CTA already says "Continue learning". Add a compact "last activity" line under the CTAs, linking to `#continue-learning`. | `pages/HomePage.tsx`, `components/home/HomeHero.tsx` | S | none |
| B-06 | Homepage | Medium | The secondary CTA is "Explore Curriculum" (to `/daily`), not "Explore Practice". Both hero CTAs lead into Daily, and the first Daily lesson is Python ("Install Python"), on a site whose title is "Learn SQL & Data Engineering". | Live CTAs: `Start Learning -> /daily/day/1`, `Explore Curriculum -> /daily`. `HomeHero.tsx:30-31`, `HomePage.tsx:26`. | | Change the secondary CTA to "Explore Practice", pointing at `/questions` (or at a Practice landing; see the open questions). Keep "Start Learning" pointing at Daily Day 1 or the resume target, as now. | `components/home/HomeHero.tsx` | S | none |
| B-07 | Homepage / content | Medium | Sections repeat themselves, and parts of the brief are missing. <br>- Three index sections overlap: "Four areas, one connected path", "Learn, practise, build, prove, grow" and "Learn by doing, not just reading". They repeat the same links: `/practice/python` appears 5 times (Story, Domains, Journey, Tools, Lens group); `/etl-builder` 3; `/query-visualizer` 3. <br>- Headline variants repeat "Learn ...": "Learn, practise...", "Learn by doing...", "Learn by topic". <br>- Missing: a who-it's-for line, a learning-path preview (the four `/learn` paths), a featured Visual Notes block, a datasets/Labs showcase, a projects showcase and a skill progression. <br>- Not in the full site footer: `/visual-notes`, `/datasets`, `/lab/*`, `/assessment/practice`, `/portfolio/export`. It does list `/debug` (developer diagnostics) under "Labs and projects" (`SiteLayout.tsx:306`). | `HomeSections.tsx:11-36,72-78,117-124`; `homeData.ts:14-18`; Playwright headings list (31 headings). Footer arrays in `SiteLayout.tsx:302-307`. `siteSanityAudit.test.ts:20` is named "header groups and footer links are fully in sync" but only checks the group ids. | Sections were added in phases; the 4B redesign restyled them without merging them. | Merge Domains, Journey and Tools into one "What you learn, and the path" index: the four paths as rows (reusing `LEARN_PATHS`), each with skills gained and its first step. That frees space for two new ruled-index sections in the ledger style (no cards, `(N rows)` footers): <br>- "Study from Visual Notes", with 3 real notes from the vnotes registry, linked; <br>- "Datasets and projects", with the real dataset list and 3 projects. <br>Generate the full footer from `NAV_GROUPS` primary items, so it stays in sync, and drop `/debug`. | `components/home/HomeSections.tsx`, `components/home/homeData.ts`, `pages/HomePage.tsx`, `components/SiteLayout.tsx` (footer) | M | A (any counts shown), D (vnote titles), E (datasets/projects) |
| B-08 | First-time UX | Medium | There is no "choose a goal" step, and the site gives three different first steps. <br>- Home "Start Learning" goes to Daily Day 1 (Python). <br>- Dashboard "Start the first lesson" goes to `/learn/<lessons[0]>` (the SQL `select-basics`). <br>- The onboarding card offers Daily Day 1, SQL practice and the playground. <br>- A new learner's "Where to start" queue lists five items at once: Day 1, Q1, a Python item, Medium "Today's challenges" and a timed mock interview. | `LearnPages.tsx:321`; `help/Onboarding.tsx:44-50`; live new-learner headings: "Day 1 of 180", "Product Revenue", "Cart Line Total", "Today's challenges", "5 questions. One timer. No hints." | No shared "first step" decision. The goal concept exists only as Daily branch paths (chosen at day 91) and as the four Learn paths. | Add one compact goal row to HomeNext's new-learner state: "What are you aiming for?" with four links to the existing path pages (`/learn/path/{sql-developer,python-for-data,data-analyst,data-engineer}`). No questionnaire and no new storage are needed (optional remembered goal: see the open questions). Hide the mock interview and Medium challenges rows until `summary.hasActivity`. Make the dashboard and onboarding "first lesson" use the same target as Home. | `components/home/HomeNext.tsx`, `help/Onboarding.tsx` (one screen's links). The dashboard line in `pages/LearnPages.tsx` belongs to C. | M | C (dashboard), A (the "Day 1 of 180" vs 270 inventory vs "1/90" figures) |
| B-09 | Returning UX | High | The dashboard's "Continue" points at the wrong thing. It uses `progress.recent[0]`, which only notes, mind maps and patterns write. A learner who is mid-lesson (Daily Day 2) and mid-question (Q2) gets "Continue: Indexes", a note opened 20 days ago. | Live, seeded: dashboard button `Continue: Indexes -> /notes/indexes` (`ret-dash.png`). Home correctly shows `Resume: Day 2` and `Q2 Resume Attempt`. Code: `LearnPages.tsx:259,318-321`. `recordVisit` callers are only `NotesPages.tsx:96`, `MindMapPages.tsx:65` and `PatternsPages.tsx:61`. | Two resume models: `dailyResume` plus the recommenders on Home, and `progress.recent` on the dashboard. | Pick the most recent of three: the Daily `lastVisit` not completed, the SQL `startedAt` not solved, and `recent[0]`. Show it on both Home and the dashboard. Put the selector in a small pure helper (e.g. `lib/continueTarget.ts`) used by both. | New `lib/continueTarget.ts` (B), consumed in `components/home/HomeNext.tsx` (B) and `pages/LearnPages.tsx` (C) | S | **C (dashboard owner)** |
| B-10 | Nav / reachability | Medium | Several routes are reachable only from context, or not at all. <br>- `/career` hub: not in the nav; linked only from help content. <br>- `/cheatsheet`: footer and in-page links only. <br>- `/profile`: leaderboard rows only (fine). <br>- `/workspace`: contextual "Open in workspace" (fine). <br>- `/settings`: drawer gear and account menu. <br>- `/debug`: footer only, and it should not be public-facing. <br>- `/dashboard`: in the nav, but not linked from the homepage or the account menu (the account menu has Progress and Portfolio). | grep of inbound links (see the route table below). `SiteLayout.tsx:118-122` (account menu). `components/home/*` has no `/dashboard` link. | | Add `/career` as Career's first item ("Career hub"). Add "Dashboard" to the account menu and a "Dashboard" link in HomeNext's header for returning learners. Put `/cheatsheet` under Learn "more". | `lib/navigation.ts`, `components/SiteLayout.tsx`, `components/home/HomeNext.tsx` | S | C |
| B-11 | Practice: Pandas/NumPy | Medium | The owner wants Pandas and NumPy in Practice, but no entry point exists. Python practice has no library filter, and its filters are local state (not in the URL). 12 exercises import pandas and 4 import numpy. The practice assessment does cover "Pandas or NumPy topics". | `grep -l "import pandas" content/python/*.md` gives 12; numpy gives 4. Categories: advanced, dsa, etl, files, fundamentals, processing (no pandas). `PythonPracticePages.tsx:53` uses `useState`, not `useUrlFilter`. `AssessmentPracticePage.tsx:19,36`. | | Option 1 (needs C): a `lib=pandas\|numpy` URL filter on `/practice/python` via `useUrlFilter`. Then the nav adds "Pandas" and "NumPy" as deep links. <br>Option 2 (B only): nav items to `/assessment/practice`, if it can preselect a topic from the URL. <br>Don't invent new exercises. | `lib/navigation.ts` (B); `pages/PythonPracticePages.tsx`, `lib/pyPractice.ts` (C) | S-M | **C**, A (counts) |
| B-12 | Practice: original visualizer | Low | The nav item "SQL query visualizer" (`/query-visualizer`) is the plain original `VizView`. The upgraded original (`VizViewClassic`) lives on the question pages' "Visualize query" tab. Nothing in the nav says that SQL practice carries the visualizer. | `docs/SQL_PRACTICE_ORIGINAL_VISUALIZER_RESTORATION.md` status note; `navigation.ts:63`. | | Label only: "SQL Practice Visualizer", desc "Watch a query run on real rows (also on every SQL question)". No visualizer code changes (hard rule 3). | `lib/navigation.ts` | S | C |
| B-13 | Keyboard | Low | Keyboard access is mostly sound: <br>- skip link first; <br>- roving tabindex in the sidebar (one tab stop); <br>- drawer focus trap, Escape, and focus return. <br>Two issues: <br>- On `/` the sidebar starts collapsed, so a keyboard user reaches only the "Home" numeral group button and must expand the rail to reach the other groups. <br>- Two drawer controls are under 40 px (36 px and 32 px: the Studio text links). | Live tab order at 1440: `Skip to content, DataForge home, Search, Help, Toggle theme, Sign in, BUTTON Home, Start Learning...`. Drawer small targets: `":36", ":32"`. `AppSidebar.tsx:30-31`. | A collapsed rail on home by design (4B). | Keep the collapsed rail, but give each collapsed numeral button an `aria-label` that includes the group name (it has a `title` and an sr-only label already, so this is fine). Raise the drawer Studio links to `min-h-[40px]`. | `components/SiteLayout.tsx` | S | F |
| B-14 | Homepage / 4B | Low | The onboarding card uses `rounded-card`, `font-display` bold and a lucide `X`. That is acceptable, but its "main sections" screen lists each group with `items[0].desc`, which for Learn reads "Four learning paths..." and for Practice "150 graded questions". Those counts are hard-coded in `navigation.ts`. | `help/Onboarding.tsx:26`; `navigation.ts:40-43,57,100`: "180-day plan", "65 topics", "150 graded questions", "18 guided data projects", "Seven generated business datasets". | Counts are typed into the nav descriptions. | Agent A verifies every count. B changes the wording only if A asks (or derives the count from data where `navigation.ts` can import it). | `lib/navigation.ts` | S | **A** |
| B-15 | Mobile homepage | Low | At 390 px nothing overflows (`hscroll = 0` in both themes), and the hero, CTAs and result set are fine. The onboarding card covers the lower half of the first screen (expected; it is skippable). The page is 13,484 px long, so moving HomeNext up (B-05) and merging indexes (B-07) matter most on phones. | `home-390-dark-fold.png`; measured `mobileHeights: 13484`. | | Covered by B-05 and B-07. | n/a | n/a | none |

### Route reachability (routes.tsx)

How to read the Nav column:

- **N**: a nav item.
- **N\***: under a nav item's section, so it is highlighted and breadcrumbed.
- **C**: contextual links only.
- **F**: footer only.
- **X**: no inbound link found.

| Route | Nav | Notes |
| --- | --- | --- |
| `/` | N | |
| `/dashboard`, `/progress`, `/analytics`, `/mistakes`, `/achievements` | N | `/dashboard` is not linked from the homepage or the account menu (B-10) |
| `/daily`, `/daily/day/:n`, `/daily/:path/day/:n` | N, N\* | double crumb (B-04) |
| `/learn`, `/learn/path/:id`, `/learn/topic/:slug`, `/learn/:slug` | N, N\* | |
| `/notes(/:slug)`, `/patterns(/:slug)`, `/mindmaps(/:slug)`, `/concepts(/:slug)`, `/shortcuts(/:slug)` | N, N\* | |
| `/visual-notes`, `/visual-notes/:kind/:key` | N, N\* | double crumb |
| `/study-notes`, `/flashcards`, `/review`, `/history`, `/data-engineering` | N | naming (B-03) |
| `/cheatsheet` | F + C | not in nav |
| `/questions`, `/questions/:slug`, `/questions/custom` | N, N\* | `/questions/custom` linked from its page and help only |
| `/topics/:slug` | C (home topics, questions page) | no crumb, no group highlight |
| `/practice/python(/:slug)`, `/practice/python/assessment` | N, N\* | |
| `/assessment/practice`, `/assessments` | N | duplicate pair (B-03) |
| `/scenarios(/:slug)`, `/interview(/:slug)`, `/query-visualizer`, `/playground`, `/solution-comparison`, `/ai-tutor`, `/challenge`, `/leaderboard` | N, N\* | |
| `/profile` | C (leaderboard rows) | no crumb |
| `/datasets(/:slug)`, `/lab/cases(/:id)`, `/lab/debug(/:id)`, `/lab/pipeline` | N, N\* | double crumb on lab heads |
| `/etl-builder`, `/dag-simulator`, `/schema-designer`, `/dq-exercises`, `/de-scenarios`, `/data-quality`, `/data-profiler`, `/debug-lab`, `/data-generator`, `/schema` | N | |
| `/visual` and its 13 sub-routes | N, N\* | |
| `/workspace` | C ("Open in workspace") | no crumb |
| `/projects-lab(/:slug)`, `/portfolio/export` | N, N\* | |
| `/career` | X in nav; C (help content) | hub orphaned from nav (B-10) |
| `/career/planner`, `/career/companies(/:id)`, `/career/answers`, `/mock-interview`, `/readiness`, `/portfolio` | N, N\* | |
| `/settings`, `/settings/theme`, `/settings/motion` | Appearance links, drawer gear, account menu | no crumb |
| `/login`, `/signup`, `/reset-password`, `/account` | header Sign in, account menu | |
| `/admin` | account menu (admins) | |
| `/debug` | F | developer diagnostics in a public footer column (B-03) |

## Already done

- **Six top-level groups in the owner's order**: Home, Learn, Practice, Labs, Projects, Career (`navigation.ts:23-108`; `siteNav.test.tsx:19`). One path sits in one group only (a test exists, `siteNav.test.tsx:45`).
- **Desktop sidebar keyboard model** works on the live site:
  - roving tabindex with Arrow, Home and End keys (`AppSidebar.tsx:62-77`);
  - the current group opens on load;
  - the collapse choice persists (`df.sidebar.collapsed`).
- **Mobile drawer as a modal**:
  - focus trap, Escape and focus return (`SiteLayout.tsx:149-163`);
  - no horizontal scroll at 390 px (measured `hscroll 0`, light and dark).
- **Skip link** is the first tab stop (live tab order).
- **Header breadcrumbs** are generated from the nav for every page in it (node run above).
- **Hero CTA "Start Learning"** exists and switches to "Continue learning" when Daily has started. Live, seeded: `Continue learning -> /daily/day/2`.
- **Returning-user queue on Home** works:
  - Daily "Resume: Day 2", with last-opened day and progress;
  - "next.sql in progress: Category Revenue, Resume Attempt";
  - the next Python item, the active project and the 7-day strip (live seeded text, `ret-home-next.png`).
  - `lib/dailyResume.ts` correctly prefers the last-visited unfinished day.
- **A real SQL demo on Home**: the hero result set is real Northwind rows, re-checked by `siteHomeData.test.ts` per PHASE4B_HOME_REVIEW.
- **First-visit onboarding** is skippable, non-blocking and replayable (`help/Onboarding.tsx`, `df.help.v1`). It explains the sections, the Daily paths and how progress is saved.
- **Note on `lib/resume.ts` and `components/ResumeProjects.tsx`**: these are about a CV ("résumé bullets from verified project checks"), not "resume activity". They work as designed and are out of scope for Continue Learning.

## Stage 2 proposal (priority order)

1. **B-01 drawer accordion fix** (`SiteLayout.tsx`, one class change plus one test).
2. **B-09 a single "continue" target**:
   - new pure helper `lib/continueTarget.ts`, with a unit test;
   - used by HomeNext (B), and by the dashboard button through a one-line change C makes in `pages/LearnPages.tsx`, or that I make with C's agreement.
3. **B-05 move HomeNext under the hero.** Add a "last activity" line to the hero for returning learners.
4. **B-02, B-03, B-10, B-12 nav regroup**: rename and regroup, with a `more` flag. No route removed, and every current item stays in the nav. Proposed primary items:
   - **Home**: Home, Dashboard, Progress, Mistake notebook. More: Performance analytics, Achievements.
   - **Learn**: Daily Learning, Learning paths (`/learn`), Visual Notes, SQL notes, Mind maps, Flashcards, Revision (`/review`). More: Learning tracks, SQL patterns, Concept guides, Shortcuts & cheat sheets, Cheat sheet (`/cheatsheet`), PDF study notes (`/study-notes`), Submission history (`/history`). The "Start at Day 1" shortcut is dropped (the Daily page and the Home CTA already have it).
   - **Practice**: SQL practice, Python practice, Pandas and NumPy (only if B-11 option 1 lands; else omitted), Assessments (`/assessment/practice`), SQL Practice Visualizer (`/query-visualizer`), SQL playground. More: Business scenarios, Python assessment, Solution comparison, Query helper, Weekly challenge, Leaderboard.
   - **Labs**: Datasets, SQL case studies, Pipeline playground, ETL pipeline builder, Data quality exercises, Debugging challenges. More: Data quality lab, Pipeline debugging lab, DAG simulator, Schema designer, DE scenarios, Data profiler, Visual learning, Dataset generator, Northwind schema.
   - **Projects**: Guided projects, Data engineering projects (only with a real filter; see the open questions), Portfolio (`/portfolio`, moved from Career), Portfolio export.
   - **Career**: Career hub (`/career`), Interview sets (moved from Practice), Mock interview, Answer practice, Skill assessments (`/assessments`, moved from Practice), Interview readiness. More: Study planner, Prep by company type.
5. **B-04 one breadcrumb trail**, visible on phones; group crumbs link to the hub. This needs C, D and E to accept removal of their per-page `<Breadcrumbs>` (or I pass their tails through a context, without touching their pages beyond deleting one line each).
6. **B-07 homepage**:
   - merge the three index sections into one path index (four `LEARN_PATHS` with skills and a first step);
   - add a Visual Notes feature row and a datasets/projects row, from real registries, in the ledger style;
   - generate the site footer from `NAV_GROUPS` and drop `/debug`.
7. **B-06** secondary CTA "Explore Practice".
8. **B-08** goal row (4 links to the existing path pages). Hide the mock and Medium challenge rows for a new learner, and align the onboarding "start" links with Home.
9. **B-13** drawer target sizes.

Files I need to own in stage 2:

- `frontend/src/site/lib/navigation.ts`
- `frontend/src/site/components/SiteLayout.tsx`
- `frontend/src/site/components/AppSidebar.tsx`
- `frontend/src/site/components/ui.tsx`: the `Breadcrumbs` function only
- `frontend/src/site/pages/HomePage.tsx`
- `frontend/src/site/components/home/*`, including `home.css`
- `frontend/src/site/help/Onboarding.tsx`
- new `frontend/src/site/lib/continueTarget.ts`
- tests: `src/test/siteNav.test.tsx`, `src/test/siteNavFocus.test.tsx`, `src/test/siteSanityAudit.test.ts` (the nav block only), `src/test/siteHome*.test.*`, and a new `src/test/siteContinueTarget.test.ts`

Overlaps to settle with other agents:

- **Agent A**:
  - every count on Home, in the hero `\dt` inventory and in the nav `desc` strings;
  - the "Day 1 of 180" vs `daily_lessons 270` vs dashboard "1/90" figures. A decides the figures; B wires them.
- **Agent C**:
  - the dashboard Continue button (`pages/LearnPages.tsx`: C owns it, and B supplies the helper);
  - the Pandas/NumPy URL filter (`PythonPracticePages.tsx`, `lib/pyPractice.ts`);
  - the Daily lesson in-page crumb (`DailyPages.tsx:94`).
- **Agent D**: the `/study-notes` vs `/visual-notes` naming, and the Visual Notes in-page crumb (`VisualNotesPages.tsx:341`).
- **Agent E**:
  - the Projects and Career labels;
  - the "Data engineering projects" filter (`lib/projectsLab.ts`);
  - the lab head crumbs (`LabHead.tsx`, `DatasetHead.tsx`).
- **Agent F**: drawer a11y (B-01, B-13) and keyboard verification.

## Open questions for the owner

1. **Projects > "Data Engineering"**: no project filter exists for it. The 18 projects have levels Beginner, Intermediate and Advanced; 6 are Phase 6 capstones on lab datasets. Should this item:
   - link to a new "capstones" filter (agent E adds it), or
   - link to `/data-engineering` (today "Learning tracks", a Learn page)?
2. **Pandas and NumPy as separate Practice items**: should they be:
   - a library filter on Python practice (12 pandas and 4 numpy problems today), or
   - a link into the practice assessment's Pandas/NumPy topics?
3. **"Explore Practice" target**: `/questions` (SQL practice), or a new small Practice landing page that lists SQL, Python, Assessments and the visualizer? A new page means a new route; the existing routes stay.
4. **Should the goal choice be remembered?** With a remembered goal, Home and the dashboard would recommend from that path afterwards. This needs one additive field: a new `goal` in Progress (synced), or a local-only key. Without it, the goal row is just four links.
5. **Product screenshots on Home**: Phase 4B removed pictures on purpose ("no picture"). Should Home show real embedded mini-views (as the result set does today) instead of screenshots?

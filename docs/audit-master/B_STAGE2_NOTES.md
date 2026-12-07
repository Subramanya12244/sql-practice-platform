# B stage 2 notes: navigation, homepage, Continue, onboarding

Agent B. Worktree `sql-practice-platform-master`, branch `master/product-polish`. No commit, no stash, no deploy.

## Baseline

Command:

```
TZ=UTC npx vitest run src/test/siteNav.test.tsx src/test/siteNavFocus.test.tsx src/test/siteNavMotion.test.tsx src/test/siteNavSsr.test.tsx src/test/siteHomeData.test.ts src/test/siteHomeLogic.test.ts src/test/siteHomeMotion.test.tsx src/test/siteHomeScrollReveal.test.ts src/test/siteSanityAudit.test.ts src/test/siteUxHome.test.tsx src/test/siteHelpContent.test.ts src/test/siteHelpCore.test.tsx src/test/siteDashboard.test.ts
```

Result: 13 files and 131 tests passed, before any change.

"Before" screenshots are the stage-1 live captures, in `/private/tmp/claude-501/s/043377805808/scratchpad/mB/`:

- `home-{1440,390}-{dark,light}-{fold,full}.png`
- `menu-390-dark*.png`
- `ret-home*.png`
- `ret-dash.png`

## Changes

(Running log below.)

### B-01: the mobile accordion

- `components/SiteLayout.tsx`: the drawer's group list had `className="... flex flex-col"`, and that overrode the `hidden` attribute. The list now has no display class, so `hidden` hides a closed group.
- The drawer opens on the group that holds the current page.
- Long groups show a "More (n)" toggle (a button with `aria-expanded` and a `hidden` sub-list).
- Rows use `isNavItemCurrent`, so query items such as `?lib=pandas` highlight correctly.
- Test: `siteNavMotion.test.tsx` "mobile menu (UX-014)" now asserts that the current group opens, that exactly one list is visible, that no list carries a display class, and that a tap closes and reopens the group.

### B-02, B-03, B-10, B-12: the navigation regroup (D13)

`lib/navigation.ts`, `NAV_GROUPS`:

- Six destinations. Each group has at most 7 main entries; the rest are flagged `more: true` and render under "More (n)" in the sidebar and in the drawer. `splitItems()` returns the main and More lists.
  - **Home**: Home, Dashboard, Progress, Mistake notebook. More: Performance analytics, Achievements.
  - **Learn**: Daily Learning, Learning paths, Visual Notes, Theory notes, Mind maps, Flashcards, Revision queue. More: Learning tracks, SQL patterns, Concept guides, Shortcuts & cheat sheets, SQL cheat sheet (`/cheatsheet`, new in nav), My solved-problem PDFs (`/study-notes`, D7), Submission history (`/history`).
  - **Practice**: SQL practice, Python practice, Pandas (`/practice/python?lib=pandas`), NumPy (`?lib=numpy`), Assessments (`/assessment/practice`), SQL Practice Visualizer (`/query-visualizer`). More: playground, scenarios, Python assessment, solution comparison, query helper, weekly challenge, leaderboard.
  - **Labs**: Datasets, SQL case studies, Debugging challenges, Pipeline playground, ETL pipeline builder, Data quality exercises, All labs (`/lab`, new). More: the other 9 tools.
  - **Projects**: Guided projects, Data engineering capstones (`/projects-lab?q=capstone`, which the existing search filter turns into exactly the 6 capstones), Portfolio (moved from Career), Portfolio export.
  - **Career**: Career hub (`/career`, new in nav), Interview sets (moved from Practice), Mock interview, Answer practice, Skill assessments (`/assessments`, moved from Practice), Interview readiness. More: Study planner, Prep by company type.
- Removed only the "Start at Day 1" shortcut. Its route is unchanged, it is linked from `/daily` and the Home CTA, and it is covered by the Daily Learning crumb.
- New helpers:
  - `baseOf()` strips `?` and `#`.
  - `isNavItemCurrent(item, pathname, search)` tells items that share a path apart by their query.
  - Each group has a `hub` (Labs `/lab`, Career `/career`, Learn `/learn`, Projects `/projects-lab`), and the group crumb links to it.
- Counts in descriptions come from A's `lib/contentRegistry.ts` (`CONTENT_COUNTS`, `DAILY_PLAN_SHORT`, `numberWord`). None is typed by hand.
- `components/AppSidebar.tsx`:
  - main rows, then a "More (n)" toggle that is a roving-focus row (`m:<group>`);
  - the More list opens by itself when it holds the current page;
  - rows are `Link`s with `aria-current` from `isNavItemCurrent`;
  - the query is read after mount, so the server and client HTML match.
- `components/SiteLayout.tsx` footer: the columns are generated from `NAV_GROUPS` main entries. `/debug` (developer diagnostics) is no longer in the footer; the route is kept.
- C's `?lib=` filter is not in `PythonPracticePages.tsx` yet (checked `git diff`). Until it lands, the Pandas and NumPy entries open the full Python list. The links are ready.

### B-04: one breadcrumb trail

- `components/ui.tsx`:
  - `Breadcrumbs` now hands its items to the layout through `CrumbTrailContext` and draws nothing itself. Outside the layout (tests, embeds) it renders as before.
  - `BreadcrumbTrail` is the drawing part.
  - The page files of C, D and E are not edited.
- `lib/navigation.ts` `mergedTrail(pathname, pageItems)` builds the trail:
  - the nav group (linked to its hub) comes first, then the page's items;
  - "Lab" and group-name crumbs are dropped;
  - a crumb pointing exactly at a nav entry takes the menu label ("Case studies" becomes "SQL case studies", "Visual notes" becomes "Visual Notes");
  - a crumb that repeats the previous link is dropped (the Visual Notes "Dataset notes" crumb pointed at `/visual-notes` again).
- `SiteLayout.tsx` draws it once: in the header from `md` up, and above the content below `md` (phones had no trail before).
- `/lab`: new `pages/LabIndexPage.tsx`, built from the Labs group (main labs, then more tools, ruled rows, `(N labs)`).
- **Guest edit in `routes.tsx`** (F owns the file), one entry after `/lab/pipeline`. I re-read the file first; it is already on F's `lazyRoute` style:

  ```
  ((LabIndexPage) => ({ path: "/lab", element: <LabIndexPage />, load: base, paths: one("/lab") }))(lazyRoute(() => import("./pages/LabIndexPage"), (m) => m.LabIndexPage)),
  ```

### B-09 and B-05: the shared Continue target

- New `lib/continueTarget.ts`, a pure function. It picks the newest unfinished activity from:
  - the Daily `lastVisit` (if that day is not completed);
  - the event log: `sql:` not solved, `py:` not passed, lab `case:`/`debug:`/`pipe:`, and `cap:`/`project:` tasks with no passing attempt;
  - older SQL `startedAt` records with no events.
  - It falls back to `recent[0]` (last page read) only when nothing is unfinished.
  - Titles come from the catalogues the caller passes; an unknown item is skipped.
- `pages/LearnPages.tsx` (dashboard): the "Continue" button uses `continueTarget`. A new learner's "Start the first lesson" uses `firstStep(goal)`, the same as Home. It used to point at `/learn/<lessons[0]>`.
- `pages/HomePage.tsx`:
  - `HomeNext` (Continue / Where to start) moved directly under the hero.
  - The hero CTA "Continue learning" opens the continue target, and a line under the buttons says what it is.
  - `HomeNext` shows a "resume" row for a non-Daily target, and a "Your dashboard" link for returning learners.

### B-06, B-07, B-08: Home content and first run

- **Hero:** CTAs are "Start Learning" and "Explore Practice" (`/questions`). The lead now says who the site is for. The inventory counts come from the registry.
- **Removed the three overlapping indexes** (LearningDomains, LearningJourney, FeaturedTools). Every link they held is in the nav.
- **New `HomePaths`:** the 4 real `LEARN_PATHS`, each with its tagline, the first 3 objectives as numbered skills, the real prerequisite line (where it starts), and links to the path and to its own practice. It reuses the `hm-domain` ledger CSS.
- **New `HomeShowcase`:** three ruled ledgers.
  - The Visual Notes subject maps (from `lib/vnotes/subjects/subject-meta.json`).
  - The lab datasets (`datasetSlugs()`, linking `/datasets/<slug>`).
  - Three real projects, one per level with a capstone. Each ends with `(N rows)` and an "all" link.
- "Learn by topic" is renamed "SQL questions by topic", so it no longer repeats a "Learn ..." headline.
- **New-learner trim:** today's challenges and the mock interview rows are hidden until the learner has activity.
- **Goal choice:**
  - New `lib/learnerGoal.ts`: four goals (Data analyst, Data engineer, SQL and interview prep, Python for data), each mapped to an existing path and an existing first lesson. SQL starts at `/learn/select-basics`; the others start at Daily Day 1.
  - Stored in one additive local key, `df.goal.v1`. It is not synced: it is a preference.
  - `firstStep(goal)` is the single first-step answer, used by Home, the dashboard and the welcome card.
  - `HomeNext` shows `StartHere` for a new learner: one question, four toggles (`aria-pressed`), then "Start here" and a link to the path.

### C-15 and B-14: onboarding

- `help/Onboarding.tsx`:
  - On work routes (`WORK_ROUTE`: question, Python exercise, Daily lesson, workspace, labs, projects, assessments and similar), the welcome starts as a one-line strip in the bottom-left corner: "New here? Open the 1-minute welcome" plus Skip. It opens only when clicked, so it never sits over the results, console or tests.
  - Screen 4 is now "Where to start", with the same goal toggles and the first-step link from `firstStep(goal)`.
  - Corners are squared (`rounded*` removed; buttons are chamfered or have a strong edge).

### Tests changed

- **Mine:**
  - `siteNav.test.tsx`: groups, crumbs with hub links, D13 groupings, "every pre-regroup entry still in nav", query items, `mergedTrail`;
  - `siteNavFocus.test.tsx`: activeItem, and the query-safe route check;
  - `siteNavMotion.test.tsx`: drawer (B-01);
  - `siteSanityAudit.test.ts`: the nav route check strips the query;
  - `siteUxHome.test.tsx`: the new paths and library sections replace the removed domains, journey and tools.
- **Guest edits (one `it` block each):**
  - `siteLabIntegration.test.tsx` ("the four lab pages..."): the group crumb is now `{ label: "Labs", to: "/lab" }`.
  - `vnotesIntegration.test.tsx` ("the nav has a Visual Notes entry..."): the D7 labels and the hub link.

## Resume after the usage-limit break (2026-12-06)

### Fixes after the break

- **Duplicate `goal` in `pages/LearnPages.tsx`:** the learner-goal hook is renamed `learnerGoal`.
- **A's strings (A_STAGE2_NOTES.md) applied in `lib/navigation.ts`:**
  - The Daily, Theory notes and Datasets descriptions come from `CONTENT_COUNTS`, `DAILY_PLAN_SHORT` and `numberWord`.
  - The labels follow D7: "Theory notes", "Visual Notes", "My solved-problem PDFs".
  - The hero inventory has a caption line with `DAILY_PLAN_LINE` (`components/home/HomeHero.tsx`).
- **Coordinator add-on (D7):** the `/study-notes` link on the dashboard (`LearnPages.tsx`, about line 357) now reads "My solved-problem PDFs".
- **From E:** project pages no longer link `/study-notes`. The Projects "Data engineering capstones" entry keeps the existing `?q=capstone` filter; no new track filter was added. Checked on the private build: `/projects-lab/?q=capstone` lists exactly the 6 capstones.
- **Trailing slash:**
  - The static host serves `/lab/cases/`, but the nav helpers compared `/lab/cases`.
  - On those URLs the trail fell back to the page's own labels, the sidebar item was not current, and React #418/#423 hydration errors were raised on `/lab/` and `/lab/cases/`.
  - Fix: `norm()` in `isNavItemCurrent`, `activeItem`, `activeGroup` and `breadcrumbFor`.
  - After the rebuild, no page errors on `/daily/day/3/`, `/lab/`, `/lab/cases/`, `/visual-notes/dataset/northwind/` or `/datasets/finance/`, nor on client navigation from `/lab/` to `/lab/debug`.
- **The phone trail has its own test id:** `data-testid="breadcrumbs-phone"` (`BreadcrumbTrail` takes a `testId` prop). With one id, `getByTestId("breadcrumbs")` in the e2e specs matched two elements on desktop, a strict-mode failure. The header trail keeps `breadcrumbs`.

### New test

- `src/test/siteContinueTarget.test.ts` (7 tests) covers:
  - continueTarget: new learner, newest across SQL/Python/project, passing and solved items skipped, Daily last visit unless completed, unknown catalogue items skipped, reading fallback;
  - learnerGoal: default first step, the SQL goal, the stored key, unknown values ignored.

### E2E edits (expectations only)

- **`e2e/ux-redesign.spec.ts`:**
  - Homepage test: "Explore Practice" leads to `/questions`; the four path headings and the "Skills in SQL Developer" list replace the removed domains and journey.
  - Nav test: group buttons are selected by `button[data-nav-group]`; it opens the Labs "More" toggle before checking the DAG simulator tooltip.
  - Selectors are structural, not regexes, so `siteHelpContent`'s "ambiguous tooltip name" check stays clean.
- **`e2e/learn-hub-release.spec.ts` (guest edit, one test):** the breadcrumb test expects "Learning paths" (the D13 label of `/learn`), not "Learning hub".

### Commands and results (all run on 2026-12-06)

- **Private build:** `DF_DIST=dist-site-mB node scripts/build-site.mjs` (exit 0, twice), served with `npx vite preview --config vite.site.config.ts --outDir dist-site-mB --port 5577`.
  - Use trailing-slash URLs: vite preview serves the root HTML for `/dashboard` and other paths without the slash. GitHub Pages does not.
- **`npx tsc --noEmit -p tsconfig.json`:** 0 errors.
- **`npx eslint`** on every changed src file and test: 0 problems. The e2e specs are in eslint's ignore list.
- **`TZ=UTC npx vitest run`** on siteContinueTarget, siteNav, siteNavFocus, siteNavMotion, siteNavSsr, siteHomeData, siteHomeLogic, siteHomeMotion, siteHomeScrollReveal, siteSanityAudit, siteUxHome, siteHelpCore, siteHelpContent, siteDashboard, siteDashboardModel, siteLearnHub, siteLabIntegration, vnotesIntegration:
  - 202 of 203 tests pass.
  - The 1 failure is not B's: `siteHelpContent` "projects-scenarios" reports `control "Export Notes (PDF)" not found anywhere in app source`. E removed that link from the project pages, but `help/content/learning.ts:173` still describes it. That is for E (or the help owner).
- **Playwright** (`E2E_BASE_URL=http://localhost:5577`, desktop and mobile projects):
  - ux-redesign "homepage" (x2) and "every link on the page opens a real page" (x2) pass; "navigation" passes (desktop; mobile skips by design).
  - learn-hub-release "breadcrumbs follow the page": the breadcrumb assertions pass. The final step fails only because preview serves the root HTML for `/learn/topic/left-join` without a slash, and the topic heading never appears. It needs a dev server or the live host to run fully.
- **Screenshots** (`/private/tmp/claude-501/s/043377805808/scratchpad/mB/` before, `.../mB/after/` after; 1440 and 390, light and dark; menu, returning Home and dashboard, onboarding, lab index, Daily):
  - Drawer opens with 7 visible links (60 before).
  - "Where to start" or "Continue" starts at y=1301 at 1440 (4770 before), 1654 at 390.
  - CTAs: "Start Learning" goes to `/daily/day/1`; "Explore Practice" goes to `/questions`. Choosing the SQL goal moves the first step to `/learn/select-basics` and saves `df.goal.v1=sql`.
  - Returning learner: Home "Continue learning" and the dashboard "Continue: Q2 Category Revenue" both go to `/questions/q02-category-revenue`.
  - Onboarding is compact (338x50, bottom-left) on question and Python pages at 1440 and 390, and full on Home.
  - Horizontal scroll is 0 everywhere. No page errors.
  - Trails:
    - "Labs > All labs";
    - "Labs > SQL case studies";
    - "Learn > Daily Learning > Python fundamentals > Day 3" (visible on phones too);
    - "Learn > Visual Notes > Northwind dataset";
    - "Labs > Datasets > Finance and reconciliation".
  - The sidebar marks "Pandas" current on `?lib=pandas`.

### Guest edits (complete list)

- `src/site/routes.tsx` (F): one `/lab` entry after `/lab/pipeline`, in F's `lazyRoute` style.
- `src/test/siteLabIntegration.test.tsx`: one `it` block (the Labs crumb links `/lab`).
- `src/test/vnotesIntegration.test.tsx`: one `it` block (the Visual Notes labels and the hub link).
- `e2e/learn-hub-release.spec.ts`: one test (the "Learning paths" label).

### Left open

- `/practice/python?lib=pandas|numpy`: the nav links and highlights exist. The page filter itself is C's (the `?lib=` param); check that it filters once C lands.
- B-11: the Practice entries "Pandas" and "NumPy" (`?lib=pandas|numpy`) exist and are highlighted. The filtering is C's.
- B-12: the nav label is now "SQL Practice Visualizer" (D7). The page itself is on the do-not-touch list.
- B-13: the "More" rows are in the sidebar's roving tabindex. No other keyboard work was done.
- B-15: nothing to fix (no overflow at 390 px).
- The help-content entry "Export Notes (PDF)" (`help/content/learning.ts:173`) needs E or the help owner to remove or update it.
- The learn-hub-release topic step needs a run on the dev server or live.
- No commit, push or deploy. The private build `dist-site-mB` and the temp scripts are deleted at the end of this stage.

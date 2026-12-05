# Visual Notes: Agent F notes (integration + QA)

Branch `feature/visual-notes`, base `origin/main` 7985e75. Nothing is committed, pushed or deployed. The owner approves those steps.

Everything marked "verified" below was run in this worktree. The command and the result are given for each item. Machine for all runs: MacBook on battery with Low Power Mode on, system Chrome (Playwright channel `chrome`), Playwright 1.49 Firefox and WebKit, local static server `scripts/serve-dist.mjs` on port 4191.

## 1. Entry points (in-app `<Link>`)

| Where | Link | File |
|---|---|---|
| Main nav, after "Visual study notes" | `/visual-notes` ("Visual notes") | `src/site/lib/navigation.ts` |
| SQL question page, action row before "Study notes (PDF)" | `/visual-notes/sql/<slug>` | `pages/QuestionPage.tsx` |
| Python exercise page, Theory row | `/visual-notes/python/<slug>` | `pages/PythonPracticePages.tsx` |
| Python exercise-complete banner | `/visual-notes/python/<slug>` | `pages/PythonPracticePages.tsx` |
| Playground, built-in datasets only (`ds.kind === "builtin"`) | `/visual-notes/dataset/<id>` | `pages/PlaygroundPage.tsx` |
| `/schema` | `/visual-notes/dataset/northwind` | `pages/SchemaPage.tsx` |
| Learn topic pages: a "Visual notes" block with "<Subject> at a glance" and "Problem notes" from the topic's own questions and exercises | `/visual-notes/subject/<id>`, `/visual-notes/sql/<slug>`, `/visual-notes/python/<slug>` | `pages/LearnHubPages.tsx` (`visualSubjectFor`, `VisualNotesBlock`) |
| Learn lesson pages (SQL): "SQL at a glance" plus one link per related question | `/visual-notes/subject/sql`, `/visual-notes/sql/<slug>` | `pages/LearnPages.tsx` |
| Mistake notebook rows (SQL and Python paths only) | `visualNoteHref(path)` | `lib/mistakes.ts`, `pages/MistakeNotebookPage.tsx` |

Subject mapping (`visualSubjectFor`):
- sql → `sql`
- engineering → `data-engineering`
- python → `pandas` or `numpy` when the topic id has that word as a segment, otherwise `python`
- analytics → no subject note, so no link is shown

The mapping uses only data that exists. No link points to a note that is not there.

Other integration edits:
- **Learn hub "saved" count.** Visual-note favourites (`vn:<NoteId>` bookmarks) no longer inflate the count. `learnSavedCount` in `components/learn/PracticeResources.tsx` filters them out.
- **PageData.** It now has `vnote` and `vnotes` (`src/site/types.ts`). The `as PageData` and `vnData` casts in `routes.tsx` and `VisualNotesPages.tsx` are removed.
- **Prerender hook for dataset SQL.** `entry-server.tsx` re-exports `configureDatasetNotes`. `scripts/build-site.mjs` calls it with a reader for `data/datasets/<id>.sql`, which gives B's dataset provider the real SQL text at build time.

## 2. Fixes made in other agents' files

| Owner | File | Change | Why |
|---|---|---|---|
| A | `lib/vnotes/diagrams/er.ts` | Relationship labels are placed after the cards. Each label tries 7 positions along its line, each with 5 offsets, and is scored against cards, other labels and other connectors. A label is dropped when no clean spot exists. The column gap widens to fit labels, and self-loops get room for theirs. Labels sit on a paper patch (`rx=2.5`). | Coordinator nit: labels collided with lines and crow's feet in Northwind "Relationships" |
| A | `lib/vnotes/diagrams/core.ts` (`isNumeric`) and `diagrams/grid.ts` | Numeric-looking strings (`"12.50"`, `"-3e2"`, `NaN`, `inf`) count as numeric. A column right-aligns when every non-null cell is numeric. | Coordinator nit: pandas float columns stored as strings were left-aligned |
| A | `components/vnotes/blocks/NoteBlockView.tsx` | The diagram scroller has `tabIndex=0` only before it is measured (no-JS / SSR). Built HTML verified: `<div class="vn-svg-wrap" data-vn-width="640" tabindex="0">`. | Keyboard users can scroll wide diagrams without JS. The scroller does not add a tab stop after hydration. |
| C | `lib/vnotes/problems/sqlConcepts.ts` | 9 glossary entries now use the `advanced` tone: cte, data-modifying-cte, scalar-subquery, subquery, exists, union, union-all, intersect-except, set-ops | C's own rule: advanced = CTE, subquery, window, set ops |
| B | `lib/vnotes/subjects/build.ts` | The cycling `TONES` array is replaced by `sqlTopicTone(slug)`: joins = definition; window, CTE, subquery, set ops and recursive = advanced; others graphite. Python, pandas, numpy and DE branches are graphite. | Ink colour had no meaning while it cycled |
| B | `content/vnotes/datasets/ecommerce.ts` | "deepest non-NULL ancestor = root" → "highest non-NULL ancestor = root" | Factual |
| B | `content/vnotes/datasets/hr.ts` | Sample caption: "the VP and the directors report to employee 1". LEFT JOIN and self-join annotations → definition. Correlated-subquery node → advanced. Recursive watch-out → warning. Recursive flow edges redrawn: anchor → recursive step → "yes: repeat, depth + 1" / "no new rows" → done. | Factual caption; tone rule; the loop was drawn wrongly |
| B | `content/vnotes/datasets/banking.ts` | `counterparty_account_id` → definition (a key) | Tone rule |
| B | `content/vnotes/datasets/inventory.ts` | Watch-out reworded: only received POs have `received_date`, other rows give NULL lead time, and `AVG` skips them | It was misleading |

## 3. Tests added or changed

- `src/test/vnotesIntegration.test.tsx` (new, 6 tests). It covers:
  - `learnSavedCount` and the ResourceShelf render ("1 saved" vs "0 saved")
  - `visualNoteHref` and `visualSubjectFor`
  - entry-point Links present in each page's source
  - `matchRoute` for the note routes
  - nav placement, plus `activeItem` and `breadcrumbFor`
- `src/test/vnotesCoverage.test.ts` (new). It builds the coverage report from the registry and public data and checks that every eligible item has a note. It fails if `docs/VISUAL_NOTES_COVERAGE.md` is stale. `VNOTES_WRITE=1` rewrites the doc.
- `src/test/vnotesSvgCheck.ts` + `vnotesDiagramsRegistry.test.ts`: new `erLabelProblems`. Every ER block in every note is checked: each label patch must not overlap a card or another label, and must stay inside the canvas.
- `e2e/visual-notes.spec.ts` (new). It covers:
  - hub: search, filter, favourites, recents
  - six note pages render
  - player: autoplay from an in-app link, play and pause
  - reduced motion, both the OS setting and the Motion Studio profile
  - spoiler gates for SQL and Python
  - downloads: PDF, topic collection, SVG, PNG, Northwind single and collection, plus the 40-note cap message
  - all entry points and the nav
  - no sideways scroll at 390, 768 and 1440

  `VN_SHOTS=1` writes the `f-*.png` screenshots.

## 4. Open issues

### Medium
- **`siteVisualCoverage.test.ts` fails while `src/site/content/vnotes/` is untracked.**
  - Message: "untracked content files outside content/workspace".
  - It passes on baseline. It should pass once the directory is committed, because the check uses `git ls-files --others` and `git diff` against HEAD. This is not verified, because nothing was committed.
- **q06 question JSON (shared data, not changed):**
  - The explanation says `HAVING SUM(revenue) > AVG(SUM(revenue))` "would average the group's own value". In PostgreSQL this is an error (nested aggregates).
  - The mistakes bullet and follow-up say `SUM(revenue) > AVG(revenue)` compares x > x. In fact, `AVG(revenue)` is the per-line average inside the group.
- **q51 JSON** says MySQL "before 8.0" lacks FULL OUTER JOIN. MySQL 8 lacks it too.
- **q16:** the slug says "correlated", but the query is not correlated.
- **C's syntax-pattern detection misses some patterns:**
  - q161 shows only `WHERE parent_id IS NULL` and no date arithmetic.
  - q186 shows no `UPDATE … FROM` / `RETURNING`.
  - q149 shows `RANK` where the query uses `DENSE_RANK`.
- **The "output columns" annotation in CTE queries** lands on the CTE's SELECT, not the final SELECT (q06 line 2).
- **Flow connector crossings** remain: hr at 360 px, q96 at 640 px.
- **ER on phones:** connectors run behind cards and bundle densely (see `f-northwind-relationships-390.png`).
- **ER labels dropped in some diagrams:**
  - The placer drops a label rather than overlap.
  - Placed labels: 92/92 at 360 px, 86/92 at 640, 85/92 at 900, 88/92 in the PDF.
  - The diagrams that lose labels are hr join-paths, ecommerce relationships and inventory relationships. All Northwind labels are placed.
  - A proper fix needs a router for ER edges.
- **B's join-path ER captions** use "→" as if the tables were chained (`build.ts:205`). `subsetEr` also pulls in unrelated self-relations.
- **index.json** hr/sales `edgeCases` text errors and junk words in `tables`: reported earlier, not changed.

### Low
- Inventory groups by `product_name`, where `product_id` would be safer.
- The SQL subject mind map's top-3 concepts do not name the topic's own concept.
- Boilerplate is repeated across dataset notes, and some concept guides are near-duplicates.
- Glossary and "Practises" branches are forced to the definition tone (`build.ts:126`, `:230`).
- Python "mistakes" sections read like constraint checklists. The mind-map "Skill" branch uses the result tone and "Complexity" uses advanced (cosmetic).
- The bookmark cap of 200 is shared between visual-note favourites and other bookmarks.
- Step titles are clipped prefixes of the text below them, which duplicates text (by design).
- Firefox and WebKit printed intermittent console errors on non-VN pages while the spec navigated away:
  - Monaco `Loading "vs/nls.messages-loader" failed`
  - WebKit "ResizeObserver loop completed with undelivered notifications"
  - WebKit React.lazy `Y._result.default`

  They made 2 of 56 runs fail. 36 targeted runs printed no errors, on either the baseline or the VN build (section 5.3).
- `VISUAL_NOTES_A_NOTES.md` still names some `a-*.png` screenshots that were pruned. The list of removed files is in section 7.
- No axe in the repo, so a11y checking is structural only: `a11y-basics.spec.ts` plus keyboard and role checks in the VN spec.

## 5. Data section (for the coordinator)

### 5.1 Perf

Conditions: battery, Low Power Mode on, system Chrome, local static server. Under Low Power Mode, Chrome caps rAF at 30 Hz, so 33.3 ms is the frame floor.

| Metric | Baseline 7985e75 | Visual Notes | Delta |
|---|---|---|---|
| Entry JS gzip | 1,128,569 B | 1,130,545 B | +1,976 B |
| Entry CSS gzip | 35,404 B | 38,394 B | +2,990 B (A's `vnotes.css`) |
| Entry JS + CSS | | | +4,966 B |

Entry budget:
- Contract target: at most +3 KB to the entry. JS alone passes (+1.9 KB). JS + CSS (+4.9 KB) misses it.
- No other numeric entry budget exists in the repo. Phase 4 only requires GSAP to stay lazy, which it does.

| Metric | Value |
|---|---|
| Hub HTML (`/visual-notes`, 331 cards) | 249,978 B raw / 47,103 B gzip |
| Client nav hub → SQL note (q19) | 6 JS chunks ≈ 93 KB gzip (sql provider 43,089; index 40,866; index 4,813; nearley 2,709; md 1,187; registry 528), + 2 Kalam woff2 28 KB, + JSON 3.3 KB. Total 124,548 B gzip. |
| Direct load q06 note | 4 JS files 1,174,508 B gzip; HTML 36,568 B gzip; FCP 212 ms; DCL 323 ms; hydrated 488 ms |
| Frames, Northwind playing, 1440 px (1418 animated elements, 10 s) | p50 33.3 ms, p95 33.4, max 66.6, 1 frame > 50 ms |
| Frames, Northwind playing, 390 px (1616 elements) | p50 33.3, p95 33.4, max 66.8, 1 frame > 50 ms |
| Frames, Relationships ER section (184 elements) | p50 33.3, p95 33.4, max 33.5 |
| PDF q06 (8 pages, 97,890 B) | 461 ms cold / 553 ms warm |
| PDF Northwind single (25 pages, 359,823 B) | 685 ms |
| PDF Northwind collection (40 notes, 276 pages, 2,216,660 B) | 24.5 s |

### 5.2 Tests

| Run | Result |
|---|---|
| vnotes suite (`npx vitest run src/test/vnotes`, with `VNOTES_PYTHON` set) | 16 files, 183 pass, 0 skip. The stage-1 baseline was 14 files, 175 pass + 1 skip. |
| Full vitest suite (`VNOTES_PYTHON` set) | 261 files: 255 pass, 6 fail. Tests: 8519 pass, 1191 fail, 63 skip. |
| `siteDaily` (1184 fails), `siteVisualInterview.ts` (3), `sitePyContentLibrary` (1) | Environmental: `ModuleNotFoundError` for pandas and numpy, because this worktree has no `.venv-daily`. With `DAILY_PYTHON` set to the main checkout's venv, all pass: siteDaily 4939 (2 skip), siteVisualInterview .ts 46 and .tsx 13, sitePyContentLibrary 9. The baseline tree fails with exactly the same counts (1184 / 3 / 1). |
| `siteStatsStreak` | Pre-existing: fails on baseline in IST, passes with `TZ=UTC` |
| `siteVisualCoverage` | Fails only on the untracked `content/vnotes/` directory (see Medium). Passes on baseline. |
| `siteVisualEquivalenceUi` | Flaky under full-suite load. Passes 2/2 alone, here and on baseline. |
| `npx tsc -b` | clean |
| `npm run lint` | clean |
| `npm run check:prerender` | clean (1493 pages) |
| `npm run check:motion-wiring` | ok |
| Playwright regression, Chromium desktop: smoke, learn-hub, learn-hub-release, a11y-basics, ux-redesign | 74 pass, 3 skipped (phone-only tests), 0 fail |

### 5.3 Browser matrix (`e2e/visual-notes.spec.ts`)

| Engine / project | Result |
|---|---|
| Chromium desktop + mobile | 25 pass, 3 skipped by design (downloads run on desktop only), 0 fail |
| Firefox desktop + mobile, WebKit desktop + mobile (`E2E_ENGINES=all`) | 51 pass, 2 fail, 3 skip |

Notes:
- The 2 Firefox/WebKit failures are in the entry-points test. Both are console errors on non-VN pages (Monaco on firefox-mobile, ResizeObserver on webkit-desktop).
- Follow-up check: 3 rounds of `/playground?db=hr`, the q06 question and a Python exercise, run in WebKit 1440 and Firefox 390. Baseline build: 18 runs, 0 errors. VN build: 18 runs, 0 errors.
- Downloads pass in Chromium, Firefox desktop and WebKit desktop.
- The reduced-motion and spoiler tests pass in all six projects.
- The axe accessibility scanner was not run: no axe package exists in the repo.

### 5.4 Coverage (`docs/VISUAL_NOTES_COVERAGE.md`, checked by `vnotesCoverage.test.ts`)

| Kind | Notes | complete | Sections | Diagrams |
|---|---|---|---|---|
| dataset | 6 | 6 | 121 | 153 |
| sql | 150 | 150 | 2218 | 902 |
| python | 130 | 130 | 1040 | 369 |
| data-engineering | 24 | 24 | 192 | 64 |
| pandas | 12 | 12 | 108 | 39 |
| numpy | 4 | 4 | 36 | 16 |
| subjects | 5 | 5 | 30 | 10 |
| **All** | **331** | **331** (0 partial, 0 needs-review) | **3745** | **1553** |

Coverage findings:
- Every eligible item has a note: 6 datasets, 5 subjects, 150 SQL questions and 170 Python exercises.
- No note has a `missing` entry, and no note lacks a diagram.
- No note is doodle-only, and no note has empty checks. 0 notes are noindex.
- Diagrams by type: table 519, flow 330, doodle 326, mindmap 181, er 180, transform 17.
- Out of scope: Phase 6 datasets, Projects Lab, custom datasets, Daily lessons and theory notes.

## 6. Accuracy spot checks

Method:
- Text dumps of the notes, by a scratch script.
- A reviewer pass over the dataset, subject and problem notes.
- My own check of SQL q06, q16, q51, q149, q161 and q186.
- Python and pandas checks: groupby-agg shares, zscore, moving-sum, pivot, merge, all numbers recomputed.

Findings:
- The small errors were fixed in place (section 2).
- Bigger or shared-data issues are listed under Open issues.
- The pandas, numpy and Python result numbers checked were all correct.

## 7. Screenshots

Folder: `docs/visual-notes/screenshots/`.

New `f-*` files:

| Group | Files |
|---|---|
| Hub | `f-hub-1440`, `f-hub-390` |
| Northwind page | `f-northwind-1440`, `f-northwind-390` |
| Northwind playing / complete | `f-northwind-1440-playing`, `f-northwind-1440-complete`, `f-northwind-390-playing`, `f-northwind-390-complete` |
| Northwind relationships | `f-northwind-relationships-1280`, `f-northwind-relationships-390` |
| Problem notes | `f-q06-1440`, `f-q06-390`, `f-pandas-groupby-visual-1440` |
| PDF pages | `f-pdf-q06-page1`, `f-pdf-q06-page2`, `f-pdf-northwind-page1`, `f-pdf-northwind-page2` |

Pruned and replaced:
- `a-*` was pruned from 45 to 12 files (7.5 MB → 2.8 MB). Removed files: a-fixture-diagrams-0-flow-760, a-fixture-diagrams-1-mindmap-360, a-fixture-diagrams-2-er-360, a-fixture-diagrams-3-table-360/760, a-fixture-python-0-dataframe-360/760, a-fixture-python-1-array-360/760, a-fixture-python-2-transform-360, a-fixture-python-3-trace-360, a-page-stress-dark-grid-1440, a-page-stress-dotted-390, a-stress-data-0-table-360/760, a-stress-data-1-dataframe-360/760, a-stress-data-2-array-360/760, a-stress-data-3-array-360/760, a-stress-data-4-array-360/760, a-stress-data-5-transform-360/760, a-stress-flows-0-flow-360/760, a-stress-flows-2-flow-760, a-stress-schema-0-er-360, a-stress-schema-1-er-360/760, a-stress-trace-0-trace-360/760.
- D's stale `d-prod-northwind-1440-playing.png` was removed. `f-northwind-1440-playing.png` replaces it.

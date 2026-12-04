# Phase 4c triage: "the live result set" against shipped Phase 4B "forged ledger"

Source (read-only, not edited): worktree `sql-practice-platform-phase4c`, branch `phase4c/premium-experience`, base `c9941e0` (Phase 4). Never committed: 92 modified or deleted tracked files (+2,939 / -3,194 lines) and 53 untracked paths. Target: branch `triage/4c` from `origin/main` `508713e`, which already ships Phase 4B (`PHASE4B_REPORT.md`, `PHASE4B_DESIGN_SYSTEM.md`).

4c and 4B were built independently from the same base and are two competing answers to the same brief: a new colour system, a new display face, a Home rebuild, a Dashboard instrument sheet, a Daily route map, a ruled Projects Lab, quiet SQL and Python workspaces with `(N rows)` footers and text verdicts, and de-carding of every other route. Main ships 4B, so the 4c visual direction is dropped as a whole. Only functionality and fixes that do not depend on a visual direction were considered for porting.

## Classification

| File group (4c) | Class | Decision | Reason |
| --- | --- | --- | --- |
| Tokens and type: `site.css`, `tailwind.config.js`, `styles/anim.css`, `anim/flat.css`, Bricolage Grotesque font, `site.html` | a | Drop | Different palette (ink 14 15 17, forge orange, three discipline hues) and face. 4B owns tokens, fonts and `theme-color`. |
| `components/system/**` (DisciplineTag, Figure, Eyebrow, RuleRow, Gutter, RowCount, Nul, SheetStack, useCellCursor) | a | Drop | 4B ships `components/ledger/**` (Rule, RowCount, RowGutter, ChamferBox, HeatBar) doing the same job. Contract text for 4c explicitly rejected the chamfer. |
| `ui.tsx` re-skin, `AppSidebar`, `SiteLayout`, `SearchDialog`, `Icon` | a | Drop | 4B restyled the same files. |
| Home: HeroSheets, TransformScene, CurriculumIndex, DisciplineSections, HomeContinue, HomeFooter, rowWordmark, gridNav, homeSample, transformModel; deleted ConceptBubbles, HeroPipeline, HomeStory | a | Drop | 4B Home (ResultSet, ConceptLens, Stamps, HomeNext, HomeFooter) replaces the same pieces. The scroll-scrubbed transform needs GSAP ScrollTrigger on Home; 4B chose a different story. |
| Dashboard: ActivityStrip, SkillLedger, DashFigures, LedgerFill, instrument.css, dashboardView, settle; deleted DashStatDeck, TopicBubbles | a | Drop | 4B has `dash/HeatStrip`, `DashLedgers` (SkillLedger, ProjectsLedger), `DashMotion`. Same idea, already shipped. |
| Daily route map: routeModel, route.css | a | Drop | 4B has `daily-motion/RouteMap`. Deleted `LearningJourney` is dead code in 4c only. |
| Learn hub restyle (`learn/*`, `LearnUi`, `LearningAnalytics`) | a | Drop | 4B editorial Learn index. |
| Projects Lab: StageStrip, ProjectHeader, projectStages, projects-lab.css, ProjectGallery/Pipeline restyle | a | Drop | 4B ships ruled list, plates, MiniFlow and restyled pipeline. The 4c ProjectHeader "expected output / done when" block only repeats text the project body already carries. |
| Labs (`lab/*`, `labView.ts`, lab-flow.css), Data Quality, Debug Lab, Data Profiler, Auth, Flashcards, Achievements, Progress, Performance, Review, Mistakes, all other page re-skins | a | Drop | De-carding done by 4B on every route. |
| SQL and Python workspace chrome: `PracticePanel`, `CodeEditor`, `SolveTimer`, `HintLadder`, `SqlReviewPanel`, `WorkspaceSide`, `workspaceUi.css`, `practiceMotion.css`, `runFormat.ts` (done in N ms, `(N rows)`, error location, verdict words, traceback tagging), Python status line, Monaco theme | a | Drop | Main already has `(N rows)` footers (`RowCount`), `ROWS MATCH` strike, SQL error marker with position (`error_position`), Python failure help, 4B Monaco theme. |
| `SqlEditor`, `components.test` style edits tied to 4c markup | a | Drop | Tied to 4c class names. |
| `help/content/learning.ts`, `library-career.ts` copy ("ring", "four cards") | a | Drop | Describes 4c widgets. |
| Tests for 4c tokens, contrast, primitives, Home shell, transform, sample, footer, dashboard prerender, instrument models, lab view, project stages, run format, anim round trip (14 new files) | c | Drop | Pin 4c-only code. Main has its own `siteDesignContrast`, `siteDesignTokens`, `siteDesignLedger`, `sitePracticeLedger`. |
| Edited tests (`siteUxHome`, `siteHomeMotion`, `siteDashMotionUi`, `siteProjectsMotionView`, `sitePyContentDatasetUi`, `e2e/motion`, `e2e/ux-redesign`, `e2e/projects-lab`) | c | Drop | Follow 4c markup. Main's versions already follow 4B. |
| `docs/DATAFORGE_PHASE_4_DESIGN_CONTRACT.md`, `..._DESIGN_SYSTEM.md`, `docs/audit/**` (baseline, implementation report, 25 MB of screenshots), `PHASE4_PREMIUM_BACKLOG.md` | c | Archive only | Historical record of the rejected direction. Not copied: the coordinator archives the source worktree. |
| **ErDiagram theme** (`components/ErDiagram.tsx`, `pages/SchemaPage.tsx`) | b | **Port, restyled** | Main hard-codes a navy dark theme and a `#151b23` box. On paper theme (`:root` default) the diagram was a dark navy box with blue-grey nodes, off 4B's palette. 4c read colours from CSS tokens and re-rendered on theme switch. |
| **Python practice layout shift** (`PythonWorkspace.tsx` toolbar, `PythonPracticePages.tsx` execution history) | b | **Port** | Measured regression on main: CLS 0.134 at 820 px and 0.036 at 390 px after a Run (Phase 4 limit 0.067). Same cause 4c found. |
| **Dashboard Projects panel "0 of 0 completed"** before hydration (`LearnPages.tsx`, `lib/dashboardModel.ts`) | b | **Port** | Main prerenders "0 of 0 completed" because the total waits for the browser. The total is known at build time. |
| **Numeric columns right-aligned** in SQL results (`ResultsPanel.tsx`) | b | **Port** | 4B did not do it. Uses main's own `columnGlyph` type. Small readability gain, no new storage or visual language. |
| `/playground` heading skip (`ResultsPanel headingLevel`) | b | Skip | Not reproducible on main: the built `/playground` has a single `h1` and no results heading until a run. |
| Hard-coded `180` replaced by `CURRICULUM.programme.totalDays` | b | Skip | Value identical, no behaviour change. |
| "270 lessons across two paths" labels | b | Skip | Wording choice, tied to the 4c Home; owner never confirmed it (4c backlog item 11). |
| Hero headline reveal bug after scroll round trip | b | Skip | Lives in the 4c Home hero; 4B Home has a different entrance and `motion.spec` covers it. |

## What was ported

1. `ErDiagram.tsx`: mermaid uses `theme: "base"` with colours read from the live tokens (`--color-surface-raised`, `-overlay`, `--color-ink`, `-ink-muted`, `-ink-faint`) and a `MutationObserver` on `<html>` class so a theme switch re-renders. Lines are ink, not ember (ember means "earned or changed" in 4B). Fallback colours are the 4B values for the legacy app, which has no tokens. `SchemaPage.tsx`: box is `bg-surface-raised`.
2. `PythonWorkspace.tsx`: toolbar left group `flex-[1_1_14rem] flex-nowrap`, right group `flex-none`, status spans truncate. `PythonPracticePages.tsx`: "Execution history" moves from the article column (above the editor when stacked) to under the workspace. Same data, same Restore button.
3. `dashboardModel.ts` `projectsBeforeMount`, used in `LearnPages.tsx`. New unit test in `siteDashboardModel.test.ts`.
4. `ResultsPanel.tsx`: `text-right tabular-nums` on numeric columns. New test in `sitePracticeLedger.test.tsx`.

No existing test was changed. No route, storage key or progress format changed. `VizViewClassic`, PGlite and Pyodide are untouched.

## What was dropped

Everything marked Drop above: the whole 4c visual direction and its primitives, Home transform, Dashboard and Daily and Learn and Projects restyles, workspace chrome and run-status line, 14 new tests, all edited tests, 4c docs. Nothing in them is unique functionality; the equivalent exists on main in the 4B form.

## Verification

- `npx tsc --noEmit -p tsconfig.json` and `npx eslint src`: clean.
- Targeted Vitest (components, siteDashboardModel, siteProjectStatus, siteStatsTotals, siteWorkspaceVisualPythonWorkspace, sitePracticeLedger, sitePyContentDatasetUi, siteRuntimeResiliencePython, siteDashboard, siteHomeMotion): all pass. Two tests added (3 `it` blocks in total: project total before mount; numeric alignment, numeric strings).
- Full Vitest (`TZ=UTC DAILY_PYTHON=<venv313>`): 231 files, 9,328 passed, 10 skipped, 1 failed. The failure, `siteHomeMotion` "only one lens is open at a time", was a 5 s load timeout in the full run (590 s run); the file passes alone (9 of 9). The failing area is Home, which this change does not touch. Main at `508713e` reports 230 files and 9,323 passed in `PHASE4B_REPORT.md`.
- Private build (temporary copies of `build-site.mjs` and the Vite config writing to `dist-site-4c`, because `build-site.mjs` here does not read `DF_DIST`): 1,159 pages, `check-prerender` "no failed Suspense boundaries". Dist directories and the temporary copies were deleted.
- Layout shift on `/practice/python/chunk-generator` after Run Script, real Chrome, `serviceWorkers: "block"`, measured on a build of unmodified main and on the final build:

| Viewport | Main (before) | This change (after) |
| --- | --- | --- |
| 820x1180 | 0.1336 | 0.0012 |
| 390x844 | 0.0361 | 0.0005 |

  Load-time CLS 0.0001 or less in both builds. The shift source on main was the execution-history block inserted above the editor when the layout is stacked.
- Screenshots read (1440x900 and 390x844, dark and paper): `/schema` Static view (paper diagram is now neutral, no lavender entities; dark unchanged), `/practice/python/chunk-generator` after a run (history below the editor, no horizontal overflow), `/playground` result table (`product_id` and `unit_price` right-aligned, text left). No console errors and no horizontal overflow on any page. A no-JavaScript load of `/dashboard` now prints "0 of 12 completed" (12 = real project count) instead of "0 of 0 completed".
- Not run: Playwright e2e specs (no spec exercises these changes beyond the manual probes above), Firefox, WebKit, mobile SQL result table screenshot (the 390 px question page opens on the Description tab).

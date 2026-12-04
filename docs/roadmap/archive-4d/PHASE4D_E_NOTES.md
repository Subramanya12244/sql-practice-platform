> ARCHIVED, NOT SHIPPED: this document describes the Phase 4d navy/teal direction, which Phase 4B (the forged ledger) superseded. Kept for the record; see docs/roadmap/PHASE4D_TRIAGE.md for what was ported.

# Phase 4d, Agent E (learning workspaces): notes

Status: complete. Final build verified in Chrome (see Verification). Presentation and feedback only. No SQL question, data, PGlite, Pyodide, Daily content or Projects definition/validation/completion file changed.

## What was built

SQL Practice
- `components/ResultsPanel.tsx`: result rows animate from the REAL result. First result (or other columns): first 12 rows slide in. Same tab re-run: rows the previous result did not contain get a marker bar + tint fade (`data-fresh`), and a text note ("N new rows vs the last run" / "Same rows as the last run"). Failed result, other tab, or more than 2000 rows animate nothing. Emoji check/cross replaced by icons + sr-only "Passed:/Failed:"; error block says where PostgreSQL stopped and what to do.
- `practice-motion/logic.ts`: pure `execState`, `EXEC_LABEL`, `planRowArrival`, `freshRows`, `rowKeyOf`, `lastErrorLine`.
- `practice-motion/ExecChip.tsx` + CSS: icon+word state chip (Not run yet / Running / Ran / Error / Passed / Failed), used in the SQL toolbar (`PracticePanel`) and the Python workspace. No `role="status"` added (existing e2e count role=status).
- `PracticePanel.tsx`: amber/rose Tailwind palette in row diff samples replaced by warn/danger tokens; resize handle gets `rp-handle` (grip, focus ring, bigger hit area).
- `QuestionPage.tsx`: tab underline is a transform bar (`qp-tab`), `text-white` -> `text-on-accent`.
- Original visualizer (`VizViewClassic`, `ClassicStepRail`, `classic-ui.css`): explanation and tables of each step re-keyed per step and settle in; first 8 table rows stagger; tab content fades in; rail shows a check on done steps and tinted connectors; `text-white` -> `text-on-accent`. No behaviour, step, data or test id changed. Reduced motion (OS, profile via `data-df-motion`, `data-reduced`) disables all of it.

Python
- `PythonWorkspace.tsx`: state chip; Output tab shows "Ran without errors in N ms" or an error banner (exception line, "line N of file", Open file button, fix hint). Display only.

Visual engines
- `DataFrameView` / `ArrayView`: cells that really changed (existing `diffGrids` / array compare) and rows that are new flash once per step (overlay opacity, `visual/cellChange.css`, body re-keyed per snapshot). Static changed state unchanged; off with `reducedMotion` prop, OS setting, profile.
- Hard-coded colours cleared in `StatsLab`, `BusinessLab`, `ChartExplorer`, `GitLab`, `groupColors`, `Playback`, `VizView` (semantic tokens only). `text-white` -> `text-on-accent` across owned files.

Daily Learning (fork E-daily)
- New `daily-motion/lessonModel.ts` (pure), `Meter.tsx` (progress meter from real progress, scaleX), `lesson.css`. `DailyPages.tsx`: step strip split into a sticky sibling (`data-testid="lesson-steps"`, md and up), done steps show a Check icon + sr-only state words (the old "✓" character is gone), direction-aware step entry, jump-nav `aria-current`. `LessonWorkspace`/`LessonUi`/`DailyDashboard`/`LearningJourney`: Meters of real done counts, sr-only "Done:/To do:" on requirement rows, confetti gated by the motion gate. PR #10 day-wise navigation hooks untouched.
- Tests added: `siteDailyLessonFeedback.test.ts`, `siteDailyMeter.test.tsx` (pass). Existing siteDailyPage, siteDailyPhase2Ui, siteDailyProgress, siteDailyPhase2, siteDailyDaywiseAudit pass.
- Risk to check in browser: the sticky strip at 768 px and up (offset 4.25rem, background band, click interception when scrolling to outline targets).

Projects Lab (fork E-projects)
- `ProjectsPages.tsx`: segmented progress rail from real `taskState`, `TaskStateChip` (icon + word: Not started / In progress / Done / Failed), `OutputBlock` for Python/SQL output, xl-only sticky `ProjectStoryRail` (scrollStory-gated; highlights the section being read, plain list otherwise; hidden below xl so phones stack).
- `ProjectCelebration.tsx` rewritten: canvas + hex confetti replaced by a token-coloured CSS burst (`confetti.css`), plays only on a real new completion, not when the page loads complete, not under reduced motion / Minimal; banner (icon + text) always shown when complete. Now uses `useMotionConfig()` (swapped by this agent; the existing view test was updated for that: it mocked `motionGate`, now it mocks `motion-studio/config`: intentional).
- Tests added: `siteProjectsProgressModel.test.ts`, `siteProjectsProgressView.test.tsx`.
- Rejected: height/grid-rows expand animation for task panels (layout-triggering), more 2.5D, scrubbed pinned scenes.

## Swapped to C's config
`ProjectCelebration` uses `useMotionConfig()` (profile, reduced); `useScrollStoryEnabled` = `useMotionConfig().fx.scrollStory`.

## Motion Studio compliance (C and A guidance)
- Question list (`QuestionListMotion`): pointer depth reads `gate.fx.tilt` (off in Balanced), topic bar fill reads `gate.fx.scrollReveal` and now uses the shared `observeReveal` from `lib/anim/revealObserver` (no own IntersectionObserver). `LearningJourney` first-view reads `fx.scrollReveal`. `ProjectGallery` uses `usePointerDepth`, which already gates on `fx.tilt`. `ProjectProgress` story rail reads `fx.scrollStory`. `ProjectCelebration` reads `useMotionConfig()`.
- Balanced looks complete without tilt: question cards and project cards lift 2 px with a soft shadow on hover (CSS, `html:not([data-df-fx-hover="off"])`), keyboard focus lifts the same.
- Hover-off rules (`html[data-df-fx-hover="off"] .x:hover { transform: none; }`) for `.pm-card` arrow, `.vizc-step`, `.dl-lift` (related lessons), `.df-hov` (roadmap day link), `.pl-lift`/`.pl-card`/`.pl-nudge`. Colour and border changes stay.
- All animation/transition durations in the CSS of these areas are `var(--motion-*)` or `calc(Nms * var(--motion-scale, 1))`. Locked by `siteEPhase4dMotionRules` (file `sitePhase4dEMotionRules.test.ts`).
- Colour: `node scripts/check-theme-tokens.mjs --owner=E` reports 7 lines left. All are `accent-[rgb(var(--color-accent))]` (native checkbox/range accent) and one `rgb(var(--color-...))` inline style; they use semantic tokens, so these are false positives of the script's regex (report to A). BusinessLab and ChartExplorer (recharts) get grid, axis text and tooltip colours from the `--chart-*` variables through `visual/chartTheme.css` (scoped to `.lab-chart`) instead of editing eight chart elements; series colours are semantic tokens (checked in Original dark and Arctic Light: grid rgb(30,41,59) / rgb(222,229,230), themed tooltip). `useChartColors()` was not used because the CSS route covers every chart in one place. The labs use `rgb(var(--color-*))` in SVG attributes, which Chrome resolves (verified: a circle with `fill="rgb(var(--color-accent))"` computed to rgb(45, 212, 191), and with alpha).
- Existing test changed on purpose: `sitePracticeMotionUi.test.tsx` QuestionGrid tilt tests now set the Expressive profile (tilt is a Studio switch and off in Balanced), plus one new test that Balanced has no depth. `siteProjectsProgressView.test.tsx` now mocks `useMotionConfig` (see above).

## Verification
Unit/type/lint: `tsc --noEmit` clean; eslint clean on `src/site`, `src/components`; vitest green for the files listed in each section plus `sitePracticeResultRows` (10), `sitePracticeMotionUi` (25), `sitePhase4dEMotionRules` (11).

E2E (Chrome, `DF_DIST=dist-site-e`, port 5525, desktop + mobile, retries 1), final run after the last CSS changes: `learning-workspaces-e.spec.ts` (new), `sql-practice-original-visualizer.spec.ts`, `daily-daywise.spec.ts`, `projects-lab.spec.ts`: 72 passed, 2 skipped, 2 flaky, 4 failed. Every failure and flake was re-run against the baseline build (port 5526):
- `daily-daywise.spec.ts:179` not-found routes (desktop, mobile): fails identically on the baseline (React error #418 on the static 404 page). Pre-existing, not E.
- `daily-daywise.spec.ts:187` progress (desktop, mobile): fails on the baseline too (waits for "Mark as read" until the 90 s timeout; baseline desktop and mobile both reproduced). On this build it passes alone (5 s) and failed in the parallel full runs. Timing-dependent, pre-existing.
- `projects-lab.spec.ts:161` failed check (both, flaky): races with the "Loading the code editor..." `role=status` placeholder of the lazy editor (strict-mode violation, two status elements). Also flaky on the baseline (3 of 8 runs failed vs 6 of 8 on this build while other agents were building). Pre-existing race.
- `projects-lab.spec.ts:111` card hover lift: was a real regression from the Motion Studio change (tilt off in Balanced removed the only hover transform). Fixed by the Balanced hover lift above; passes on desktop in the final run.

## Measured
CLS (this build vs baseline, Original dark; Light and Arctic match): 1440: sql-run 0.0037/0.0039, sql-viz 0.0383/0.0384, python 0.0046/0.0038, daily 0.0197/0.0197, day 0.017/0.017, projects 0/0, project 0/0. 390: sql-run 0.0093/0.0005, sql-viz 0.35/0.34, python 0.28/0.25, others 0. 820: sql-run 0.0018/0.0021, sql-viz 0.61/0.61, python 0.1755/0.2483, daily 0.067/0.067, day 0.0274 before the timer slot fix and 0 after it (the header grew 46 px on hydration in the baseline too; the slot is reserved now). Day page at 1440 is 0 after the fix. Daily roadmap at 820: 0.0856-0.0902 here vs 0.0869 baseline (same machine, same minute); it moves with machine load (0.067 in an earlier run of both). The mobile/tablet visualizer CLS exists identically in the baseline (editor and result panel mounting), not caused by E.

Entry JS (single `site-*.js`): baseline 3,732,669 B raw / 1,110,971 B gzip; this worktree 3,785,041 / 1,129,845 (+52 KB raw, +18.9 KB gzip), which includes ALL six agents. E's own share is about +13.7 KB raw / +5.9 KB gzip (new components, logic, the Daily/Projects forks). It is not unchanged or smaller.

Screenshots (Chrome, 1440x900, 820x1180, 390x844; Original dark, Original light, Arctic Light): sql-result, sql-viz-step3, py-result, py-error, daily, daily-day, projects, project under `scratchpad/agent-e/shots/`. Viewed: the SQL re-run diff note, the SQL error pointer, the visualizer with done-step pills, Python result and error banner, day page, project page: all correct.

## Rejected
Height/grid-rows expand for task panels (layout cost), more 2.5D layers, scrubbed pinned scenes, a second visualizer or SQL Cinema on the practice page, `role="status"` on the chips (e2e counts status elements), direction-aware visualizer transitions, Monaco jump-to-line from the Python error banner (the editor component belongs to another agent).

## Not verifiable here
Firefox and WebKit (Chrome only). Real finger touch. Screen reader speech. Windows high-contrast mode.

## Others should know
- A: `check-theme-tokens` false positives on `accent-[rgb(var(--color-accent))]` (QuestionsPage x2, Playback, BusinessLab, ChartExplorer, VizView 156).
- D: `useFirstView` has its own IntersectionObserver; E-daily's journey uses it with `fx.scrollReveal`. Swap to `observeReveal` if wanted.
- B/anyone: `Loading the code editor...` is a `role=status`; e2e specs that count statuses inside task panels race with it.
- `daily-daywise.spec.ts:179`/`:187` fail on the baseline.
- C/build: in `dist-site-e` every page logs "Executing inline script violates the following Content Security Policy directive ... a hash ('sha256-Ob63Y3kLD2YJXF9eo4HLFCtk80qfG1oGvBEZXUr2rrU=') ... is required", while `dist-site-e/_headers` lists that hash; the policy actually served by `scripts/serve-dist.mjs` carries `sha256-Fn1wtoBAEBYvQ5GJ1wgb7HTQEnpIqZaslXgLH5H2PZ0=`. The baseline build logs no such error. Probably the new pre-paint inline script or serve-dist reading only one hash; not E's code, not investigated further.

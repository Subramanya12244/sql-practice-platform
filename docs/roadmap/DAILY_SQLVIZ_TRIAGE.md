# Daily Learning and chunk-recovery checkout triage

Date: 2026-12-04. Base: `origin/main` at `508713e`. Outcome: **nothing needed porting.** Every uncommitted change in both old checkouts is identical to, or an older version of, work already on main. This note records the evidence so the two checkouts can be archived safely.

Method: every modified or untracked file in each checkout was compared byte for byte against `git show origin/main:<path>`. Where it differed, the checkout's blob hash was matched against every historical version of that path on main (`git hash-object` against `git rev-parse <commit>:<path>`), and JSON lesson files were compared structurally. The checkouts were read only.

## Source 1: `sql-practice-platform`, branch `feature/daily-learning`

HEAD `921ddd4` is an ancestor of main. 267 uncommitted entries (11 modified, 256 untracked). Main already contains a path for every one of them (no file is missing from main).

| Group | Files | Result vs main | Decision |
| --- | --- | --- | --- |
| Lesson prose `content/daily/days/*.md` | 117 | 116 identical; `d021.md` differs by 4 `logger.handlers.clear()` lines main added in `57721ec` | Drop (main newer) |
| Lesson JSON `content/daily/days/*.json` | 119 | All differ; all 119 are byte-identical to the original integration commit `bfbf3b4` (2026-11-11) | Drop (main newer) |
| `curriculum.json`, `requirements.txt` | 2 | Identical | Drop |
| Scripts `daily-browser-verify.mjs`, `daily-coverage.mjs`, `daily-lib.mjs` | 3 | Identical | Drop |
| Docs `CONTENT.md`, `PLAN.md` | 2 | Identical | Drop |
| Docs `AUTHORING_BRIEF.md`, `AUTHORING_MANIFEST.jsonl`, `CONTENT_COVERAGE.md` | 3 | Older. Brief and coverage equal `bfbf3b4`; the manifest has 118 of main's 270 lines and older lead notes on lines 20 and 87 | Drop (main is a superset) |
| `lib/dailyLinks.ts`, `siteDailyProgress.test.ts` | 2 | Identical | Drop |
| `lib/daily.ts`, `lib/dailyProgress.ts`, `lib/useDaily.ts`, `pages/DailyPages.tsx`, `components/daily/{DailyDashboard,LessonUi}.tsx`, `siteDaily.test.ts`, `siteDailyPage.test.tsx` | 8 | All equal the `bfbf3b4` version; main adds `firstDifference`, `loadDayExtras`, `useMasteredIds`, mastery bonus, study sessions, learner-day streaks | Drop (stale, main is a superset) |
| Shared edits: `AppSidebar.tsx`, `account.ts`, `auth.tsx`, `site.css`, `types.ts`, `siteNav.test.tsx`, `siteSanityAudit.test.ts` | 7 | Equal the `bfbf3b4` version | Drop |
| Shared edits: `navigation.ts`, `progress.ts`, `routes.tsx` | 3 | No exact historical match, but the whole diff against `921ddd4` is the Daily nav group, `updateDay`/`setDailyPath`/`scheduleDayReview`, and the three `/daily` routes. All exist on main in evolved form (`/daily` and `/daily/day/1` nav items, same `day:<id>` revision key, `dailyDay` loader, same three route patterns) | Drop (superseded) |
| `.gitignore` | 1 | Identical | Drop |

### Lesson content: which side is newer

The checkout's 119 JSON files are the unmodified `bfbf3b4` originals. Main has two later passes over them: `5aad56a` (2026-11-18, 11 files) and `5e579ef` (2026-12-02, Phase 3 "Daily answers"). A structural diff of all 119 files shows the differences are only:

- 1,958 quiz option reorderings with 482 matching `answer` index changes (answer-position rebalancing);
- 17 guided hints, 16 check explanations, 2 guided solutions, 1 guided prompt and 1 independent solution that main corrected.

The checkout has no change main lacks, so there is no "strict improvement" to port. Main's shipped, tested content wins.

### `lib/dailyProgress.ts` storage format

The checkout's `DayRecord`/`DailyState` shape is a strict subset of main's. Main only adds the optional `study?: StudySession[]` field ("absent on older data") and a bonus count on `masteryOf`. Porting the checkout's version would drop `study` and revert mastery and streak behaviour, so it is not ported. The `daily` key in the progress store, the `day:<id>` revision key and the `PASS_SCORE`/`MASTERY_SCORE` constants are unchanged on main.

## Source 2: `sql-practice-platform-sqlviz`, branch `fix/chunk-load-recovery`

| File | Result vs main | Decision |
| --- | --- | --- |
| `frontend/src/site/lib/chunkRecovery.ts` | Byte-identical to main | Drop |
| `frontend/src/test/siteChunkRecovery.test.ts` | Byte-identical to main | Drop |
| `frontend/src/site/entry-client.tsx` | Byte-identical to main (the `installChunkRecovery(window, ...)` call is already there) | Drop |
| `docs/audit/` | Private audit material | Never committed to this public repo; not read, not ported |

## What was ported

Nothing. No source, content, test or route change; no user-visible change, so no site build or screenshots were needed.

## Evidence

- `npx tsc --noEmit -p tsconfig.json`: clean.
- `npx eslint src`: clean.
- Targeted Vitest (`TZ=UTC`, real Python via `DAILY_PYTHON`) on `siteChunkRecovery`, `siteDaily`, `siteDailyPage`, `siteDailyProgress`: 4 files passed, 4968 tests passed, 2 skipped.

## Archive guidance

Both checkouts can be archived as-is once their `.env` files and `.venv-daily/` are handled by the owner. `sql-practice-platform-sqlviz/docs/audit/` is private and must stay out of any public repository.

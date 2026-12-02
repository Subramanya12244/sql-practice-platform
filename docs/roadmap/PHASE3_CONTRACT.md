# Phase 3 (learning experience): shared contract

Coordinator document for five implementation agents working at the same time in this one worktree.

- Worktree: `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-phase3`, branch `phase3/learning-experience`, base `origin/main` `2466b07` (Phase 1 is deployed). Frontend in `frontend/` (`npm ci` is done; `node_modules` is real). Phase 2 (functional completeness) is skipped by the owner's decision; do not implement Phase 2 items.
- What to fix: the audit. Each finding with evidence, expected behaviour and recommended solution is in `/Users/subramanyaacharya/Downloads/project/sql-practice-platform-sqlviz/docs/audit/parts/agent-N-*.md` (SQL = agent-1-sql.md, PY = agent-2-python-de.md, DL = agent-3-daily-progress.md, UX = agent-4, ARC = agent-5), restated with acceptance criteria in `.../docs/audit/DATAFORGE_IMPROVEMENT_BACKLOG.md`. Roadmap section 3 of `.../DATAFORGE_FINAL_ROADMAP.md`. Read your findings first. Do not edit anything under the `sql-practice-platform-sqlviz` worktree.
- Phase 1 conventions you can reuse: `docs/roadmap/PHASE1_CONTRACT.md`, `lib/sqlClauses.ts`, `frontend/scripts/expectedOutput.ts` and `build-expected-output.ts`, `lib/projects.ts`, the sync modules (`lib/progressSync.ts`, `lib/syncQueue.ts`).

## Rules

1. Implement ONLY your finding IDs, with the smallest change that meets the acceptance criteria. No redesign, no new dependencies, no new features beyond the finding.
2. Preserve: question IDs and slugs, learner progress and its storage format (add fields, never drop or rename; old saved data must still load, and a migration/normalisation must be tested), the original SQL Practice visualizer (`VizViewClassic`), the Phase 1 sync safety behaviour, existing tests (do not edit an existing test to make it pass; when a fix intentionally changes behaviour, update that test and say so in your report).
3. TDD where practical: write the regression test first, see it FAIL for the right reason, then fix, then see it pass. Record both results. A test that cannot fail before the fix does not count.
4. No git write commands (no add, commit, push, merge, rebase, reset, checkout, switch, stash, clean, worktree, branch). No deploy. No Supabase calls and no writes to production. Migrations, if any, are additive files the owner applies.
5. Never open `.env` or credential files and never print a secret. Do not edit another agent's files; if you must change a file you do not own, stop and report it to the coordinator.
6. Machine load: other agents run tests too. Run only targeted test files: `cd frontend && TZ=UTC DAILY_PYTHON=/private/tmp/claude-501/-Users-subramanyaacharya-Downloads-project/3109189c-b904-4242-abf6-68f480d34a1b/scratchpad/venv313/bin/python npx vitest run <files>`. Never the whole suite (the coordinator runs it). Type check `npx tsc --noEmit -p tsconfig.json`; lint `npx eslint <your files>`. A timeout under load is not a failure until it fails alone. Playwright, if used: `--output=<private dir under the scratchpad>`, system Chrome (`channel: "chrome"`), dev server only on your port (`cd frontend && npx vite --config vite.site.config.ts --port <port> --strictPort`), stop it at the end. Ports: A 5311, B 5312, C 5313, D 5314, E 5315. Local Node is 22.15: `scripts/daily-workspace-map.mjs` and other scripts that import `.ts` fail locally only (CI Node is newer); that one test failure is known and environmental.
7. Write your files early and often (a rate limit must not lose work). Final message: files changed (one line each), per finding what you changed and why, red-then-green evidence, what you could not verify and why, what another agent must know. Be factual.

## Ownership

| Agent | Findings | Files |
| --- | --- | --- |
| A: statistics and mastery | DL-004, DL-005, DL-006, DL-007, DL-008, DL-017, DL-021, DL-023 | `lib/progress.ts` (counting, streak, day key), `lib/gamification.ts`, `lib/revision.ts` or wherever the revision ladder lives, `lib/solveAnalytics.ts`, `lib/insights.ts`, `lib/dailyMastery`-style modules and the Daily/Learn/Progress/Dashboard pages that show these numbers, Settings (timezone control only), tests `siteStats*.test.ts(x)` |
| B: Python correctness and feedback | PY-005, PY-006, PY-015, PY-016, PY-017 | Python exercise tests/hidden tests (the boundary assertions), `lib/pyRunner.ts` / `pyodide.worker.ts` (memory, returned-value feedback; not the Phase 1 timeout/retry code), the build/prerender step that ships reference solutions and hidden tests (PY-015), tests `sitePyQuality*.test.ts` |
| C: Python content | PY-012, PY-013, PY-018, PY-019, PY-020 | Python practice problem data, data-engineering notes (wording and links), the money-as-floats exercises, stage progression/"Next" logic, workspace dataset size limits and loading, tests `sitePyContent*.test.ts` |
| D: SQL | SQL-005 and the SQL-011 parts that can be done inside this repository | SQL lesson/example content, `lib/readiness.ts` and difficulty-label normalisation, tests `siteSqlContent*.test.ts` |
| E: Daily answer quality | DL-026 | Daily knowledge-check content under `frontend/src/site/content/daily/` and a one-off script to permute options, the two assertions in a new test (do not edit `siteDaily.test.ts` except to add), tests `siteDailyAnswers*.test.ts` |

Agent A owns the single definition of "streak", "mastery", "today" and "solved". Other agents must not re-implement them.

## Decisions already made (apply them; flag them in your report)

- **DL-004:** a piece of work counts once: first pass of an exercise, first solve of a question, first check of a day. Retakes and re-submits do not add. Historical stored counts stay as they are.
- **DL-005:** one `streakOf(days, today, { grace })` exported from `progress.ts`; gamification, the Daily page and the dashboard call it. Grace day: keep the current grace behaviour if the code and UI already promise it, and say so on `/achievements`; if only part of the code applies it, apply it everywhere. The server-side streak achievement (`gm_evaluate`) cannot change in this phase (no migration); document the difference in a comment and in the report.
- **DL-006/DL-007:** "Mastered" for revision items means the top of the ladder (stage 4, 30-day gap) with the stated streak; remove the dead `masteredDays`. Daily mastery must not require optional exercises (`required !== false` only; optional ones count as a bonus). One documented vocabulary: mastery means "solveAnalytics.masteryFor" where the pages mean the same idea; clearly label the other measures where they differ.
- **DL-008:** "today" is the learner's local calendar day. Add `Progress.tzOffsetMin` (captured on first write, editable in Settings) and one `dayKey(date)` used everywhere; keep stored historical dates unchanged. Server XP stays UTC; document the difference.
- **DL-026:** permute options with a fixed seed and remap `answer`; review the wording cases that mention "all of the above" or option letters by hand; add the two assertions from the audit. Do not change question text meaning.
- **SQL-011 (D):** question sources live in the sibling repository `/Users/subramanyaacharya/Downloads/project/northwind-sql-practice`, which this phase must NOT edit. Do only what can be done inside this repository (difficulty-label normalisation, `readiness.ts`, ordering metadata if it lives here). Write the authoring brief for the new beginner questions (15 beginner, 12-20 gap-filling) as `docs/roadmap/PHASE3_SQL_QUESTIONS_BRIEF.md` (titles, tables, expected learning goal, reference query and a verified expected result computed on the PGlite dataset), so the owner can add them to the sibling repo. Say plainly that SQL-011 is only partly done.
- **PY-012/PY-013 (C):** add the pandas/NumPy problems in the existing task format with hidden tests, each passing with the reference solution and failing with the starter (the existing sweep test must stay green and cover them). Reword the data-engineering claim and add real links to runnable items.

## Definition of done per finding

Acceptance criteria in the backlog item met, a regression test seen failing before the fix, type check and lint clean for your files, targeted tests pass. State plainly what could not be verified.

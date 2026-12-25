# Known limitations after the production closure round (2026-12-25)

What this round did not verify or did not fix, and why. Each item names where the evidence is. Nothing here is hidden by a test change or a weakened gate.

## Base and integration

| # | Limitation | Why | What closes it |
|---|---|---|---|
| L1 | This work is based on `2e52b5b`. While it ran, `origin/main` moved to `d3570d7` (Editor + Debug Studio, deploy run 51802111634, success) and then `7095177` (its test and docs follow-up, deploy run 51806746103). | This round was not allowed to rebase, merge or commit. | Rebase onto `d3570d7` and rerun every gate in `RELEASE_READINESS.md`. Only `PythonWorkspace.tsx` and `localData.ts` changed on both sides; a trial three-way merge of the two files against `7095177` (`git merge-file`, in the scratchpad, nothing written to the worktree) had no conflicts. Semantic overlap still needs the gates. |
| L2 | The worktree also holds another session's uncommitted asset-cache recovery work, written between 19:27 and 20:07 IST: `public/sw.js`, `src/site/entry-client.tsx`, `src/site/lib/chunkRecovery.ts`, `scripts/serve-dist.mjs`, `docs/reliability/`, `e2e/asset-proxy.ts`, `e2e/regression-p0-assets.spec.ts`, `src/test/siteServeDistHeaders.test.ts`, `src/test/siteServiceWorkerAssets.test.ts`, `src/test/siteChunkRecovery.test.ts`, and in `public/_headers` the removal of `/assets/* Cache-Control: public, max-age=31536000, immutable`. This round's only `_headers` change is the `/*.data` Content-Type rule. The final build and every browser run include that work. | Not made or reviewed in this round; this round may not revert other people's changes. | Separate the two change sets (by file; `_headers` holds both) before anything is committed, and review the asset work on its own. |

## Production data and accounts

| # | Limitation | Evidence |
|---|---|---|
| L3 | Real account synchronization against production Supabase is not verified end to end. Verified: unit tests, 22-scenario mock integration (`siteSyncScenarios.test.ts` and existing suites), migrations on a throwaway PostgreSQL 16. | `SUPABASE_MIGRATION_VERIFICATION.md`, "Sync verification levels" |
| L4 | Supabase security advisor, 2026-12-25 13:31 UTC: no ERROR findings, but WARN: 28 `SECURITY DEFINER` functions executable by `anon`, 38 by `authenticated`, 4 functions with a mutable `search_path` (for example `public.reportable`), 1 extension in `public`, leaked password protection disabled; INFO: `assessment_items` has RLS with no policy (intended: reached only through definer functions). None was changed: production changes were not authorized. | `SUPABASE_MIGRATION_VERIFICATION.md` |
| L5 | Supabase migration history (`supabase_migrations.schema_migrations`) does not exist in production: migrations are applied in the SQL editor. Installation can only be proven by the catalog check `supabase/verify/migrations_013_015_status.sql`. | Production output in `SUPABASE_MIGRATION_VERIFICATION.md` |

## Performance and the live site

| # | Limitation | Evidence |
|---|---|---|
| L6 | `assets/pglite-*.data` (6.25 MB) is served with no Content-Type and is never compressed (gzip would make it about 1.84 MB). From this machine, transfers of it and of the wasm files stalled or crawled at times (31 KB/s to 916 KB/s within minutes; one 120 s stall after 5.57 MB). A `/*.data` Content-Type rule was added; whether the edge then compresses it is not verified (needs a deploy). | `PRODUCTION_PERFORMANCE.md` |
| L7 | TTFB median from this machine 515–711 ms, above the proposed 500 ms target. Measured from one machine and network only. | `PRODUCTION_PERFORMANCE.md` |
| L8 | The live smoke from this machine took 725 s and failed 3/3 (database not ready within 180 s on 2 of 3 probes); the same check in GitHub Actions takes about 15 s. The live smoke result therefore depends on the network it runs from. | `PRODUCTION_PERFORMANCE.md`, `CI_AND_REGRESSION.md` |
| L9 | A wrong submit takes about 1.0 s locally while the grader core takes about 20 ms; the overhead is in the app around grading and was not traced in this round. | `PRODUCTION_PERFORMANCE.md` |

## Features

| # | Limitation | Evidence |
|---|---|---|
| L10 | Placement check: SQL typed into a task is not restored after a reload (Python code is); two tabs answering the same check: the last draft write wins, the first finish wins the result; Reset progress also removes a check in progress. Product decisions are open. | Agent C report, `sitePlacementResume.test.tsx` |
| L11 | GitHub export uses OAuth scopes: a private repository needs `repo`, which grants access to all of the learner's repositories. A GitHub App or fine-grained tokens would narrow this but need external configuration; documented, not built. | `SECURITY_VERIFICATION.md` |
| L12 | Backend (not deployed): a failed upload leaves an empty `projects/<slug>` folder behind. Low severity, found by code reading. | `SECURITY_VERIFICATION.md` |
| L13 | Clause diagnosis (F1) is a heuristic. It is worded as "Most likely issue" and names no clause when signals disagree, but it can still point at the wrong clause. | `SQL_GRADING_AND_FEEDBACK.md` |

## Dependencies

| # | Limitation | Evidence |
|---|---|---|
| L14 | Production bundle: 2 low findings (KaTeX through Mermaid 11). Fixing them needs Mermaid 12 (ES2024, Safari 17.4+, diagrams re-laid out) or a KaTeX override that needs a render test. Deferred with an open exception, review date 2027-03-31. Both Mermaid call sites use `securityLevel: "strict"`. | `DEPENDENCY_SECURITY.md` |
| L15 | Development dependencies: findings remain after the compatible upgrades; their fixes need major upgrades (vitest 4, jsdom 28/29) or `@playwright/test` 1.66, which changes the browser revisions in CI and locally and was held for an owner decision. | `DEPENDENCY_SECURITY.md` |

## CI and test coverage

| # | Limitation | Evidence |
|---|---|---|
| L16 | Workflow changes (timeouts, concurrency, live-check readiness, nightly backend job on PostgreSQL 16, job summaries) were not run on GitHub runners: nothing was pushed. `actionlint` was not available. The nightly workflow has never run. | `CI_AND_REGRESSION.md` |
| L17 | `main` has no branch protection (GitHub API: "Branch not protected"), so the "Checks" workflow is not a required status check. The deploy workflow's own gates still block a deploy. | `CI_AND_REGRESSION.md` |
| L18 | The pre-deploy accessibility gate runs axe on desktop only; mobile axe runs nightly. | `CI_AND_REGRESSION.md` |
| L19 | Firefox and WebKit runs use Playwright's engines on macOS. WebKit is not Safari; no physical iOS or Android device was tested. | `PRODUCTION_VERIFICATION.md` |
| L20 | No screenshot or visual-diff testing was used (not allowed in this round). Layout is checked programmatically (overflow invariant, axe, DOM assertions) only. | `responsive-overflow.spec.ts` |
| L21 | `e2e/editor-upkeep.spec.ts:54` and `:65` write screenshots unconditionally (into the tracked `docs/editor-hybrid/qa/upkeep/`), so that spec was not run in this round; the nightly full suite runs it. Every other spec that can take screenshots does so only when an environment variable is set. | `PRODUCTION_VERIFICATION.md` |
| L22 | Playwright traces recorded screenshots by default: the two traces of the failing mobile axe test (first run and retry) held screencast frames. They were deleted, and `playwright.config.ts` now records traces with `screenshots: false`. | `playwright.config.ts` |
| L23 | `siteStatsStreak` fails when the machine runs in a non-UTC time zone (it passes with `TZ=UTC`, as in CI). Pre-existing; not fixed in this round. | `PRODUCTION_VERIFICATION.md` |
| L24 | `siteVisualTraceScale` (a speed assertion) and `siteVisualEquivalencePython` (a 60 s timeout) fail under heavy machine load and pass alone. | `PRODUCTION_VERIFICATION.md` |

## Accessibility

| # | Limitation | Evidence |
|---|---|---|
| L25 | axe `target-size` fails on phones on `/practice/python/average-ignoring-none` (all runs). Cause: the Python editor is given `height={280}` (`PythonWorkspace.tsx`, the `CodeEditor` call) while its slot is 272 px at 390x844, so the editor box runs 8 px under the output tabs. The slot clips it (`overflow-hidden`) and hit tests reach the tabs, but the bottom 8 px of the editor is hidden and axe reports the tabs as obscured by `.cm-content`. Pre-existing (also at `2e52b5b`). Not fixed here: the fix (size the editor to its slot) belongs to the editor code that `d3570d7` changed. The pre-deploy gate runs axe on desktop only, so it is not blocked by this. | `PRODUCTION_VERIFICATION.md` |
| L26 | The "Clear" output button was 16 px tall (axe `target-size`); it now has a 24 px minimum height. | `PythonWorkspace.tsx` |

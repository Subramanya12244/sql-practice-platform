# Production verification matrix (2026-12-25)

What was verified at which level in the production closure round, with the evidence. "Production" means the live system; nothing from this round is deployed, so every item of this round is verified at most locally. Levels:

- **Unit**: vitest with mocks or in-process engines (PGlite, CPython for Python examples).
- **Mock integration**: several modules together against a fake Supabase or GitHub.
- **Throwaway**: a disposable PostgreSQL 16.15 cluster on a loopback port, deleted afterwards.
- **Local browser**: Playwright against the production build of this worktree, served by `scripts/serve-dist.mjs` on 127.0.0.1:4730.
- **Live read-only**: catalog queries or public HTTP requests against production; no writes, no accounts.

## Build under test

- Worktree `sql-practice-platform-auditfix`, branch `integrate/sec-reg`, base `2e52b5b`, with the uncommitted changes of this round.
- The worktree also holds uncommitted changes from another session's asset-cache recovery work (`public/sw.js`, `src/site/entry-client.tsx`, `src/site/lib/chunkRecovery.ts`, `scripts/serve-dist.mjs`, the `/assets/*` Cache-Control removal in `public/_headers`, `docs/reliability/`, and tests). They were not made or reviewed in this round, but they are in every build and browser run listed below. See `RELEASE_READINESS.md`.
- Final build: `npm run build:site` exit 0, `check:prerender` exit 0, `check:bundle` exit 0; entry JS 280,233 B gzip (budget 285,000; `2e52b5b`: 279,927), entry CSS 44,046 B (budget 47,000; `2e52b5b`: 44,028). Served bundle `assets/site-CqIjun0c.js`.
- Live site at the end of the round: `7095177` / `d3570d7` (Editor + Debug Studio, another session), not `2e52b5b`. The live measurements below were taken while `2e52b5b` was live.

## Matrix

| Area | Unit / mock | Throwaway | Local browser | Live read-only | Production behaviour |
|---|---|---|---|---|---|
| Supabase migrations 013, 014, 015 | `siteMigrationDocs` | Query validated on PG16: verified / missing / partial / incompatible / permission_unknown all reproduced | n/a | **Verified** 2026-12-25 13:34 UTC: 013 2/2, 014 7/7, 015 7/7, prereq 12/12; `xp_catalog` rows equal the repository (lesson 1930, note 167, python 170, question 150, scenario 16) | Installed |
| Account sync (merge, reset marker, sign-out race, account switch) | 22 scenarios: 13 new tests in `siteSyncScenarios.test.ts`, the rest in existing suites; 2 bugs fixed (`progressSync.ts` late read after stop; `account.ts` string spread into list fields) | Migrations only | Not exercised (needs accounts) | Not exercised | **Not verified** |
| Supabase security posture | n/a | n/a | n/a | Advisors read: no ERROR; WARN and INFO items listed in `KNOWN_LIMITATIONS.md` L4 | Unchanged |
| GitHub export (private default, scopes, token lifecycle, retries) | `sitePortfolioGithub` 20, `sitePortfolioExport` 5, `sitePortfolioToken` 10, `siteGithubScope` 3 (mocked GitHub API) | n/a | Not exercised against GitHub | Not exercised | Not deployed |
| Placement check (resumable drafts) | `sitePlacementDraft` 13, `sitePlacementResume` 19; related suites in default TZ and `TZ=Asia/Kolkata` | n/a | `placement.spec.ts` (see "Browser runs") | n/a | Not deployed |
| Phone layout (no sideways scroll) | n/a | n/a | `responsive-overflow.spec.ts` 20 routes at 360/390/414 px plus desktop; `ux-redesign.spec.ts` (see "Browser runs") | n/a | Not deployed; live `2e52b5b` scrolled sideways on 78 of 90 daily days at 360 px |
| SQL grading, clause diagnosis (F1), Fix it (F4) | 20 suites, 347 tests on the real PGlite grader; grading suites 140/140 in 5 consecutive runs | n/a | P0 gate specs (see "Browser runs") | n/a | Not deployed |
| Share links, Python files, merged PDF | `siteShareRoundTrip` 24, `sitePyFilePersistence` 12, PDF suites 96; PDF build errors now reach the UI | n/a | `dual-integration` + `klib-export` 12/12 (agent B2, Chrome) | n/a | Not deployed |
| Backend (not deployed) | 211 passed, 8 skipped without PostgreSQL | **219 passed, 0 skipped** as superuser and as `sql_provisioner` (PostgreSQL 16.15, port 55442, run by the main agent; agent B2's run on port 55441 gave the same counts); 19 escalation attempts refused | n/a | n/a | Not deployed |
| CI workflows | Static review | n/a | n/a | `gh` read-only: run history, branch protection ("Branch not protected") | **Not run on GitHub runners** (nothing pushed) |
| Dependencies | `npm audit`: 23 to 12 findings after compatible dev upgrades; production audit unchanged (2 low); `pip-audit` clean | n/a | Mermaid/KaTeX render checks 7/7 (agent B2) | n/a | Production packages unchanged (259) |
| Live performance | n/a | n/a | Local grading timings | curl and Playwright probes from this machine (`PRODUCTION_PERFORMANCE.md`) | Measured from one machine only |

## Gates run on the final tree

| Gate | Command | Result |
|---|---|---|
| Type check | `npx tsc -b` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Unit and integration | `PATH=<worktree>/.venv-daily/bin:$PATH npx vitest run` (1,456 s, run while the browser gate was running) | 19,450 passed, 3 failed, 54 skipped; 3 errors (`write EPIPE`). See "Unit failures" |
| Backend | `pytest` in `backend/` (Python 3.13.9) | 211 passed, 8 skipped |
| Backend + PostgreSQL 16 | same, with `DATAFORGE_TEST_PG_ADMIN_URL`, `DATAFORGE_TEST_PG_DISPOSABLE=yes` and the role passwords | 219 passed (superuser), 219 passed (`sql_provisioner`), 0 leftover `sqlp_` databases |
| Production build | `npm run build:site`, `check:prerender`, `check:bundle` | exit 0, 0, 0 |

### Unit failures and what they are

| Test | First run | Rerun alone | Cause |
|---|---|---|---|
| `siteVisualTraceScale` "speed" (6,785 ms) | failed | 54/54 passed | Timing assertion under machine load (load average about 9 to 15 on 10 cores, browser tests running at the same time) |
| `siteVisualEquivalencePython` a176 (60,104 ms) | failed | 145/145 passed | 60 s timeout under the same load |
| `siteStatsStreak` "unlock when activeDays holds a 7-day streak" | failed | failed (1 of 8); **8/8 with `TZ=UTC`** | Pre-existing time-zone dependence: the test expects the end of a UTC day, this machine runs in IST. The test and the code it covers are unchanged since `2e52b5b`. CI runs in UTC. |
| 3 errors `write EPIPE` | | | Unhandled error in the committed harness `src/test/exampleRunners.ts` when a Python child exits before its stdin closes. Fixed in this round with a listener; no assertion changed. |

## Browser runs (final build, `assets/site-CqIjun0c.js`)

Local Chrome (`E2E_CHANNEL=chrome`), static build served by `scripts/serve-dist.mjs`, `retries: 1`. This build is the worktree's, which also holds the other session's uncommitted asset-cache work (not part of the release). Counts are from the Playwright JSON reports.

| Set | Projects | Result | Time |
|---|---|---|---|
| P0 gate: grading, flow, runtime | desktop, mobile | 22 passed, no retries | 358 s |
| axe | desktop, mobile | 23 passed, 1 failed: mobile `/practice/python/average-ignoring-none` (`target-size`, L25; also fails at `2e52b5b`) | 222 s |
| Daily workspace (sql, python) | desktop | 2 passed | 65 s |
| P1 and P2: playground, share, viz links, python, progress, offline, routes | desktop, mobile | 117 passed, 2 flaky, 1 skipped | 574 s |
| ux-redesign, responsive-overflow, placement | desktop, mobile | 73 passed, 3 skipped | 102 s |

The 2 flaky tests are `regression-p1-python.spec.ts:51` on both projects. On the first attempt the Pyodide runtime did not download from jsDelivr ("Python could not start. Its runtime could not be loaded from its content delivery network."); both passed on the retry (desktop 1.1 min, mobile 10.9 s), and every other Python test in that file passed first time.

Firefox and WebKit (`E2E_ENGINES=firefox,webkit`: p0-grading, responsive-overflow, placement, p1-share) were still running when this document was committed; their results are in the round's final report.

## Release tree (`assets/site-r8jAtuE0.js`)

The deployed commit is this round's files on top of `origin/main` `7095177`, so its build differs from the worktree's. Checked on an export of that exact tree before the push:

- Type check, lint, Python block check (96 blocks, 199 tasks, 0 failures), content registry, production build, prerender check, bundle budget (entry JS 280,317 B gzip of 285,000; CSS 44,964 B of 47,000), `check:klib-index`, `check:motion-wiring`, `check-anim-lazy` and `check-theme-tokens`: all exit 0.
- Unit tests in `TZ=UTC`, as CI runs them, over the 84 files that cover this round's changes and Debug Studio's: 1,695 passed, 33 skipped, 0 failed.
- The deploy workflow's browser gate (P0 on desktop and mobile, axe on desktop, daily workspace) on this build: 21 of the 22 P0 tests had passed and none had failed when the push was made. The deploy run repeats the whole gate before `wrangler deploy`.

## Not verified in this round

See `KNOWN_LIMITATIONS.md`. The main gaps: real account sync against production, GitHub export against GitHub, the workflow changes on GitHub runners, physical Safari and mobile devices, and the effect of the `/*.data` Content-Type on edge compression.

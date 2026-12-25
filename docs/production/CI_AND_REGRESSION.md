# CI and regression testing

How DataForge is tested before and after a deploy, every night, and on a developer machine; what the retry policy is and how
to handle a test that passes only on its retry. Workflows: `.github/workflows/deploy.yml`, `ci.yml`, `e2e-nightly.yml`.
Audit evidence for this page (D1-D3, C4): 2026-12-25, on `2e52b5b`.

## 1. Workflows at a glance

| Workflow | Trigger | Secrets | Runs | Timeout | Concurrency |
|---|---|---|---|---|---|
| Deploy site (`deploy.yml`) | push to `main`, manual | Cloudflare token and account id, on the "Deploy to Cloudflare" step only | job `deploy`: every check below, then the deploy; job `live-check` after a real deploy | 60 min (`deploy`), 15 min (`live-check`) | group `deploy`, never cancelled mid-way (a newer push waits) |
| CI (`ci.yml`), job **Checks** | every pull request, push to any branch except `main` | none | the same checks as the deploy job, then a Chromium smoke subset | 60 min | per ref; a newer push cancels the older run |
| E2E nightly (`e2e-nightly.yml`) | cron `30 20 * * *` (20:30 UTC = 02:00 IST the next day), manual | none | job `e2e`: every spec, desktop + mobile Chromium; job `backend`: backend suite on Python 3.13 + PostgreSQL 16 | 120 min, 20 min | group `e2e-nightly`, a manual run waits for the nightly one |

All workflows have `permissions: contents: read`. `ci.yml` uses `pull_request` (not `pull_request_target`), so code from a
pull request never runs with secrets. Scheduled workflows run only from the default branch (`main`): the nightly cron takes
effect once `e2e-nightly.yml` is on `main`.

Versions: Node 22 (`actions/setup-node`, npm cache keyed on `frontend/package-lock.json`); Python 3.13 everywhere (the same
version as Pyodide 0.29.5 in the browser), pip cache keyed on the requirements file; Playwright 1.49 with the Chromium it
downloads (`npx playwright install --with-deps chromium`, `E2E_CHANNEL=chromium`); PostgreSQL 16 (`postgres:16` service
container) in the nightly backend job.

## 2. Pre-deploy gates (`deploy.yml`, job `deploy`)

Every step runs in one job, in this order. A failing step stops the job, so nothing after it runs, including the deploy:

1. `npm ci`, `npx tsc -b`, `npm run lint`.
2. Python 3.13 `.venv-daily` with the Daily Learning requirements, then `npx vitest run` (~16-19 min on the runner).
3. Backend: `pytest backend/tests` (the PostgreSQL role tests skip here: no database; they run nightly, see §3), then
   `scripts/check_python_blocks.py`.
4. `npm run check:content-registry`, `npm run build:site` (writes `frontend/dist-site`), records the entry bundle name
   (`/assets/site-*.js`) for the live check, `check:prerender`, `check:bundle`.
5. Content guards: `check:klib-index`, `check:motion-wiring`, `check-anim-lazy.mjs`, `check-theme-tokens.mjs`.
6. **Browser gate** on the same `dist-site` that is deployed (served by `scripts/serve-dist.mjs` like Cloudflare serves it):
   - `regression-p0-grading`, `regression-p0-flow`, `regression-p0-runtime` on desktop and mobile;
   - `a11y-axe` on desktop;
   - `daily-workspace` "embedded exercise workspace (sql|python) (" on desktop.
   Each writes a Playwright JSON report; the "Browser gate summary" step puts totals, durations and every retry-dependent
   pass into the job summary.
7. **Deploy to Cloudflare** (`wrangler@4.157.0 deploy`, assets directory `./dist-site`). The token is set on this step only.
   In this repository a missing token fails the run (a green run means "deployed"); in a fork it is skipped with a warning.

Job `live-check` (after a real deploy only): polls the live home page until it references the entry bundle this run built
(at most 5 minutes; this replaced a fixed `sleep 30`, which could test the previous version), then runs
`e2e/live-check.spec.ts` on desktop: home hydrates, the first SQL question accepts its reference solution, a Python page runs
Python. It cannot undo the deploy; a red run means the live site needs a look.

`ci.yml` runs steps 1-6 for pull requests and other branches (the P0 browser set, then a smoke subset: `smoke`, `prod-smoke`,
`a11y-basics`, `projects-lab`, `brand` on desktop), never deploys and uses no secrets.

**Required status check.** On 2026-12-25 `gh api repos/Subramanya12244/sql-practice-platform/branches/main/protection`
answered `404 Branch not protected`, and `.../rules/branches/main` returned `[]`. "Checks" is therefore **not** a required
check and `main` accepts direct pushes. Turning it on is an owner setting (docs/roadmap/PHASE1_CI_BRANCH_PROTECTION.md;
that page still says 30 min and Python 3.12, both out of date).

## 3. Nightly (`e2e-nightly.yml`)

- `e2e`: builds the production site, serves it, runs **every** spec in `frontend/e2e` on desktop and mobile Chromium with
  list, HTML and JSON reporters, writes the job summary, uploads the report and traces (14 days). Account specs skip
  themselves (the build has accounts off); `sync.spec.ts` also needs `E2E_SYNC=1`. Opt-in probes (`E2E_TIMING`) skip.
- `backend`: Python 3.13, a `postgres:16` service container, the `northwind` and `sql_practice` databases and the roles
  from `database/roles.sh`, then `pytest backend/tests` with `DATAFORGE_TEST_PG_ADMIN_URL` set to the non-superuser
  `sql_provisioner` (as production provisions), `DATAFORGE_TEST_PG_READONLY_PASSWORD` and `DATAFORGE_TEST_PG_APP_PASSWORD`.
  The job fails if any test in `test_project_roles_pg.py` is skipped. Rehearsed locally on PostgreSQL 16.15 with the same
  commands: role tests 8 passed, whole backend suite 200 passed, 0 skipped.

## 4. Local commands

Run from `frontend/` unless noted.

| What | Command |
|---|---|
| Unit tests, one file first | `npx vitest run src/test/<file>.test.ts` (full suite ~3 min locally) |
| Type check, lint | `npx tsc -b`, `npm run lint` |
| Backend | `pip install -r backend/requirements.txt && pytest backend/tests` (repo root) |
| Backend + PostgreSQL 16 | create `northwind` and `sql_practice`, run `database/roles.sh` with `SQL_READONLY_PASSWORD`, `SQL_APP_PASSWORD`, `SQL_PROVISIONER_PASSWORD`, then set `DATAFORGE_TEST_PG_ADMIN_URL=postgresql://sql_provisioner:<pw>@127.0.0.1:<port>/postgres`, `DATAFORGE_TEST_PG_READONLY_PASSWORD`, `DATAFORGE_TEST_PG_APP_PASSWORD`. Never point it at a database you care about. |
| Production build + server | `npm run build:site && node scripts/serve-dist.mjs dist-site --port 4711 &` |
| P0 browser gate | `E2E_CHANNEL=chrome E2E_BASE_URL=http://127.0.0.1:4711 npx playwright test e2e/regression-p0-grading.spec.ts e2e/regression-p0-flow.spec.ts e2e/regression-p0-runtime.spec.ts --project=desktop --project=mobile`, then `e2e/a11y-axe.spec.ts --project=desktop`, then `e2e/daily-workspace.spec.ts --project=desktop --grep "embedded exercise workspace (sql|python) \("` |
| Flake check (no retries) | add `--retries=0 --repeat-each=3` |
| Job-style summary | add `--reporter=list,json` with `PLAYWRIGHT_JSON_OUTPUT_NAME=pw.json`, then `node scripts/playwright-summary.mjs "title" pw.json` |
| Live check | `E2E_CHANNEL=chrome E2E_BASE_URL=https://dataforge.dataforge-learn.workers.dev npx playwright test e2e/live-check.spec.ts --project=desktop` |
| Timing probe | `E2E_TIMING=1 E2E_CHANNEL=chrome E2E_BASE_URL=<url> npx playwright test e2e/support/timing-q01.spec.ts --project=desktop --retries=0` (docs/production/PRODUCTION_PERFORMANCE.md) |
| Firefox / WebKit | `E2E_ENGINES=firefox` or `webkit` (see `playwright.config.ts`); not part of any gate |

Locally the default channel is the system Chrome (`E2E_CHANNEL` unset = `chrome`); the bundled Chromium is used in CI.

## 5. Retry policy

- `playwright.config.ts`: `retries: 1`, `workers: 1`, `trace: "retain-on-failure"`, `screenshot: "off"`, `video: "off"`.
- A test that fails and then passes on its retry is reported by Playwright as **flaky**. The gate still passes (the policy
  is unchanged), but every such test is listed under "Passed only on retry" in the job summary, with the first attempt's
  error, and raised as a `::warning::` on the run page. A retry-dependent pass is a defect to triage, not a pass.
- Target: 0 retry-dependent passes in the P0 gate. Retries are for infrastructure noise (CDN, runner load), not for races.

## 6. Flaky classification of the P0 gate (C4)

Run on 2026-12-25 against the production build of `2e52b5b` on http://127.0.0.1:4730, system Chrome, `--retries=0
--repeat-each=3`, desktop and mobile, `workers: 1`. Five other agents were running test suites on the same machine, so
durations are inflated. 150 executions: **147 passed on the first attempt, 3 failed, 0 flaky** (Playwright JSON
`stats`: expected 135 + 12, unexpected 3, flaky 0). In the last real deploy run (51764255579) the gate passed with no retries:
22 passed (4.4 min), 12 passed (36.5 s), 2 passed (16.5 s), no "flaky" line.

| Spec / test | Desktop first-attempt | Mobile first-attempt | Duration range | Class |
|---|---|---|---|---|
| p0-grading: q01 grade matrix | 3/3 | 3/3 | 16-43 s | stable |
| p0-grading: Run with an unknown column | 3/3 | 3/3 | 8-26 s | stable |
| p0-grading: SELEC 1, Run | 3/3 | 3/3 | 9-25 s | stable |
| p0-grading: SELEC 1, Submit | 3/3 | 3/3 | 6-18 s | stable |
| p0-flow: q01 correct, then Next question | 3/3 | 3/3 | 10-13 s | stable |
| p0-flow: outer join (Q35) | 3/3 | 3/3 | 9-13 s | stable |
| p0-flow: discount (Q1) | 3/3 | 3/3 | 8-15 s | stable |
| p0-runtime: Stop ends a runaway Run and Submit | 3/3 | 3/3 | 8-23 s | stable (has a fixed 500 ms wait, see below) |
| p0-runtime: 8 s limit | 3/3 | 3/3 | 27-39 s | stable |
| p0-runtime: assets blocked | 3/3 | 3/3 | 2-14 s | stable |
| p0-runtime: 60 s start limit | 3/3 | 3/3 | 65-85 s | stable (slow by design: waits for the 60 s limit) |
| a11y-axe: 12 routes | 36/36 | 33/36 | 3-23 s | stable, except below |
| a11y-axe: `/practice/python/average-ignoring-none` | 3/3 | **0/3** | 3-8 s | **product defect, deterministic** (not in the deploy gate, which runs axe on desktop only) |
| daily-workspace: SQL (d001) | 3/3 | 3/3 | | stable |
| daily-workspace: Python (d001) | 3/3 | 3/3 | 51-60 s | stable |

The mobile axe failure is the same every time: `serious target-size` on the Python workspace tabs (the Output/Tests/Input
tab buttons, `data-help="py-tests-tab"`, `"py-stdin-tab"`, 16 px high, "partially obscured"), in
`frontend/src/site/components/PythonWorkspace.tsx` around lines 842-869 at `2e52b5b`. This is an app fix, not a test fix.

No test in the gate was flaky without retries, so no test-side race was fixed here. Two readiness weak points were found
by reading and timing:

- `regression-p0-helpers.ts:43` (`openQuestion`, `waitDb`) waits for Submit to be enabled as if that meant "database
  loaded". It does not: PGlite starts only when the workspace gets focus or a pointer press (`PracticePanel.tsx` `wantDb`,
  `onPointerDownCapture`/`onFocusCapture`, around line 410), and Submit is enabled before that (measured: 17-40 ms after the
  editor appears). The first submit therefore pays the whole engine start inside its 60 s poll (`submitCounted`, line 62).
  Locally that is ~2-3 s and harmless; on a slow link it is the first thing to time out. A deterministic wait is: focus the
  editor, then wait for the status pill (`role="status"`) to read "Ready ·". `e2e/live-check.spec.ts` and the timing probe
  now do this. The P0 helper belongs to another owner and is reported, not changed.
- `regression-p0-runtime.spec.ts:26` has `waitForTimeout(500)` before pressing Stop ("let the query reach the database").
  It passed 12/12 here; if it ever flakes, wait for a signal that the query is running instead of time.

## 7. Triage

1. Open the job summary: "Passed only on retry" and "Failed" list the test, project, each attempt's duration and the first
   error line.
2. Download the artifact (`browser-gate-report`, `ci-browser-report`, `live-check-report`, `e2e-nightly-report`,
   `backend-pg16-report`; kept 14 days) and open the trace: `npx playwright show-trace test-results/<test>/trace.zip`.
3. Reproduce without retries: `--retries=0 --repeat-each=5` on the same project against a local production build.
4. Classify: **test race** (the test waits on time or on a state that is not the real readiness signal: fix the wait),
   **product race** (the app shows a state before it is true: file it with file:line, do not paper over it in the test),
   **infrastructure** (CDN download, runner load: show it in the timing probe, never raise a timeout blindly), **unknown**.
5. Never mark a P0 test `fixme`/`skip` to get a deploy through; never raise `retries` for the gate.

## 8. Artifacts

| Artifact | Workflow | Contents | Kept |
|---|---|---|---|
| `browser-gate-report` | deploy | `pw-gate-*.json`, traces of failed tests | 14 days |
| `live-check-report` | deploy | `pw-live.json`, traces | 14 days |
| `ci-browser-report` | CI | `pw-*.json`, traces | 14 days |
| `e2e-nightly-report` | nightly | `pw-nightly.json`, HTML report, traces | 14 days |
| `backend-pg16-report` | nightly | `backend-junit.xml`, `backend-pytest.log` | 14 days |

No screenshots or videos are recorded by the configuration; traces are kept only for failed attempts.

## 9. Audit findings fixed on 2026-12-25

| # | Finding | Evidence | Fix |
|---|---|---|---|
| 1 | CI "Checks" could never finish: the 30 min limit is shorter than the job (vitest alone 16-19 min). The last 20 CI runs had no success; the last 3 were cancelled at 30m23s | runs 51616511023, 51637130142, 51764258558: annotation "The job has exceeded the maximum execution time of 30m0s" | `ci.yml` `timeout-minutes: 60` |
| 2 | The deploy job had no timeout (default 6 h) | `deploy.yml` | `timeout-minutes: 60` |
| 3 | `cancel-in-progress: true` on the deploy group: a second push to `main` could cancel a run during `wrangler deploy` | `deploy.yml` concurrency | `cancel-in-progress: false` (a newer run waits) |
| 4 | The live check started after a fixed `sleep 30` and could test the previous deploy | `deploy.yml` live-check | polls the live home page for this build's entry bundle, 5 min limit |
| 5 | A missing Cloudflare token gave a green run with no deploy | `deploy.yml` deploy step | fails in this repository, warns in a fork |
| 6 | Nightly `cancel-in-progress: true`: a manual run would cancel the nightly run | `e2e-nightly.yml` | `false` |
| 7 | The PostgreSQL role tests never ran anywhere in CI (deploy run 51764255579: backend "192 passed, 5 skipped") | deploy log | nightly `backend` job with `postgres:16`; fails if any of them is skipped |
| 8 | Uploaded artifacts had no retention (repository default, 90 days), and traces were uploaded only on failure, so a retry-dependent pass left no evidence | all three workflows | `retention-days: 14`, upload on `!cancelled()`, JSON report + `scripts/playwright-summary.mjs` job summary |
| 9 | Retry-dependent passes were invisible (list reporter only) | `playwright.config.ts` `retries: 1` | job summary + `::warning::` per flaky test; `screenshot: "off"`, `video: "off"` explicit |
| 10 | No pip cache for the Daily Learning requirements | deploy.yml, ci.yml | `cache: pip` on that `setup-python` |

Checked and correct as they were: triggers; `permissions: contents: read`; the content guards and the browser gate run before
"Deploy to Cloudflare" in the same job (a failure stops the deploy); the gate serves the same `frontend/dist-site` that
`wrangler.jsonc` deploys (`assets.directory: ./dist-site`, nothing rebuilds in between); the Cloudflare secrets are on the
deploy step only; `pull_request` code gets no secrets; Python 3.13 and Node 22 everywhere; the cron is 02:00 IST; the
gate specs contain no conditional `test.skip`.

Not changed, for the owner: every `uses:` is pinned to a tag, not a commit SHA (TODO in the files); GitHub warns that
`actions/checkout@v4`, `setup-node@v4` and `setup-python@v5` target the deprecated Node 20 runtime; `main` has no branch
protection (§2). The `postgres:16` image is a floating tag.

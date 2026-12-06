# Phase 6 QA and release notes

Date 2026-12-06. Branch `phase6/data-engineering-lab` (Phase 5 + Phase 6), rebased onto `main` at `5a4eb1c` (Visual Notes) and released to production as `5098669`. Machine: macOS, Node 26.12.0, system Chrome. CI: Node 22, Python 3.13.

## Rebase onto main

`main` gained Visual Notes (`aba08b0`, `5a4eb1c`) while Phase 5 and 6 were in progress. There was one conflict, in `frontend/src/site/pages/MistakeNotebookPage.tsx`, where two commits touched the same lines. The resolution keeps all three changes:

- Phase 5's "Retry in a revision session".
- Phase 6's "Try it again in the lab", for lab refs.
- Main's "Visual notes" link.

## Results on the rebased tree

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p tsconfig.json` | exit 0 |
| `npx eslint src` | exit 0 |
| Build and prerender (`DF_DIST=dist-site-p6rel node scripts/build-site.mjs`) | exit 0, 1,555 pages (1,528 in sitemap) |
| CI vitest, run 47604857996 at `1227bf0` | 301 of 302 files passed, 11,304 tests passed, 75 skipped. One suite failed, see below |
| CI vitest, run 47616724909 at `5098669` | passed; deployed |
| E2E, rebased build, desktop and mobile (`phase6-datasets`, `phase6-integration`, `phase6-lab`, `projects-lab`, `visual-notes`, `smoke`), 2 workers, `retries: 1`, under heavy machine load | 160 tests: 122 passed, 7 failed, 5 flaky, 26 skipped |
| The 7 failures rerun alone, 1 worker, no retries | 13 passed, 1 skipped (the mobile download test, by design). All were load timeouts |
| Old failure list rerun on the rebased build (desktop: `a11y-basics`, `brand:64`, `brand:118`, `daily-workspace`, `guided-labs:32`, `help:25`) | 42 passed |

The pipeline live-region and "starter fails Transform" assertions (review B1) now pass in a real browser on desktop and mobile. Before this run they had never been run in a browser.

## CI failure and fix

Run 47604857996 failed one suite:

```
FAIL src/test/siteLabPipelinePy.test.ts [ src/test/siteLabPipelinePy.test.ts ]
Error: Hook timed out in 10000ms.
```

CI does not set `DAILY_PYTHON`, so the Python suite is skipped there. The file still created a PGlite in `beforeAll`, and closed it in an `afterAll` with the default 10 s timeout, which ran out on the busy runner.

The fix is commit `5098669`, which changes test files only:

- `beforeAll` returns early without Python.
- The `afterAll` close hooks in the six lab test files get 60 s.

Both ways pass locally: without Python, 6 files and 172 tests passed, 10 skipped; with Python, 10 of 10 passed.

## Live verification (https://dataforge.dataforge-learn.workers.dev)

Each of these routes returns 200, has the expected `h1`, and shows no console errors or page errors in Chrome (service workers blocked):

- `/login`: the sign-in form is present (username, password, Sign in), so the Supabase build variables are set.
- `/datasets`
- `/lab/cases`
- `/lab/debug`
- `/lab/pipeline`
- `/dashboard`
- `/assessment/practice`
- `/mistakes`
- `/projects-lab`
- `/visual-notes`

## Known, not caused by Phase 6

- `siteDaily.test.ts` a107 i1 and d062 ex2 fail locally with the conda-based `DAILY_PYTHON` venv. They fail the same way on the Phase 5 tree, which does not touch Daily content. CI's fresh venv from `requirements.txt` passes them.
- The items listed in `PHASE5_QA_NOTES.md` under "Pre-existing on `main`".

## Not verified

- Firefox and WebKit.
- Screen reader passes.
- Real Supabase sync of lab events.
- A phone CPU profile.
- The full e2e suite on the rebased build. Only the Phase 6, Visual Notes, projects, smoke and old-failure specs were run.

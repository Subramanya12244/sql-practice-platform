# C4 stage 2 notes: Developer Tools and Backend concept notes

Owner: Agent C4. Wrote only `frontend/src/site/content/klib/devtools/*` and this file. No guest edits, no commits.

## Delivered (all `status: "published"`)
| Note | Topics | Executed examples | Illustrative (`run:"none"`) |
|---|---|---|---|
| dev-docker | dev-docker | 1 cpython: build-cache model (labelled as a model, not Docker) | Dockerfile, compose.yaml (app + postgres:18 + healthcheck), docker CLI |
| dev-backend-architecture | dev-backend-architecture | 2 cpython: in-memory vs shared sessions behind round-robin balancer; cache-aside + queue/worker | none |
| dev-fastapi | dev-fastapi-fundamentals | 2 cpython (pydantic 2.14.4): validation errors; `model_json_schema()` | FastAPI app (path/query/body/HTTPException/Depends); HTTP 200/422/404 exchange |
| dev-postgresql-server | dev-postgresql, dev-database-connections | 3 pglite: schemas + search_path; roles/GRANT/has_table_privilege; MVCC ctid row versions. 1 cpython: connection-string parse/encode | psql session; pg_stat_user_tables/VACUUM/pg_settings; pg_dump/pg_restore |
| dev-cloud-fundamentals | dev-cloud-computing-fundamentals | 2 cpython: shared-responsibility grid; zone-failure survivors | none |
| dev-deployment | dev-deployment-fundamentals, dev-environment-variables | 2 cpython: env-var settings with fail-fast + redaction; rolling release with rollback. 1 pglite: expand/contract migration | shell/docker env vars |
| dev-ci-cd | dev-deployment-fundamentals, dev-git-and-github | 1 cpython: `needs` ordering + skip-on-failure via graphlib | CI workflow YAML (lint, unit, integration with postgres service); deploy job with environment gate |
| dev-testing-strategy | dev-testing | 2 cpython (stdlib unittest + tiny runner): unit + integration with sqlite in-memory fixture; API test against local ThreadingHTTPServer | pytest fixture/parametrize version |

Diagrams: every note has a DiagramSpec (`architecture` x4, `flow` x4, `sequence` x1, `lanes` x1) plus `comparison` blocks. No `interactive` widgets referenced (no devtools WidgetId exists).

## Decisions
- FastAPI is not installed in `.venv-daily` (`ModuleNotFoundError`), so FastAPI code is `run:"none"`; pydantic examples are executed. The 422 body in the HTTP example is labelled illustrative; its pydantic error fields are verified by the next (executed) example.
- Python models (Docker cache, rolling release, CI `needs`) say in title/comments that they are models, not tool output.
- PGlite examples that create schemas/roles start with `DROP ... IF EXISTS` (harness only recreates `public`; roles and other schemas persist within a run). Schema names used: `crm`, `billing`, `reporting`; roles `readonly`, `analyst_ana`. Other agents should avoid creating those names without IF EXISTS guards.
- `search_path` is RESET at the end of its example so later examples are unaffected.
- No benchmark numbers, no vendor pricing. Topic ids from topics.ts only; dev-linux/shell/git topics are not claimed except dev-git-and-github by dev-ci-cd (PR checks, branch protection, Actions).
- Cross-links: uses klib:api-http-fundamentals and klib:api-status-codes / api-rest-architecture (C2 files exist, published). python-type-hints and api-url-path-query-params did not exist, so not referenced.

## Tests
- `npx vitest run src/test/klibExamples.test.ts -t "dev-"`: 54 passed (all devtools structure, walkthrough, cpython and pglite checks).
- Own check script: all 42 entry ids in prerequisites/related/deeperReading resolve to existing files (note/day/map/klib published/tool), all 56 hrefs resolve to real notes, Daily days, python exercises, projects, mind maps, klib notes, /visual tools.
- Diagram specs: all devtools DiagramSpecs pass D's `validateDiagramSpec` and render with `renderDiagramSpec` (checked with a temporary test, since deleted).
- `src/test/klibRegistry.test.ts` (B): 20 passed / 4 failed; **none of the failures involve a dev- note** (failures: summary.json size 23022 > 16000; existing-theory table day:d045/day:d060; C2/C1 links to unwritten klib:api-headers, api-url-path-query-params, api-client-server, sql-triggers, sql-locks-concurrency; C3 lab practice hrefs).
- `npx tsc -b`: 3 errors, all in D-owned files (`lib/vnotes/diagrams/specLayouts.ts:165` unused `occupied`; `lib/vnotes/pdf/doc.ts:311` number + Content). No errors in devtools files.

## Open issues
- dev-postgresql-server Compose/PG18 volume path note: postgres:18 images moved PGDATA under `/var/lib/postgresql`; text tells learners to check image docs.
- `tool:git` / `tool:api` assume B's adapter emits `tool:<slug>` for `/visual/<slug>` (contract §2).

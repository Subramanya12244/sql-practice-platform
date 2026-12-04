# Phase 6 stage 0: architecture spike notes

Date 2026-12-04. Branch `phase6/data-engineering-lab` on base `d9a9444`. No UI routes added; nothing imported by a route (entry growth 0).

## Done

- Contract: `docs/roadmap/PHASE6_CONTRACT.md`, frozen types `frontend/src/site/lib/lab/contract.ts`.
- Location decision: `lib/lab/` (existing folder) instead of `lib/datasets/`, because `lib/datasets.ts` already exists and a sibling folder of the same name would make imports ambiguous. The older lab files in `lib/lab/` are outside the contract.
- Dataset: `frontend/src/site/content/datasets/sales/dataset.json`, original synthetic data from `lib/lab/datasets/generate/sales.ts` (mulberry32, seed 20261204). Tables: regions 4, customers 120, products 18, orders 800, order_items 2027. Includes dictionary, DDL, sample, context, objectives, licence `original`, two outcomes (total revenue, revenue by region) computed in integer cents in JS and re-checked on PGlite.
- Loader `lib/lab/datasets/loader.ts`: lazy load, `toSql` (fed to the existing `pglite.worker.ts` through `browserDb.registerDataset({ id, sql })`), `toCsv`, canonical checksum, `canonSelect`.
- Runner `lib/lab/runner.ts`, validators `lib/lab/validators.ts` (`keyRules`, `reconcile`, `assertFixtures`, `orderItemRules` + fixtures), recording `lib/lab/record.ts` (through `appendEvent` only).

## Measurements (node, this machine, `TZ=UTC npx vitest run ...`, two runs)

| Item | Value |
| --- | --- |
| `dataset.json` raw / gzip | 89,605 B / 22,686 B (budget 150 KB gzip) |
| SQL from `toSql` raw / gzip | 87,894 B / 20,981 B |
| `toSql` time | 1.3 to 1.7 ms |
| PGlite boot (node) | 1.5 to 2.5 s (existing cost, not dataset related) |
| DDL + INSERT exec on PGlite | 60 to 87 ms |
| Browser / phone profile | not measured (no UI yet) |

## Verification run

- `npx tsc --noEmit -p tsconfig.json`: clean.
- `npx eslint` on all new files: clean.
- `DAILY_PYTHON=<venv313 python> TZ=UTC npx vitest run src/test/siteLabDataset.test.ts src/test/siteLabRunner.test.ts --poolOptions.threads.maxThreads=2`: 14 passed (Python parity test ran, not skipped).
- Tests prove: snapshot equals generator; PGlite, JS and Python (stdlib `csv`, not Pyodide) give identical row counts and checksums for all 5 tables; outcomes reproduce on PGlite; a failed Validate leaves Transform, Load and Analyse idle with `blockedBy: "validate"` and their `run()` is never called; runtime failure is `phase: "runtime"` and records no event; timeout; every validator fail fixture fails on its named check.

## Not verified

- Python parity runs in CPython, not inside Pyodide. Same `csv` module semantics expected; a Pyodide-in-browser check belongs to stage 1 or 3 e2e.
- `registerWithPglite` (browser path through the worker) is not exercised by a test; node tests use PGlite directly with the same `toSql` output.
- The Load stage in the spike inserts row by row (fine for 750 rows); stage 3 should batch.

## Open decisions for the owner

1. Phase 6 builds on an undeployed Phase 5 snapshot. Approve and deploy Phase 5 first (plan prerequisite 1), or accept rebasing Phase 6 later.
2. Confirm original generated data for all seven datasets (plan prerequisite 2). The spike uses it.
3. Storage: approve the per-activity record cap (64 tasks) and decide the sync path: `profiles.state` (no migration) or `project_progress`-style tables (migration the owner applies).
4. Topics: approve the five proposed topic ids under existing domains (no new `Domain` value), or ask for a new `"de"` domain (a Phase 5 contract change).
5. Stage status: the contract keeps the plan's four statuses and marks blocked stages as `idle` + `blockedBy`. Approve, or ask for an explicit `"blocked"` status.
6. Checksum: FNV-1a 32-bit is enough to detect drift between two copies of the same data, not for integrity against tampering. Approve or ask for SHA-256 (async in the browser).

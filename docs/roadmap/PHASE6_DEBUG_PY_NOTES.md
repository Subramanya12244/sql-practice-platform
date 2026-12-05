# Phase 6 stage 2: Python debugging challenges (Python content agent)

Date: 2026-12-05. Worktree `sql-practice-platform-phase6`, branch `phase6/data-engineering-lab`. No git write commands were run.

## Done

- 15 Python/Pandas debugging challenges, `frontend/src/site/content/debug/py-*.json` (`DebugChallengeDoc`, `lang: "python"`). 10 read a lab dataset CSV through `check.datasets`. 5 are plain Python.
- `frontend/src/site/lib/lab/checks/python.ts`: `pyTestCheck(id)` wraps a `runPythonTask`-style result (`{ ok, message, phase? }`) as a `Validator`. It has two checks: `started` (false for phase `load` or `stopped`, through `notAnAttemptPhase` from `pyStart.ts`) and `tests-pass`. `pyTestFixtures` has 2 pass fixtures and 6 fail fixtures, covering both named checks. The validator does not run code itself, so there is no second runner.
- `frontend/src/test/siteLabDebugPy.test.ts`: content shape, loader reachability, hint leak, VFS limits, `pyTestCheck` fixtures, and CPython execution of every challenge.

## Challenges

| id | failure mode | category | dataset (tables) | difficulty | topic |
| --- | --- | --- | --- | --- | --- |
| py-csv-text-amounts | CSV cells are str: str * str raises TypeError | types | sales (order_items) | Easy | python:files |
| py-mutable-default-problems | mutable default argument shared between calls | wrong-output | none | Easy | python:fundamentals |
| py-daily-change-index | off-by-one: reads `totals[i + 1]` past the end | lists | none | Easy | python:fundamentals |
| py-event-count-missing-key | `counts[k] += 1` on a missing key | dicts | customer (activity_events) | Easy | python:processing |
| py-partner-date-format | strptime month/day for a day/month source | types | none | Medium | python:etl |
| py-merge-split-payments | one-to-many merge (split or duplicate captures) double-counts totals | wrong-output | ecommerce (orders, payments) | Hard | pandas:merging |
| py-nan-equality-active | `series == None` is False for NaN | wrong-output | hr (employees) | Medium | pandas:cleaning |
| py-nan-fillna-average | `fillna(0)` before mean: missing rating counted as 0 | wrong-output | customer (support_tickets) | Medium | pandas:cleaning |
| py-chained-assignment-cancelled | `df[mask]["col"] = v` sets a copy (silent no-op plus SettingWithCopyWarning) | wrong-output | ecommerce (orders) | Medium | pandas:cleaning |
| py-series-and-filter | `and` between boolean Series raises ValueError | types | logistics (shipments) | Medium | pandas:cleaning |
| py-month-without-year | grouping by `dt.month` merges years | wrong-output | hr (employees) | Medium | pandas:timeseries |
| py-vat-float-rounding | float storage plus banker's `round()` on money | wrong-output | none | Hard | python:processing |
| py-sort-cost-as-text | sort key is text ("96.40" > "118.25"); tie order under `reverse=True` | wrong-output | inventory (products) | Medium | python:dsa |
| py-implicit-merge-keys | `merge()` without `on` joins on every shared column (`name`) | wrong-output | inventory (products, suppliers) | Hard | pandas:merging |
| py-swallowed-load-errors | `except Exception: continue` swallows the code's own ValueError | exceptions | none | Medium | python:pipeline-design |

Categories: wrong-output 9, types 3, lists 1, dicts 1, exceptions 1. Difficulty: Easy 4, Medium 8, Hard 3.

## Decisions

- **Pyodide compatibility.** `lib/pyodide.worker.ts` loads Pyodide v0.29.5. Repo docs (`WORKSPACE_COORDINATION.md`, `DAILY_LEARNING_CONTENT.md`) record it as Python 3.13.2, numpy 2.2.5 and pandas 2.3.3. I did not check those versions myself. The CPython venv used here has Python 3.13, pandas 2.3.3 and numpy 2.5.5, so pandas is the same version.
  - No challenge calls numpy directly. The pandas APIs used (`read_csv(parse_dates=)`, `merge`, `isin`, `groupby().size()`, `dt.strftime`, `dt.month`, `fillna`, `dropna`, `.loc`, `isna`) behave the same in pandas 2.x.
  - `py-chained-assignment-cancelled` depends on pandas 2.x without copy-on-write. The probe's `SettingWithCopyWarning` fragment would change under pandas 3: the code would still do nothing, but the warning would be `ChainedAssignmentError`. The rootCause text mentions both.
- **Topics.** I used the Pandas-domain topic ids for pandas challenges (`pandas:cleaning`, `pandas:merging`, `pandas:timeseries`). The brief asked for a "Python TopicId", but the Phase 5 taxonomy (`topics.ts` header) files pandas work under the Pandas domain, not the 6 Python categories. The test accepts topics of domain `python` or `pandas` plus `python:pipeline-design`. If the coordinator wants Python-domain ids only, the change is mechanical: `pandas:*` becomes `python:processing`.
- **Function interface.** Each dataset challenge's function takes the CSV path, with `datasetCsvName(slug, table)` as the default value (for example `path="hr_employees.csv"`). Visible tests call it with the default, so they read the real dataset. Hidden tests write their own small CSV to the working directory and call the function on it, which tests a different input.
- **Expected values are hard-coded** in the visible tests (for example `Decimal("105903.90")`, `57340.13`, `242`). The test proves them on every run, because `fixed` must pass. If a data agent regenerates a dataset, these challenges fail loudly and the numbers need updating (see open issues).
- **Money.** Where exact money matters, `Decimal` is used (gross revenue, VAT). The two pandas money sums return `round(float, 2)`, the usual pandas idiom, and the tests compare those 2-decimal values with literal floats.
- **Category classification** uses the text the Python practice page hands to `classifyPyMistake`: `${message}\n${output}` from `runPythonTask(..., { count: true })`. All 15 broken runs classify to their declared category, so `CATEGORY_EXCEPTIONS` is empty.
  - The `exceptions` challenge needs its failure text to say "did not raise an exception" and must not name `ValueError`. Otherwise the earlier `types` rule in `classifyPyMistake` would win.
- **Partial fixes** (in the test file) exist for all 15. Each must pass the visible tests and fail the hidden ones (`Passes the visible tests but fails a hidden test`).
  - 7 are realistic half-fixes: `problems.clear()`, a pre-filled dict of known event types, a month-first-then-day-first fallback, filtering on `termination_reason`, `+ 1e-9` before `round()`, a `float` key with `reverse=True`, and dropping the clashing `name` column before `merge()`.
  - 8 only special-case the visible input.
- **Hint leak check.** For each challenge, no hint (stages 1 to 3) and not the brief may contain:
  - any line of `fixed` that is not in `broken`, or
  - a per-challenge list of answer tokens (`LEAK_TOKENS`, for example `.loc`, `&`, `isna`, `ROUND_HALF_UP`).

## How to test

From `frontend/`:

```
DAILY_PYTHON=<python with pandas> TZ=UTC npx vitest run src/test/siteLabDebugPy.test.ts --poolOptions.threads.maxThreads=2
npx tsc --noEmit -p tsconfig.json
npx eslint src/site/lib/lab/checks/python.ts src/test/siteLabDebugPy.test.ts
```

How the CPython runner works:

- It mirrors the worker's `run(code, tests)` result shape. The phase is `code` when the learner's code raised and `tests` when the tests raised (a marker line is printed between the two). Error text goes through `friendlyPyError`, keeping the last 16 lines.
- It runs `python -I -c` in a temporary directory. Before the run, every table of each declared dataset is written there as `toCsv(doc, table)` under `datasetCsvName(slug, table)`.
- The same files are also checked against `validateWorkspaceFiles`, which applies the virtual-FS size limits.

Without an interpreter, a test named `CPython execution of the challenges (SKIPPED: ...)` runs and prints the reason, and the 15 execution tests are skipped.

## Evidence (runs on 2026-12-05)

- With `DAILY_PYTHON=<scratchpad venv313>/bin/python` (verbose): `Test Files 1 passed (1)`, `Tests 50 passed | 1 skipped (51)`. The 1 skipped test is the no-interpreter marker. All 15 `executed in CPython` tests ran (listed in the verbose output, 0.3 s to 3.2 s each).
- With `DAILY_PYTHON=/nonexistent/python`: `Tests 36 passed | 15 skipped (51)`. The marker test reported `(SKIPPED: no Python with pandas at "/nonexistent/python"; set DAILY_PYTHON)`.
- Negative control: I temporarily set the VAT challenge's `fixed` to its epsilon partial and added `ROUND_HALF_UP` to hint 3. Two tests then failed: the leak check, and "fixed passes visible + hidden" (with the message "Passes the visible tests but fails a hidden test"). I regenerated the JSON from the authoring script afterwards; the final run above is on the regenerated files.
- I logged the failure text of each broken run once (temporary console.log, then removed). Examples:
  - `A test failed: assert delivered_revenue() == 57340.13 (got 60255.65)`
  - `A test raised: ValueError: The truth value of a Series is ambiguous...`
  - `A test failed: a negative amount did not raise an exception`
- `npx tsc --noEmit -p tsconfig.json`: exit 0, no errors anywhere in the project at the time of the run.
- `npx eslint` on the two TS files: exit 0.

## Open issues and not verified

- **Not run in Pyodide.** The challenges ran only in CPython 3.13 (pandas 2.3.3, numpy 2.5.5), not in Pyodide 0.29.5 in a browser. Two things in particular are unverified in the browser:
  - that the `SettingWithCopyWarning` text reaches the output panel (the worker routes stderr into stdout), and
  - that the failure text, which includes `<exec>` source frames in Pyodide, still classifies to the same categories.
- **`content/debug/scenarios.json`** is an older file (a list of pipeline scenarios), not a `DebugChallengeDoc`. The `lib/lab/content.ts` glob `content/debug/*.json` picks it up, so `debugIds()` includes `"scenarios"`. This is not my file, and I did not change the loader. The coordinator or the UI agent should move or exclude it. My test reads `py-*.json` only.
- **Dataset drift.** The visible-test expected values depend on the current dataset snapshots (sales, customer, ecommerce, hr, logistics, inventory). The data files were modified earlier today. If a generator changes, the affected challenges fail until their numbers, symptoms, partial-fix literals and probe fragments are updated.
- **Existing runner behaviour, seen and not changed.** For exceptions that `friendlyPyError` adds a hint to (TypeError, IndexError, KeyError), `runPythonTask` builds its message from the last line, which is the hint. The message therefore reads `A test raised: Hint: ...` and does not name the exception. Classification still works because the output contains the exception line. This lives in `lib/tasks.ts` and `lib/pyErrors.ts`, which are not mine.
- **Not done here:**
  - The fourth hint stage (reference plus explanation) and the UI rendering belong to the stage 3 UI agent.
  - Wiring to `record.ts`, the Mistake Notebook and revision belongs to the integration owner.
  - Topic additions to `topics.ts` are needed only for `python:pipeline-design`, which is used by 1 challenge (stage 5).

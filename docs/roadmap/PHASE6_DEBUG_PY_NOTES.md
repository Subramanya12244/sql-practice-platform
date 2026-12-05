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

## Review fixes (2026-12-06)

Source: `PHASE6_REVIEW.md` I4 (Python parts), I5 sweep, minor items M2 (live region) and M6 (learner code can neutralise the harness). No git write commands were run. `content/lab/items.json` did not need to change (no title, topic or difficulty changed).

### Content (`content/debug/py-*.json`)

| Challenge | Change | Proof |
| --- | --- | --- |
| py-mutable-default-problems | Hidden test: a caller's empty list must be extended (`mine = []`), and the return value must equal it. | `problems = problems or []` and `problems = list(problems)` now fail the hidden tests. |
| py-csv-text-amounts | Hidden test: one line `9 x 8020189679135.86` must give exactly `Decimal("72181707112222.74")`. | A float sum rounded to cents, and `Decimal(int * float)` quantized, now fail. |
| py-vat-float-rounding | Hidden test: `1234567890.10`, `739172488015.70` and its refund, all exact half cents. Root cause adds that rounding the float product to fewer digits does not help on large amounts. | Three float-based fixes now fail: `round(..., 10)` then quantize half up, `str(float)` then quantize, and a signed epsilon. |
| py-month-without-year | The visible and hidden tests accept a gap-filled series: sorted, unique `YYYY-MM` labels, the 107 non-zero months, sum 433, 2017-01 = 22; hidden: the non-zero months equal `[("2024-01", 2), ("2024-11", 1), ("2025-01", 1)]`. The brief now says a month with no hires may be left out or shown as 0. The false claim "January towers over every other month" (the broken output is Jan 54 against Jun 50) is replaced by what the data shows: the lowest of the 12 bars (month 3, 23 hires) is above the busiest real month (2017-01, 22). The symptom quotes those numbers. | The gap-filled fix (reindexed `period_range`) and a `to_period("M")` index now pass. The special-case partial still fails the hidden test. |
| py-swallowed-load-errors | The reference `fixed` now also rejects a non-finite amount (`if not amount.is_finite(): raise ValueError(f"row {id}: ...")`). The brief names `NaN` and `Infinity` as "not a finite number". The root cause explains that `Decimal()` accepts them without an error. Hint 3 adds one neutral sentence. The hidden test adds `NaN`, `sNaN`, `-NaN` and `Infinity`. `is_finite`/`isfinite` added to `LEAK_TOKENS`. | The old reference (NaN raised `InvalidOperation`, Infinity loaded) and a broad `except` that wraps the conversion now fail. |
| py-nan-equality-active | The root cause said termination_date and termination_reason "do not always agree". In this file they always agree (0 rows differ). It now says they agree here, but nothing keeps them in step. | CLAIMS check. |

### Tests (`src/test/siteLabDebugPy.test.ts`)

- `WRONG_FIXES` (9): each one must fail, and the reference must pass, in the same test.
- `ALT_FIXES` (2, month): each one must pass visible + hidden.
- `CLAIMS` (11): data statements in briefs, symptoms and root causes, each checked by Python run on the dataset files. The text must also appear verbatim in the field. They cover the month numbers, the termination columns, split tender and duplicate captures, costs above 100 and the real top three, the shared columns `name`/`supplier_id`, survey averages of about 3.5, undelivered Express shipments, the float facts, and Decimal accepting NaN/Infinity.
- The sweep of all 15 found no other false statement. Each statement either has a CLAIMS check or is already asserted by `PROBES`/`PARTIALS`.
- The main per-challenge test now runs through `guardedRunner`, which is what the page runs. Broken runs still classify to their declared category under the guard.

### Harness hardening (M6): what was assessed and what changed

What `runPythonTask` (`lib/tasks.ts`) already guards:
- a redacted task is never graded;
- `load`/`stopped` is not an attempt;
- hidden tests run only after the visible tests pass, and report only the error type;
- the harness re-creates its own `_df_*` names before it runs.

Nothing stops the learner's code from interfering, because the worker runs the code and the tests in one namespace, the code first.

| Vector | Status |
| --- | --- |
| A module-level name that shadows a builtin the harness calls. `exec = lambda *a, **k: None` made every test pass. An innocent helper called `compile` failed correct code. | **Fixed, lab path only:** `components/lab6/debug/pyHarnessGuard.ts` `guardTests(tests)`, used by `DebugWorkbench`. It runs the harness in a copy of the namespace with every public builtin name removed and `__builtins__` set to the real module. The learner's functions keep their own globals, so their behaviour is unchanged. `lib/tasks.ts` is not changed, so no other exercise is affected. Test: without the guard the shadowing code passes; with the guard it fails. The `compile` helper fails without the guard and passes with it. The UI test checks that the runner receives the guarded harness. |
| `sys.exit(0)` / `raise SystemExit` in the learner's code. | **Not a pass in the browser.** By reading `pyodide.worker.ts` (`handleRun`): `runPythonAsync` rejects, so the result is `ok:false` with phase `code`, a failed attempt. This was not run in Pyodide. The CPython stand-in in the test would report success for exit 0; that is a test artefact only. |
| Redefining test functions. | **Not applicable:** the tests are plain `assert` statements that call the learner's function. Special-casing the visible input is what the hidden tests catch. |
| Patching the builtins module itself (`builtins.exec = ...`), or `ast.parse`/`json.dumps`, which the harness imports. | **Not fixed.** This defeats the guard. Because the worker never restores `builtins`, such a patch also persists for the learner's later runs in that tab until reload. That is worker behaviour, outside this scope. |
| Objects whose `__eq__` always returns True. | **Not fixed.** They pass every `==` assert. |
| `os._exit(0)`. | **Not verified** in Pyodide. |

Risk level: **low**. Every remaining bypass needs deliberate code. The result is a false "passed" in the learner's own local event log and mastery signals, and no other learner is affected. This is a learning site, not an exam. The bypasses that remain are documented here instead of being hardened further, because closing them would need a separate interpreter or worker changes.

### Live region (M2)

`DebugWorkbench` has one `role="status" aria-live="polite" aria-atomic="true"` paragraph (`sr-only`, `data-testid="debug-announce"`). It is present before the first check. It announces:
- "Checking the fix..." while the check runs;
- then "Fixed: ..." or "Not fixed yet. ..." (the failing check labels for SQL, the runner's message for Python);
- or "Not checked, not counted as an attempt: ..." when the engine did not start.

Tested in `siteLab6Ui.test.tsx`, for SQL fail and pass and for a Python fail and a Python engine that did not start.

### Not verified

- Pyodide in a browser: the guard and the SystemExit behaviour.
- Real screen readers: only the DOM attributes and text were tested, in jsdom.
- The new hidden tests in Pyodide: CPython 3.13 with pandas 2.3.3 only.

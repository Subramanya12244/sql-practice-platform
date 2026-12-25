# E3: Python editor intelligence

Read `COMMON.md` first. Owner brief §6.2 and §6.3 (Python parts).

## Owns
`frontend/src/site/lib/editor/cm/python.ts` (fill `pythonExtras()`, extend completion), `frontend/src/site/components/CodeEditor.tsx` (only the Monaco Python provider `registerPython` and new hover/signature providers registered once), new `lib/pyIntel/*.ts` (pure analysis + data), new `lib/pyIntel/runtimeColumns.ts`. Tests `src/test/pyIntel*.test.ts`. Do not edit `lib/workspace.ts` lists other agents may read; add new data in `lib/pyIntel/`.

## Build
1. Pure token-based analysis (no Pyodide): local variables in scope at the caret (function locals + parameters + module globals defined above), function arguments, imported names and aliases (`import pandas as pd`, `from x import y as z`), class/def names, comprehension variables limited to their scope. Never claim full type inference.
2. Members: after `pd.` / `np.` / `df.` (when `df` is assigned from `pd.DataFrame(` / `pd.read_*` / a known DataFrame-returning call), list known pandas/NumPy members with short signatures (curated table in `lib/pyIntel/pandasApi.ts`: DataFrame/Series/GroupBy common methods incl. dropna, fillna, merge, join, concat, groupby, agg, assign, query, sort_values, astype, pivot_table, melt, loc/iloc, head, describe, value_counts; numpy array creation, reshape, transpose, broadcasting ops). Built-ins with signatures.
3. DataFrame columns from real runtime metadata only: expose `setRuntimeColumns(docKey, { varName: string[] })` in `runtimeColumns.ts`, filled from the last trace/data-probe the page already has (the Python debug adapter's variables carry `data.columns`; the data probe in `lib/visual/dataframe.ts`). Offer `df["…"]` and `df.<col>` (valid identifiers only) completions labelled "from your last run". If none recorded, offer nothing (never guess columns from source strings beyond literal `pd.DataFrame({"a": …})` dict keys, which you may parse and label "from this code").
4. Signature help while inside a call's parentheses (built-ins, curated pandas/NumPy, and the learner's own `def` parameters). Monaco: signature help provider; CodeMirror: tooltip StateField in `pythonExtras()` (Escape closes; not hover-only).
5. Hover: built-in/pandas doc line + signature; learner's own function → its signature and first docstring line; variable → "assigned on line N".
6. Tests: scope correctness (shadowing, function vs module), import aliases, pandas member completion only after a known DataFrame/alias, runtime columns only when set, signature active parameter, hover text, robustness on incomplete code. Keep `editorCodeMirror`, `sitePy*` tests that touch CodeEditor green.

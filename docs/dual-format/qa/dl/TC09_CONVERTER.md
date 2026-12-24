# TC09 converter report: daily-common-09 (round DL, 2026-12-23)

Batch: `day:d066 d068 d069 d070 d071 d072 d073 d074` (NumPy aggregations, then pandas Days 68 to 74). None of the eight files existed when I started; I converted all eight. Every file ends with `status: "review"`, `review: { content: "pending", visual: "pending" }` and `author: "TC09"`.

Files: `frontend/src/site/content/handwritten/day/<ref>.ts`. Scratch scripts are in `/private/tmp/claude-501/s/368201077008/scratchpad/TC09/`:
- `verify.py` re-runs every printed `python run` block and compares it with the `output` block that follows.
- `ex0xx.py` are the new examples, run with `./.venv-daily/bin/python -I`.

## Gates (run at the end)
- `handwrittenNotes.test.ts -t "day:d0(66|68|69|70|71|72|73|74)"`: 64 passed, 0 failed.
- Static check with `TN_LABEL=daily-common-09` on all 8: 9 passed. Every day has `broken: []`, `longLines: []` and `crowded: []`.
- `npx tsc -b`: 0 errors. The coordinator reported `highlight` on a TableBlock in d069 and d070. I fixed both: they now use `highlightCols` / `highlightRows`.
- Printed code: all 42 printed `python run` blocks of the 8 sources match their `output` blocks exactly (pandas 2.3.3). d069 Example 6 (`python local`, Excel) also matches: `.venv-daily` has `openpyxl` 3.1.5. So the caption "Output shown in the lesson (re-run: identical)" is true wherever it appears.

## Per day
| Day | Sections | Drawn blocks (diagram / transform / dataframe / trace) | Comparison / compare | Source code verbatim | New examples (cpython) | Omitted headings |
|---|---|---|---|---|---|---|
| d066 NumPy aggregations, axis | 14 | 2 / 5 / 1 / 1 | 3 / 4 | 14/14 | 1: built-in `sum` on 2D, missing `keepdims`, `ddof` | Revision notes (merged into the takeaways card) |
| d068 Series and DataFrame | 13 | 3 / 1 / 5 / 0 | 4 / 3 | 11/11 | 1: `shape()`, `df["a","b"]`, unequal lengths, `df["index"]` | Revision notes |
| d069 CSV, JSON, Excel I/O | 15 | 4 / 1 / 0 / 0 | 3 / 3 | 15/15 | 1: wrong `sep` and header, `n/a` vs `-`, dates as text | Revision notes |
| d070 Inspecting data | 14 | 1 / 1 / 2 / 0 | 4 / 3 | 11/11 | 1: `describe` drops text, `dropna=False`, `info()` returns None | Revision notes |
| d071 loc and iloc | 13 | 3 / 1 / 6 / 0 | 1 / 3 | 12/12 | 1: `loc[1:3]` on a text index, `iloc["p2"]`, `loc[0]`, chained assignment | Revision notes |
| d072 Boolean filtering, query | 13 | 2 / 1 / 3 / 0 | 3 / 4 | 13/13 | 1: no parentheses, `query` without `@`, stray space, `=` vs `==` | Revision notes |
| d073 Sorting, assign, rename, drop | 12 | 2 / 2 / 4 / 1 | 3 / 3 | 11/11 | 1: unstored sort, `reset_index()`, `drop("note")`, case order, `rename` without `columns=` | Revision notes |
| d074 Missing values | 13 | 2 / 2 / 3 / 0 | 3 / 3 | 11/11 | 1: `== np.nan`, text `n/a`, unstored `fillna`, interpolation rules | Revision notes |

The dataframe counts include frames nested inside transforms and compares. Every `##`/`###` heading is covered. "Key takeaways" and "Common mistakes" are taught in each "Daily review" section, as d024 does.

## Source issues
1. **d069, "The common misconception" and "Common mistakes":** the lesson names `n/a` as a missing marker that keeps a numeric column as text. I checked this with pandas 2.3.3: `n/a` is in pandas' default NA list, so `read_csv` already reads it as `NaN` without `na_values`. `-` and `?` are not in that list. The sheet:
   - states the verified behaviour in an "advanced" callout;
   - uses `-` in its symptom table and mistakes list;
   - shows both cases in the new example.

   The `na_values=["-", "n/a", "?"]` option line is kept as printed, because declaring a marker that is already in the list does no harm.
2. **d066, Example 3 (minor):** "`np.diff` reverses a `cumsum`" is true only from the second value on. The sheet says so in a caption.
3. No other factual errors found. I verified these source claims by running them:
   - the d074 interpolation rules: one gap gives 15, two gaps give 13.33 and 16.67, and a gap at the end takes the last value;
   - in d071, `loc[1:3]` on a text index raises `TypeError` and `iloc["b"]` raises `TypeError`;
   - in d073, `drop("note")` raises `KeyError`.

## Points for QA
- **d071, chained assignment:** in the new example (pandas 2.3.3), `df["price"]["p2"] = 5.0` changes the cell and raises a `SettingWithCopyWarning`. `df.loc[["p3"]]["price"] = 0.0` changes nothing and gives no warning. The walkthrough presents this as the reason for the lesson's "may change nothing or warn".
- **d070, new example:** the output has no blank line after `info()`. `info(memory_usage=False)` does not end its last line with a newline, so the `print()` that follows only completes that line. This is also why the source examples call `print()` after `info`.
- **d074, Example 5:** a callout notes that the row without an id (temp 24.0) is dropped before the interpolation. This is why the interpolated values are 22.67 and 25.33. It explains the printed output and is not a source error.
- **d066 and d073 traces:** the values come from the lessons' "worked trace" and "short trace" prose, and the captions say so.
- **Placeholder frames:** the d071 `loc["b":"d"]` frame uses empty cells, because the lesson gives no values for that a/b/c/d table. The d072 "mask" column is drawn beside the table, and its caption says the mask is a separate Series.
- **Visual evidence:** text only. The static JSON is clean. Anything only a screenshot could confirm (cell wraps at 390 px in the wide comparison tables) is left to the lead's DOM run.

## Not converted
None.

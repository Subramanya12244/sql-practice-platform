# QA report: HTC09, batch daily-common-09 (round DL)

Reviewer label: HTC09. Converter: TC09. Date: 2026-12-23.

The review set was 8 pandas and NumPy Daily days in `frontend/src/site/content/handwritten/day/`: d066, d068, d069, d070, d071, d072, d073, d074. Printed sources are `frontend/src/site/content/daily/days/<ref>.md`.

**Result:**
- 6 days are published: d066, d068, d069, d070, d073, d074.
- 2 days have changes requested: d071 (1 defect) and d072 (2 defects). All 3 defects are content defects and all are [minor]. Their visual review passed. Their status stays `review`.
- No [major] defect. No day is incomplete.

Verdicts and notes are in each day's `review` field (reviewer `HTC09`). Each day has a "Content:" line, one line per defect and a "Visual:" line. Every defect line uses the form "section / block | wrong | right [minor]". Line references are to the files as they are now, after the review fields were written.

## Verdicts

| Day | Topic | Content | Visual | Status | Defects |
|---|---|---|---|---|---|
| d066 | NumPy aggregations, axis, cumsum, argmax, nan functions | passed | passed | published | none |
| d068 | Series and DataFrame, index alignment | passed | passed | published | none |
| d069 | CSV, JSON and Excel I/O | passed | passed | published | none |
| d070 | Inspecting data: head, info, describe, value_counts | passed | passed | published | none |
| d071 | loc and iloc | changes-requested | passed | review | 1 [minor] |
| d072 | Boolean filtering and query | changes-requested | passed | review | 2 [minor] |
| d073 | Sorting, assign, rename, drop | passed | passed | published | none |
| d074 | Missing values | passed | passed | published | none |

## Defects (for the lead to fix)

### d071 [minor] x1
- **loc / dataframe block named `df.loc["b":"d"]`** (`d071.ts:77-84`).
  - Wrong: the frame is named `df.loc["b":"d"]` but shows all four rows a, b, c, d. Row a is not in that result.
  - Right:
    - name `df (highlighted: df.loc["b":"d"])`;
    - caption starts "The highlighted rows are what `df.loc["b":"d"]` returns (the lesson gives no values, so the cells are empty). A label slice **includes both ends**", and the rest stays as it is.

### d072 [minor] x2
1. **isin-between / timeline diagram "between(4, 8) keeps both ends...", caption** (`d072.ts:124`).
   - Wrong: "Shorter than `(df["price"] >= 5) & (df["price"] <= 10)`." The bounds 5 and 10 sit beside `between(4, 8)` in the same caption.
   - Right: "Shorter than `(df["price"] >= 4) & (df["price"] <= 8)`."
2. **where-clause / transform `df[df["qty"] > 5]`** (`d072.ts:42-47`).
   - Wrong: both frames leave out Example 1's `price` column and do not say so, but `df[mask]` returns every column. The printed output has city, qty and price.
   - Right: append to the caption, after "it is a separate Series.)": " The `price` column is left out of both frames; `df[mask]` keeps every column."

## Checks run
- Gate: `npx vitest run src/test/handwrittenNotes.test.ts -t "day:d06[6-9]|day:d07[0-4]"`: 64 passed, 0 failed, before and after the review fields were written. sourceHash matches for all 8 days.
- `TN_LABEL=daily-common-09 TN_IDS=day/d066,...,day/d074 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 18 passed.
  - Static JSON: 0 broken, 0 long label lines and 0 crowded on all 8 days (69 drawn blocks).
  - PDF JSON: 13 to 17 pages per day. No missing heading or code line, nothing out of page, no overlap and no blank page.
- Script `/private/tmp/claude-501/s/368201077008/scratchpad/HTC09/check.mjs` loads each `.ts` through esbuild:
  - every printed fence (98 fences) appears verbatim in its sheet;
  - all 43 printed `python run` / `python local` blocks re-run with `./.venv-daily/bin/python -I` (pandas 2.3.3, NumPy 2.5.5, openpyxl 3.1.5) and match their printed output;
  - all 8 added `cpython` examples re-run and match their stored output.
- Read side by side in full: every source heading is taught or listed in `omitted`. The only omitted heading is "Revision notes", merged into the takeaways card on each day. Every annotation and walkthrough line was read against its code. None points at a blank line.
- Diagram specs: edge direction, labels, tones and node counts (7 or fewer) checked. Transform and dataframe headers were checked against what the code returns. For example, d070's `value_counts` output is headed `city` / `count`, which matches pandas 2.3.3. d068's alignment frames carry descriptive headers for unnamed Series, so no name is contradicted.
- Compare side titles: the longest unbreakable token is 20 characters (d073 `df.assign(total=...)`). Earlier DOM scans showed a 29-character title fitting.

## Converter points for QA, checked
- **d069, `n/a` vs `na_values`:** confirmed. `n/a` is in pandas' default NA list (`STR_NA_VALUES`); `-` and `?` are not. The sheet labels this in an advanced callout and uses `-` in its symptom table and mistakes list. It is correct, and the source issue is labelled.
- **d066, `np.diff`:** confirmed. It only undoes `cumsum` from the second value, and the sheet says so in the transform caption and in the Example 3 annotation.
- **d071, chained assignment:** confirmed by a re-run (pandas 2.3.3). `df["price"]["p2"] = 5.0` changes the cell and raises `SettingWithCopyWarning`. `df.loc[["p3"]]["price"] = 0.0` changes nothing and gives no warning. The walkthrough's "that is why 'may'" is accurate.
- **d070, `info()` blank line:** confirmed. `info(memory_usage=False)` ends without a newline, so the following `print()` only completes that line. The printed and added outputs are identical on a re-run.
- **d074, Example 5 interpolation order:** confirmed. The id-less row (temp 24.0) is dropped before interpolating, which gives 22.67 and 25.33. The callout is right.
- **d071, placeholder frame for `loc["b":"d"]`:** a defect. The empty cells are acceptable, but the frame's name says it is the result while it also shows row a (see Defects).

## Source issues for SOURCE_ISSUES.md ("## Round DL")
- d069 "The common misconception" and "Common mistakes": `n/a` is already in pandas' default NA list (converter's finding, confirmed). The sheet labels it.
- d066 Example 3: "`np.diff` reverses a `cumsum`" holds only from the second value. The sheet says so.
- d069 revision task (new, not a defect of the sheet): the round trip prints `True` only if the text is read back with the same `dtype` / `parse_dates` options. Re-run: `False` with plain `read_csv`, `True` with the options.
- d071 "The common misconception": the lesson says `df.iloc["b"]` raises "`ValueError`/`TypeError`". pandas 2.3.3 raises `TypeError`, and the sheet states what the run gives.

## Systemic patterns
- One habit to keep: when a drawn frame is a reduced view of a table (columns left out, or values left blank), its name and caption should say so. It must not carry the name of an expression whose result it does not show.

## Engine defects
- None seen in the text evidence.

## Limitations
- The DOM JSON `docs/dual-format/qa/tn/daily-common-09-visual-{desktop,mobile}.json` did not exist at review time. It was also missing from `qa/dl/`, after about 12 minutes of waiting. So overflow, clipped text, contrast, heading order and console errors are not checked. Each day's "Visual:" note says so.
- No screenshots, by rule, so pixel-level rendering is not checked. This includes cell wraps in the wide comparison tables at 390 px (converter's note).

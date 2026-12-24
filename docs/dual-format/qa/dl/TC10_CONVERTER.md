# TC10 converter report: daily-common-10 (round DL)

Batch: `day:d075` to `day:d082` (pandas). Converter: TC10. All 8 files are written to `frontend/src/site/content/handwritten/day/<ref>.ts`, each with `status: "review"` and `review: { content: "pending", visual: "pending" }`. No screenshots, no browser, no commit.

## Per day

| Day | Title | Sections | Drawn / visual blocks* | Code kept / total | New examples (cpython) | Omitted |
|---|---|---|---|---|---|---|
| d075 | Duplicates and dtype conversion | 16 | 14 / 21 | 11 / 11 | 1 (mistakes: astype(int) on NaN, truncation, near-duplicates) | none |
| d076 | String methods | 16 | 15 / 21 | 11 / 11 | 1 (`in` tests the index, `.str` on numbers, NaN mask, regex dot) | none |
| d077 | Datetime handling | 13 | 9 / 16 | 9 / 9 | 2 (durations; .dt on text, guessed format, resample TypeError, dt.month drops Feb) | none |
| d078 | apply, map and vectorisation | 15 | 9 / 14 | 11 / 11 | 1 (axis=0 KeyError, Series truth value, isin before map) | none |
| d079 | groupby 1 | 15 | 7 / 14 | 11 / 11 | 1 (GroupBy object, mistyped key, KeyError on index key) | none |
| d080 | groupby 2: agg and transform | 14 | 12 / 19 | 11 / 11 | 1 (divide by sum() gives NaN, rank ties, cumcount, filter TypeError, transform shapes) | none |
| d081 | merge and join types | 14 | 6 / 12 | 11 / 11 | 1 (object vs int64 key ValueError, key spelling, m x n rows, _x/_y) | none |
| d082 | concat, pivot and reshaping | 13 | 15 / 21 | 9 / 9 | 1 (concat twice, axis=1 NaN, pivot duplicate error, pivot_table = groupby.unstack) | none |

*The counts include table operands nested inside `transform` blocks. Every `##`/`###` heading is covered. "Key takeaways" and "Revision notes" are taught in the Daily review section, as in the reference days d024 and a094. No heading is omitted.

## Method
- Every source fence is copied in verbatim by a generator that injects the source text as JSON strings. That is all 84 fences: 38 `python run` blocks, 38 `output` blocks and 8 syntax blocks (scratch `TC10/gen.py`).
- All 38 `python run` blocks were re-run with `./.venv-daily/bin/python -I` (pandas 2.3.3, numpy 2.5.5) and matched the printed outputs exactly. The output captions say "Output shown in the lesson (re-run here on pandas 2.3.3: identical)".
- Every value in a diagram, dataframe or transform comes from printed or executed output, or is labelled as derived from it. New example outputs were pasted straight from the run by the generator.

## Gates (final)
- `handwrittenNotes.test.ts -t "day:d07[5-9]|day:d08[0-2]"`: 66 passed.
- `TN_LABEL=daily-common-10 dualQaStaticTn.test.ts`: passed. All 8 days have 0 broken references, 0 label lines over 24 characters and 0 crowded diagrams (`qa/tn/daily-common-10-static.json`).
- `npx tsc -b`: no errors in d075 to d082. Five errors are in other batches' files and were not touched: d069.ts and d070.ts (`highlight` on a TableBlock), e123.ts and e124.ts (shape `"doc"` on a flow node).

## Source issues
1. **d077 Example 4 prose** [minor]: "January has no rows between the first and third months, yet February still appears." The data has rows in January, March and April; **February** is the empty month. The sheet states the correct month in a "Source wording corrected" callout.
2. **d080 Common misconception** [minor]: "calling `transform` with a function that returns a different length per group ... raises an error". Verified on pandas 2.3.3: a list or array of the wrong length raises `ValueError`, but a shorter **Series** is aligned on the index and fills `NaN` silently. The sheet says so in a callout and runs both cases in its example.
3. **d075 "Why it matters in data work"** [info]: the routine lists "drop, convert types", but "Order of cleaning steps", Example 5 and the Revision notes convert types first. The sheet follows the convert-first order.

## Points for QA
- d077 "One text date, two readings" diagram is `provenance: "real"`. It rests on the example run, where pandas 2.3.3 reads `03/04/2024` without a format as 4 March. Another pandas version might infer differently.
- d081 join-types diagram uses `conceptmap` (key sets to join types, `relates` edges, no direction implied). Check that it reads well at 390 px.
- d080 ranking dataframe: rank values for rows not printed by the lesson (Ben's 40/80 order, Ana's 20 = 3) follow from the lesson's text and output; labelled in the caption.
- d075 Example 2 transform shows kept labels 0, 1, 4. These were verified by a run that is not part of the note.
- d082 concat output keeps the printed `NaN` / `None` text in the `coupon` column on purpose. It shows how pandas prints the two kinds of missing value.
- Rendering defects that only a screenshot could confirm are out of scope, by rule.

## Not converted
None.

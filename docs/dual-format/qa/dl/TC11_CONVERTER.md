# TC11 converter report: daily-common-11 + daily-analyst-10 (round DL)

Date: 2026-12-23. Converter: TC11. Reviewer: HTC11.
Files: `frontend/src/site/content/handwritten/day/{d083,d084,d086,d087,d088,d089,d090,a170}.ts`. No files existed before this run, so nothing needed resuming.
Each file is generated from a script in the scratch folder (`/private/tmp/claude-501/s/368201077008/scratchpad/TC11/gen_<ref>.py`, helpers in `hw.py`). Source code blocks are copied by index from the printed Markdown, so they are verbatim. New examples are executed with `./.venv-daily/bin/python -I` while the file is generated, and their stdout is pasted.
Every day ends with `status: "review"` and `review: { content: "pending", visual: "pending" }`, author `TC11`.

## Per day

| Day | sourceHash | Sections | Drawn | Visual blocks | Source code kept | New examples (cpython) | Omitted |
|---|---|---|---|---|---|---|---|
| d083 rolling, expanding, shift | e34a9ace4adf | 16 | 10 | 15 | 11/11 | 0 | none |
| d084 memory, categoricals, chunks | 5809f9812239 | 16 | 7 | 14 | 11/11 | 3 (deep memory, int8 wrap, chunk means) | none |
| d086 mean, median, mode, percentiles | 1349d0835cea | 16 | 8 | 14 | 11/11 | 1 (mode tie/empty, percentile scale) | none |
| d087 spread, IQR, skew, histograms | 86dfd95dad3b | 17 | 5 | 12 | 11/11 | 1 (deviations sum to 0, SD >= mean abs distance) | none |
| d088 probability, normal, z | ffabf00906d3 | 16 | 4 | 10 | 11/11 | 1 (cdf without loc/scale; p = 0.001 in 1M rows) | none |
| d089 sampling, SE, CLT, CIs | ef82709eb13d | 16 | 3 | 11 | 11/11 | 2 (biased rows stay biased; 4x data halves SE) | none |
| d090 hypothesis tests, paths | a172a3d558eb | 19 | 5 | 15 | 13/13 | 1 (tiny gap significant with 1M per group) | none |
| a170 Python/pandas interview | c70f53a1308a | 16 | 7 | 16 | 11/11 | 1 (chained assignment, `is`, floats) | none |

Every `##`/`###` heading is covered by a section. "Key takeaways" is both the takeaways card and part of the Daily review section's `covers`, which is the a094 convention. There are no `omitted` or `omittedCode` entries.
Source outputs are captioned "Output shown in the lesson; re-run with ..., identical". All 41 runnable source blocks were re-run in `.venv-daily` (Python 3.14.6, pandas 2.3.3, NumPy 2.5.5, SciPy 1.18.1, statsmodels), and every printed output matched byte for byte.

## Gates (final run)
- `handwrittenNotes.test.ts -t "day:(d083|...|a170)"`: 68 passed.
- `dualQaStaticTn.test.ts` with `TN_LABEL=daily-common-11` and all 8 ids: 9 passed. `qa/tn/daily-common-11-static.json` has 0 broken, 0 long lines and 0 crowded for every day.
- `npx tsc -b`: none of the 8 TC11 files has an error. The errors it reports belong to other batches' files (d069 and d070 `highlight` on TableBlock; e123 and e124 flow shape `"doc"`). They were not touched.

## Source issues (lead: SOURCE_ISSUES.md, "## Round DL")
1. **d086, Common mistakes:** "`s.mode()[0]` fails on an empty or tied case". It was verified with pandas 2.3.3. On a tie, `[0]` does **not** fail: it silently returns the smallest mode. On an empty series, both `[0]` (KeyError) and `.iloc[0]` (IndexError) fail. The note states the verified behaviour and shows it in an executed example. [minor]
2. **d088, Example 5 prose:** "No student passes the threshold of 1.5". The code flags only `essay_z`. Student A's `math_z` is 1.75, which is above 1.5. The note's annotation and caption say that only the essay column is checked. [minor]
3. **d090, Example 6 prose:** "The merge drops the order for the unknown customer 99". A left merge keeps that order with a missing region, and the later `dropna` removes it. The note's caption says this. [minor]
4. **a170, Cleaning in a sensible order vs Common mistakes:** the Understand text and Example 1 remove exact duplicates first, then normalise text. Common mistakes says "normalise first, then deduplicate". The note reconciles the two: drop exact duplicates first, then check again after normalising, and say which count you report (the source says the counts can differ). [minor]
5. **a170, syntax block (code index 0):** the fence is plain `python`, not `python nocheck` like the other days, but it is a fragment and does not run (`df` is undefined). The note shows it as a reference card. Info only.

## Points for QA
- d083: the `rolling(3)` diagram is a flow with a dashed group "window of 3" and a dashed edge to row t+1 labelled "not in window". Check that the group frame renders in `flow` (the note does not use `conceptmap` with groups).
- d084: the `transform` operand in the categoricals section shows codes 2, 0, 1, 2. The source never prints these values: they follow from the sorted categories `['pending', 'returned', 'shipped']` that Example 2 prints. The caption says so.
- d086: the mean/median gap in Example 2 is a comparison with a "not run" cell (trimmed mean without the 5000 order). The source never computes it, so the value is not invented.
- d087: the IQR timeline shows the values that Example 3 prints (Q1 15.0, Q3 20.25, fences 7.125 and 28.125).
- d089: an earlier draft of the "biased rows" example also ran `df.sample(random_state=7)`, which gave 23.44 against 33.84. The example was cut back to the biased prefixes, so one sample's noise is not mistaken for bias. The margin about `rng.integers` (with replacement) and `df.sample` (without) is an addition from pandas and NumPy defaults.
- d090: the practical-significance example simulates true means 50.00 and 50.10 with SD 20 and n = 1,000,000 per group. It prints the observed gap 0.139, significant, and the interval 0.083 to 0.194 for b - a.
- a170: the `trace` block for `first_unique("swiss")` is a teaching trace, not runnable code. It contains `return` outside a function on purpose, matching the source function's body lines.
- Label lengths: the generator flags node and edge labels or subs over 24 characters. All were shortened, and the static check reports 0 long lines.
- Walkthroughs and annotations: each annotation's line was printed next to its code line and checked by eye. Several off-by-one errors were fixed during generation.

## Not converted
None. All 8 days are converted and in `review`.

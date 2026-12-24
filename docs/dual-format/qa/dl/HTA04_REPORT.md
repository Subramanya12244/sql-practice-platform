# QA report: daily-analyst-04 (round DL, Daily Lessons)

Reviewer label: HTA04. Date: 2026-12-23. Converter: TA04 (`qa/dl/TA04_CONVERTER.md`).

The review set had 8 analytics Daily notes (seaborn, Plotly, time-series and distribution charts, colour and titles, Power BI, Power Query) in `frontend/src/site/content/handwritten/day/`: a117, a118, a119, a120, a121, a122, a124, a125.

**Result:**
- 7 notes are published: a117, a118, a119, a120, a121, a122, a124.
- 1 note has changes requested: a125 (visual: one walkthrough with overlapping line ranges). Its content passed. Its status stays `review`.
- There is 1 [minor] defect and there are 0 [major] defects.
- TA04's four source corrections are **right**. I checked each one by running code (see "Converter points for QA").
- The lead's DOM scan (`qa/tn/daily-analyst-04-visual-{desktop,mobile}.json`, light and dark) is clean for all 8 days.

Verdicts and notes are in each note's `review` field (reviewer `HTA04`). Each note has these lines, in order:
- a "Content:" line;
- a "Visual (text evidence only):" line;
- one line per defect (a125 only);
- a "DOM:" line with the lead's scan result.

## Verdicts

| Day | Content | Visual | Status | Defects |
|---|---|---|---|---|
| a117 Seaborn 1: distributions, categories, themes | passed | passed | published | none |
| a118 Seaborn 2: heatmap, pair plot, facets, regression | passed | passed | published | none |
| a119 Plotly Express | passed | passed | published | none |
| a120 Interactive Plotly (graph_objects, menus, subplots, export) | passed | passed | published | none |
| a121 Time-series and distribution charts | passed | passed | published | none |
| a122 Colour, accessibility, titles | passed | passed | published | none |
| a124 Power BI basics | passed | passed | published | none |
| a125 Power Query | passed | changes-requested | review | 1 [minor] |

## Defects (exact replacements for the lead)

1. **a125** [minor] visual. Location: section `merges-multiply`, example "The reverse effect: unmatched keys in a left merge", `walkthrough` (`a125.ts:121-122`).
   - Wrong: `{ lines: [5, 7], md: "Left merge: the row **stays**, with a null (`NaN`) in the new column." }, { lines: [6, 8], md: "Inner merge **drops** it: 2 rows instead of 3." }`
   - Right: `{ lines: [5, 5], md: "Left merge: the row **stays**, with a null (`NaN`) in the new column." }, { lines: [6, 6], md: "Inner merge **drops** it." }, { lines: [7, 8], md: "Line 7 prints the left result (order 3 kept with `NaN`); line 8: 3 rows for left, 2 for inner." }`
   - Why: the ranges overlap. The "left merge" step highlights line 6, which is the inner merge. The "inner merge" step highlights line 7, which prints the left result. Keep the step at `[3, 4]` unchanged. The new ranges cover lines 3 to 8 with no overlap, and line 8 (the last statement) is still covered.

## Converter points for QA (each checked, not trusted)

- **a122 Example 5 (major source error).**
  - The source is wrong: `insight_title` hard-codes "of revenue", but the second call passes `quantity` sums.
  - The note keeps the printed block and output verbatim. It also does three things:
    - the output caption says "The second line is wrong";
    - two annotations point at the cause: line 30 (the fixed "of revenue" wording) and line 35 (the `quantity` call);
    - a "Source correction" callout explains the error.
  - It adds a corrected cpython example that passes the measure name. The gate ran it, and its output is identical: Electronics 46% of revenue; Home 35% of units; Home 24% of revenue.
  - The 24% also matches Day 119's printed totals: 11,917 / 48,965 = 24.3%.
- **a122 Okabe-Ito "eight-colour".** The source note is right. The code ranks 6 colours, and the full Okabe-Ito set has 8.
- **a118 "month-by-category".** The source note is right. The code pivots on `order_date.dt.quarter`, so the output rows are 1 to 4. The annotation on line 24 says "quarter".
- **a120 "fig.layout is empty".** The correction is right. The cpython example prints `layout keys: ['template']` (plotly 7.2.0), and the gate verified it.
- **a119 / a120 edge-less architecture diagrams** ("A Plotly Figure has two parts"; the make_subplots panels).
  - The specs are valid group frames. They have 2 groups, 2 to 5 nodes and short labels, and the static check records no `longLines` and no `crowded` entries.
  - The published `day:d009` uses the same pattern.
  - In the mobile DOM scan, a119 and a120 have no clipped, overlapping or empty SVG.
- **a125 toy merge table.** The caption labels it "Illustrative". The arithmetic is right: 3 orders become 5 rows, and the duplicated rows are highlighted.
- **omittedCode (repeated generators).** A script checked all 26 `omittedCode` entries:
  - the shown excerpt is the exact verbatim tail of the source block;
  - the hidden prefix holds only lines that appear verbatim in another block (imports plus the unchanged `make_orders` / `make_model` / `messy_inputs` / `clean_sales`);
  - there are only 3 extra prefix lines, and each caption names them: a117 Example 4 (the `warnings` filter, 2 lines) and a120 Example 4 (the `make_subplots` import).
- **a124 ER block and a125 dependency diagram.**
  - In the ER block, the column names and types match `make_model`. The 3 many-to-one links are the ones Example 4 checks.
  - In the dependency diagram, the arrows go from a query to its users, as the caption says. The graph equals Example 4's `queries`.

## Checks run

- Content: I read each printed source and its note side by side, in full.
- Static and PDF checks: `TN_LABEL=daily-analyst-04 TN_IDS=day/a117,...,day/a125 npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`. 18 passed.
  - `qa/tn/daily-analyst-04-static.json`: every day has `broken`, `longLines` and `crowded` empty. The drawn-diagram counts are 8, 7, 4, 5, 4, 4, 10, 9.
  - `qa/tn/daily-analyst-04-pdf.json`: 14 to 18 pages per day. `missing`, `codeMissing`, `outOfPage`, `overlaps` and `blank` are all empty.
- DOM (the lead's scan): `qa/tn/daily-analyst-04-visual-desktop.json` and `-visual-mobile.json` have 16 entries each (8 days, light and dark), and `bad` is empty in both. Every entry has:
  - status 200, overflow 0 and switcher 1;
  - one h1 and no heading skips;
  - no empty, clipped or overlapping SVG;
  - no contrast findings and no console errors.
- Gate: `npx vitest run src/test/handwrittenNotes.test.ts -t "day:a11[7-9]|day:a12[0-25]"`. 60 passed, before and after I wrote the review fields.
- Re-run: all 39 printed `python run` / `python local` blocks of the 8 sources, with `./.venv-daily/bin/python -I`: 39 of 39 stdout outputs are identical to the printed `output` blocks. So every caption "Output shown in the lesson (re-run here: identical)" is true. The run includes seaborn, matplotlib and plotly; it took about 2 minutes.
- New cpython examples: 11 examples across the 8 notes. The gate executed them, and each output matches.
- Script checks, from a JSON export of each note:
  - every annotation line lands on the intended code line (I listed each annotated line with its note and read them);
  - no walkthrough range runs onto a blank line or past the end of its code;
  - every walkthrough covers the last statement;
  - the only overlap is the a125 defect above.
- Diagram specs: I read every spec.
  - Edge direction follows the real data or control flow.
  - Values on `provenance: "real"` figures match the lesson output: a117 histogram readback; a118 slope 3.41 and intercept -13.57; a120 export; a121 172 + 185 = 357 days; a124 model checks; a125 folding 209 / 397.

## Limitations

- The lead's DOM JSON arrived late, at 18:45 and 18:46, after I had first written the verdicts. I then read both files and replaced each note's limitation line with a "DOM:" line. No verdict changed.
- The DOM JSON does not record the viewport width. I take `-mobile` to be the 390 px run, as the round brief says. The scan can find clipping and overlap, but not whether a diagram is easy to read.
- I took no screenshots and opened no browser.

## Systemic patterns and engine notes

- Converter pattern: overlapping walkthrough ranges, which happen when one block holds two parallel computations and each has its own print. This was found once, in a125. The other 10 walkthroughs in the batch are clean.
- No engine defects were observed in the text evidence.

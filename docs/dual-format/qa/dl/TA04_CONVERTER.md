# TA04 converter report: daily-analyst-04 (round DL, 2026-12-23)

Batch: `day:a117 a118 a119 a120 a121 a122 a124 a125` (analytics, visualisation and Power BI). All eight were new; no file existed from an interrupted run. All eight end `status: "review"`, `review: { content: "pending", visual: "pending" }`, `author: "TA04"`.

Files: `frontend/src/site/content/handwritten/day/<ref>.ts`. The generator templates and the scripts are in `/private/tmp/claude-501/s/368201077008/scratchpad/TA04/`:
- `render.py` inserts the verbatim source code and the executed example output into the files.
- `verify.py` re-runs the printed blocks.

## Gates (run at the end)
- `handwrittenNotes.test.ts -t "day:a1(1[7-9]|2[0-25])"`: 60 passed, 0 failed.
- `TN_LABEL=daily-analyst-04` static check on all 8: 9 passed. Every day has `broken: []`, `longLines: []` and `crowded: []`.
- `npx tsc -b`: no errors in my 8 files. The run still exits 1 because of 5 errors in other agents' files, which I did not touch:
  - `day/d069.ts`, `d070.ts`: `highlight` on a TableBlock;
  - `day/e123.ts`, `e124.ts` (x2): `shape: "doc"` on a flow node.
- Printed code: I re-ran all 39 printed Python blocks of the 8 sources (`python run` and `python local`) with `./.venv-daily/bin/python -I`. This venv has pandas 2.3.3, seaborn 0.13.2, plotly 7.2.0 and matplotlib 3.11.2. Every stdout matches its printed `output` block exactly, so each "Output shown in the lesson (re-run here: identical)" caption is true.

## Per day
| Day | Sections | Drawn / visual blocks | Source code verbatim (+ excerpts) | New examples (cpython) | Omitted headings |
|---|---|---|---|---|---|
| a117 Seaborn 1 | 16 | 8 / 15 | 8/11 (+3 excerpts) | 2: melt wide to long; same mean, different spread | none |
| a118 Seaborn 2 | 16 | 7 / 13 | 7/11 (+4) | 1: U-curve with correlation 0 | none |
| a119 Plotly Express | 17 | 4 / 11 | 7/11 (+4) | 1: traces and layout of a px.line | none |
| a120 Interactive Plotly | 15 | 5 / 11 | 8/11 (+3) | 1: empty go.Figure; px figure extended with go | none |
| a121 Time-series and distribution charts | 16 | 4 / 10 | 7/11 (+4) | 2: gap fill for a sum vs an average; stacked band distortion | none |
| a122 Colour, accessibility, titles | 16 | 4 / 10 | 9/11 (+2) | 1: corrected insight title (measure named) | none |
| a124 Power BI basics | 16 | 10 / 16 | 8/11 (+3) | 2: text dates sort alphabetically; orphan check | none |
| a125 Power Query | 17 | 9 / 17 | 10/13 (+3) | 1: left vs inner merge with an unmatched key | none |

- **Code kept:** every `omittedCode` entry is a block that repeats the lesson's `make_orders` or `make_model` generator. Its own teaching lines appear as a contiguous verbatim excerpt, with a caption naming what precedes it (the a108 convention).
- **Headings:** every `##`/`###` heading is covered. Key takeaways appear in "Daily review" and in the takeaways card, as in a108 and a110.

## Source issues
1. **a122 Example 5 (major content error in the source).** `insight_title` hard-codes "of revenue". The lesson applies it to `quantity` sums and prints "Home earns about a third of revenue (35%)". Re-run:
   - Home has 35% of **units**;
   - its share of **revenue is 24%**.

   The sheet keeps the printed block and output verbatim. It flags the line in an annotation and a "Source correction" callout, and adds a verified example that passes the measure name.
2. **a122 (minor).** The prose calls the Okabe-Ito set "eight-colour" and Example 1 "an eight-colour palette", but the code ranks six colours. The sheet adds a "Source note" callout.
3. **a118 Example 1 (minor).** The intro says "a month-by-category count table", but the code pivots on `order_date.dt.quarter`, so the rows are quarters 1 to 4. The sheet adds a "Source note" callout and annotates the line.
4. **a120 syntax table (minor).** It says that for `go.Figure()` "`fig.layout` is empty". With plotly 7.2.0 the empty figure's layout holds the default `template` key. The sheet says "the layout holds only the default template", and a cpython example prints `layout keys: ['template']`.

## Points for QA
- **Matplotlib in added examples:** none of the new cpython examples imports matplotlib or seaborn. The test runner uses a fresh `HOME`, so matplotlib rebuilds its font cache on every run. That took 53 s in a direct run, and one draft example (a118 heatmap limits) hit the 120 s test timeout under machine load. I removed it. plotly-only examples (a119, a120) run in about 2 s.
- **Illustrative visuals:** the a125 "Merges can multiply rows" transform uses a 3-order toy table, labelled "Illustrative" in its caption. All other tables and diagrams with numbers use lesson output (`provenance: "real"` where they show it).
- **Edge-less diagrams:** two `architecture` diagrams have no edges, both used as group frames:
  - a119 "A Plotly Figure has two parts";
  - a120 make_subplots panels.

  Check how they render at 390 px. a118's pair-plot grid is a `dataframe` block instead of a diagram.
- **a124 ER block:** the column names come from the lesson's model description. The three many-to-one links are the ones Example 4's orphan and date checks test. The lesson creates relationships in Model view but draws no diagram of them.
- **a125 dependency diagram:** arrows point from a query to the queries that use it, which is also the refresh direction. This is stated in the caption.

## Not converted
None. All 8 days are converted.

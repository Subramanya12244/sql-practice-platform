# TE06 converter report: daily-engineer-06 (round DL)

Converter: TE06. Reviewer: HTE06. Files: `frontend/src/site/content/handwritten/day/{e136,e137,e138,e139,e140,e142,e143,e144}.ts`, all `status: "review"`, `review: { content: "pending", visual: "pending" }`. No file existed at start (fresh conversion). Scratch: `/private/tmp/claude-501/s/368201077008/scratchpad/TE06/` (extract, assemble, verify scripts).

## Per day

| Day | Topic | Sections | Drawn / visual blocks | Source code kept | New examples | omittedCode |
|---|---|---|---|---|---|---|
| e136 | Source-to-target validation | 16 | 5 / 12 | 13/13 | pglite (`<>` vs `IS DISTINCT FROM`), cpython (outer-merge frame, explains `2200.0`) | none |
| e137 | Reconciliation and tolerance rules | 18 | 4 / 12 | 12/12 | cpython (round vs Decimal, `Decimal(2.675)`, compensated `sum`), pglite (grand total of Example 4) | none |
| e138 | Testing pipelines with pytest | 16 | 5 / 9 | 12/12 | cpython (runs real pytest in its temp cwd: `no tests ran` exit 5, failing assert exit 1) | none |
| e139 | Quality reports and alerts | 17 | 5 / 14 | 12/12 | pglite (`COUNT(*) FILTER` rates on Example 1 data) | none |
| e140 | GitHub workflows for pipelines | 18 | 5 / 12 | 12/12 | none | none |
| e142 | OLTP, OLAP, warehouses, marts | 17 | 5 / 13 | 11/12 | pglite (contents of `sales_wide`) | 0: ASCII flow diagram, redrawn as architecture diagram |
| e143 | Normalisation and data modelling | 18 | 5 / 10 | 13/14 | pglite (one `UPDATE` on `cust` after 3NF) | 0: ASCII ER sketch, redrawn as `er` |
| e144 | Dimensional modelling | 17 | 4 / 12 | 11/12 | pglite (ratio vs avg of rows), pglite (aggregate promo before join: 5250) | 1: ASCII ER sketch, redrawn as `er` |

Every `##`/`###` heading is covered; "Key takeaways", "Common mistakes", "Revision notes" are taught in each Daily review section (takeaways card mirrors Key takeaways). No headings omitted.

## Verification
- Source outputs re-run: all 19 `python run` blocks with `.venv-daily` (match); all 15 `sql run` blocks in PGlite (match); e138's 3 `bash run` pytest blocks in temp folders with pytest 9.2.0 (match); e140's 2 `bash run` git blocks with git 2.49 (Example 2 matches; Example 1 see source issues). Captions say "re-run ...: matches" only where this was done.
- Gates: `handwrittenNotes.test.ts -t "day:e1(36|37|38|39|40|42|43|44)"`: 68 passed. Static check `TN_LABEL=daily-engineer-06`: 0 broken, 0 long lines, 0 crowded (several labels shortened to fit 24 chars). `npx tsc -b`: exit 0, no output.

## Source issues (for SOURCE_ISSUES.md "## Round DL")
1. **e137 Example 4 intro** says "The grand totals differ by 100"; the data gives 290.00 vs 210.00 = **80** (the lesson's own closing sentence says 80). Verified with a pglite example in the sheet; the sheet says 80.
2. **e140 Example 1 output order** is not deterministic: `git log --format=%s` sorts by commit time, and a script makes all commits in one second, so "Strip dollar sign in clean_amount" and "Add clean_amount" can swap (1 of 3 local runs printed Strip first). With commits seconds apart, Strip (newer) comes first. The sheet keeps the printed output, labels it, and explains this in a margin note.
3. **e143 2NF step**: the 2NF `sale_order(order_id, customer_name, order_date)` drops `customer_city`, yet the 3NF paragraph finds `customer_city` in `sale_order`. The sheet adds a callout: read the 2NF table as also carrying `customer_city`; 3NF moves it to `cust`.
4. Minor, not corrected (true as written): e137 Example 2 says recent Python makes the built-in `sum` of floats more accurate; confirmed on 3.14 (`sum([0.1]*10) == 1.0`), shown in the new example.

## Points for QA
- e136 cpython example explains the lesson's `2200.0 got 2020.0` (NaN from the outer merge makes the columns float64).
- e138 cpython example spawns `python -m pytest` via `sys.executable` inside the runner's temp cwd (pytest is in `.venv-daily`); output is deterministic (run time stripped).
- e138 bash examples are shown as `text` code (block lang has no bash); line annotations count the heredoc lines of the whole block.
- e139 state diagram (OK/WARN/CRITICAL) uses a note for "staying = no message" instead of a self-loop edge.
- e140 has no new example (everything is git, YAML or source Python); conflict and history diagrams are marked `provenance: "real"` from the printed runs.
- e142 architecture diagram has 9 nodes in 3 groups (redraw of the ASCII diagram); check legibility at 390 px.
- e143 dependency diagram: orange = partial (2NF), purple = transitive (3NF); `order_id -> product` (does not hold) is stated in the caption, not drawn.
- e144 Example 3 table of monthly totals is summed from the printed rows (32 + 28 lines; amounts equal Example 2's), labelled as such.
- Walkthrough line ranges re-checked against each `code` string (no overlaps, no blank-line starts, last statement covered).

## Not converted
None. All 8 days are in `review`.

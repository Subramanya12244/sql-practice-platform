# QA report: HTP2, batch sql-lesson-pattern-02 (round PR, SQL Patterns)

Reviewer label: HTP2. Date: 2026-12-20. Author: TP2.

The review set had 10 pattern notes in `frontend/src/site/content/handwritten/pattern/`: anti-join, conditional-aggregation, consecutive-dates, customers-without-orders, earliest-latest-transactions, find-duplicates, gaps-and-islands, hierarchical-queries, inactive-customers, latest-record-per-group.

**Result:**
- 6 notes are published: conditional-aggregation, consecutive-dates, earliest-latest-transactions, find-duplicates, gaps-and-islands, inactive-customers.
- 4 notes have changes requested: anti-join (2 items), customers-without-orders (2), hierarchical-queries (1), latest-record-per-group (1). All defects are content defects, and all are [minor]. The visual review passed for all 10 notes.
- No [major] defects. Every note covers all 9 items of the owner brief: problem and use case, PostgreSQL, sample data, expected output, logic, diagram, performance, mistakes and edge cases, and when to use it versus the alternatives.

Verdicts are in each note's `review` field. Each note has a "Content:" line, one line per defect ("section / block | wrong | right"), and a "Visual:" line.

## Checks run

### Gates
- `npx vitest run src/test/handwrittenNotes.test.ts -t "pattern:(anti-join|…|latest-record-per-group) "` ran before review and again after all verdicts were written. Both runs: 156 passed, 0 failed.
- `npx tsc -b` after the edits: exit 0.
- All 10 `sourceHash` values match `shasum -a 1` of the printed sources.

### Content
- I read each printed source (`content/patterns/<ref>.md`) and its note side by side, in full. Printed code is verbatim in all 10 notes (36 of 36 blocks).
- The gate checks every `pglite` example output exactly. I re-ran every prose claim, `table` block and provenance-"real" diagram in PGlite 0.5.10 (PostgreSQL 18.6), with the WHOLE `public/data/northwind.sql` loaded. The scratch scripts are in `/private/tmp/claude-501/s/368201077008/scratchpad/HTP2/`.
- I checked every sample setup row by row against northwind.sql. All rows are real except order 10999 in latest-record-per-group. That order is invented, it is labelled in both the setup comment and the outputNote, and it is absent from northwind.sql.
- I checked walkthrough line numbers against the code lines they point at.
- I checked the SQL focus points:
  - **NULL in NOT IN:** 0 vs 1 on the site data.
  - **Ties:** the tied rows really tie. Examples:
    - conditional-aggregation, 5th place: Mexico, Spain and UK all have 5.
    - earliest-latest-transactions: AROUT and BERGS both have 586, and 79 customers have 0.
    - find-duplicates: the city ties.
    - inactive-customers, HAVING form: 5 tied last-order dates.
  - **Deterministic latest-per-group:** ROW_NUMBER and DISTINCT ON give the same 89 rows, with 0 differences.
  - **Windows:** PARTITION BY and ORDER BY are correct, and gaps-and-islands uses one Sort for both windows.
  - **Missing dates:** generate_series is used correctly.
  - **Recursion:** levels 1, 5 and 3, then an empty step; CYCLE is shown on looped data.
  - **Unordered outputs:** every output whose order is not fixed is labelled as such.

### Converter report points (TP2_CONVERTER.md)
- **Source issues 1–7:** all confirmed on the site data, and each is labelled in its note.
- **Plan diagrams:**
  - anti-join: Hash Right Anti Join that hashes `products`. Correct.
  - customers-without-orders: Sort over a Hash Anti Join that hashes `orders`. Correct for `NOT EXISTS`.
- **Org-chart and iteration diagrams:** correct after the UPDATE at lines 719–722.
- **CURRENT_DATE column (inactive-customers):** clock-dependent but labelled. It is stable at 8 for any run after 1999-06-24.

### Visual (text evidence only)
- **Static check** (`qa/tn/sql-lesson-pattern-02-static.json`): 0 broken references, 0 long lines and 0 crowded diagrams in all 10 notes.
- **PDF check** (`qa/tn/sql-lesson-pattern-02-pdf.json`, from my run of `dualQaStaticTn` and `dualQaPdfTn`, 22 passed): 7–12 pages per note. No note has a missing heading, a missing code line, out-of-page text, an overlap or a blank page.
- **DOM scan** (lead's `-visual-desktop.json` and `-visual-mobile.json`, 20 page-modes each): bad 0, overflow 0, empty or clipped SVG 0, SVG overlaps 0, heading skips 0, contrast issues 0, console errors 0.
- **Diagram specs:** edge directions, labels and tones match the SQL.

## Defects (all [minor]; exact replacements are in each note's `review.notes`)

| Note | Section / block | Defect |
|---|---|---|
| anti-join | mistakes / bullets item 2 | Says a right-side filter in `WHERE` "turns it back into an inner join". In an anti-join it empties the result: 0 rows on the site data, against 6, 9, 17 and 46 when the filter is in `ON`. |
| anti-join | takeaways item 3 | Says "`WHERE b.<NOT NULL col> IS NULL` gives the same plan". In PostgreSQL 18 only an `IS NULL` test on the join column becomes an anti-join. `od.order_id IS NULL` and `od.quantity IS NULL` both give Hash Right Join + Filter. |
| customers-without-orders | alternatives / comparison, `LEFT JOIN … IS NULL` row | The cell says "Same plan". The printed form tests `o.order_id IS NULL`, and EXPLAIN gives Hash Right Join with Filter, not an anti-join. |
| customers-without-orders | performance / bullets item 2 | Copies the printed "Both main forms run as a hash anti-join" without a label. This is a new source issue: the claim is false for the printed LEFT JOIN form. The lead should add it to SOURCE_ISSUES. |
| hierarchical-queries | mistakes / bullets item 2 | The quoted error says "column 4". The real text is `recursive query "org" column 5 has type character varying(50) in non-recursive term but type character varying overall`. |
| latest-record-per-group | alternatives / comparison, `LATERAL … LIMIT 1` row | The cell calls it "SQL standard". `LATERAL` is standard SQL, but `LIMIT` is not; the standard form is `FETCH FIRST 1 ROW ONLY`. |

## Systemic converter pattern
Plan claims were generalised from one query form to others. The `LEFT JOIN … IS NULL` anti-join rewrite only happens when the tested column is the join column. Future pattern rounds should run EXPLAIN on the exact printed form before writing "same plan".

## Engine defects
None found in this batch.

## Limitations
- I took no screenshots, as the round rules require. Rendered layout, including the 9-node org chart at 390 px, was judged only from the diagram specs and the DOM, PDF and static JSON.
- `klib:index`, `dual:status`, Playwright and the full suite were not run, as instructed.
